package com.hsh88888.rustbrain;

/** 순수 러스트 판단 뇌(librust_llm_brain.so)로 가는 문. 모든 판단은 러스트가 한다. */
public final class NativeBrain {
    static {
        System.loadLibrary("rust_llm_brain");
    }

    private NativeBrain() {}

    /** 저장 폴더에서 교실을 연다(가르친 것이 이어진다). 0 이면 실패. */
    public static native long nativeOpen(String dir);

    /** 학생 명단과 성격(JSON) */
    public static native String nativeRoster(long handle);

    /** 대통령이 스스로 한마디 → 학생 15명 반응(JSON) */
    public static native String nativeStep(long handle);

    /** 내가 대통령 대신 한마디 → 학생 15명 반응(JSON) */
    public static native String nativeSay(long handle, String text);

    /** 자유 시간 계획: 학생마다 돌아다니기·쉬기·친구 찾아가기·구경하기·놀기(JSON) */
    public static native String nativeFree(long handle);

    /** 바뀐 것(교감·친밀도·가르침)을 지금 저장한다. 화면을 벗어날 때 부른다. */
    public static native String nativeSave(long handle);

    public static native void nativeClose(long handle);
}
