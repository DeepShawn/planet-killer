package io.github.deepshawn.planetkiller;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.Log;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Platform Canvas frontend. The worker owns the rules, timers and rewards. */
final class OrbitView extends View {
    private static final int CYAN = 0xff52edff, GOLD = 0xffffce59, WHITE = 0xffeffaff;
    private static final int PANEL = 0xee102443, INK = 0xff042040;
    private final Activity host;
    private final LocalSave saves;
    private final LocalEngine engine;
    private final ScaleGestureDetector pinch;
    private final Map<String, RectF> targets = new LinkedHashMap<>();
    private final RectF skyArea = new RectF();
    private final Paint style = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final ExecutorService textures = Executors.newSingleThreadExecutor();
    private Sphere globe;
    private JSONObject state = new JSONObject();
    private float unit, w, h, cx, cy, radius, zoom = 1, rotation, lastX, aimX, aimY;
    private final ImpactFeedback feedback;
    private final ImpactFX impacts = new ImpactFX();
    private long lastFrame, holdRotationUntil;
    private Integer boreRotation;
    private int rotating = -1;
    private long time;
    private boolean wide, waiting, closed, inactive, error;
    private int touch = -1;

    public OrbitView(Context context) {
        super(context);
        host = (Activity) context;
        saves = new LocalSave(context);
        feedback = new ImpactFeedback(this);
        feedback.loadSounds();
        engine = new LocalEngine(host.getAssets(), saves);
        setBackgroundColor(0xff030818);
        pinch =
                new ScaleGestureDetector(
                        host,
                        new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                            @Override
                            public boolean onScale(ScaleGestureDetector detector) {
                                zoom =
                                        Math.max(
                                                .72f,
                                                Math.min(1.28f, zoom * detector.getScaleFactor()));
                                return true;
                            }
                        });
        textures.execute(
                () -> {
                    try {
                        Sphere ready = new Sphere(host.getAssets());
                        post(
                                () -> {
                                    globe = ready;
                                    invalidate();
                                });
                    } catch (IOException e) {
                        Log.e("Planet", "Loading world maps", e);
                        post(
                                () -> {
                                    error = true;
                                    invalidate();
                                });
                    }
                });
        send("load", 0);
    }

    private boolean playing() {
        return state.optBoolean("running");
    }

    private boolean active() {
        return playing() && !state.optBoolean("paused") && state.optString("result").isEmpty();
    }

    private void send(String op, double arg) {
        if (closed) return;
        engine.send(
                op,
                arg,
                aimX,
                aimY,
                "",
                output -> {
                    if (closed) return;
                    if ("tick".equals(op)) waiting = false;
                    try {
                        state = new JSONObject(output);
                        if ("start".equals(op) || "resume".equals(op))
                            time = SystemClock.uptimeMillis();
                        if (state.has("saved")) saves.write(state.getString("saved"));
                        if (!state.optString("message").isEmpty()) {
                            Toast.makeText(host, state.optString("message"), Toast.LENGTH_SHORT)
                                    .show();
                        }
                        if ("home".equals(op) || "start".equals(op) || "planet".equals(op)) {
                            rotating = touch = -1;
                            resetWorld();
                        }
                        JSONArray events = state.getJSONArray("events");
                        for (int i = 0; i < events.length(); i++) {
                            JSONObject event = events.getJSONObject(i);
                            if ("spawn".equals(event.optString("type"))) resetWorld();
                            if ("hit".equals(event.optString("type"))) {
                                JSONObject p = event.getJSONObject("point");
                                float x = (float) p.optDouble("x"), y = (float) p.optDouble("y");
                                boolean crit = event.optBoolean("critical");
                                boolean pierce = false;
                                long now = SystemClock.uptimeMillis();
                                if (!"defense".equals(state.optString("mode"))) {
                                    pierce = globe.impact(x, y, crit);
                                    if (pierce) boreRotation = (int) rotation;
                                    holdRotationUntil = now + 4000;
                                }
                                boolean left =
                                        event.optBoolean("rival")
                                                != "duo".equals(state.optString("mode"));
                                if (state.optBoolean("sound")) feedback.play(pierce, crit);
                                if (state.optBoolean("shake")
                                        && (!event.optBoolean("rival")
                                                || "duo".equals(state.optString("mode"))))
                                    feedback.pulse(pierce || crit);
                                impacts.emit(
                                        x, y, now, crit, pierce, left, event.optLong("amount"));
                            }
                        }
                    } catch (JSONException e) {
                        error = true;
                        Log.e("Planet", "Local game response", e);
                    }
                    invalidate();
                });
    }

    private void resetWorld() {
        if (globe != null) globe.reset();
        impacts.clear();
        holdRotationUntil = 0;
        boreRotation = null;
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldW, int oldH) {
        // A near-square tablet needs room for all four menu buttons alongside the globe.
        wide = width * 1.25f >= height;
        unit = wide ? Math.min(width / 480f, height / 360f) : width / 360f;
        w = width / unit;
        h = height / unit;
        float sw = Math.max(w, h * 16 / 9), sh = sw * 9 / 16;
        skyArea.set((w - sw) / 2, (h - sh) / 2, (w + sw) / 2, (h + sh) / 2);
    }

    private void text(Canvas c, String s, float x, float y, float size, int color) {
        style.setTextSize(size);
        style.setTextAlign(Paint.Align.CENTER);
        style.setColor(color);
        style.setStyle(Paint.Style.FILL);
        style.setTypeface(Typeface.DEFAULT_BOLD);
        c.drawText(s, x, y - (style.ascent() + style.descent()) / 2, style);
    }

    private void button(
            Canvas c,
            String key,
            String label,
            float x,
            float y,
            float width,
            float height,
            boolean primary) {
        RectF box = new RectF(x - width / 2, y - height / 2, x + width / 2, y + height / 2);
        targets.put(key, box);
        style.setColor(primary ? CYAN : PANEL);
        style.setStyle(Paint.Style.FILL);
        c.drawRoundRect(box, 6, 6, style);
        style.setColor(primary ? WHITE : 0x7794eaff);
        style.setStrokeWidth(.9f);
        style.setStyle(Paint.Style.STROKE);
        c.drawRoundRect(box, 6, 6, style);
        text(c, label, x, y, primary ? 18 : 14, primary ? INK : WHITE);
    }

    private void lobby(Canvas c) {
        float left = wide ? .254f * w : w / 2;
        float y = wide ? .27f * h : .13f * h;
        style.setTextSkewX(-.18f);
        text(c, "星球破坏者", left, y, wide ? Math.min(46, w * .077f) : 42, WHITE);
        text(c, "P L A N E T    K I L L E R", left, y + 36, 12, CYAN);
        style.setTextSkewX(0);
        float bw = Math.min(228, wide ? w * .37f : 228);
        button(c, "start", "▶    开始游戏", left, wide ? h * .555f : h * .72f, bw, 46, true);
        button(
                c,
                "modes",
                state.optString("title") + "    ⇄",
                left,
                wide ? h * .715f : h * .72f + 51,
                bw,
                38,
                false);
        float nameY = wide ? h * .865f : h * .614f;
        button(c, "prev", "‹", cx - 91, nameY, 35, 34, false);
        button(c, "next", "›", cx + 91, nameY, 35, 34, false);
        text(c, state.optString("planet"), cx, nameY, 18, WHITE);
        String[] labels = {"武器库", "技能", "成就", "战绩"};
        String[] keys = {"arsenal", "skills", "medals", "stats"};
        float gap = wide ? Math.min(76, w * .112f) : 79;
        for (int i = 0; i < 4; i++)
            button(c, keys[i], labels[i], left + gap * (i - 1.5f), h - 31, gap - 5, 36, false);
        button(
                c,
                "sound",
                state.optBoolean("sound") ? "音效开" : "音效关",
                w / 2 - 36,
                24,
                60,
                32,
                false);
        button(
                c,
                "shake",
                state.optBoolean("shake") ? "震动开" : "震动关",
                w / 2 + 32,
                24,
                60,
                32,
                false);
        text(c, "LV. " + state.optInt("level"), 44, 23, 16, CYAN);
        text(c, "◆  " + state.optLong("coins"), w - 68, 23, 15, GOLD);
    }

    private void ring(Canvas c, float x, float y, float r, int color) {
        style.setColor(color);
        style.setStyle(Paint.Style.STROKE);
        style.setStrokeWidth(2);
        c.drawCircle(x, y, r, style);
        style.setStyle(Paint.Style.FILL);
        c.drawCircle(x, y, r * .24f, style);
    }

    private void arena(Canvas c, long now) {
        String mode = state.optString("mode");
        boolean defense = "defense".equals(mode), duo = "duo".equals(mode);
        float bar = Math.min(230, w - 126);
        String stage =
                "campaign".equals(mode)
                        ? "第 " + state.optInt("stage") + " 关"
                        : state.optInt("remaining") + " s";
        text(c, state.optString("planet") + "   ·   " + stage, w * .5f, 22, 16, WHITE);
        style.setColor(PANEL);
        c.drawRect(cx - bar * .5f, 39, cx + bar * .5f, 46, style);
        style.setColor(CYAN);
        float ratio = (float) (state.optDouble("hp") / state.optDouble("maxHp"));
        c.drawRect(cx - bar * .5f, 39, cx + bar * (ratio - .5f), 46, style);
        String score =
                duo || "versus".equals(mode)
                        ? state.optLong("damage") + "   vs   " + state.optLong("rival")
                        : state.optLong("hp")
                                + " / "
                                + state.optLong("maxHp")
                                + "    ×"
                                + state.optInt("combo");
        text(c, score, cx, 59, 13, GOLD);
        if (!defense && !duo) button(c, "flip", "翻面", 33, 29, 46, 38, false);
        button(c, "pause", "Ⅱ", w - 33, 29, 42, 38, false);
        if (defense) {
            JSONArray drones = state.optJSONArray("drones");
            for (int i = 0; i < drones.length(); i++)
                drawPoint(c, drones.optJSONObject(i), 0xffff5277);
        } else if (!duo && state.optDouble("shatter") == 0)
            drawPoint(c, state.optJSONObject("weak"), GOLD);
        impacts.draw(c, now, cx, cy, radius, w, h);
        if (duo) {
            button(c, "p1", "P1", 63, h - 50, 90, 64, true);
            button(c, "p2", "P2", w - 63, h - 50, 90, 64, false);
        } else {
            button(c, "p1", defense ? "拦截" : "攻击", w - 64, h - 49, 90, 62, true);
            if (!defense) {
                button(c, "arsenal", "武器库", 48, h - 46, 76, 42, false);
                button(c, "skills", "技能", 125, h - 46, 62, 42, false);
            }
        }
        if (!wide)
            text(
                    c,
                    duo ? "连续点按各自的按键" : defense ? "点击红色目标拦截" : "长按同一处打穿星球 · 在球外横拖旋转",
                    cx,
                    h - 121,
                    13,
                    WHITE);
        if (!active()) {
            c.drawColor(0xcc020918);
            targets.clear();
            boolean result = !state.optString("result").isEmpty();
            text(c, result ? state.optString("result") : "游戏暂停", cx, cy - 74, 28, WHITE);
            text(
                    c,
                    "伤害 " + state.optLong("damage") + "    星币 +" + state.optLong("income"),
                    cx,
                    cy - 31,
                    16,
                    GOLD);
            button(
                    c,
                    result ? "start" : "resume",
                    result ? "再来一局" : "继续游戏",
                    cx,
                    cy + 21,
                    207,
                    46,
                    true);
            button(c, "home", "返回主菜单", cx, cy + 79, 207, 42, false);
        }
    }

    private void drawPoint(Canvas c, JSONObject point, int color) {
        if (point == null) return;
        ring(
                c,
                cx + radius * (float) point.optDouble("x"),
                cy + radius * (float) point.optDouble("y"),
                15,
                color);
    }

    @Override
    protected void onDraw(Canvas c) {
        super.onDraw(c);
        if (unit == 0 || closed) return;
        c.save();
        c.scale(unit, unit);
        targets.clear();
        if (globe == null || !state.has("title") || error) {
            text(c, "星球破坏者", w / 2, h / 2 - 26, 32, WHITE);
            text(c, error ? "载入失败，请重新打开游戏" : "正在载入星图…", w / 2, h / 2 + 24, 15, CYAN);
            c.restore();
            return;
        }
        long now = SystemClock.uptimeMillis();
        if (!inactive && (!playing() || active()) && now >= holdRotationUntil) {
            rotation += .0037f * Math.min(100, now - lastFrame);
        }
        lastFrame = now;
        float delta = Math.min(.25f, (now - time) / 1000f);
        if (!inactive && active() && !waiting) {
            waiting = true;
            send("tick", delta);
            time = now;
        }
        style.setAlpha(255);
        c.drawBitmap(globe.sky, null, skyArea, style);
        boolean defense = "defense".equals(state.optString("mode")) && playing();
        cx = wide && !playing() ? w * .715f : w / 2;
        cy = playing() ? h * .496f : wide ? h * .469f : h * .408f;
        radius =
                defense
                        ? 65
                        : (playing()
                                        ? Math.min(140, h * .25f)
                                        : wide ? Math.min(100, w * .18f) : Math.min(122, h * .151f))
                                * zoom;
        int air = Color.parseColor(state.optString("air"));
        int color = Color.parseColor(state.optString("color"));
        float burst = (float) state.optDouble("shatter", 0);
        if (burst > 0) {
            style.setColor(GOLD);
            for (int i = 0; i < 90; i++) {
                float r = (1.15f - burst) * (1 + i % 5) * radius * .61f;
                c.drawCircle(
                        cx + (float) Math.cos(i * 3.6) * r,
                        cy + (float) Math.sin(i * 3.6) * r,
                        2 + i % 4,
                        style);
            }
        } else {
            int damage =
                    !playing()
                            ? -1
                            : defense
                                    ? 0
                                    : (int)
                                            (19
                                                    * (1
                                                            - state.optDouble("hp")
                                                                    / state.optDouble("maxHp")));
            globe.draw(
                    c,
                    cx,
                    cy,
                    radius,
                    rotation,
                    damage,
                    color,
                    air,
                    state.optInt("index") == 0,
                    state.optBoolean("rings"));
        }
        if (playing()) arena(c, now);
        else lobby(c);
        c.restore();
        if (!inactive && (!playing() || active())) postInvalidateDelayed(48);
    }

    private void menu(String key) {
        if (active()) send("pause", 0);
        engine.send(
                "list",
                0,
                0,
                0,
                key,
                output -> {
                    if (closed || host.isFinishing()) return;
                    try {
                        JSONArray data = new JSONArray(output);
                        String[] items = new String[data.length()];
                        for (int i = 0; i < data.length(); i++) items[i] = data.getString(i);
                        String title =
                                key.equals("modes")
                                        ? "选择模式"
                                        : key.equals("stats")
                                                ? "战绩"
                                                : key.equals("medals")
                                                        ? "成就"
                                                        : (key.equals("arsenal") ? "武器库" : "技能")
                                                                + "　◆ "
                                                                + state.optLong("coins");
                        AlertDialog.Builder b = new AlertDialog.Builder(host).setTitle(title);
                        b.setItems(
                                items,
                                (dialog, index) -> {
                                    if (key.equals("modes")) send("select", index);
                                    if (key.equals("arsenal")) send("equip", index);
                                    if (key.equals("skills")) send("skill", index);
                                });
                        if (key.equals("medals"))
                            b.setPositiveButton("一键领取", (dialog, index) -> send("claim", 0));
                        b.setNegativeButton("关闭", null).show();
                    } catch (JSONException e) {
                        Log.e("Planet", "Menu data", e);
                    }
                });
    }

    @Override
    public boolean performClick() {
        super.performClick();
        return true;
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        if (unit == 0 || closed || globe == null) return true;
        if (!playing() || !"duo".equals(state.optString("mode"))) pinch.onTouchEvent(e);
        int i = e.getActionIndex(), id = e.getPointerId(i), action = e.getActionMasked();
        float x = e.getX(i) / unit, y = e.getY(i) / unit;
        boolean canTurn =
                !playing()
                        || (active()
                                && !"defense".equals(state.optString("mode"))
                                && !"duo".equals(state.optString("mode")));
        if (action == MotionEvent.ACTION_MOVE
                && e.getPointerCount() == 2
                && canTurn
                && touch == -1) {
            rotateTo((e.getX(0) + e.getX(1)) / (2 * unit));
            return true;
        }
        if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN) {
            lastX = x;
            for (Map.Entry<String, RectF> target : targets.entrySet()) {
                if (!target.getValue().contains(x, y)) continue;
                performClick();
                String key = target.getKey();
                switch (key) {
                    case "arsenal":
                    case "skills":
                    case "stats":
                    case "medals":
                    case "modes":
                        menu(key);
                        break;
                    case "prev":
                    case "next":
                        send("planet", key.equals("prev") ? -1 : 1);
                        break;
                    case "flip":
                        int anchor = boreRotation == null ? (int) rotation : boreRotation;
                        boolean front = Math.cos((rotation - anchor) * Math.PI / 256) >= 0;
                        rotation = front ? anchor + 256 : anchor;
                        holdRotationUntil = SystemClock.uptimeMillis() + 4000;
                        invalidate();
                        break;
                    case "p1":
                    case "p2":
                        touch = id;
                        send("down", key.equals("p1") ? 1 : 2);
                        break;
                    default:
                        send(key, 0);
                }
                return true;
            }
            if (e.getPointerCount() > 1) {
                if (touch != -1) send("up", 0);
                rotating = touch = -1;
                lastX = (e.getX(0) + e.getX(1)) / (2 * unit);
            } else if (canTurn && (!playing() || Math.hypot(x - cx, y - cy) > radius * 1.04f)) {
                rotating = id;
            } else if (active() && !"duo".equals(state.optString("mode"))) {
                touch = id;
                aimX = (x - cx) / radius;
                aimY = (y - cy) / radius;
                send("down", 0);
            }
        } else if (action == MotionEvent.ACTION_MOVE && e.getPointerCount() == 1) {
            if (rotating == id && canTurn) rotateTo(x);
            else if (touch == id) {
                aimX = (x - cx) / radius;
                aimY = (y - cy) / radius;
            }
        } else if (action == MotionEvent.ACTION_CANCEL
                || action == MotionEvent.ACTION_UP
                || action == MotionEvent.ACTION_POINTER_UP) {
            if (rotating == id || action == MotionEvent.ACTION_CANCEL) rotating = -1;
            if (touch == id || action == MotionEvent.ACTION_CANCEL) {
                touch = -1;
                send("up", 0);
            }
        }
        return true;
    }

    private void rotateTo(float x) {
        rotation -= (x - lastX) * 81.49f / Math.max(1, radius);
        lastX = x;
        holdRotationUntil = SystemClock.uptimeMillis() + 4000;
        invalidate();
    }

    void pause() {
        inactive = true;
        feedback.pause();
        if (active()) send("pause", 0);
    }

    void resume() {
        inactive = false;
        time = SystemClock.uptimeMillis();
        invalidate();
    }

    void close() {
        closed = true;
        feedback.close();
        textures.shutdownNow();
        engine.close();
    }

    boolean back() {
        if (!playing()) return false;
        send(active() ? "pause" : "home", 0);
        return true;
    }
}
