package io.github.deepshawn.planetkiller;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Offline, single-origin host. The manifest deliberately has no Internet permission. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private WebView game;
    private boolean compatibility;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::gameBack);
        }
        startGame(false);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void startGame(boolean useSoftware) {
        if (isFinishing() || isDestroyed()) return;
        compatibility = useSoftware;
        game = new WebView(this);
        game.setBackgroundColor(0xff030818);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebViewClient(new LocalAssets());
        game.setOnLongClickListener(view -> true);
        setContentView(game);
        game.loadUrl(useSoftware ? START + "#software" : START);
    }

    private void gameBack() {
        if (game == null) {
            finish();
            return;
        }
        game.evaluateJavascript("!!(window.planetBack && window.planetBack())", consumed -> {
            if (!"true".equals(consumed)) finish();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        gameBack();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            controller.setSystemBarsBehavior(
                WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("window.planetPause && window.planetPause()", null);
            game.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (game != null) game.onResume();
    }

    @Override
    protected void onDestroy() {
        if (game != null) release(game);
        super.onDestroy();
    }

    private void release(WebView view) {
        if (view == game) game = null;
        if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
        view.destroy();
    }

    private final class LocalAssets extends WebViewClient {
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // A dead renderer cannot be reused. Retry once without WebGL, never in a crash loop.
            boolean current = view == game;
            release(view);
            if (current && !isFinishing() && !isDestroyed()) {
                if (!compatibility) {
                    getWindow().getDecorView().post(() -> startGame(true));
                } else {
                    new AlertDialog.Builder(MainActivity.this)
                        .setTitle("无法启动游戏画面")
                        .setMessage("系统 WebView 已停止运行。请更新 Android System WebView，或重启设备后重试。")
                        .setPositiveButton("重试", (dialog, which) -> startGame(true))
                        .setNegativeButton("退出", (dialog, which) -> finish())
                        .setOnCancelListener(dialog -> finish())
                        .show();
                }
            }
            return true;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !START.equals(request.getUrl().buildUpon().fragment(null).build().toString());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (HOST.equals(uri.getAuthority()) && "https".equals(uri.getScheme())
                    && path != null && path.matches("/[A-Za-z0-9_./-]+") && !path.contains("..")) {
                try {
                    return new WebResourceResponse(mime(path), null, getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    // All missing assets and foreign origins return a local 404.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        private String mime(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".js")) return "application/javascript";
            if (path.endsWith(".woff")) return "font/woff";
            if (path.endsWith(".ttf")) return "font/ttf";
            if (path.endsWith(".jpg")) return "image/jpeg";
            if (path.endsWith(".png")) return "image/png";
            if (path.endsWith(".svg")) return "image/svg+xml";
            return "application/octet-stream";
        }
    }
}
