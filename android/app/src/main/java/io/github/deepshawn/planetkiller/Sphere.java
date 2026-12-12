package io.github.deepshawn.planetkiller;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;

import java.io.IOException;
import java.io.InputStream;

/** Orthographic sphere mapping. Cache the visible normals, UVs and lighting. */
final class Sphere {
    private static final int SIDE = 224;
    private static final int MAP = 512;
    private static final float TILT = -16;
    private static final float S = (float) Math.sin(Math.toRadians(TILT));
    private static final float C = (float) Math.cos(Math.toRadians(TILT));
    private final Excavation cuts = new Excavation(SIDE);
    private final Bitmap frame = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
    private final int[] pixels = new int[SIDE * SIDE];
    private final int[] texel = new int[pixels.length];
    private final float[] brightness = new float[pixels.length], rim = new float[pixels.length];
    private final int[] surface, faults, clouds;
    final Bitmap sky;
    private int lastRotation = -1, lastDamage = -1, lastColor = -1;
    private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    Sphere(AssetManager assets) throws IOException {
        sky = load(assets, "nebula.jpg", 2);
        surface = map(assets, "terran.jpg", 4);
        faults = map(assets, "faults.jpg", 4);
        clouds = map(assets, "clouds.png", 8);
        for (int i = 0; i < pixels.length; i++) {
            double x = (i % SIDE + .5) * 2 / SIDE - 1;
            double y = 1 - (i / SIDE + .5) * 2 / SIDE;
            double distance = x * x + y * y;
            if (distance >= 1) {
                texel[i] = -1;
                continue;
            }
            double z = Math.sqrt(1 - distance);
            int u = (int) ((.66 + Math.atan2(x, z) / (2 * Math.PI)) * MAP);
            int v = (int) (Math.acos(y) * (MAP / 2) / Math.PI);
            texel[i] = v * MAP + u;
            brightness[i] = (float) Math.max(.12, .23 - x * .7 + y * .72 + z * .32);
            rim[i] = (float) (Math.pow(1 - z, 3) * (.6 + brightness[i]));
        }
    }

    private static Bitmap load(AssetManager assets, String name, int sample) throws IOException {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = sample;
        try (InputStream file = assets.open("art/" + name)) {
            return BitmapFactory.decodeStream(file, null, options);
        }
    }

    private static int[] map(AssetManager assets, String name, int sample) throws IOException {
        Bitmap b = load(assets, name, sample);
        int[] data = new int[MAP * MAP / 2];
        b.getPixels(data, 0, MAP, 0, 0, MAP, MAP / 2);
        b.recycle();
        return data;
    }

    private static int clip(float v) {
        return Math.min(255, (int) v);
    }

    void reset() {
        cuts.clear();
        lastDamage = -2;
    }

    boolean impact(float x, float y, boolean critical) {
        // Undo the canvas rotation before casting a ray through the visible hemisphere.
        lastDamage = -2;
        return cuts.strike(C * x + S * y, C * y - S * x, lastRotation, critical);
    }

    private void shade(int rotation, int damage, int base, int air, boolean earth) {
        if (rotation == lastRotation && damage == lastDamage && base == lastColor) return;
        lastRotation = rotation;
        lastDamage = damage;
        lastColor = base;
        for (int i = 0; i < pixels.length; i++) {
            int source = texel[i];
            if (source < 0) continue;
            int uv = (source & -MAP) + ((source + rotation) & (MAP - 1));
            int c = earth ? surface[uv] : base;
            float cloud = earth ? Color.alpha(clouds[uv]) * .84f : Color.red(faults[uv]) * .36f;
            float light = brightness[i] * (1 - Math.max(damage, 0) * .024f);
            float heat = damage < 0 ? .7f : .025f + .0095f * damage * damage;
            float hot = Color.blue(faults[uv]) * heat * (1.5f - brightness[i]);
            float edge = rim[i];
            int r = clip((Color.red(c) + cloud) * light + Color.red(air) * edge + hot * 2.1f);
            int g =
                    clip(
                            (Color.green(c) + cloud + 20) * light
                                    + Color.green(air) * edge
                                    + hot * .7f);
            int b =
                    clip(
                            (Color.blue(c) + cloud + (earth ? 108 : 12)) * light
                                    + Color.blue(air) * edge
                                    + hot * .12f);
            pixels[i] = Color.rgb(r, g, b);
        }
        cuts.carve(pixels, rotation);
        frame.setPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE);
    }

    void draw(
            Canvas canvas,
            float x,
            float y,
            float radius,
            float rotation,
            int damage,
            int base,
            int air,
            boolean earth,
            boolean ring) {
        shade((int) rotation, damage, base, air, earth);
        brush.setShader(
                new RadialGradient(
                        x,
                        y,
                        radius * 1.36f,
                        new int[] {
                            Color.TRANSPARENT,
                            air,
                            (base & 0xffffff) | 0x66000000,
                            Color.TRANSPARENT
                        },
                        new float[] {.728f, .735f, .80f, 1},
                        Shader.TileMode.CLAMP));
        canvas.drawCircle(x, y, radius * 1.36f, brush);
        brush.setShader(null);
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate(TILT);
        canvas.drawBitmap(frame, null, new RectF(-radius, -radius, radius, radius), brush);
        if (ring) {
            brush.setStyle(Paint.Style.STROKE);
            brush.setStrokeWidth(radius * .09f);
            brush.setColor((air & 0xffffff) | 0x88000000);
            canvas.drawArc(
                    -radius * 1.36f,
                    -radius * .32f,
                    radius * 1.36f,
                    radius * .32f,
                    -40,
                    260,
                    false,
                    brush);
            brush.setStyle(Paint.Style.FILL);
            brush.setAlpha(255);
        }
        canvas.restore();
    }
}
