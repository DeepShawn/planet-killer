import type { Point, Session } from './session.ts'
import type { Viewport } from './viewport.ts'

export class Input {
  private fingers = new Map<number, Point>()
  private held = new Set<number | string>()
  private aim: Point | null = null
  private distance = 0
  private pinching = false
  private orbiting = false
  get controls() {
    return { attack: this.held.size > 0, aim: this.aim }
  }
  reset() {
    this.held.clear()
    this.fingers.clear()
    this.aim = null
    this.pinching = false
    this.orbiting = false
    this.distance = 0
  }
  constructor(canvas: HTMLCanvasElement, space: Viewport, active: () => Session | null) {
    const fire = document.getElementById('fire')!
    const fire2 = document.getElementById('fire2')!
    const point = (e: PointerEvent) => ({
      x: (e.clientX - space.x) / space.size,
      y: (e.clientY - space.y) / space.size,
    })
    const gap = () => {
      const [a, b] = this.fingers.values()
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const press = (id: number | string, second = false) => {
      const g = active()
      if (!g) return
      if (g.mode !== 'duo') this.held.add(id)
      g.attack(null, second)
    }
    for (const button of [fire, fire2]) {
      button.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        press(e.pointerId, button === fire2)
      })
      button.addEventListener('click', (e) => {
        if (e.detail === 0) active()?.attack(null, button === fire2)
      })
    }
    document.addEventListener('keydown', (e) => {
      const g = active()
      if (!g || !['Space', 'KeyA', 'KeyL'].includes(e.code)) return
      e.preventDefault()
      if (!e.repeat) press(e.code, g.mode === 'duo' && e.code !== 'KeyA')
    })
    document.addEventListener('keyup', (e) => this.held.delete(e.code))
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return
      canvas.setPointerCapture(e.pointerId)
      const g = active()
      if (g?.mode === 'duo') {
        g.attack()
        return
      }
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.fingers.size > 1) {
        this.pinching = true
        this.distance = gap()
        for (const id of this.fingers.keys()) this.held.delete(id)
        this.aim = null
      } else if (g) {
        const { x, y } = point(e)
        this.orbiting = g.mode !== 'defense' && (e.button === 2 || e.shiftKey || Math.hypot(x, y) > 1.04)
        if (this.orbiting || e.button === 2) return
        this.aim = { x, y }
        this.held.add(e.pointerId)
        g.attack(this.aim)
      }
    })
    canvas.addEventListener('pointermove', (e) => {
      const last = this.fingers.get(e.pointerId)
      if (!last) return
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const g = active()
      if (this.pinching) {
        if (this.fingers.size >= 2 && g?.mode !== 'defense') {
          const next = gap()
          if (this.distance > 0 && next > 0) space.zoomBy(next / this.distance)
          space.rotate((e.clientX - last.x) * 0.5, (e.clientY - last.y) * 0.5)
          this.distance = next
        }
      } else if (g && !this.orbiting) this.aim = point(e)
      else space.rotate(e.clientX - last.x, e.clientY - last.y)
    })
    const release = (e: PointerEvent) => {
      this.held.delete(e.pointerId)
      if (this.fingers.delete(e.pointerId) && this.fingers.size === 0) {
        this.aim = null
        this.orbiting = false
        this.pinching = false
      }
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      document.addEventListener(event, release)
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (active()?.mode !== 'defense') space.zoomBy(Math.exp(-0.001 * e.deltaY))
      },
      { passive: false },
    )
  }
}
