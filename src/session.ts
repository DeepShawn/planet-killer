import { weapons, planets, type Mode } from './content.ts'
import { effects, grant, type Profile } from './profile.ts'

export type Point = { x: number; y: number }
export type Drone = Point & { id: number; angle: number; life: number; speed: number }
export type Signal =
  | { type: 'hit'; point: Point; amount: number; critical: boolean; rival: boolean }
  | { type: 'shatter'; income: number }
  | { type: 'spawn' }
  | { type: 'breach' }
  | { type: 'finish' }
export type Controls = { attack: boolean; aim: Point | null }
const damagePoint = (x: number, y: number) => ({ x, y })
const still = { attack: false, aim: null }

// Time is supplied by the caller in seconds. No renderer, storage or wall-clock dependencies.
export class Session {
  mode: Mode
  profile: Profile
  events: Signal[] = []
  planet: number
  stage: number
  elapsed = 0
  remaining: number
  hp = 0
  maxHp = 0
  damage = 0
  rival = 0
  income = 0
  kills = 0
  blocks = 0
  combo = 0
  bestCombo = 0
  cooldown = [0, 0]
  drones: Drone[] = []
  delay = 0
  result = ''
  private planetTime = 0
  private nextSpawn = 0.45
  private droneCount = 0
  private auto = 0
  private streak = 0
  private shots = 0
  private autoAim = 0
  private buffs
  private random: () => number
  constructor(profile: Profile, mode: Mode, random = Math.random) {
    this.profile = profile
    this.mode = mode
    this.random = random
    this.buffs = effects(profile)
    this.planet = profile.planet
    this.stage = mode === 'campaign' ? profile.stage : 1
    this.remaining = mode === 'campaign' ? Infinity : mode === 'endless' ? 45 : mode === 'defense' ? 60 : 30
    profile.stats.runs++
    this.spawn()
  }
  refresh() {
    this.buffs = effects(this.profile)
  }
  get weapon() {
    return weapons[this.profile.equipped]
  }
  get period() {
    return Math.max(0.055, this.weapon.period / (1 + this.buffs.speed / 100))
  }
  get power() {
    return this.weapon.damage * (1 + this.buffs.damage / 100) * (1 + 0.04 * (this.profile.level - 1))
  }
  get weak(): Point {
    return damagePoint(
      0.56 * Math.sin(0.93 * this.planetTime + 1),
      0.46 * Math.cos(1.17 * this.planetTime + 0.8),
    )
  }
  get competitive() {
    return this.mode === 'versus' || this.mode === 'duo'
  }
  get wear() {
    return this.mode === 'defense' ? 0 : 1 - this.hp / this.maxHp
  }
  private spawn() {
    const wave = this.stage - 1
    this.planetTime = 0
    this.autoAim = 0
    this.hp = this.maxHp =
      this.mode === 'defense'
        ? 100
        : this.competitive
          ? Math.ceil(this.mode === 'duo' ? 4600 : (this.power / this.period) * 50)
          : Math.round(
              (this.mode === 'endless' ? 230 : 550) *
                (1 + wave * 0.24 + wave * wave * 0.025) *
                (1 + (this.planet % 5) * 0.053),
            )
  }
  private reward(coins: number, xp: number) {
    const earned = grant(this.profile, coins, xp)
    this.income += earned
    return earned
  }
  private shatter() {
    // Both players share a regenerating target. Only the round result pays in duels.
    if (this.competitive) {
      this.delay = 1.12
      this.events.push({ type: 'shatter', income: 0 })
      return
    }
    this.kills++
    const s = this.profile.stats
    s.planetsDestroyed++
    if (!s.bestTime || this.planetTime < s.bestTime) s.bestTime = Math.max(0.01, this.planetTime)
    const bonus = Math.min(2, 1 + 5 / Math.max(1, this.planetTime))
    const income = this.reward((55 + this.stage * 12) * bonus, 65 + this.stage * 8)
    if (this.mode === 'campaign') {
      this.profile.stage = ++this.stage
      this.profile.planet = (this.planet + 1) % planets.length
    } else if (this.mode === 'endless') {
      this.stage++
      this.remaining += 5
      s.endlessBest = Math.max(s.endlessBest, this.kills)
    }
    this.streak += 1.12
    this.delay = 1.12
    this.events.push({ type: 'shatter', income })
  }
  private record(amount: number) {
    this.damage += amount
    const stats = this.profile.stats
    stats.totalDamage += amount
    this.streak = 1.15
    this.combo++
    this.bestCombo = Math.max(this.combo, this.bestCombo)
    stats.maxCombo = Math.max(stats.maxCombo, this.combo)
  }
  private hit(amount: number, point: Point, critical: boolean, rival = false) {
    // Competitive modes count full hits for each player, including the final impact.
    if (!this.competitive) amount = Math.min(this.hp, amount)
    this.hp = Math.max(0, this.hp - amount)
    if (rival) this.rival += amount
    else this.record(amount)
    this.events.push({ type: 'hit', point, amount, critical, rival })
    if (this.hp === 0) this.shatter()
  }
  attack(point: Point | null = null, second = false) {
    const i = second ? 1 : 0
    if (this.result || this.delay > 0 || this.cooldown[i] > 0 || (second && this.mode !== 'duo')) return
    if (this.mode === 'defense') {
      this.intercept(point)
      return
    }
    if (this.mode === 'duo') {
      this.cooldown[i] = 0.096
      this.hit(20, damagePoint(second ? 0.38 : -0.38, (this.random() - 0.5) * 0.8), false, second)
      this.profile.stats.clicks++
      return
    }
    if (point && Math.hypot(point.x, point.y) > 1.04) return
    // Keep the attack button on one site for a burst before finding fresh ground.
    const group = point ? 0 : Math.floor(this.autoAim++ / 6)
    const angle = group * 2.39996
    const aim =
      point ?? (group === 0 ? damagePoint(0, 0) : damagePoint(0.56 * Math.cos(angle), 0.56 * Math.sin(angle)))
    const weak = Math.hypot(aim.x - this.weak.x, aim.y - this.weak.y) < 0.205
    const e = this.buffs
    const critical = this.random() < Math.min(0.9, 0.09 + e.critical / 100)
    const combo = 1 + Math.min(40, this.combo) * (0.01 + e.combo / 100)
    const multiplier =
      (weak ? 2 : 1) * (critical ? 2 + e.bonus / 100 : 1) * (++this.shots % 10 === 0 ? 1 + e.burst / 100 : 1)
    this.profile.stats.clicks++
    this.cooldown[0] = this.period
    this.hit(Math.round(this.power * combo * multiplier), aim, weak || critical)
  }
  private intercept(point: Point | null) {
    const distance = (d: Drone) => (point ? Math.hypot(d.x - point.x, d.y - point.y) : d.life)
    const drone = this.drones.reduce<Drone | null>((a, d) => (!a || distance(d) < distance(a) ? d : a), null)
    if (!drone || (point && distance(drone) > 0.39)) return
    this.drones = this.drones.filter((d) => d !== drone)
    this.cooldown[0] = point ? 0.09 : 0.95
    this.profile.stats.intercepted++
    this.profile.stats.clicks++
    this.blocks++
    this.record(50)
    this.reward(point ? 16 : 8, 5)
    this.events.push({ type: 'hit', amount: 50, point: drone, critical: !!point, rival: false })
  }
  private defend(dt: number) {
    this.nextSpawn -= dt
    if (this.nextSpawn <= 0) {
      const angle = this.random() * Math.PI * 2
      this.drones.push({
        id: ++this.droneCount,
        angle,
        life: 1,
        speed: 0.18 + this.random() * 0.075 + this.elapsed * 0.0015,
        x: 0,
        y: 0,
      })
      this.nextSpawn = 1.35 - 0.016 * this.elapsed
    }
    for (const d of this.drones) {
      d.life -= dt * d.speed
      const radius = 1 + d.life * 1.23
      d.angle += dt * 0.19
      d.x = Math.cos(d.angle) * radius
      d.y = Math.sin(d.angle) * radius
      if (d.life <= 0) {
        this.hp = Math.max(0, this.hp - 10)
        this.events.push({ type: 'breach' })
      }
    }
    this.drones = this.drones.filter((d) => d.life > 0)
  }
  advance(dt: number, controls: Controls = still) {
    if (this.result || !Number.isFinite(dt)) return
    // Short substeps keep cooldowns, countdowns and collisions stable on slow WebViews.
    while (dt > 0 && !this.result) {
      const frame = Math.min(dt, 1 / 90, this.remaining)
      this.step(frame, controls)
      dt -= frame
    }
  }
  private step(dt: number, controls: Controls) {
    this.elapsed += dt
    this.remaining -= dt
    this.cooldown[0] -= dt
    this.cooldown[1] -= dt
    this.streak -= dt
    if (this.streak <= 0) this.combo = 0
    if (this.delay > 0) {
      this.delay = Math.max(0, this.delay - dt)
      if (!this.delay) {
        this.planet = (this.planet + 1) % planets.length
        this.spawn()
        this.events.push({ type: 'spawn' })
      }
    } else {
      this.planetTime += dt
      if (this.mode === 'defense') this.defend(dt)
      if (controls.attack && this.mode !== 'duo') this.attack(controls.aim)
      if (!this.delay && this.mode !== 'defense' && this.mode !== 'duo') {
        this.auto += dt
        if (this.auto >= 0.5) {
          this.auto -= 0.5
          if (this.mode === 'versus') {
            const perSec = (this.power / this.period) * 1.56 + this.buffs.auto
            this.hit(
              Math.round(perSec * (0.43 + 0.14 * this.random())),
              damagePoint(0.44, -0.28),
              false,
              true,
            )
          }
          if (this.buffs.auto && !this.delay)
            this.hit(Math.ceil(this.buffs.auto / 2), damagePoint(-0.42, 0.26), false)
        }
      }
    }
    if (this.remaining <= 0 || (this.mode === 'defense' && this.hp <= 0)) this.finish()
  }
  private finish() {
    if (this.mode === 'defense') {
      this.result = this.hp ? '守卫成功' : '星核失守'
      if (this.hp) {
        this.profile.stats.defenseWins++
        this.reward(450, 250)
      }
    } else if (this.competitive) {
      const win = this.damage > this.rival
      this.result =
        this.damage === this.rival
          ? '平局'
          : this.mode === 'duo'
            ? win
              ? '玩家一获胜'
              : '玩家二获胜'
            : win
              ? '对决胜利'
              : '对决落败'
      if (this.mode === 'versus' && win) this.profile.stats.versusWins++
      if (this.damage + this.rival > 0 && (this.damage > 0 || this.mode === 'duo'))
        this.reward(win || this.mode === 'duo' ? 260 : 85, 120)
    } else this.result = '挑战结束'
    this.events.push({ type: 'finish' })
  }
}
