// CSS controls layout. Both renderers and touch picking share this coordinate system.
export class Viewport {
  spin = 2.67
  tilt = 0.19
  clock = 0
  radius = 1
  x = 0
  y = 0
  zoom = 1
  targetZoom = 1
  burst = -1
  shaking = true
  shake = 0
  home = true
  bounds = document.createElement('div')
  constructor() {
    this.bounds.id = 'anchor'
    document.body.append(this.bounds)
  }
  protected resetCamera() {
    this.burst = -1
    this.spin = 2.67
    this.tilt = 0.19
    this.zoom = this.targetZoom = 1
  }
  protected move(dt: number) {
    this.clock += dt
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 11))
    this.spin += dt * (this.home ? 0.041 : 0.129)
    this.shake = Math.max(0, this.shake - dt * 38)
    if (this.burst >= 0) this.burst = Math.min(1, this.burst + dt * 0.94)
  }
  protected measure() {
    const box = this.bounds.getBoundingClientRect()
    this.x = box.x + box.width / 2
    this.y = box.y + box.height / 2
    this.radius = box.width / 2
  }
  get size() {
    return this.radius * this.zoom
  }
  zoomBy(by: number) {
    this.targetZoom = Math.max(0.65, Math.min(this.targetZoom * by, this.home ? 1.23 : 1.65))
  }
  rotate(x: number, y: number) {
    this.spin += x / this.size
    this.tilt = Math.max(-1.25, Math.min(1.25, this.tilt + y / this.size))
  }
}
