package io.github.deepshawn.planetkiller;

import android.content.res.AssetManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Log;

import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

/** Run the same TypeScript session in a Java interpreter if WebView is unavailable. */
final class LocalEngine {
    private final HandlerThread thread = new HandlerThread("PlanetSession");
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Handler worker;
    private final LocalSave saves;
    private Function handle;
    private Scriptable scope;

    LocalEngine(AssetManager assets, LocalSave saves) {
        this.saves = saves;
        thread.start();
        worker = new Handler(thread.getLooper());
        worker.post(
                () -> {
                    try (Context context = enter();
                            InputStreamReader reader =
                                    new InputStreamReader(
                                            assets.open("engine.js"), StandardCharsets.UTF_8)) {
                        scope = context.initSafeStandardObjects();
                        context.evaluateReader(scope, reader, "engine.js", 1, null);
                        Scriptable api =
                                (Scriptable) ScriptableObject.getProperty(scope, "NativeEngine");
                        handle = (Function) ScriptableObject.getProperty(api, "handle");
                    } catch (Exception e) {
                        Log.e("Planet", "Cannot load game engine", e);
                    }
                });
    }

    private Context enter() {
        Context context = Context.enter();
        context.setLanguageVersion(Context.VERSION_ES6);
        context.setOptimizationLevel(-1);
        return context;
    }

    void send(String op, double value, double x, double y, String extra, Consumer<String> reply) {
        worker.post(
                () -> {
                    try (Context context = enter()) {
                        Object[] args = {op, value, x, y, op.equals("load") ? saves.read() : extra};
                        String output = Context.toString(handle.call(context, scope, scope, args));
                        main.post(() -> reply.accept(output));
                    } catch (Exception e) {
                        Log.e("Planet", "Game update failed", e);
                        main.post(() -> reply.accept(""));
                    }
                });
    }

    void close() {
        thread.quitSafely();
        main.removeCallbacksAndMessages(null);
    }
}
