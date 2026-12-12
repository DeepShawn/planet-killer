import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { chromium } from 'playwright'

const types = {
  css: 'text/css',
  js: 'text/javascript',
  html: 'text/html',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff: 'font/woff',
  ttf: 'font/ttf',
}
const prefix = '/planet-killer/'
const server = createServer(async (req, res) => {
  try {
    if (!req.url.startsWith(prefix) || req.url.includes('..')) throw Error()
    const file = req.url.slice(prefix.length) || 'index.html'
    const body = await readFile(new URL('../dist/' + file, import.meta.url))
    res
      .writeHead(200, { 'Content-Type': types[file.split('.').pop()] || 'application/octet-stream' })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 860, height: 460 }, hasTouch: true })
  page.setDefaultTimeout(16000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (!r.ok()) errors.push(r.url())
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(origin + prefix)) errors.push(r.url())
  })
  const click = (sel) => page.locator(sel).first().click()
  const act = (key) => click('[data-do="' + key + '"]')
  const label = (id) => page.locator('#' + id).textContent()
  const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('planet-killer.3')))
  const mode = async (key) => {
    await click('#mode')
    await act('mode:' + key)
    await click('#start')
  }
  const home = async () => {
    await click('#pause')
    await act('home')
  }
  // Read actual alpha from the game canvas, including the 3D depth test. The
  // sky lives behind it. A dark color painted onto the globe won't pass this.
  const inspectTunnel = async () => {
    const { x, y, r } = await page.locator('#anchor').evaluate((el) => {
      const b = el.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }
    })
    const checkFloor = async (open) =>
      page.waitForFunction(
        ({ x, y, open }) => {
          const canvas = document.querySelector('#space')
          const w = Math.round((x * canvas.width) / innerWidth),
            h = Math.round((y * canvas.height) / innerHeight)
          let data
          if (canvas.dataset.renderer === 'software') {
            data = canvas.getContext('2d').getImageData(w - 3, h - 3, 7, 7).data
          } else {
            const gl = canvas.getContext('webgl2')
            data = new Uint8Array(7 * 7 * 4)
            gl.readPixels(w - 3, canvas.height - h - 3, 7, 7, gl.RGBA, gl.UNSIGNED_BYTE, data)
          }
          let empty = 0
          for (let i = 3; i < data.length; i += 4) if (data[i] < 48) empty++
          return open ? empty > 26 : empty === 0
        },
        { x, y, open },
        { timeout: 8000 },
      )
    await checkFloor(false)
    await page.touchscreen.tap(x, y)
    await page.waitForFunction(() => document.querySelector('#meter').innerText.includes('穿深'))
    await checkFloor(false)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.waitForFunction(() => document.querySelector('#meter').innerText.includes('已贯穿'))
    await page.mouse.up()
    await page.waitForTimeout(400)
    await checkFloor(true)
    await click('#pause')
    await act('close')
    await act('flip')
    await page.waitForTimeout(870)
    await checkFloor(true)
    const hp = await label('healthValue')
    await page.mouse.move(x, y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(x + 0.88 * r, y)
    await page.mouse.up({ button: 'right' })
    await checkFloor(false)
    assert.equal(await label('healthValue'), hp, 'orbiting must not fire')
  }
  await page.goto(origin + prefix)
  await page.waitForFunction(() => !!window.planetBack)
  assert.equal(await label('planetName'), '蔚蓝星')
  await act('prev')
  assert.equal(await label('planetName'), '创世星')
  await act('next')
  for (const [width, height] of [
    [360, 640],
    [412, 915],
    [768, 1024],
    [740, 360],
    [1280, 720],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    const missing = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#lobby button, header button'))
        .filter((el) => el.offsetWidth > 0)
        .filter((el) => {
          const { x, y, width: w, height: h } = el.getBoundingClientRect()
          return (
            x < 0 ||
            y < 0 ||
            x + w > innerWidth ||
            y + h > innerHeight ||
            !el.contains(document.elementFromPoint(x + w / 2, y + h / 2))
          )
        })
        .map((el) => el.id || el.dataset.open || el.dataset.do),
    )
    assert.deepEqual(missing, [], 'unreachable at ' + width + '×' + height)
  }
  await click('#settings')
  await act('shake')
  await act('highQuality')
  await page.keyboard.press('Escape')
  await click('#start')
  await inspectTunnel()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#stage').innerText.includes('02'), null, {
    timeout: 35000,
  })
  await page.keyboard.up('Space')
  await click('#pause')
  const before = await label('healthValue')
  await page.waitForTimeout(280)
  assert.equal(before, await label('healthValue'))
  await act('home')
  assert.ok((await data()).coins >= 60)
  await click('nav [data-open=skills]')
  await act('upgrade:0')
  await act('close')
  await click('nav [data-open=medals]')
  await act('claim')
  await act('close')
  await click('nav [data-open=arsenal]')
  await act('equip:1')
  await act('close')
  await page.reload()
  await page.waitForFunction(() => !!window.planetBack)
  const progress = await data()
  assert.equal(progress.equipped, 1)
  assert.equal(progress.stage, 2)
  assert.equal(progress.skills.click, 1)
  assert.equal(progress.shake, false)
  assert.equal(progress.highQuality, false)
  await page.setViewportSize({ width: 390, height: 844 })
  await mode('defense')
  const drone = page.locator('.drone').first()
  await drone.waitFor()
  const rect = await drone.boundingBox()
  await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await page.waitForFunction(() => document.querySelector('#meter').innerText === '已拦截 1')
  await home()
  await mode('versus')
  await page.waitForFunction(() => document.querySelector('#meter').innerText.match(/AI [1-9]/))
  await page.evaluate(() => window.planetPause())
  assert.equal(await label('panelTitle'), '游戏暂停')
  await page.evaluate(() => window.planetBack())
  assert.ok(!(await page.locator('dialog').isVisible()))
  await home()
  await mode('duo')
  const cdp = await page.context().newCDPSession(page)
  const points = await page.evaluate(() =>
    ['fire', 'fire2'].map((id, i) => {
      const box = document.getElementById(id).getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, id: i + 1 }
    }),
  )
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => /P1 20.*P2 20/.test(document.querySelector('#meter').innerText))
  await home()
  await mode('endless')
  await page.touchscreen.tap(195, 420)
  await page.waitForFunction(() => document.querySelector('#meter').innerText.includes('连击'))
  await home()
  assert.equal(await page.locator('#space').getAttribute('data-renderer'), null)
  await page.goto(origin + prefix + 'index.html#software')
  await page.waitForSelector('#space[data-renderer=software]')
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...options)
    }
  })
  await page.goto(origin + prefix)
  await page.waitForSelector('#space[data-renderer=software]')
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#space')
    const ctx = canvas.getContext('2d')
    return ctx.getImageData(canvas.width / 2, canvas.height * 0.4, 1, 1).data[3] > 0
  })
  await click('#start')
  await inspectTunnel()
  await home()
  // Simulate the two methods exposed by the Android host, with different browser progress.
  await page.addInitScript(
    (profile) => {
      let stored = JSON.stringify(profile)
      window.PlanetSave = {
        read: () => stored,
        write: (data) => {
          stored = data
        },
      }
    },
    { ...progress, planet: 4, stage: 7 },
  )
  await page.reload()
  await page.waitForFunction(() => !!window.planetBack)
  await act('next')
  const app = await page.evaluate(() => JSON.parse(window.PlanetSave.read()))
  assert.equal(app.planet, 5)
  assert.equal(app.stage, 7)
  assert.equal((await data()).stage, 2)
  assert.deepEqual(errors, [])
  console.log(
    'Pages subpath, 6 viewports, 5 modes, upgrades, save/reload, pause, back, touch and two simultaneous fingers, front, reverse and side hole visibility on WebGL 2 and CPU, and Android save bridge passed.',
  )
} finally {
  await browser.close()
  server.close()
}
