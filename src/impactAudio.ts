export const rate = 24000
export const sampleCount = (pierced: boolean) => Math.round(rate * (pierced ? 0.82 : 0.38))

// Bake the transient and its tail once. Even at high fire rates a hit only
// needs one buffer voice, without a fresh filter graph for each fragment.
export function synthesize(samples: Float32Array, pierced: boolean) {
  let seed = pierced ? 431 : 91
  // Seed the noise so offline Android and Web Audio start with identical PCM.
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tau = 2 * Math.PI
  let bass = 0,
    grit = 0,
    phase = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const noise = 2 * random() - 1
    bass += 0.047 * (noise - bass)
    grit += 0.48 * (noise - grit)
    // The second partial keeps the falling thump audible on phone speakers.
    phase += (tau * (61 + 145 * Math.exp(-53 * t))) / rate
    const weight = Math.sin(phase) + 0.37 * Math.sin(2.03 * phase)
    const body = (weight * 0.37 + bass * 1.1) * Math.exp(-17 * t)
    const crack = (grit - bass) * (0.8 * Math.exp(-108 * t) + 0.3 * Math.exp(-31 * t))
    let wave = body + crack
    if (pierced && t > 0.062) {
      // Delayed far-side rupture, followed by escaping gas and a low rumble.
      const u = t - 0.062
      const vent = (grit - bass) * 0.47 * Math.exp(-9 * u)
      const rumble = 0.29 * Math.sin(tau * (50 * u + 1.7 * (1 - Math.exp(-35 * u)))) + bass * 1.32
      wave += Math.min(1, u * 150) * (vent + rumble * Math.exp(-7 * u))
    }
    samples[i] = wave * Math.min(1, t * 600, (samples.length - i) / 250)
  }
  // Stagger the individual brittle ticks across the fading rock noise.
  for (let n = 0; n < (pierced ? 23 : 10); n++) {
    const start = Math.floor(rate * (0.008 + random() ** 2 * (pierced ? 0.46 : 0.18)))
    const freq = (tau * (1000 + random() * 4400)) / rate
    const gain = 0.09 * Math.exp((-3 * start) / rate)
    for (let j = 0; j < 900; j++) {
      const chip = 0.48 * Math.sin(j * freq) + 2 * random() - 1
      samples[start + j] += chip * gain * Math.min(1, j / 8) * Math.exp(-j / 145)
    }
  }
}
