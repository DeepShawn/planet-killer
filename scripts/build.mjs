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
