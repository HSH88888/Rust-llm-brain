package com.hsh88888.rustbrain;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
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
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(), "Brain");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // 최신 안드로이드는 화면을 시스템 줄(상태 표시줄·아래 버튼줄) 밑까지 그린다.
        // 그래서 WebView 를 틀(FrameLayout)에 넣고, 시스템 줄·키보드만큼 안쪽으로 띄운다.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1F2A44"));
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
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
        root.requestApplyInsets();
        web.loadUrl("file:///android_asset/classroom3d.html");
        // Android 13+ (targetSdk 36 은 예측형 뒤로 가기라 onBackPressed 가 불리지 않는다)
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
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
