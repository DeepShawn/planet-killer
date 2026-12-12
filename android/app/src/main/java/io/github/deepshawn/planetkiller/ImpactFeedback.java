package io.github.deepshawn.planetkiller;

import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.webkit.JavascriptInterface;

import java.io.IOException;

/** Respect system haptics without requiring permission to control the vibrator. */
final class ImpactFeedback {
    private final View view;
    private SoundPool pool;
    private int crack, rupture;
    private long lastPulse;

    ImpactFeedback(View view) {
        this.view = view;
    }

    // The WebView already has a Web Audio mixer. Only Canvas needs SoundPool.
    void loadSounds() {
        pool =
                new SoundPool.Builder()
                        .setMaxStreams(6)
                        .setAudioAttributes(
                                new AudioAttributes.Builder()
                                        .setUsage(AudioAttributes.USAGE_GAME)
                                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                        .build())
                        .build();
        try (AssetFileDescriptor soft = view.getResources().getAssets().openFd("strike.wav");
                AssetFileDescriptor hard = view.getResources().getAssets().openFd("rupture.wav")) {
            crack = pool.load(soft, 1);
            rupture = pool.load(hard, 1);
        } catch (IOException e) {
            Log.w("Planet", "Cannot load impact sounds", e);
        }
    }

    @JavascriptInterface
    public void pulse(boolean heavy) {
        view.post(
                () -> {
                    if (!view.hasWindowFocus()) return;
                    long now = android.os.SystemClock.uptimeMillis();
                    if (!heavy && now - lastPulse < 95) return;
                    lastPulse = now;
                    view.performHapticFeedback(
                            heavy
                                    ? HapticFeedbackConstants.VIRTUAL_KEY
                                    : HapticFeedbackConstants.CLOCK_TICK);
                });
    }

    void play(boolean pierced, boolean critical) {
        if (pool == null) return;
        float level = pierced ? .9f : critical ? .75f : .56f;
        pool.play(pierced ? rupture : crack, level, level, pierced ? 2 : 1, 0, pierced ? .85f : 1);
    }

    void pause() {
        if (pool != null) pool.autoPause();
    }

    void close() {
        if (pool != null) pool.release();
        pool = null;
    }
}
