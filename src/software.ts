import { planets } from './content.ts'
import { Viewport } from './viewport.ts'

const W = 1024,
  H = 512
const ocean = [7, 37, 85],
  heat = [560, 177, 36]
const unit = (x: number) => Math.max(0, Math.min(x, 1))
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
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
  private surface = map('terran.jpg')
  private clouds = map('clouds.png')
  private faults = map('faults.jpg')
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
    this.buffer.width = this.buffer.height = high ? Math.min(400, Math.ceil(this.radius * 2)) : 208
    this.last = -10
  }
  world(index: number) {
    this.index = index
    this.resetCamera()
    this.last = -10
  }
  explode() {
    this.burst = 0
    this.shake = 10
  }
  impact(_x: number, _y: number, critical: boolean) {
    this.shake = critical ? 5 : 2
  }
  intercept(_x: number, _y: number) {
    this.shake = 2
  }
  private paint(wear: number) {
    const size = this.buffer.width,
      ctx = this.buffer.getContext('2d')!
    const image = ctx.createImageData(size, size)
    const world = planets[this.index],
      color = rgb(world.color),
      air = rgb(world.light)
    const sine = Math.sin(this.tilt),
      cosine = Math.cos(this.tilt)
    for (let row = 0; row < size; row++) {
      const y = 1 - (2 * (row + 0.5)) / size
      for (let column = 0; column < size; column++) {
        const x = (2 * (column + 0.5)) / size - 1
        const rr = x * x + y * y
        if (rr > 1) continue
        const z = Math.sqrt(1 - rr)
        const u = 0.5 + (Math.atan2(-z * cosine + y * sine, x) + this.spin) / (Math.PI * 2)
        const v = Math.acos(Math.max(-1, Math.min(1, y * cosine + z * sine))) / Math.PI
        const i = 4 * ((Math.floor(W * u) & (W - 1)) + W * Math.min(H - 1, Math.floor(H * v)))
        const f = (i + this.index * 764) % this.faults.length
        const day = unit((-0.69 * x + 0.67 * y + 0.25 * z + 0.23) * 0.9)
        const surface =
          world.kind === 'gas' ? 0.5 + 0.3 * Math.sin(v * 83 + this.faults[f] / 52) : this.faults[f] / 255
        const lava = (this.faults[f + 2] / 255) ** 0.79 * (1 - day * 0.75 + wear * 1.6)
        const cloud = this.clouds[i + 3] / 255
        const pixel = 4 * (row * size + column)
        for (let c = 0; c < 3; c++) {
          const ground =
            world.kind === 'earth'
              ? this.surface[i + c] * (1 - cloud) + cloud * 235 + ocean[c]
              : color[c] * 0.52 + air[c] * surface * 0.7
          const rim = air[c] * (1 - z) ** 2.9 * (0.53 + day * 1.7)
          image.data[pixel + c] = ground * (0.16 + day * 1.2) * (1 - wear * 0.64) + rim + lava * heat[c]
        }
        image.data[pixel + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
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
      c.fillRect(-2 * r, -2 * r, 4 * r, 4 * r)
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
    }
    c.restore()
  }
}
