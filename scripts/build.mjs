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
  await writeFile(
    'dist-native/engine.js',
    ts.transpile(native.outputFiles[0].text, {
      target: ts.ScriptTarget.ES5,
      removeComments: true,
    }),
  )
}
