package com.hsh88888.rustbrain;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import android.view.inputmethod.InputMethodManager;
import org.json.JSONObject;
import java.util.ArrayList;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/**
 * 교실 화면. 그림은 WebView(assets/classroom3d.html · 3D, classroom.html · 2D)가 그리고,
 * 판단은 전부 러스트 뇌(NativeBrain)가 한다. 인터넷은 쓰지 않는다.
 */
public class MainActivity extends Activity {
    private long handle;
    private WebView web;
    private final Object lock = new Object();
    private FrameLayout root;
    /** 전체 화면(상태 표시줄·버튼줄까지 숨김) 중인가 */
    private volatile boolean fullscreen = false;
    /** 전체 화면에서 글자·버튼이 비켜야 할 카메라 구멍 여백(CSS 픽셀): 왼·위·오른·아래 */
    private volatile String cut = "0,0,0,0";
    private static final int REQ_VOICE = 7;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        handle = NativeBrain.nativeOpen(getFilesDir().getAbsolutePath());
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#F4EFE6"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript("window.applyCut && window.applyCut()", null);
            }
        });
        web.addJavascriptInterface(new Bridge(), "Brain");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // 최신 안드로이드는 화면을 시스템 줄(상태 표시줄·아래 버튼줄) 밑까지 그린다.
        // 그래서 WebView 를 틀(FrameLayout)에 넣고, 시스템 줄·키보드만큼 안쪽으로 띄운다.
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1F2A44"));
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (fullscreen) {
                // 전체 화면: 그림은 화면 끝(카메라 구멍 옆)까지, 키보드가 올라올 때만 그만큼 띄운다.
                // 글자·버튼은 화면(HTML) 쪽에서 카메라 구멍만큼 비킨다.
                int ime = Build.VERSION.SDK_INT >= 30 ? insets.getInsets(WindowInsets.Type.ime()).bottom : 0;
                v.setPadding(0, 0, 0, ime);
                setCut(insets);
                return insets;
            }
            setCut(null);
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                l = bars.left; t = bars.top; r = bars.right; b = Math.max(bars.bottom, ime.bottom);
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });
        setContentView(root);
        // 남색 바탕 위라 시계·배터리·버튼줄 아이콘은 밝게
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        }
        // 전체 화면일 때는 카메라 구멍 옆까지 그린다
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        root.requestApplyInsets();
        web.loadUrl("file:///android_asset/classroom3d.html");
        // Android 13+ (targetSdk 36 은 예측형 뒤로 가기라 onBackPressed 가 불리지 않는다)
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
    }

    /** 카메라 구멍 여백을 화면(HTML)에 알린다. null 이면 0(틀이 이미 비켜 있음). */
    private void setCut(WindowInsets insets) {
        int l = 0, t = 0, r = 0, b = 0;
        if (insets != null && Build.VERSION.SDK_INT >= 28) {
            android.view.DisplayCutout c = insets.getDisplayCutout();
            if (c != null) {
                l = c.getSafeInsetLeft(); t = c.getSafeInsetTop(); r = c.getSafeInsetRight(); b = c.getSafeInsetBottom();
            }
        }
        float d = getResources().getDisplayMetrics().density;
        String next = Math.round(l / d) + "," + Math.round(t / d) + "," + Math.round(r / d) + "," + Math.round(b / d);
        if (!next.equals(cut)) {
            cut = next;
            if (web != null) web.post(() -> web.evaluateJavascript("window.applyCut && window.applyCut()", null));
        }
    }

    /** 전체 화면 켜고 끄기 — 켜면 상태 표시줄·버튼줄을 숨긴다(아래 끝을 쓸어 올리면 잠깐 나타남). */
    @SuppressWarnings("deprecation")
    private void applyFullscreen(boolean on) {
        fullscreen = on;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                if (on) {
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsets.Type.systemBars());
                } else {
                    c.show(WindowInsets.Type.systemBars());
                }
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(on
                    ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    : 0);
        }
        if (root != null) root.requestApplyInsets();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // 다른 앱에 다녀오면 시스템 줄이 다시 나타날 수 있어 한 번 더 숨긴다
        if (hasFocus && fullscreen) applyFullscreen(true);
    }

    /** 🎤: 폰의 음성 입력(구글)을 바로 띄운다. 앱에는 마이크 권한이 필요 없다. */
    private void startVoice() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "학생들에게 할 말을 해 보세요");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(i, REQ_VOICE);
        } catch (ActivityNotFoundException e) {
            web.evaluateJavascript("window.onVoiceError && window.onVoiceError('이 폰에서는 음성 입력을 쓸 수 없어요. 키보드의 마이크를 써 보세요.')", null);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_VOICE) return;
        String text = null;
        if (resultCode == RESULT_OK && data != null) {
            ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) text = r.get(0);
        }
        // 인식된 말은 입력칸에만 넣는다 — 맞으면 "말하기", 틀리면 입력칸을 눌러 키보드로 고친다
        String arg = text == null ? "null" : JSONObject.quote(text);
        web.evaluateJavascript("window.onVoice && window.onVoice(" + arg + ")", null);
    }

    /** 입력칸에 초점이 간 뒤 키보드를 올린다 */
    private void showKeyboard() {
        web.requestFocus();
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) imm.showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
    }

    /** 학생 창이 열려 있으면 닫고, 아니면 앱을 닫는다. */
    private void handleBack() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", v -> {
            if (!"true".equals(v)) {
                finish();
            }
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.pauseClass && window.pauseClass()", null);
        // 화면을 벗어날 때 그동안의 교감·친밀도를 저장한다(앱이 프로세스째 정리돼도 남게).
        synchronized (lock) {
            if (handle != 0) {
                NativeBrain.nativeSave(handle);
            }
        }
    }

    @Override
    protected void onDestroy() {
        synchronized (lock) {
            if (handle != 0) {
                NativeBrain.nativeClose(handle);
                handle = 0;
            }
        }
        web.removeJavascriptInterface("Brain");
        web.destroy();
        super.onDestroy();
    }

    /** 화면(자바스크립트)이 부르는 함수들 — 여러 스레드에서 와도 한 번에 하나씩. */
    final class Bridge {
        @JavascriptInterface
        public String roster() {
            synchronized (lock) {
                return handle == 0 ? "{\"error\":\"closed\"}" : NativeBrain.nativeRoster(handle);
            }
        }

        @JavascriptInterface
        public String step() {
            synchronized (lock) {
                return handle == 0 ? "{\"error\":\"closed\"}" : NativeBrain.nativeStep(handle);
            }
        }

        /** 화면의 🎤 버튼: 바로 음성 입력 */
        @JavascriptInterface
        public void voice() {
            runOnUiThread(MainActivity.this::startVoice);
        }

        /** 입력칸에 초점을 준 뒤 키보드 올리기 */
        @JavascriptInterface
        public void showKeyboard() {
            runOnUiThread(MainActivity.this::showKeyboard);
        }

        /** 화면의 ⛶ 버튼: 전체 화면 켜고 끄기 */
        @JavascriptInterface
        public void setFullscreen(boolean on) {
            runOnUiThread(() -> applyFullscreen(on));
        }

        /** 카메라 구멍 여백 "왼,위,오른,아래"(CSS 픽셀) — 전체 화면일 때만 0 이 아니다 */
        @JavascriptInterface
        public String cutout() {
            return cut;
        }

        @JavascriptInterface
        public boolean isFullscreen() {
            return fullscreen;
        }

        @JavascriptInterface
        public String freeTime() {
            synchronized (lock) {
                return handle == 0 ? "{\"error\":\"closed\"}" : NativeBrain.nativeFree(handle);
            }
        }

        @JavascriptInterface
        public String say(String text) {
            synchronized (lock) {
                return handle == 0 ? "{\"error\":\"closed\"}" : NativeBrain.nativeSay(handle, text == null ? "" : text);
            }
        }
    }
}
