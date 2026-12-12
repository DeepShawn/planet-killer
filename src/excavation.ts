// Unit-radius planet. Positive signed distances are empty space, in planet coordinates.
// One byte per lattice point keeps excavation cost independent of previous hit count.
export type Vec = { x: number; y: number; z: number }
export const SIDE = 128
const HALF = (SIDE - 1) / 2
const ROW = SIDE * SIDE
const SCALE = 400
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const at = (p: Vec, dir: Vec, t: number) => ({ x: p.x + dir.x * t, y: p.y + dir.y * t, z: p.z + dir.z * t })

// Tileable fracture perturbation, in object space so adjoining cuts share edges.
const rock = new Float32Array(32 ** 3)
for (let i = 0; i < rock.length; i++) {
  const x = ((i & 31) * Math.PI) / 16,
    y = (((i >> 5) & 31) * Math.PI) / 16,
    z = ((i >> 10) * Math.PI) / 16
  rock[i] =
    0.009 * Math.sin(3 * x + 2 * y - 4 * z) +
    0.008 * Math.sin(5 * y - 3 * x + 2 * z) +
    0.006 * Math.cos(7 * z + 3 * y + x) +
    0.005 * Math.cos(8 * x - 7 * y + 6 * z)
}

export class Excavation {
  readonly data = new Uint8Array(SIDE ** 3)
  private fracture = 0
  clear() {
    this.fracture = 0
    this.data.fill(0)
  }

  // Match linear sampling of a WebGL R8 3D texture including the end texels.
  cut(x: number, y: number, z: number) {
    const a = clamp((1 + x) * HALF, 0, SIDE - 1),
      b = clamp((1 + y) * HALF, 0, SIDE - 1),
      c = clamp((1 + z) * HALF, 0, SIDE - 1)
    const u = Math.min(a | 0, SIDE - 2),
      v = Math.min(b | 0, SIDE - 2),
      w = Math.min(c | 0, SIDE - 2)
    const i = u + SIDE * v + ROW * w,
      j = i + ROW
    const fx = a - u,
      fy = b - v,
      fz = c - w,
      d = this.data
    const front =
      (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + SIDE] * (1 - fx) + d[i + SIDE + 1] * fx) * fy
    const back =
      (d[j] * (1 - fx) + d[j + 1] * fx) * (1 - fy) + (d[j + SIDE] * (1 - fx) + d[j + SIDE + 1] * fx) * fy
    return (front * (1 - fz) + back * fz - 128) / SCALE
  }
  sample(x: number, y: number, z: number) {
    return Math.max(Math.sqrt(x * x + y * y + z * z) - 1, this.cut(x, y, z))
  }

  // Sphere-trace to the first surviving layer. This also works across intersecting tunnels.
  contact(p: Vec, dir: Vec, length: number) {
    let t = 0
    for (let i = 0; i < 192 && t < length; i++) {
      const d = this.cut(p.x + t * dir.x, p.y + t * dir.y, p.z + t * dir.z)
      if (d <= 0.002) break
      t += Math.max(0.006, d * 0.65)
    }
    return Math.min(t, length)
  }

  // Union of rough capsules. Only touch the narrow band needed for the lip and wall gradients.
  private carve(a: Vec, b: Vec, r: number) {
    const margin = r + 0.093
    const low = (u: number, v: number) => Math.max(0, Math.floor((1 + Math.min(u, v) - margin) * HALF))
    const high = (u: number, v: number) => Math.min(SIDE - 1, Math.ceil((1 + Math.max(u, v) + margin) * HALF))
    const z0 = low(a.z, b.z),
      z1 = high(a.z, b.z)
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z
    const inv = 1 / Math.max(1e-8, dx * dx + dy * dy + dz * dz)
    // Clip the segment against each slice and scanline. A long diagonal tunnel
    // is visited once, without evaluating its entire bounding box or overlapping caps.
    const invZ = dz === 0 ? 0 : 1 / dz,
      invY = dy === 0 ? 0 : 1 / dy
    const rz = margin * Math.abs(invZ),
      ry = margin * Math.abs(invY)
    for (let k = z0; k <= z1; k++) {
      const z = (k - HALF) / HALF - a.z
      const lo = dz === 0 ? 0 : clamp(z * invZ - rz, 0, 1),
        hi = dz === 0 ? 1 : clamp(z * invZ + rz, 0, 1)
      const y0 = low(a.y + lo * dy, a.y + hi * dy),
        y1 = high(a.y + lo * dy, a.y + hi * dy)
      for (let j = y0; j <= y1; j++) {
        const y = (j - HALF) / HALF - a.y
        const left = dy === 0 ? lo : clamp(y * invY - ry, lo, hi),
          right = dy === 0 ? hi : clamp(y * invY + ry, lo, hi)
        const x0 = low(a.x + left * dx, a.x + right * dx),
          x1 = high(a.x + left * dx, a.x + right * dx)
        const noiseRow = ((k & 31) << 10) + ((j & 31) << 5)
        const base = k * ROW + j * SIDE
        for (let i = x0; i <= x1; i++) {
          const x = i / HALF - 1 - a.x
          const t = clamp((x * dx + y * dy + z * dz) * inv, 0, 1)
          const d2 = (x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2
          if (d2 > margin * margin) continue
          const dist = r - Math.sqrt(d2) + rock[noiseRow + (i & 31)]
          const value = Math.round(128 + dist * SCALE)
          if (value > this.data[base + i]) this.data[base + i] = Math.min(255, value)
        }
      }
    }
  }

  strike(point: Vec, inward: Vec, critical: boolean, tier: number) {
    const length = Math.max(0.001, -2 * (point.x * inward.x + point.y * inward.y + point.z * inward.z))
    const old = this.contact(point, inward, length)
    const power = 1 + Math.min(tier, 6) * 0.045 + (critical ? 0.17 : 0)
    const progress = old / length
    const mouth = clamp(this.cut(point.x, point.y, point.z), 0, 0.32)
    const radius = Math.min(0.414, 0.173 * power + 0.103 * Math.sqrt(progress) + 0.33 * mouth)
    const center = at(point, point, 0.058)
    this.carve(center, center, radius)
    if (old > 0.035) {
      const mid = at(point, inward, length * 0.5)
      const open = old >= length
      const width = open ? Math.max(0, this.cut(mid.x, mid.y, mid.z)) : 0
      const bore = Math.min(0.318, Math.max(0.098 * power + 0.051 * progress, width + 0.033))
      const travel = old + (0.296 + 0.49 * old) * power
      // A channel emerges on the far side when its end crosses the remaining crust.
      const end = travel >= length ? length + 0.055 : travel - bore
      if (width < 0.3) this.carve(point, at(point, inward, end), bore)
      // Once there's a clear channel, widening also tears irregular chunks off
      // its rim. The removal persists when the player rotates to another site.
      if (open) {
        const a = ++this.fracture * 2.399963
        const q =
          Math.abs(point.y) < 0.9 ? { x: point.z, y: 0, z: -point.x } : { x: 0, y: point.z, z: -point.y }
        const cross = {
          x: point.y * q.z - point.z * q.y,
          y: point.z * q.x - point.x * q.z,
          z: point.x * q.y - point.y * q.x,
        }
        const span = (radius + 0.035) / Math.hypot(q.x, q.y, q.z)
        const rim = at(at(point, q, span * Math.cos(a)), cross, span * Math.sin(a))
        const chip = at(rim, point, -0.081)
        this.carve(chip, chip, (0.062 + 0.065 * width) * power)
      }
      if (end > length) {
        const exit = at(point, inward, length)
        const rear = at(exit, exit, 0.045)
        this.carve(rear, rear, Math.min(0.375, bore * 1.44))
      }
    }
    const depth = this.contact(point, inward, length) / length
    return { depth, pierced: depth === 1 && old < length, radius }
  }
}
