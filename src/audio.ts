import { rate, sampleCount, synthesize } from './impactAudio.ts'

function makeImpact(ctx: AudioContext, pierced: boolean) {
  const buffer = ctx.createBuffer(1, sampleCount(pierced), rate)
  synthesize(buffer.getChannelData(0), pierced)
  return buffer
}

export class Sound {
  private context?: AudioContext
  private output?: GainNode
  private active = true
  private strike?: AudioBuffer
  private rupture?: AudioBuffer
  private lastHit = -1
  private load = 0
  get enabled() {
    return this.active
  }
  set enabled(value: boolean) {
    if (this.active === value) return
    this.active = value
    if (this.output && this.context)
      this.output.gain.setTargetAtTime(value ? 1 : 0, this.context.currentTime, 0.005)
  }
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      this.output = ctx.createGain()
      // Soft ceiling for simultaneous strikes, level breaks and reward sounds.
      const ceiling = ctx.createWaveShaper()
      ceiling.curve = Float32Array.from({ length: 513 }, (_, i) => 0.92 * Math.tanh((i - 256) / 235))
      this.output.connect(ceiling).connect(ctx.destination)
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }
  impact(critical: boolean, depth: number, pierced: boolean) {
    const ctx = this.context
    if (!this.enabled || !ctx || !this.output || ctx.state === 'closed') return
    const voice = ctx.createBufferSource()
    voice.buffer = pierced
      ? (this.rupture ??= makeImpact(ctx, true))
      : (this.strike ??= makeImpact(ctx, false))
    const d = Math.max(0, Math.min(1, depth))
    voice.playbackRate.value = 1.13 - 0.27 * d + (Math.random() - 0.5) * 0.13
    const gain = ctx.createGain()
    this.load *= Math.exp(-Math.max(0, ctx.currentTime - this.lastHit) / 0.14)
    gain.gain.value = (pierced ? 0.98 : critical ? 0.86 : 0.62 + d * 0.11) / Math.sqrt(1 + this.load)
    this.load += pierced ? 2 : 1
    this.lastHit = Math.min(ctx.currentTime + 0.03, Math.max(ctx.currentTime, this.lastHit + 0.008))
    voice.connect(gain).connect(this.output)
    voice.start(this.lastHit)
  }
  play(name: 'click' | 'hit' | 'crit' | 'blast' | 'reward' | 'warning') {
    const ctx = this.context
    const output = this.output
    if (!this.enabled || !ctx || !output || ctx.state !== 'running') return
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
      osc.connect(volume).connect(output)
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
