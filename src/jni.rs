//! 안드로이드 JNI 경계 — C 셰임 없이 러스트에서 직접 JNIEnv 함수 테이블을 부른다(펫 앱과 같은 방식).
//!
//! 표준 jni.h 의 함수 테이블 순서: NewStringUTF=167, GetStringUTFChars=169, ReleaseStringUTFChars=170.

use std::collections::HashSet;
use std::ffi::{c_char, c_void, CStr, CString};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use crate::classroom::{esc, event_json, free_json, roster_json, Classroom};

pub type JniEnv = *const *const usize;
type JObject = *mut c_void;
type JString = *mut c_void;

const IDX_NEW_STRING_UTF: usize = 167;
const IDX_GET_STRING_UTF_CHARS: usize = 169;
const IDX_RELEASE_STRING_UTF_CHARS: usize = 170;

#[inline]
unsafe fn fn_ptr(env: JniEnv, idx: usize) -> usize {
    let table = unsafe { *env };
    unsafe { *table.add(idx) }
}

unsafe fn get_string(env: JniEnv, s: JString) -> Option<String> {
    if s.is_null() || env.is_null() {
        return None;
    }
    let f: unsafe extern "system" fn(JniEnv, JString, *mut u8) -> *const c_char =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_GET_STRING_UTF_CHARS)) };
    let p = unsafe { f(env, s, std::ptr::null_mut()) };
    if p.is_null() {
        return None;
    }
    let out = unsafe { CStr::from_ptr(p) }.to_string_lossy().to_string();
    let rel: unsafe extern "system" fn(JniEnv, JString, *const c_char) =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_RELEASE_STRING_UTF_CHARS)) };
    unsafe { rel(env, s, p) };
    Some(out)
}

unsafe fn new_string(env: JniEnv, s: &str) -> JString {
    if env.is_null() {
        return std::ptr::null_mut();
    }
    let c = CString::new(s.replace('\0', " ")).unwrap_or_default();
    let f: unsafe extern "system" fn(JniEnv, *const c_char) -> JString =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_NEW_STRING_UTF)) };
    unsafe { f(env, c.as_ptr()) }
}

struct Handle {
    room: Mutex<Classroom>,
}

fn live() -> &'static Mutex<HashSet<i64>> {
    static LIVE: OnceLock<Mutex<HashSet<i64>>> = OnceLock::new();
    LIVE.get_or_init(|| Mutex::new(HashSet::new()))
}

fn error_json(msg: &str) -> String {
    format!("{{\"error\":{}}}", esc(msg))
}

fn with_room(h: i64, f: impl FnOnce(&mut Classroom) -> String) -> String {
    let known = h != 0 && live().lock().map(|s| s.contains(&h)).unwrap_or(false);
    if !known {
        return error_json("교실이 열려 있지 않아요");
    }
    match unsafe { (h as *const Handle).as_ref() } {
        Some(handle) => match handle.room.lock() {
            Ok(mut room) => f(&mut room),
            Err(_) => error_json("lock poisoned"),
        },
        None => error_json("null handle"),
    }
}

fn guarded(env: JniEnv, body: impl FnOnce() -> String) -> JString {
    let s = std::panic::catch_unwind(std::panic::AssertUnwindSafe(body)).unwrap_or_else(|_| error_json("jni panic"));
    unsafe { new_string(env, &s) }
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeOpen(env: JniEnv, _c: JObject, dir: JString) -> i64 {
    let path = unsafe { get_string(env, dir) };
    let made = std::panic::catch_unwind(|| match path {
        Some(p) if !p.is_empty() => Classroom::open(&PathBuf::from(p)),
        _ => Classroom::new(),
    });
    match made {
        Ok(room) => {
            let h = Box::into_raw(Box::new(Handle { room: Mutex::new(room) })) as i64;
            if let Ok(mut set) = live().lock() {
                set.insert(h);
            }
            h
        }
        Err(_) => 0,
    }
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeRoster(env: JniEnv, _c: JObject, h: i64) -> JString {
    guarded(env, || with_room(h, |r| roster_json(r)))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeStep(env: JniEnv, _c: JObject, h: i64) -> JString {
    guarded(env, || with_room(h, |r| event_json(&r.step())))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeSay(env: JniEnv, _c: JObject, h: i64, text: JString) -> JString {
    let t = unsafe { get_string(env, text) }.unwrap_or_default();
    guarded(env, || with_room(h, |r| event_json(&r.say(&t))))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeFree(env: JniEnv, _c: JObject, h: i64) -> JString {
    guarded(env, || with_room(h, |r| free_json(&r.free_time())))
}

/// 바뀐 것(교감·친밀도·가르침)을 지금 저장한다. 앱이 화면을 벗어날 때(onPause) 부른다.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeSave(env: JniEnv, _c: JObject, h: i64) -> JString {
    guarded(env, || {
        with_room(h, |r| match r.save() {
            Ok(true) => "{\"saved\":true}".to_string(),
            Ok(false) => "{\"saved\":false,\"reason\":\"no change\"}".to_string(),
            Err(e) => error_json(&format!("저장하지 못했어요: {e}")),
        })
    })
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustbrain_NativeBrain_nativeClose(_env: JniEnv, _c: JObject, h: i64) {
    let removed = h != 0 && live().lock().map(|mut s| s.remove(&h)).unwrap_or(false);
    if removed {
        // 닫기 전에 마지막 변화를 남긴다(닫는 순간까지의 교감·친밀도).
        if let Some(handle) = unsafe { (h as *const Handle).as_ref() } {
            if let Ok(mut room) = handle.room.lock() {
                let _ = room.save();
            }
        }
        drop(unsafe { Box::from_raw(h as *mut Handle) });
    }
}
