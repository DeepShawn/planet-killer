export class Sound {
  private context?: AudioContext
  enabled = true
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    this.context ??= new AudioContext()
    if (this.context.state === 'suspended') void this.context.resume()
  }
  play(name: 'click' | 'hit' | 'crit' | 'blast' | 'reward' | 'warning') {
    const ctx = this.context
    if (!this.enabled || !ctx || ctx.state !== 'running') return
    const tone = (
      a: number,
      b: number,
      duration: number,
      gain: number,
      wave: OscillatorType = 'sine',
      delay = 0,
    ) => {
      const t = ctx.currentTime + delay
      const osc = ctx.createOscillator(),
        volume = ctx.createGain()
      osc.connect(volume).connect(ctx.destination)
      osc.type = wave
      osc.frequency.setValueAtTime(a, t)
      osc.frequency.exponentialRampToValueAtTime(b, t + duration)
      volume.gain.setValueAtTime(0.0001, t)
      volume.gain.exponentialRampToValueAtTime(gain, t + 0.008)
      volume.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      osc.start(t)
      osc.stop(t + duration + 0.02)
    }
    if (name === 'click') tone(625, 910, 0.115, 0.055)
    if (name === 'reward') [523, 659, 784].forEach((key, i) => tone(key, key, 0.3, 0.06, 'sine', i * 0.08))
    if (name === 'hit' || name === 'crit') {
      tone(name === 'crit' ? 1050 : 640, 64, 0.165, 0.08, 'triangle')
      tone(150, 38, 0.19, 0.13)
    }
    if (name === 'blast' || name === 'warning') {
      tone(143, 26, 1, 0.23, 'triangle')
      tone(85, 19, 0.91, 0.3)
      tone(308, 35, 0.62, 0.044, 'sawtooth')
    }
  }
}
