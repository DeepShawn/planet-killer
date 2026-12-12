package io.github.deepshawn.planetkiller;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageInfo;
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
    private OrbitView nativeView;
    private LocalSave saves;
    private static final String NATIVE_ACTION = "io.github.deepshawn.planetkiller.NATIVE";
    private String provider = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher()
                    .registerOnBackInvokedCallback(
                            OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::gameBack);
        }
        saves = new LocalSave(this);
        if (NATIVE_ACTION.equals(getIntent().getAction())) {
            startNative();
            return;
        }
        try {
            PackageInfo info = WebView.getCurrentWebViewPackage();
            if (info != null) provider = info.packageName + "@" + info.versionName;
            if (info == null
                    || Integer.parseInt(info.versionName.split("[.]")[0]) < 100
                    || provider.equals(
                            getPreferences(MODE_PRIVATE).getString("failedProvider", ""))) {
                startNative();
            } else {
                startGame();
            }
        } catch (RuntimeException failure) {
            if (game != null) release(game);
            startNative();
        }
    }

    private void startNative() {
        if (isFinishing() || isDestroyed() || nativeView != null) return;
        nativeView = new OrbitView(this);
        setContentView(nativeView);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void startGame() {
        game = new WebView(this);
        game.setBackgroundColor(0xff030818);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.addJavascriptInterface(saves, "PlanetSave");
        game.addJavascriptInterface(new ImpactFeedback(game), "PlanetTouch");
        game.setWebViewClient(new LocalAssets());
        game.setOnLongClickListener(view -> true);
        setContentView(game);
        game.loadUrl(START);
    }

    private void gameBack() {
        if (game == null) {
            if (nativeView == null || !nativeView.back()) finish();
            return;
        }
        game.evaluateJavascript(
                "!!(window.planetBack && window.planetBack())",
                consumed -> {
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
            getWindow()
                    .getDecorView()
                    .setSystemUiVisibility(
                            View.SYSTEM_UI_FLAG_FULLSCREEN
                                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("window.planetPause && window.planetPause()", null);
            game.onPause();
        }
        if (nativeView != null) nativeView.pause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (nativeView != null) nativeView.resume();
        if (game != null) game.onResume();
    }

    @Override
    protected void onDestroy() {
        if (game != null) release(game);
        if (nativeView != null) nativeView.close();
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
            // Do not restart a broken WebView. Try it again after the provider updates.
            boolean current = view == game;
            release(view);
            if (current && !isFinishing() && !isDestroyed()) {
                if (detail.didCrash()) {
                    getPreferences(MODE_PRIVATE)
                            .edit()
                            .putString("failedProvider", provider)
                            .apply();
                }
                getWindow().getDecorView().post(MainActivity.this::startNative);
            }
            return true;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !START.equals(request.getUrl().buildUpon().fragment(null).build().toString());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (HOST.equals(uri.getAuthority())
                    && "https".equals(uri.getScheme())
                    && path != null
                    && path.matches("/[A-Za-z0-9_./-]+")
                    && !path.contains("..")) {
                try {
                    return new WebResourceResponse(
                            mime(path), null, getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    // All missing assets and foreign origins return a local 404.
                }
            }
            return new WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    404,
                    "Not Found",
                    Collections.emptyMap(),
                    new ByteArrayInputStream(new byte[0]));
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
