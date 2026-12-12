import { modes, grades, weapons, colors, skills, labels, fmt, pad, type Mode } from './content.ts'
import { icon } from './icons.ts'
import { medals, claimable, priceFor, discount, skillPrice, xpGoal, type Profile } from './profile.ts'
import { type Session } from './session.ts'

const titles = {
  modes: '选择模式',
  arsenal: '武器库',
  skills: '技能升级',
  medals: '成就',
  stats: '战绩',
  settings: '设置',
  pause: '游戏暂停',
  result: '本局战绩',
  help: '操作指南',
}
export type Panel = keyof typeof titles
const stat = (name: string, value: string | number) =>
  '<div class="stat"><span>' + name + '</span><b>' + value + '</b></div>'
const money = (amount: number) => icon('coin') + fmt(amount)
const btn = (action: string, label: string, cls = '', disabled = false) =>
  '<button class="' +
  cls +
  '" data-do="' +
  action +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  label +
  '</button>'
const row = (symbol: string, title: string, desc: string, action: string, color = 'var(--ice)') =>
  '<div class="item"><i style="color:' +
  color +
  '">' +
  icon(symbol) +
  '</i><div><b>' +
  title +
  '</b><small>' +
  desc +
  '</small></div>' +
  action +
  '</div>'

function armory(p: Profile, filter: number) {
  const tabs = ['全部', '已拥有', ...grades]
    .map((name, i) => btn('filter:' + i, name, filter === i ? 'selected' : ''))
    .join('')
  return (
    '<div class="tabs">' +
    tabs +
    '</div><div class="items">' +
    weapons
      .filter((w) => filter === 0 || (filter === 1 ? p.owned.includes(w.id) : w.tier === filter - 2))
      .map((w) => {
        const active = w.id === p.equipped,
          owned = p.owned.includes(w.id)
        const locked = !owned && w.level > p.level
        const price = active
          ? '已装备'
          : owned
            ? '装备'
            : locked
              ? 'LV. ' + pad(w.level)
              : money(priceFor(p, w.id))
        return row(
          ['bolt', 'aim', 'rocket', 'infinity', 'skills'][w.id % 5],
          w.name,
          grades[w.tier] + ' · 伤害 ' + fmt(w.damage) + ' · 秒伤 ' + fmt(w.damage / w.period),
          btn(
            'equip:' + w.id,
            price,
            active ? 'active' : 'buy',
            active || locked || (!owned && p.coins < priceFor(p, w.id)),
          ),
          colors[w.tier],
        )
      })
      .join('') +
    '</div>'
  )
}
function content(id: Panel, p: Profile, mode: Mode, game: Session | null, filter: number) {
  const s = p.stats
  switch (id) {
    case 'modes':
      return (
        '<div class="choices">' +
        (Object.keys(modes) as Mode[])
          .map((k) => {
            const [label, copy, symbol] = modes[k]
            return btn(
              'mode:' + k,
              icon(symbol) +
                '<span>' +
                label +
                '<small>' +
                copy +
                '</small></span>' +
                icon(k === mode ? 'check' : 'next'),
              k === mode ? 'selected' : '',
            )
          })
          .join('') +
        '</div>'
      )
    case 'arsenal':
      return armory(p, filter)
    case 'skills':
      return (
        '<div class="items">' +
        skills
          .map((sk, i) => {
            const level = p.skills[sk.id] ?? 0,
              price = skillPrice(p, i),
              capped = level >= sk.max
            return row(
              'skills',
              sk.name + ' <small>LV. ' + level + '</small>',
              labels[sk.effect] + ' +' + sk.value + (sk.effect === 'auto' ? '' : '%'),
              btn('upgrade:' + i, capped ? '已满级' : money(price), 'buy', capped || p.coins < price),
              colors[Math.floor(i / 5)],
            )
          })
          .join('') +
        '</div>'
      )
    case 'medals': {
      const earned = claimable(p)
      return (
        '<div class="barline">' +
        (earned.length
          ? '可领取 ' + earned.length + ' 项奖励'
          : '已领取 ' + p.claimed.length + ' / ' + medals.length) +
        btn('claim', '一键领取', 'buy', !earned.length) +
        '</div><div class="items">' +
        medals
          .map((m) => {
            const done = p.claimed.includes(m.id)
            const progress = m.timed
              ? m.read(p)
                ? m.read(p).toFixed(2) + ' 秒'
                : '—'
              : fmt(Math.min(m.read(p), m.goal)) + ' / ' + fmt(m.goal)
            return row(
              'medal',
              m.name + ' ' + (m.timed ? m.goal + ' 秒' : fmt(m.goal)),
              progress,
              '<span class="prize">' + (done ? icon('check') + '已领取' : money(m.reward)) + '</span>',
              m.earned(p) ? '#ffc452' : '#718cb0',
            )
          })
          .join('') +
        '</div>'
      )
    }
    case 'stats':
      return (
        '<div class="metrics">' +
        stat('指挥官等级', 'LV. ' + pad(p.level)) +
        stat('当前经验', fmt(p.xp) + ' / ' + fmt(xpGoal(p.level))) +
        stat('当前关卡', pad(p.stage)) +
        stat('击碎行星', fmt(s.planetsDestroyed)) +
        stat('累计伤害', fmt(s.totalDamage)) +
        stat('最高连击', fmt(s.maxCombo)) +
        stat('累计星币', fmt(s.coinsEarned)) +
        stat('最快击碎', s.bestTime ? s.bestTime.toFixed(2) + ' s' : '—') +
        stat('无尽最高波数', s.endlessBest) +
        stat('成功守卫', s.defenseWins) +
        stat('战胜 AI', s.versusWins) +
        stat('拥有武器', p.owned.length + ' / 70') +
        stat('装备折扣', discount(p) + '%') +
        stat('拦截无人机', fmt(s.intercepted)) +
        '</div>'
      )
    case 'settings': {
      const toggle = (key: 'sound' | 'shake' | 'highQuality', name: string) =>
        btn(key, name + '<i></i>', p[key] ? 'toggle on' : 'toggle')
      return (
        '<div class="choices">' +
        toggle('sound', '游戏音效') +
        toggle('shake', '震动反馈') +
        toggle('highQuality', '高清渲染') +
        btn('help', '操作指南' + icon('next'), 'toggle') +
        '</div><p class="fine">进度自动保存在本机 · v3.1.0</p>'
      )
    }
    case 'help':
      return (
        '<div class="guide"><p>长按同一处挖深弹坑。贯穿后可透过空洞看到星空。点击加减键中间的翻面按钮查看出口。</p><p>从球外拖动、双指平移或按住鼠标右键拖动可旋转星球。用滚轮、双指或加减键缩放。</p>' +
        '<p>按住星球或攻击键持续攻击，命中金色弱点造成双倍伤害。键盘可按住空格。消耗星币解锁武器、提升技能。</p>' +
        '<p>守卫模式中点击红色无人机拦截。长按攻击可缓慢自动拦截，手动拦截奖励更高。</p>' +
        '<p>双人对决需要连续点按，两侧按键分别控制两位玩家。也可用鼠标和空格键，或 A 和 L 键。</p>' +
        '<p>按 Esc 暂停。暂停或打开面板时，倒计时停止。</p></div>'
      )
    case 'pause':
      return (
        '<div class="metrics">' +
        stat('模式', modes[mode][0]) +
        stat('本局星币', '+' + fmt(game!.income)) +
        stat('本局伤害', fmt(game!.damage)) +
        stat('最高连击', game!.bestCombo) +
        '</div><div class="footer">' +
        btn('home', icon('home') + '返回主菜单') +
        btn('close', icon('play') + '继续游戏', 'primary') +
        '</div>'
      )
    case 'result': {
      const g = game!
      const result = g.competitive
        ? stat(mode === 'duo' ? '玩家一' : '你的伤害', fmt(g.damage)) +
          stat(mode === 'duo' ? '玩家二' : 'AI 伤害', fmt(g.rival))
        : mode === 'defense'
          ? stat('成功拦截', g.blocks) + stat('剩余耐久', g.hp + '%')
          : stat('完成波数', g.kills) + stat('累计伤害', fmt(g.damage))
      return (
        '<div class="result">' +
        icon('medals') +
        g.result +
        '</div><div class="metrics">' +
        result +
        stat('用时', Math.round(g.elapsed) + ' s') +
        stat('获得星币', '+' + fmt(g.income)) +
        '</div><div class="footer">' +
        btn('home', icon('home') + '主菜单') +
        btn('start', icon('play') + '再来一局', 'primary') +
        '</div>'
      )
    }
  }
}
export function panelHTML(id: Panel, p: Profile, mode: Mode, game: Session | null, filter: number) {
  const balance = ['arsenal', 'skills', 'medals'].includes(id)
    ? '<span class="balance">' + money(p.coins) + '</span>'
    : ''
  return (
    '<div class="panelHead"><h2 id="panelTitle">' +
    titles[id] +
    '</h2>' +
    balance +
    btn('close', icon('close') + '<span class="sr">关闭</span>', 'dismiss') +
    '</div><div class="sheet">' +
    content(id, p, mode, game, filter) +
    '</div>'
  )
}
