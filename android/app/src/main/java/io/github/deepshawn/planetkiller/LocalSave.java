package io.github.deepshawn.planetkiller;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;

/** Only the bundled, single-origin game can access this profile. */
public final class LocalSave {
    private final SharedPreferences prefs;

    LocalSave(Context context) {
        prefs = context.getSharedPreferences("game", Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String read() {
        return prefs.getString("profile", "");
    }

    @JavascriptInterface
    public void write(String json) {
        if (json != null && json.length() <= 65536) {
            prefs.edit().putString("profile", json).apply();
        }
    }
}
