package io.github.deepshawn.planetkiller;

import java.util.ArrayList;

/**
 * CPU terrain for the Canvas renderer. Each cut is an ellipsoid in the reference frame of the first
 * hit. Rays start on the planet and advance to the interior wall of each cut. A ray that crosses
 * the far side has no planet pixel at all.
 */
final class Excavation {
    private static final double TURN = 2 * Math.PI / 512;
    private static final float[] DEPTH = {0, .12f, .31f, .68f, 1.35f, 2.53f};
    private static final int LIMIT = 96;
    private final ArrayList<Cut> cuts = new ArrayList<>();
    private final int side;
    // Tiled low-frequency breakup and finer grit. Evaluated at startup, not per pixel.
    private static final float[] ROCK = new float[128 * 128];

    static {
        for (int i = 0; i < ROCK.length; ++i) {
            double x = (i & 127) * Math.PI / 64, y = (i >> 7) * Math.PI / 64;
            ROCK[i] =
                    (float)
                            (.39 * Math.sin(7 * x - 4 * y)
                                    + .25 * Math.cos(3 * x + 11 * y)
                                    + .2 * Math.sin(22 * x + 9 * y)
                                    + .16 * Math.cos(13 * x - 17 * y));
        }
    }

    private final float[] front, depth, axis;

    private static final class Cut {
        final float x, y, z;
        final int rotation, seed;
        int hits;
        float radius;

        Cut(float x, float y, float z, int rotation) {
            this.x = x;
            this.y = y;
            this.z = z;
            this.rotation = rotation;
            seed = (int) (x * 10597 + y * 421 + rotation * 37);
        }
    }

    Excavation(int side) {
        this.side = side;
        axis = new float[side];
        front = new float[side * side];
        depth = new float[front.length];
        for (int i = 0; i < side; i++) axis[i] = (2f * i + 1) / side - 1;
        for (int i = 0; i < front.length; i++) {
            float x = axis[i % side], y = axis[i / side];
            front[i] = (float) Math.sqrt(Math.max(0, 1 - x * x - y * y));
        }
    }

    void clear() {
        cuts.clear();
    }

    /** Input is normalized in the bitmap's un-tilted view, with y positive down. */
    boolean strike(float x, float y, int rotation, boolean critical) {
        float rr = x * x + y * y;
        if (rr > .99f) {
            float factor = (float) Math.sqrt(.99 / rr);
            x *= factor;
            y *= factor;
        }
        float z = (float) Math.sqrt(Math.max(0, 1 - x * x - y * y));
        Cut target = null;
        float nearest = Float.MAX_VALUE;
        for (Cut cut : cuts) {
            double turn = (rotation - cut.rotation) * TURN;
            float s = (float) Math.sin(turn), c = (float) Math.cos(turn);
            float dx = x * c + z * s - cut.x, dy = y - cut.y;
            float localZ = z * c - x * s;
            float dz = (cut.hits >= 5 ? Math.abs(localZ) : localZ) - cut.z;
            float distance = dx * dx + dy * dy + dz * dz;
            if (distance < nearest && distance < cut.radius * cut.radius * .65f) {
                nearest = distance;
                target = cut;
            }
        }
        if (target == null) {
            if (cuts.size() == LIMIT) cuts.remove(0);
            target = new Cut(x, y, z, rotation);
            cuts.add(target);
        }
        target.hits++;
        target.radius =
                Math.min(
                        .43f,
                        (target.hits == 1
                                        ? .16f
                                        : target.radius + (target.hits <= 5 ? .028f : .013f))
                                + (critical ? .016f : 0));
        return target.hits == 5;
    }

    private int bound(float value) {
        return Math.max(0, Math.min(side, (int) ((1 + value) * side * .5f)));
    }

    void carve(int[] pixels, int rotation) {
        if (cuts.isEmpty()) return;
        System.arraycopy(front, 0, depth, 0, depth.length);
        for (Cut cut : cuts) {
            double turn = (rotation - cut.rotation) * TURN;
            float s = (float) Math.sin(turn), c = (float) Math.cos(turn);
            float r = cut.radius;
            float length = DEPTH[Math.min(5, cut.hits)] * Math.max(.25f, cut.z);
            float q = r * r / (length * length);
            float a = s * s + c * c * q;
            // Only visit pixels covered by the projected bounding box of this bore.
            float center = c * cut.x - s * cut.z;
            float extent = Math.abs(c) * r * 1.36f + Math.abs(s) * length * 1.36f;
            int left = bound(center - extent), right = bound(center + extent);
            int bottom = bound(cut.y + r * 1.36f);
            for (int row = bound(cut.y - r * 1.36f); row < bottom; row++) {
                float dy = axis[row] - cut.y;
                for (int col = left; col < right; col++) {
                    int i = row * side + col;
                    if (front[i] == 0 || pixels[i] == 0) continue;
                    float z = depth[i];
                    float dx = c * axis[col] + s * z - cut.x;
                    float dz = c * z - s * axis[col] - cut.z;
                    float d = dx * dx + dy * dy + q * dz * dz;
                    if (d > 1.68f * r * r) continue;
                    // Object-space grit roughens both edges, even when the camera turns.
                    int u = (int) (dx * 112 + dz * 19 + 512);
                    int v = (int) (dy * 112 + dz * 27 + 512);
                    int grain = cut.seed + u + 128 * v;
                    float rock = ROCK[grain & 16383];
                    grain = (grain ^ (grain >>> 16)) * 0x45d9f3b;
                    float noise = ((grain ^ (grain >>> 13)) & 255) / 255f;
                    float delta = d - r * r * (.955f + .09f * noise + .27f * rock);
                    if (delta > 0) {
                        if (z != front[i]) continue;
                        float fade = Math.max(0, 1 - delta / (.60f * r * r));
                        int old = pixels[i];
                        float charred = 1 - .93f * fade;
                        float hot = fade * fade * fade * (.55f + noise);
                        pixels[i] =
                                color(
                                        ((old >> 16) & 255) * charred + hot * 315,
                                        ((old >> 8) & 255) * charred + hot * 91,
                                        (old & 255) * charred + hot * 15);
                        continue;
                    }
                    // a*t*t + 2*b*t + delta = 0. The smaller root is the back wall.
                    float b = s * dx + c * q * dz;
                    float t = (-b - (float) Math.sqrt(b * b - a * delta)) / a;
                    float back = z + t;
                    depth[i] = back;
                    if (back <= -front[i]) {
                        pixels[i] = 0;
                        continue;
                    }
                    dx += s * t;
                    dz += c * t;
                    float nx = c * dx - s * q * dz, nz = s * dx + c * q * dz;
                    float light =
                            Math.max(
                                    0,
                                    (.72f * nx + .6f * dy - .32f * nz)
                                            / (float) Math.sqrt(nx * nx + dy * dy + nz * nz));
                    // Strata follow the spherical shell, not the viewing direction.
                    // The lip at the far exit brightens as the remaining wall narrows.
                    float shell = (front[i] + back) * (front[i] - back);
                    float ash =
                            (22 + 114 * light)
                                    * (.72f + noise * .65f + .26f * rock)
                                    / (1 + shell * 1.9f);
                    float lip = Math.max(0, 1 - shell * 8);
                    float strata =
                            Math.abs((int) (shell * 30 + rock * 1.65f + noise * .78f) % 12 - 7);
                    float lava =
                            (lip * lip * 310
                                            + (strata < 1 ? 125 : strata < 2 ? 53 : 18)
                                                    * (.3f + shell))
                                    * (.3f + noise * .5f + Math.abs(rock));
                    pixels[i] =
                            color(ash + lava, ash * .91f + lava * .36f, ash * 1.09f + lava * .048f);
                }
            }
        }
    }

    private static int color(float r, float g, float b) {
        return 0xff000000
                | Math.min(255, (int) r) << 16
                | Math.min(255, (int) g) << 8
                | Math.min(255, (int) b);
    }
}
