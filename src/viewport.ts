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
  private driftAfter = 0
  private bore: { spin: number; tilt: number } | null = null
  private turn: { spin: number; tilt: number; start: number; delta: number; targetTilt: number } | null = null
  protected rememberAxis() {
    this.bore = { spin: this.spin, tilt: this.tilt }
  }
  flip() {
    if (!this.turn && this.burst < 0) {
      this.steady()
      // Even after idle drift, line the camera up with the most recent tunnel.
      const axis = this.bore ?? this
      const offset = axis.spin - this.spin
      const reverse =
        Math.cos(offset) * Math.cos(axis.tilt) * Math.cos(this.tilt) +
          Math.sin(axis.tilt) * Math.sin(this.tilt) >=
        0
      const delta = offset + (reverse ? Math.PI : 0)
      this.turn = {
        spin: this.spin,
        tilt: this.tilt,
        start: this.clock,
        delta: Math.atan2(Math.sin(delta), Math.cos(delta)),
        targetTilt: reverse ? -axis.tilt : axis.tilt,
      }
    }
  }
  steady() {
    this.driftAfter = this.clock + 4
  }
  protected resetCamera() {
    this.driftAfter = 0
    this.bore = null
    this.turn = null
    this.burst = -1
    this.spin = 2.67
    this.tilt = 0.19
    this.zoom = this.targetZoom = 1
  }
  protected move(dt: number) {
    this.clock += dt
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 11))
    if (this.turn) {
      // Reversing the viewing axis exactly also requires negating the axial tilt.
      const t = Math.min(1, (this.clock - this.turn.start) / 0.72)
      const s = t * t * (3 - 2 * t)
      this.spin = this.turn.spin + this.turn.delta * s
      this.tilt = this.turn.tilt + (this.turn.targetTilt - this.turn.tilt) * s
      if (t >= 1) this.turn = null
    } else if (this.home || this.clock > this.driftAfter) this.spin += dt * (this.home ? 0.041 : 0.066)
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
    this.steady()
    this.turn = null
    this.spin += x / this.size
    this.tilt = Math.max(-1.25, Math.min(1.25, this.tilt + y / this.size))
  }
}
