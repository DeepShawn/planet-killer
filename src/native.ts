// A small message interface for the Android Canvas host. Rules, inventory and
// save validation come from exactly the same modules as the WebGL renderer.
import { modes, planets, weapons, skills, grades, labels, type Mode } from './content.ts'
import { collect, equip, fresh, load, medals, priceFor, skillPrice, upgrade, xpGoal } from './profile.ts'
import { Session, type Point } from './session.ts'

const variants = Object.keys(modes) as Mode[]
let p = fresh()
let selected = 0
let game: Session | null = null
let aim: Point | null = null
let held = false
let paused = false
let lastWrite = 0

function menu(kind: string) {
  if (kind === 'modes')
    return variants.map((k, i) => (selected === i ? '✓  ' : '') + modes[k][0] + '   ' + modes[k][1])
  if (kind === 'skills')
    return skills.map((s, i) => {
      const lv = p.skills[s.id] || 0
      const cost = lv >= s.max ? '已满级' : skillPrice(p, i) + ' 星币'
      return (
        s.name +
        '   Lv.' +
        lv +
        '   ' +
        cost +
        '\n' +
        labels[s.effect] +
        ' +' +
        s.value +
        (s.effect === 'auto' ? '' : '%')
      )
    })
  if (kind === 'arsenal')
    return weapons.map((w) => {
      const action =
        p.equipped === w.id
          ? '已装备'
          : p.owned.indexOf(w.id) >= 0
            ? '装备'
            : p.level < w.level
              ? '需 Lv.' + w.level
              : priceFor(p, w.id) + ' 星币'
      return w.name + '　' + action + '\n' + grades[w.tier] + ' · 秒伤 ' + Math.round(w.damage / w.period)
    })
  if (kind === 'medals')
    return medals.map(
      (m) =>
        (p.claimed.indexOf(m.id) >= 0 ? '已领取' : m.earned(p) ? '可领取' : '未解锁') +
        '　' +
        m.name +
        ' ' +
        m.goal +
        '　+' +
        m.reward,
    )
  const s = p.stats
  return [
    '击碎行星　' + s.planetsDestroyed,
    '累计伤害　' + s.totalDamage,
    '最高连击　' + s.maxCombo,
    '无尽波数　' + s.endlessBest,
    '成功守卫　' + s.defenseWins,
    '战胜 AI　' + s.versusWins,
    '拥有武器　' + p.owned.length + ' / 70',
  ]
}

export function handle(op: string, value: number, x: number, y: number, raw: string) {
  let dirty = op !== 'tick'
  let message = ''
  switch (op) {
    case 'load':
      p = load({ getItem: () => raw || null, setItem: () => {} })
      break
    case 'list':
      return JSON.stringify(menu(raw))
    case 'select':
      selected = value
      break
    case 'planet':
      p.planet = (p.planet + value + planets.length) % planets.length
      break
    case 'sound':
      p.sound = !p.sound
      break
    case 'shake':
      p.shake = !p.shake
      break
    case 'start':
      game = new Session(p, variants[selected])
      lastWrite = 0
      paused = held = false
      aim = null
      break
    case 'equip':
      message = equip(p, value) ? '已装备 ' + weapons[value].name : '星币或等级不足'
      game?.refresh()
      break
    case 'skill':
      message = upgrade(p, value) ? '技能升级成功' : '星币不足或技能已满级'
      game?.refresh()
      break
    case 'claim':
      message = '领取 ' + collect(p) + ' 星币'
      break
    case 'pause':
      held = false
      paused = true
      break
    case 'resume':
      paused = false
      break
    case 'home':
      game = null
      held = paused = false
      break
    case 'down':
      dirty = false
      if (game && !paused) {
        aim = value === 0 ? { x, y } : null
        held = game.mode !== 'duo'
        game.attack(aim, value === 2)
      }
      break
    case 'up':
      dirty = false
      held = false
      aim = null
      break
    case 'tick':
      if (game && !paused && !game.result) {
        if (held && aim) aim = { x, y }
        game.advance(Math.min(0.25, value), { attack: held, aim })
        if (game.elapsed - lastWrite > 4) dirty = true
      }
      break
  }
  const g = game
  const events = g?.events || []
  if (events.some((e) => e.type === 'shatter' || e.type === 'finish')) dirty = true
  if (dirty) lastWrite = g?.elapsed || 0
  const w = planets[g ? g.planet : p.planet]
  const state = JSON.stringify({
    running: !!g,
    paused,
    mode: variants[selected],
    title: modes[variants[selected]][0],
    level: p.level,
    xp: p.xp,
    goal: xpGoal(p.level),
    coins: p.coins,
    stage: g?.stage || p.stage,
    index: g ? g.planet : p.planet,
    planet: w.name,
    air: w.light,
    color: w.color,
    kind: w.kind,
    rings: !!w.rings,
    weapon: weapons[p.equipped].name,
    sound: p.sound,
    shake: p.shake,
    combo: g?.combo,
    hp: g?.hp,
    maxHp: g?.maxHp,
    result: g?.result,
    damage: g?.damage,
    rival: g?.rival,
    remaining: Math.ceil(g?.remaining || 0),
    weak: g?.weak,
    drones: g?.drones,
    shatter: g?.delay,
    income: g?.income,
    events,
    saved: dirty ? JSON.stringify(p) : undefined,
    message,
  })
  events.length = 0
  return state
}
