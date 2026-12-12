import { skills, weapons, planets, type Effect } from './content.ts'

export const SAVE_KEY = 'planet-killer.3'
const OLD_KEY = 'planet_destroyer_v2'
const count = (n: unknown, max = 1e12) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(Math.floor(n), max)) : 0
const stats = () => ({
  runs: 0,
  planetsDestroyed: 0,
  totalDamage: 0,
  clicks: 0,
  maxCombo: 0,
  coinsEarned: 0,
  endlessBest: 0,
  defenseWins: 0,
  versusWins: 0,
  bestTime: 0,
  intercepted: 0,
})
export const xpGoal = (level: number) => level * 60 + 60
export function fresh() {
  return {
    level: 1,
    xp: 0,
    coins: 0,
    stage: 1,
    planet: 0,
    owned: [0],
    equipped: 0,
    skills: {} as Record<string, number>,
    claimed: [] as string[],
    stats: stats(),
    sound: true,
    shake: true,
    highQuality: true,
  }
}
export type Profile = ReturnType<typeof fresh>
type Store = Pick<Storage, 'getItem' | 'setItem'>
export function load(store?: Store) {
  const p = fresh()
  try {
    const s = store ?? localStorage
    const modern = s.getItem(SAVE_KEY)
    const d = JSON.parse(modern ?? s.getItem(OLD_KEY) ?? 'null')
    if (!d || typeof d !== 'object') return p
    p.level = count(d.level, 10000) || 1
    p.xp = count(d.xp)
    // Keep both level and the unspent fraction of a level if the old threshold was higher.
    if (!modern && p.xp >= xpGoal(p.level))
      p.xp = Math.floor(xpGoal(p.level) * Math.min(0.999, p.xp / (120 * p.level ** 1.75)))
    p.coins = count(d.coins)
    p.stage = count(d.stage, 1e6) || 1
    p.planet = count(d.planet, planets.length - 1)
    const slot = (v: unknown) =>
      !modern && typeof v === 'string' && /^w\d+$/.test(v) ? Number(v.slice(1)) : v
    const inventory = modern ? d.owned : d.weapons
    if (Array.isArray(inventory)) {
      const ids = new Set(inventory.map(slot))
      p.owned = weapons.filter((w) => !w.id || ids.has(w.id)).map((w) => w.id)
    }
    const equipped = slot(d.equipped)
    if (typeof equipped === 'number' && p.owned.includes(equipped)) p.equipped = equipped
    for (const skill of skills) p.skills[skill.id] = count(d.skills?.[skill.id], 999)
    for (const k of Object.keys(p.stats) as (keyof typeof p.stats)[]) p.stats[k] = count(d.stats?.[k])
    const best = d.stats?.bestTime
    p.stats.bestTime = typeof best === 'number' && best > 0 && Number.isFinite(best) ? best : 0
    p.claimed = medals
      .filter((m) => (modern ? Array.isArray(d.claimed) && d.claimed.includes(m.id) : d.ach?.[m.id] === 1))
      .map((m) => m.id)
    for (const k of ['sound', 'shake', 'highQuality'] as const) p[k] = d[k] !== false
    grant(p, 0, 0)
  } catch {
    /* Unavailable storage and invalid legacy data must not block play. */
  }
  return p
}
export function save(p: Profile, store?: Store) {
  try {
    ;(store ?? localStorage).setItem(SAVE_KEY, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

export function effects(p: Profile) {
  const e: Record<Effect, number> = {
    damage: 0,
    critical: 0,
    bonus: 0,
    combo: 0,
    coin: 0,
    xp: 0,
    speed: 0,
    auto: 0,
    burst: 0,
  }
  for (const sk of skills) e[sk.effect] += (p.skills[sk.id] ?? 0) * sk.value
  return e
}
export function grant(p: Profile, coins: number, xp: number) {
  const e = effects(p)
  const income = Math.round(coins * (1 + e.coin / 100))
  p.coins += income
  p.stats.coinsEarned += income
  p.xp += Math.round(xp * (1 + e.xp / 100))
  while (p.xp >= xpGoal(p.level) && p.level < 10000) p.xp -= xpGoal(p.level++)
  return income
}
export const skillPrice = (p: Profile, i: number) =>
  Math.round(skills[i].price * 1.32 ** (p.skills[skills[i].id] ?? 0))
export function upgrade(p: Profile, i: number) {
  const sk = skills[i]
  if (!sk) return false
  const price = skillPrice(p, i),
    level = p.skills[sk.id] ?? 0
  if (level >= sk.max || p.coins < price) return false
  p.skills[sk.id] = level + 1
  p.coins -= price
  return true
}
export const discount = (p: Profile) => Math.min(60, (p.level - 1) * 0.5)
export const priceFor = (p: Profile, id: number) => Math.round(weapons[id].price * (1 - discount(p) / 100))
export function equip(p: Profile, id: number) {
  const w = weapons[id]
  if (!w) return false
  if (!p.owned.includes(id)) {
    if (p.level < w.level || p.coins < priceFor(p, id)) return false
    p.coins -= priceFor(p, id)
    p.owned.push(id)
  }
  p.equipped = id
  return true
}

// Reuse the 80 historical achievement IDs to avoid paying their rewards twice.
const challenges: [string, string, (p: Profile) => number, number[]][] = [
  ['destroyer', '击碎行星', (p) => p.stats.planetsDestroyed, [1, 5, 10, 25, 50, 100, 250, 500]],
  ['clicker', '累计攻击', (p) => p.stats.clicks, [50, 300, 1000, 5000, 20000, 100000, 500000, 2000000]],
  ['wealth', '累计星币', (p) => p.stats.coinsEarned, [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10]],
  ['scholar', '指挥官等级', (p) => p.level, [5, 10, 20, 40, 80, 150, 300, 600]],
  ['collector', '拥有武器', (p) => p.owned.length, [2, 5, 10, 20, 32, 45, 58, 70]],
  [
    'master',
    '技能总等级',
    (p) => Object.values(p.skills).reduce((a, b) => a + b, 0),
    [10, 30, 80, 160, 300, 500, 900, 1500],
  ],
  ['combo', '最高连击', (p) => p.stats.maxCombo, [10, 40, 100, 250, 500, 1000, 2500, 6000]],
  ['speed', '击碎用时 ≤', (p) => p.stats.bestTime, [90, 45, 20, 10, 5, 3, 1.5, 0.7]],
  ['endless', '无尽挑战波数', (p) => p.stats.endlessBest, [3, 6, 12, 20, 30, 50, 80, 120]],
  ['arena', '战胜 AI', (p) => p.stats.versusWins, [1, 3, 8, 15, 30, 60, 120, 250]],
  ['guard', '成功守卫', (p) => p.stats.defenseWins, [1, 5, 10, 25, 50, 75, 100, 200]],
]
export const medals = challenges.flatMap(([key, name, read, goals]) =>
  goals.map((goal, i) => ({
    id: key + '_' + i,
    name,
    read,
    goal,
    reward: 80 * (1 + i) ** 2,
    timed: key === 'speed',
    earned: (p: Profile) => (key === 'speed' ? read(p) > 0 && read(p) <= goal : read(p) >= goal),
  })),
)
export const claimable = (p: Profile) => medals.filter((m) => m.earned(p) && !p.claimed.includes(m.id))
export function collect(p: Profile) {
  let amount = 0
  for (const m of claimable(p)) {
    p.claimed.push(m.id)
    amount += m.reward
  }
  p.coins += amount
  p.stats.coinsEarned += amount
  return amount
}
