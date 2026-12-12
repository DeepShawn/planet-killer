import { planets } from './content.ts'
import { Excavation, type Vec } from './excavation.ts'
import { Viewport } from './viewport.ts'

const W = 1024,
  H = 512
const ocean = [7, 37, 85],
  heat = [560, 177, 36]
const unit = (x: number) => Math.max(0, Math.min(x, 1))
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// Invert the globe's ZXY rotation once, for both picking and pixel traversal.
function axes(spin: number, tilt: number) {
  const cz = Math.cos(0.31),
    sz = Math.sin(0.31)
  const cx = Math.cos(tilt),
    sx = Math.sin(tilt)
  const cy = Math.cos(spin),
    sy = Math.sin(spin)
  function local(x: number, y: number, z: number): Vec {
    const a = x * cz - y * sz,
      b = x * sz + y * cz,
      c = z * cx - b * sx
    return { x: a * cy - c * sy, y: b * cx + z * sx, z: a * sy + c * cy }
  }
  return {
    local,
    right: local(1, 0, 0),
    up: local(0, 1, 0),
    ray: local(0, 0, -1),
    sun: local(-0.69, 0.67, 0.25),
  }
}

function map(file: string) {
  const data = new Uint8ClampedArray(W * H * 4)
  const img = new Image()
  img.onload = () => {
    const buffer = document.createElement('canvas')
    buffer.width = W
    buffer.height = H
    const c = buffer.getContext('2d')!
    c.drawImage(img, 0, 0, W, H)
    data.set(c.getImageData(0, 0, W, H).data)
  }
  img.src = './art/' + file
  return data
}

// CPU fallback for WebViews without WebGL 2. Intersect orthographic rays with
// the unit sphere, rotate the normals, and sample the same longitude/latitude maps.
export class SoftwareSpace extends Viewport {
  private ctx: CanvasRenderingContext2D
  private buffer = document.createElement('canvas')
  private resolution = 208
  private frame?: ImageData
  private slowFrames = 0
  private surface = map('terran.jpg')
  private clouds = map('clouds.png')
  private faults = map('faults.jpg')
  private volume = new Excavation()
  private damaged = false
  private sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = []
  private index = 0
  private last = -10
  private pieces = Array.from({ length: 155 }, () => ({
    angle: Math.random() * Math.PI * 2,
    speed: 0.44 + Math.random() * 2.8,
    size: 1 + Math.random() * 8,
  }))
  constructor(canvas: HTMLCanvasElement) {
    super()
    this.ctx = canvas.getContext('2d')!
    this.ctx.canvas.dataset.renderer = 'software'
  }
  resize(high: boolean) {
    this.measure()
    this.ctx.canvas.width = innerWidth
    this.ctx.canvas.height = innerHeight
    this.resolution = high ? Math.min(400, Math.max(1, Math.ceil(this.radius * 2))) : 208
    this.slowFrames = 0
    this.last = -10
  }
  world(index: number) {
    this.index = index
    this.volume.clear()
    this.damaged = false
    this.sparks.length = 0
    this.resetCamera()
    this.last = -10
  }
  explode() {
    this.burst = 0
    this.shake = 10
  }
  impact(x: number, y: number, critical: boolean, tier: number) {
    const { local, ray } = axes(this.spin, this.tilt)
    // Edge taps can lie a few pixels beyond the disc. Clamp to its near limb.
    const scale = Math.min(1, 0.992 / Math.hypot(x, y))
    x *= scale
    y *= scale
    const point = local(x, -y, Math.sqrt(1 - x * x - y * y))
    const result = this.volume.strike(point, ray, critical, tier)
    if (result.pierced) this.rememberAxis()
    this.damaged = true
    this.steady()
    this.last = -10
    this.shake = result.pierced ? 8 : critical ? 5 : 3
    this.spray(x, y, result.pierced ? 42 : critical ? 24 : 14)
    return result
  }
  intercept(x: number, y: number) {
    this.shake = 2
    this.spray(x, y, 14)
  }
  private spray(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 0.28 + Math.random() * 1.5
      this.sparks.push({
        x,
        y,
        vx: x * 0.65 + Math.cos(angle) * speed,
        vy: y * 0.65 + Math.sin(angle) * speed,
        life: 0.16 + Math.random() * 0.32,
      })
    }
    if (this.sparks.length > 128) this.sparks.splice(0, this.sparks.length - 128)
  }
  // Only trace rays that enter a cut. A ray that reaches the back face without
  // finding rock leaves the pixel transparent, so the actual sky shows through.
  private wall(
    pixels: Uint8ClampedArray,
    offset: number,
    x: number,
    y: number,
    z: number,
    ray: Vec,
    sun: Vec,
    chord: number,
  ) {
    const field = this.volume
    const travel = field.contact({ x, y, z }, ray, chord)
    if (travel >= chord) {
      pixels[offset + 3] = 0
      return
    }
    x += ray.x * travel
    y += ray.y * travel
    z += ray.z * travel
    const gap = field.cut(x, y, z)
    const nx = field.cut(x + 0.008, y, z) - gap
    const ny = field.cut(x, y + 0.008, z) - gap
    const nz = field.cut(x, y, z + 0.008) - gap
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-9)
    const light = unit((nx * sun.x + ny * sun.y + nz * sun.z) * inv)
    const depth = 1 - Math.sqrt(x * x + y * y + z * z)
    const shade = 1 / (1 + travel * 4)
    // The rock grain and strata are anchored in the body, even at its poles.
    const i = 4 * ((Math.floor(340 * x + 173 * z) & (W - 1)) + W * (Math.floor(340 * y - 219 * z) & (H - 1)))
    const grain = this.faults[i] / 255
    const line = this.faults[i + 2] / 255
    const strata = Math.sin(depth * 154 + grain * 10)
    const stone = (32 + light * 110) * (0.55 + grain * 0.85 + strata * 0.19) * shade
    const lip = unit(1 - depth * 35)
    const melt = (lip * lip + 0.15 * grain + line * 1.8 + 0.05 * strata) * shade
    pixels[offset] = 10 + stone + 398 * melt
    pixels[offset + 1] = 6 + stone * 0.68 + 121 * melt * melt
    pixels[offset + 2] = 10 + stone * 0.6 + 30 * melt * melt
    pixels[offset + 3] = 255
  }
  private paint(wear: number) {
    const start = performance.now()
    const size = this.resolution,
      ctx = this.buffer.getContext('2d')!
    if (this.frame?.width !== size) {
      this.buffer.width = this.buffer.height = size
      this.frame = ctx.createImageData(size, size)
    }
    const image = this.frame
    const world = planets[this.index],
      color = rgb(world.color),
      air = rgb(world.light)
    const { right, up, ray, sun } = axes(this.spin, this.tilt)
    for (let row = 0; row < size; row++) {
      const y = 1 - (2 * (row + 0.5)) / size
      for (let column = 0; column < size; column++) {
        const x = (2 * (column + 0.5)) / size - 1
        const rr = x * x + y * y
        if (rr > 1) continue
        const z = Math.sqrt(1 - rr)
        const px = x * right.x + y * up.x - z * ray.x
        const py = x * right.y + y * up.y - z * ray.y
        const pz = x * right.z + y * up.z - z * ray.z
        const pixel = 4 * (row * size + column)
        const cut = this.damaged ? this.volume.cut(px, py, pz) : -1
        if (cut > 0.002) {
          this.wall(image.data, pixel, px, py, pz, ray, sun, 2 * z)
          continue
        }
        const u = 0.5 + Math.atan2(-pz, px) / (Math.PI * 2)
        const v = Math.acos(Math.max(-1, Math.min(1, py))) / Math.PI
        const i = 4 * ((Math.floor(W * u) & (W - 1)) + W * Math.min(H - 1, Math.floor(H * v)))
        const f = (i + this.index * 764) % this.faults.length
        const day = unit((-0.69 * x + 0.67 * y + 0.25 * z + 0.23) * 0.9)
        const surface =
          world.kind === 'gas' ? 0.5 + 0.3 * Math.sin(v * 83 + this.faults[f] / 52) : this.faults[f] / 255
        const lava =
          (this.faults[f + 2] / 255) ** 0.79 *
          (1 - day * 0.75 + wear * 1.6) *
          (this.home ? 1 : Math.min(1, 0.02 + wear * wear * 1.4))
        const cloud = this.clouds[i + 3] / 255
        const scorch = unit(1 + cut * 15)
        const fire = unit(1 + cut * 50)
        const rimLight = (1 - z) ** 2.9 * (0.53 + day * 1.7)
        for (let c = 0; c < 3; c++) {
          const ground =
            world.kind === 'earth'
              ? this.surface[i + c] * (1 - cloud) + cloud * 235 + ocean[c]
              : color[c] * 0.52 + air[c] * surface * 0.7
          const lit = ground * (0.16 + day * 1.2) * (1 - wear * 0.64) + air[c] * rimLight
          image.data[pixel + c] = lit * (1 - 0.9 * scorch) + heat[c] * (lava + fire * fire)
        }
        image.data[pixel + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
    // Keep the buffer on screen while choosing the resolution of the next frame.
    this.slowFrames = performance.now() - start > 60 ? this.slowFrames + 1 : 0
    if (size > 208 && this.slowFrames >= 3) {
      this.resolution = Math.max(208, Math.round(size * 0.8))
      this.slowFrames = 0
    }
  }
  draw(dt: number, wear: number) {
    this.move(dt)
    const c = this.ctx,
      r = this.size,
      t = this.burst,
      world = planets[this.index]
    c.clearRect(0, 0, innerWidth, innerHeight)
    c.save()
    c.translate(this.x + (this.shaking ? Math.sin(250 * this.clock) * this.shake : 0), this.y)
    if (t >= 0) {
      c.globalAlpha = 1 - t
      this.pieces.forEach(({ angle, speed, size }, i) => {
        const distance = (0.5 + Math.sqrt(t) * 1.45) * r * speed
        c.fillStyle = i % 2 ? '#ff8823' : world.light
        c.fillRect(distance * Math.sin(angle), distance * Math.cos(angle), size, size)
      })
    } else {
      const halo = c.createRadialGradient(0, 0, r * 0.92, 0, 0, r * 1.55)
      halo.addColorStop(0, world.light)
      halo.addColorStop(0.21, world.color + '70')
      halo.addColorStop(1, 'transparent')
      c.fillStyle = halo
      c.beginPath()
      c.rect(-2 * r, -2 * r, 4 * r, 4 * r)
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.fill('evenodd')
      const ring = (start: number, end: number) => {
        c.strokeStyle = world.light + '63'
        c.lineWidth = world.rings ? r * 0.15 : 1
        c.beginPath()
        c.ellipse(0, 0, r * 1.46, r * 0.42, -0.36, start, end)
        c.stroke()
      }
      if (world.rings || this.home) ring(Math.PI, Math.PI * 2)
      if (this.clock - this.last > 0.065) {
        this.paint(wear)
        this.last = this.clock
      }
      c.drawImage(this.buffer, -r, -r, 2 * r, 2 * r)
      if (world.rings) ring(0, Math.PI)
      c.lineWidth = 1.6
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i]
        if ((s.life -= dt) <= 0) {
          this.sparks.splice(i, 1)
          continue
        }
        s.x += s.vx * dt
        s.y += s.vy * dt
        c.strokeStyle = s.life > 0.22 ? '#ffeaaf' : '#ff7a20'
        c.globalAlpha = unit(s.life * 6)
        c.beginPath()
        c.moveTo(s.x * r, s.y * r)
        c.lineTo((s.x - s.vx * 0.023) * r, (s.y - s.vy * 0.023) * r)
        c.stroke()
      }
    }
    c.restore()
  }
}
