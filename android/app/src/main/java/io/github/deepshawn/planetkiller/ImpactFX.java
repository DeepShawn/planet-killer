package io.github.deepshawn.planetkiller;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.Typeface;

/** Short-lived effects are independent from the rotating, persistent terrain. */
final class ImpactFX {
    private static final int COUNT = 16;
    private static final int EMBERS = 30;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RadialGradient flash =
            new RadialGradient(
                    0,
                    0,
                    1,
                    new int[] {0xfffffdeb, 0xffffac33, 0x00ff5812},
                    new float[] {0, .18f, 1},
                    Shader.TileMode.CLAMP);
    private final Burst[] bursts = new Burst[COUNT];
    private int next;

    private static final class Burst {
        final float[] vx = new float[EMBERS], vy = new float[EMBERS];
        float x, y;
        long start;
        boolean left, pierced;
        int count;
        String label;
    }

    ImpactFX() {
        for (int i = 0; i < COUNT; ++i) bursts[i] = new Burst();
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setStrokeCap(Paint.Cap.ROUND);
    }

    void clear() {
        for (Burst b : bursts) b.count = 0;
    }

    void emit(
            float x,
            float y,
            long now,
            boolean critical,
            boolean pierced,
            boolean left,
            long amount) {
        Burst b = bursts[next];
        next = (next + 1) % COUNT;
        b.start = now;
        b.x = x;
        b.y = y;
        b.count = pierced ? EMBERS : critical ? 22 : 14;
        b.left = left;
        b.pierced = pierced;
        b.label = (pierced ? "贯穿  " : critical ? "×2  " : "") + amount;
        for (int i = 0; i < b.count; ++i) {
            double angle = Math.random() * 2 * Math.PI;
            float speed = (float) (.45 + 1.4 * Math.random());
            b.vx[i] = speed * ((float) Math.cos(angle) + .45f * x);
            b.vy[i] = speed * ((float) Math.sin(angle) + .45f * y);
        }
    }

    void draw(Canvas c, long now, float cx, float cy, float radius, float width, float height) {
        for (Burst b : bursts) {
            if (b.count == 0) continue;
            float t = (now - b.start) * .001f;
            if (t > .52f) {
                b.count = 0;
                continue;
            }
            float x = cx + b.x * radius, y = cy + b.y * radius;
            if (t < .14f) {
                paint.setColor(0xff7fffff);
                paint.setAlpha((int) (210 * (1 - t / .14f)));
                paint.setStrokeWidth(2.6f);
                c.drawLine(b.left ? 63 : width - 63, height - 50, x, y, paint);
                c.save();
                c.translate(x, y);
                float scale = radius * (b.pierced ? .42f : .30f);
                c.scale(scale, scale);
                paint.setShader(flash);
                c.drawCircle(0, 0, 1, paint);
                paint.setShader(null);
                c.restore();
            }
            if (t < .27f) {
                paint.setColor(0xffffba54);
                paint.setAlpha((int) (180 * (1 - t / .27f)));
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(1.4f);
                c.drawCircle(x, y, radius * (.1f + t * 1.22f), paint);
                paint.setStyle(Paint.Style.FILL);
            }
            float travel = radius * t;
            int alpha = (int) (255 * (1 - t / .52f));
            for (int i = 0; i < b.count; ++i) {
                float dx = travel * b.vx[i], dy = travel * b.vy[i];
                float px = x + dx, py = y + dy + travel * t * .63f;
                paint.setColor(i % 3 == 0 ? 0xffffec9b : 0xffff8227);
                paint.setAlpha(alpha);
                if (i % 4 == 0) {
                    c.drawCircle(px, py, 2.4f - t * 2, paint);
                    paint.setColor(0xff2b1713);
                    paint.setAlpha(alpha);
                    c.drawCircle(px - .3f, py + .5f, 1.9f - t * 2, paint);
                } else {
                    paint.setStrokeWidth(i % 2 + 1);
                    c.drawLine(px - dx * .11f, py - dy * .11f, px, py, paint);
                }
            }
            paint.setTextSize(b.pierced ? 23 : 18);
            float labelX = Math.max(48, Math.min(width - 48, x)), labelY = y - 24 - t * 119;
            paint.setColor(0xff24160f);
            paint.setAlpha(Math.min(255, alpha * 2));
            c.drawText(b.label, labelX, labelY + 1.6f, paint);
            paint.setColor(b.pierced ? 0xffff9255 : 0xffffdc71);
            paint.setAlpha(Math.min(255, alpha * 2));
            c.drawText(b.label, labelX, labelY, paint);
        }
    }
}
