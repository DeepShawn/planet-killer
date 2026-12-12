import { build, context } from 'esbuild'
import { cp, mkdir, rm } from 'node:fs/promises'

const dev = process.argv.includes('--serve')
const options = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  target: 'chrome100',
  format: 'iife',
  minify: !dev,
  legalComments: 'eof',
  outfile: 'game.js',
}
if (dev) {
  const ctx = await context({ ...options, write: false })
  await ctx.watch()
  const { port } = await ctx.serve({ servedir: '.', host: '127.0.0.1', port: 3000 })
  console.log('http://127.0.0.1:' + port)
} else {
  await build(options)
  await rm('dist', { force: true, recursive: true })
  await mkdir('dist')
  for (const item of ['index.html', 'game.js', 'style.css', 'art', 'fonts', 'NOTICE.txt', '.nojekyll']) {
    await cp(item, 'dist/' + item, { recursive: true })
  }
}

// The native fallback uses an interpreter with ES5 syntax and ES6 built-ins.
if (!dev) {
  const { default: ts } = await import('typescript')
  const { writeFile } = await import('node:fs/promises')
  const native = await build({
    entryPoints: ['src/native.ts'],
    bundle: true,
    platform: 'neutral',
    format: 'iife',
    globalName: 'NativeEngine',
    write: false,
    target: 'es2015',
  })
  await mkdir('dist-native', { recursive: true })
  // SoundPool reads uncompressed mono WAV assets in the standalone Canvas mode.
  const { rate, sampleCount, synthesize } = await import('../src/impactAudio.ts')
  for (const pierced of [false, true]) {
    const samples = new Float32Array(sampleCount(pierced))
    synthesize(samples, pierced)
    const length = samples.length * 2
    const wave = Buffer.alloc(44 + length)
    wave.write('RIFF')
    wave.writeUInt32LE(length + 36, 4)
    wave.write('WAVEfmt ', 8)
    wave.writeUInt32LE(16, 16)
    wave.writeUInt16LE(1, 20)
    wave.writeUInt16LE(1, 22)
    wave.writeUInt32LE(rate, 24)
    wave.writeUInt32LE(rate * 2, 28)
    wave.writeUInt16LE(2, 32)
    wave.writeUInt16LE(16, 34)
    wave.write('data', 36)
    wave.writeUInt32LE(length, 40)
    samples.forEach((v, i) => wave.writeInt16LE(Math.round(Math.tanh(v) * 32767), 44 + i * 2))
    await writeFile('dist-native/' + (pierced ? 'rupture' : 'strike') + '.wav', wave)
  }
  await writeFile(
    'dist-native/engine.js',
    ts.transpile(native.outputFiles[0].text, {
      target: ts.ScriptTarget.ES5,
      removeComments: true,
    }),
  )
}
