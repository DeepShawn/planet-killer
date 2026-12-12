import { SoftwareSpace } from './software.ts'
import { modes, weapons, planets, fmt, pad, type Mode } from './content.ts'
import { SAVE_KEY, claimable, collect, equip, load, save, upgrade, xpGoal } from './profile.ts'
import { Session, type Point } from './session.ts'
import { Space } from './scene.ts'
import { Sound } from './audio.ts'
import { icon } from './icons.ts'
import { panelHTML, type Panel } from './panels.ts'
import { Input } from './input.ts'

const el = (id: string) => document.getElementById(id)!
const text = (id: string, value: string) => {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}
const canvas = document.querySelector('canvas')!
const dialog = document.querySelector('dialog')!
// Both Android renderers share a single local profile. The browser uses localStorage.
const appSave = (window as Window & { PlanetSave?: { read(): string; write(data: string): void } }).PlanetSave
const store = appSave
  ? {
      getItem: (key: string) => (key === SAVE_KEY ? appSave.read() : '') || localStorage.getItem(key),
      setItem: (_key: string, data: string) => appSave.write(data),
    }
  : undefined
const profile = load(store)
const sound = new Sound()
const native = /^appassets\.androidplatform\.net$/.test(location.hostname)
const tactile = (window as Window & { PlanetTouch?: { pulse(heavy: boolean): void } }).PlanetTouch
let lastPulse = -1000
function pulse(heavy: boolean) {
  const now = performance.now()
  if (!profile.shake || (now - lastPulse < 95 && !heavy)) return
  lastPulse = now
  if (tactile) tactile.pulse(heavy)
  else if (navigator.maxTouchPoints > 0) navigator.vibrate?.(heavy ? 30 : 10)
}
const gl =
  location.hash === '#software'
    ? null
    : canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
const space = gl ? new Space(canvas, gl) : new SoftwareSpace(canvas)
const input = new Input(canvas, space, () => (running() ? game : null))
let game: Session | null = null
let mode: Mode = 'campaign'
let panel: Panel | null = null
let filter = 0
let toastUntil = 0
let last = performance.now()
let lastSave = 0
let lastDraw = 0
let warned = false
let penetration = 0
const droneNodes = new Map<number, HTMLElement>()
function running() {
  return game !== null && !panel && !game.result && !document.hidden
}

function toast(message: string, duration = 1650) {
  text('toast', message)
  el('toast').classList.add('show')
  toastUntil = performance.now() + duration
}
function persist() {
  if (!save(profile, store) && !warned) {
    toast('无法保存进度，请检查本机存储权限', 4200)
    warned = true
  }
  lastSave = performance.now()
}
function refresh() {
  text('level', 'LV. ' + pad(profile.level))
  text('xp', fmt(profile.xp) + ' / ' + fmt(xpGoal(profile.level)))
  el('xpBar').style.width = Math.min(100, (100 * profile.xp) / xpGoal(profile.level)) + '%'
  text('coins', fmt(profile.coins))
  const audio = document.querySelector('button[data-do=sound]')!
  audio.innerHTML = icon(profile.sound ? 'sound' : 'mute')
  audio.setAttribute('aria-pressed', String(profile.sound))
  sound.enabled = profile.sound
  space.shaking = profile.shake
  text('planetName', planets[profile.planet].name)
  text('planetNo', 'PLANET ' + pad(profile.planet + 1))
  const [name, , symbol] = modes[mode]
  el('mode').innerHTML = icon(symbol) + '<span>' + name + '</span>' + icon('switch')
  el('mode').setAttribute('aria-label', name + '，切换模式')
  el('mode').title = '切换模式'
  document.querySelector('nav [data-open=medals]')!.classList.toggle('ready', !!claimable(profile).length)
  text('current', weapons[profile.equipped].name)
}
function renderPanel(keep = false) {
  if (!panel) return
  const offset = keep ? document.querySelector('.sheet')?.scrollTop : 0
  const tabOffset = document.querySelector('.tabs')?.scrollLeft
  el('panel').innerHTML = panelHTML(panel, profile, mode, game, filter)
  document.querySelector('.sheet')!.scrollTop = offset ?? 0
  const tabs = document.querySelector('.tabs')
  if (tabs) tabs.scrollLeft = tabOffset ?? 0
}
function open(id: Panel) {
  input.reset()
  filter = 0
  panel = id
  persist()
  renderPanel()
  if (!dialog.open) dialog.showModal()
}
function dismiss() {
  panel = null
  dialog.close()
  last = lastDraw = performance.now()
  input.reset()
  canvas.focus()
}
function back() {
  if (panel === 'help') open('settings')
  else if (panel === 'result') home()
  else if (panel) dismiss()
  else if (game) open('pause')
  else return false
  return true
}
function layout() {
  penetration = 0
  document.body.classList.toggle('playing', !!game)
  document.body.classList.toggle('defense', !!game && mode === 'defense')
  document.body.classList.toggle('duo', !!game && mode === 'duo')
  el('lobby').hidden = !!game
  el('battle').hidden = !game
  el('pause').hidden = !game
  el('settings').hidden = !!game
  el('toast').classList.remove('show')
  space.home = !game
  space.resize(profile.highQuality)
  space.world(profile.planet)
  lastDraw = 0
  el('effects').replaceChildren()
  droneNodes.clear()
  refresh()
}
function home() {
  dismiss()
  persist()
  game = null
  layout()
}
function start() {
  dismiss()
  game = new Session(profile, mode)
  layout()
  persist()
  const duo = mode === 'duo',
    defend = mode === 'defense'
  el('focus').hidden = duo || defend
  el('fire').innerHTML = icon('aim') + (duo ? 'P1' : defend ? '拦截' : '攻击')
  el('fire2').hidden = !duo
  el('fire2').innerHTML = icon('aim') + 'P2'
  el('loadout').hidden = duo || defend
  document.querySelector<HTMLElement>('.zoom')!.hidden = defend
  text(
    'hint',
    duo
      ? '连续点按两侧按钮 · 鼠标 vs 空格'
      : defend
        ? '点击红色无人机拦截 · 长按可自动拦截'
        : '长按同一处打穿星球 · 从球外拖动旋转',
  )
  hud(game)
}

function fullscreen() {
  const result = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.()
  if (!result) toast('当前浏览器不支持全屏')
  result?.catch(() => toast('当前浏览器无法进入全屏'))
}
function action(command: string) {
  const [key, arg] = command.split(':')
  const number = Number(arg)
  switch (key) {
    case 'start':
      start()
      return
    case 'mode':
      mode = arg as Mode
      dismiss()
      refresh()
      return
    case 'next':
    case 'prev':
      profile.planet = (profile.planet + (key === 'prev' ? -1 : 1) + planets.length) % planets.length
      space.world(profile.planet)
      break
    case 'full':
      fullscreen()
      return
    case 'sound':
      profile.sound = !profile.sound
      sound.enabled = profile.sound
      sound.unlock()
      break
    case 'shake':
      profile.shake = !profile.shake
      break
    case 'highQuality':
      profile.highQuality = !profile.highQuality
      space.resize(profile.highQuality)
      break
    case 'close':
      back()
      return
    case 'home':
      home()
      return
    case 'help':
      open('help')
      return
    case 'filter':
      filter = number
      renderPanel()
      return
    case 'claim':
      if (collect(profile)) sound.play('reward')
      break
    case 'equip':
      if (equip(profile, number)) sound.play('reward')
      break
    case 'upgrade':
      if (upgrade(profile, number)) sound.play('reward')
      break
    case 'flip':
      space.flip()
      return
    case 'zoomIn':
      space.zoomBy(1.14)
      return
    case 'zoomOut':
      space.zoomBy(1 / 1.14)
      return
    default:
      return
  }
  game?.refresh()
  persist()
  refresh()
  renderPanel(true)
}

function screen(point: Point) {
  return { x: space.x + point.x * space.size, y: space.y + point.y * space.size }
}
function place(el: HTMLElement, p: Point) {
  const { x, y } = screen(p)
  el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)'
}
function effect(name: string, x: number, y: number) {
  const n = document.createElement('div')
  n.className = name
  n.style.left = x + 'px'
  n.style.top = y + 'px'
  el('effects').append(n)
  n.addEventListener('animationend', () => n.remove(), { once: true })
  return n
}
function shot(g: Session, p: Point, amount: number, critical: boolean, rival: boolean) {
  const { x, y } = screen(p)
  const color = rival ? '#ff7596' : critical ? '#ffce58' : 'hsl(' + g.weapon.hue + ' 100% 72%)'
  const hit = g.mode === 'defense' ? null : space.impact(p.x, p.y, critical, g.weapon.tier)
  if (hit) {
    if (!rival) penetration = hit.depth
    sound.impact(critical, hit.depth, hit.pierced)
  } else {
    space.intercept(p.x, p.y)
    sound.play(critical ? 'crit' : 'hit')
  }
  const pierced = hit?.pierced
  if (!rival || g.mode === 'duo') pulse(!!pierced || critical)
  const label = effect(
    'number' + (critical || pierced ? ' big' : ''),
    x + (Math.random() - 0.5) * 36,
    y - 18 - (hit?.radius ?? 0) * space.size * 0.6,
  )
  label.textContent = (pierced ? '贯穿  ' : critical ? '✦ ' : '') + fmt(amount)
  label.style.color = pierced ? '#ffba68' : color
  const fromLeft = g.mode === 'duo' ? !rival : rival
  const originX = innerWidth * (fromLeft ? 0.06 : 0.94),
    originY = innerHeight * 0.91
  const trail = effect('trail fx' + (g.weapon.id % 5), x, y)
  trail.style.color = color
  trail.style.width = Math.hypot(x - originX, y - originY) + 'px'
  trail.style.rotate = Math.atan2(originY - y, originX - x) + 'rad'
  const bloom = effect('impact' + (pierced ? ' through' : ''), x, y)
  bloom.style.width = Math.max(56, space.size * (hit?.radius ?? 0.23) * 3.1) + 'px'
  bloom.style.color = hit ? '#ffbf78' : color
}
function signals(g: Session) {
  for (const event of g.events) {
    switch (event.type) {
      case 'hit':
        shot(g, event.point, event.amount, event.critical, event.rival)
        break
      case 'shatter':
        space.explode()
        sound.play('blast')
        toast(
          planets[g.planet].name +
            ' 已击碎' +
            (event.income ? '　+' + fmt(event.income) + ' 星币' : '') +
            (g.mode === 'endless' ? '　+5 秒' : ''),
          1240,
        )
        persist()
        refresh()
        break
      case 'spawn':
        penetration = 0
        space.world(g.planet)
        break
      case 'breach':
        space.shake = 8
        sound.play('warning')
        effect('danger', 0, 0)
        break
      case 'finish':
        sound.play('reward')
        refresh()
        open('result')
        break
    }
  }
  g.events.length = 0
}
function drones(g: Session) {
  for (const [id, node] of droneNodes)
    if (!g.drones.some((d) => d.id === id)) {
      node.remove()
      droneNodes.delete(id)
    }
  for (const d of g.drones) {
    let node = droneNodes.get(d.id)
    if (!node) {
      node = document.createElement('div')
      node.className = 'drone'
      node.innerHTML =
        '<svg viewBox="0 0 64 64"><path fill="#ff4b79" stroke="#ffd2b2" stroke-width="2" d="M5 9 26 29 32 15 38 29 59 9 51 38 32 55 13 38Z"/><path fill="#fff" d="M32 29 39 38 32 46 25 38Z"/></svg>'
      droneNodes.set(d.id, node)
      el('effects').append(node)
    }
    place(node, d)
    node.firstElementChild!.setAttribute('style', 'transform:rotate(' + (d.angle + Math.PI / 2) + 'rad)')
  }
}
function hud(g: Session) {
  const defense = mode === 'defense'
  text('targetName', defense ? '守卫星核' : planets[g.planet].name)
  text(
    'stage',
    mode === 'campaign'
      ? '第 ' + pad(g.stage - (g.delay ? 1 : 0)) + ' 关'
      : mode === 'endless'
        ? '第 ' + pad(g.stage - (g.delay ? 1 : 0)) + ' 波'
        : modes[mode][0],
  )
  const ratio = g.hp / g.maxHp
  el('hp').style.transform = 'scaleX(' + ratio + ')'
  el('hp').classList.toggle('critical', ratio < 0.28)
  text('healthValue', fmt(g.hp) + ' / ' + fmt(g.maxHp))
  text('timer', mode === 'campaign' ? '伤害 ' + fmt(g.damage) : '剩余 ' + Math.ceil(g.remaining) + ' s')
  const meter = g.competitive
    ? (mode === 'duo' ? 'P1 ' : '你 ') +
      fmt(g.damage) +
      '　/　' +
      (mode === 'duo' ? 'P2 ' : 'AI ') +
      fmt(g.rival)
    : defense
      ? '已拦截 ' + g.blocks
      : g.combo
        ? '× ' + pad(g.combo) + ' 连击'
        : ''
  const report =
    penetration === 1 ? '已贯穿' : '穿深 ' + Math.min(99, Math.max(1, Math.round(100 * penetration))) + '%'
  text(
    'meter',
    !defense && !g.competitive && penetration > 0 && g.combo && !g.delay ? meter + '　·　' + report : meter,
  )
  el('focus').hidden = !!g.delay || defense || mode === 'duo'
  if (!el('focus').hidden) place(el('focus'), g.weak)
  el('hint').style.opacity = g.elapsed < 7 || mode === 'duo' ? '1' : '0'
  if (defense) {
    drones(g)
    text('coins', fmt(profile.coins))
  }
}

document.querySelectorAll<HTMLElement>('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon!)))
const full = document.querySelector<HTMLButtonElement>('button[data-do=full]')!
full.hidden = native || !document.fullscreenEnabled
document.addEventListener('fullscreenchange', () => {
  full.innerHTML = icon(document.fullscreenElement ? 'exit' : 'full')
  full.setAttribute('aria-label', document.fullscreenElement ? '退出全屏' : '全屏')
})
document.addEventListener('pointerdown', () => sound.unlock(), { passive: true })
document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement
  if (target === dialog) {
    back()
    return
  }
  const button = target.closest('button')
  if (!button || button.disabled || button.classList.contains('fire')) return
  sound.unlock()
  if (button.dataset.open) open(button.dataset.open as Panel)
  if (button.dataset.do) action(button.dataset.do)
  sound.play('click')
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  back()
})
document.addEventListener('keydown', (e) => {
  if (e.repeat) return
  sound.unlock()
  if (panel) return
  if (e.key === 'Escape' && game) {
    e.preventDefault()
    back()
  }
  if (!game && document.activeElement?.tagName !== 'BUTTON' && e.code === 'Enter') start()
  if (!game && ['ArrowLeft', 'ArrowRight'].includes(e.code)) action(e.code === 'ArrowLeft' ? 'prev' : 'next')
})
function suspend() {
  persist()
  input.reset()
  if (game && !panel) open('pause')
}
Object.assign(window, { planetBack: back, planetPause: suspend })
window.addEventListener('blur', suspend)
window.addEventListener('pagehide', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
  last = performance.now()
})
window.addEventListener('resize', () => space.resize(profile.highQuality))
canvas.addEventListener('webglcontextlost', () => {
  suspend()
  toast('渲染已暂停，正在恢复')
})
canvas.addEventListener('webglcontextrestored', () => space.resize(profile.highQuality))
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000))
  last = now
  if (game && running()) {
    game.advance(dt, input.controls)
    signals(game)
    hud(game)
    if (now - lastSave > 4000) persist()
  }
  if (now >= toastUntil) el('toast').classList.remove('show')
  // An open menu freezes the view. Cap idle animation to conserve mobile GPU time.
  const interval = panel ? 500 : game ? 0 : 1000 / 32
  if (now - lastDraw >= interval) {
    space.draw(panel ? 0 : Math.min(0.25, (now - lastDraw) / 1000), game?.wear ?? 0.05)
    lastDraw = now
  }
  requestAnimationFrame(frame)
}
layout()
persist()
requestAnimationFrame(frame)
