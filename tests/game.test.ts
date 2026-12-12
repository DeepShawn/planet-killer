import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weapons, skills, planets } from '../src/content.ts'
import { load, fresh, SAVE_KEY, save, equip, collect, upgrade, xpGoal } from '../src/profile.ts'
import { Session } from '../src/session.ts'

const hold = { attack: true, aim: null }
const rng = () => 0.55

test('all tiers, skills and planets are independently selectable', () => {
  assert.equal(new Set(weapons.map((x) => x.name)).size, 70)
  assert.equal(new Set(skills.map((x) => x.id)).size, 32)
  assert.equal(new Set(planets.map((x) => x.name)).size, 20)
})
test('an old profile migrates once and the original entry survives', () => {
  const stored: Record<string, string> = {
    planet_destroyer_v2: JSON.stringify({
      level: 8,
      xp: 30,
      coins: 801,
      equipped: 'w4',
      weapons: ['w0', 'w4', 'w0', 'w10', 'w100'],
      skills: { crit: 4, coin: 3 },
      ach: { collector_0: 1 },
      stats: { totalDamage: 5000, bestTime: null, clicks: 910 },
    }),
  }
  const getItem = (key: string) => stored[key] ?? null
  const setItem = (key: string, x: string) => {
    stored[key] = x
  }
  const before = stored.planet_destroyer_v2
  const p = load({ getItem, setItem })
  assert.deepEqual(p.owned, [0, 4, 10])
  assert.equal(p.equipped, 4)
  assert.equal(p.skills.crit, 4)
  assert.deepEqual(p.claimed, ['collector_0'])
  assert.equal(p.level, 8)
  assert.equal(p.stats.bestTime, 0)
  assert.equal(p.stats.totalDamage, 5000)
  assert.equal(p.stats.clicks, 910)
  p.coins = 12
  save(p, { getItem, setItem })
  assert.ok(stored[SAVE_KEY])
  assert.equal(stored.planet_destroyer_v2, before)
  assert.equal(load({ getItem, setItem }).coins, 12)
})
test('corrupt or unavailable storage does not block fresh play', () => {
  const unavailable = () => {
    throw new Error('no storage')
  }
  assert.equal(save(fresh(), { getItem: unavailable, setItem: unavailable }), false)
  assert.deepEqual(load({ getItem: unavailable, setItem: unavailable }), fresh())
  assert.deepEqual(load({ getItem: () => '{', setItem: unavailable }), fresh())
})
test('ownership, level requirement, one-time claims, capped skills and balances', () => {
  const p = fresh()
  assert.ok(!equip(p, 1))
  assert.ok(!upgrade(p, 0))
  p.coins = 100000
  assert.ok(!equip(p, 10))
  assert.ok(equip(p, 1))
  const after = p.coins
  assert.ok(equip(p, 0) && equip(p, 1))
  assert.equal(p.coins, after)
  assert.ok(collect(p) > 0)
  assert.equal(collect(p), 0)
  assert.ok(upgrade(p, 0))
  assert.equal(p.skills.click, 1)
  p.skills.click = skills[0].max
  assert.ok(!upgrade(p, 0))
})
test('a held shot breaks a planet, records rewards, changes worlds and wraps the index', () => {
  const p = fresh()
  p.planet = 19
  const g = new Session(p, 'campaign', rng)
  g.advance(8, hold)
  assert.equal(p.stage, 2)
  assert.equal(p.planet, 0)
  assert.equal(g.planet, 0)
  assert.equal(p.stats.planetsDestroyed, 1)
  assert.equal(p.coins, g.income)
  assert.ok(g.income > 0 && p.xp < xpGoal(p.level))
  assert.equal(g.events.filter((x) => x.type === 'spawn').length, 1)
  assert.equal(g.events.filter((x) => x.type === 'shatter').length, 1)
  assert.equal(new Session(p, 'campaign').stage, 2)
})
test('weak hits, misses, cadence and combo expiration', () => {
  const g = new Session(fresh(), 'campaign', rng)
  g.attack({ x: 2, y: 1 })
  assert.equal(g.damage, 0)
  g.attack(g.weak)
  assert.equal(g.damage, 2 * g.power)
  g.attack()
  assert.equal(g.combo, 1)
  g.advance(2)
  assert.equal(g.combo, 0)
})
test('duel has independent cooldowns and a single terminal event', () => {
  const p = fresh()
  const g = new Session(p, 'duo', rng)
  g.attack()
  g.attack(null, true)
  assert.equal(g.damage, g.rival)
  g.advance(0.15)
  g.attack(null, true)
  g.advance(35, hold)
  assert.equal(g.result, '玩家二获胜')
  assert.equal(p.stats.versusWins, 0)
  const before = p.coins
  g.advance(50, hold)
  g.attack()
  assert.equal(p.coins, before)
  assert.equal(g.events.filter((x) => x.type === 'finish').length, 1)
})
test('AI scores independently and awards a win for sustained accurate play', () => {
  const p = fresh()
  const idle = new Session(p, 'versus', rng)
  idle.advance(31)
  assert.ok(idle.rival > 0 && idle.damage === 0 && idle.result === '对决落败')
  const g = new Session(p, 'versus', rng)
  for (let i = 0; i < 620; i++) g.advance(0.05, { attack: true, aim: g.weak })
  assert.ok(g.damage > g.rival)
  assert.equal(g.result, '对决胜利')
  assert.equal(p.stats.versusWins, 1)
})
test('manual defense can win, idle defense loses', () => {
  const p = fresh()
  const g = new Session(p, 'defense', rng)
  for (let i = 0; i < 601; i++) {
    g.advance(0.1)
    if (g.drones.length > 0) g.attack(g.drones[0])
  }
  assert.ok(g.blocks > 30)
  assert.equal(g.result, '守卫成功')
  assert.equal(g.hp, 100)
  assert.equal(p.stats.defenseWins, 1)
  const idle = new Session(p, 'defense', rng)
  idle.advance(61)
  assert.equal(idle.result, '星核失守')
  assert.equal(idle.hp, 0)
})
test('endless credits time and records waves independently of campaign', () => {
  const p = fresh()
  const g = new Session(p, 'endless', rng)
  g.advance(4, hold)
  assert.ok(g.remaining > 45)
  g.advance(80)
  assert.equal(g.result, '挑战结束')
  assert.equal(p.stats.endlessBest, g.kills)
  assert.equal(p.stage, 1)
})
