export const modes = {
  campaign: ['关卡模式', '逐关击碎行星，通关进度自动保存。', 'rocket'],
  endless: ['无尽挑战', '倒计时 45 秒，击碎行星可增加 5 秒。', 'infinity'],
  defense: ['星核守卫', '拦截来袭的无人机，保护星核 60 秒。', 'shield'],
  versus: ['人机对决', '与 AI 同场竞技，30 秒内比拼总伤害。', 'cpu'],
  duo: ['双人对决', '同屏双人竞速，30 秒内比拼总伤害。', 'users'],
} as const
export type Mode = keyof typeof modes

export interface Planet {
  name: string
  color: string
  light: string
  kind: 'earth' | 'rock' | 'ice' | 'gas' | 'magma'
  rings?: boolean
}
export const planets: Planet[] = [
  { name: '蔚蓝星', color: '#1158dc', light: '#80eaff', kind: 'earth' },
  { name: '焰心星', color: '#831f19', light: '#ff9944', kind: 'magma' },
  { name: '霜华星', color: '#15779e', light: '#c8fffe', kind: 'ice', rings: true },
  { name: '紫雾星', color: '#5f348a', light: '#e1bbff', kind: 'gas' },
  { name: '赤砂星', color: '#b24b1b', light: '#ffd799', kind: 'rock' },
  { name: '翠潮星', color: '#0c876b', light: '#acffc7', kind: 'gas', rings: true },
  { name: '铬银星', color: '#424e64', light: '#c5e5ff', kind: 'rock' },
  { name: '琥珀星', color: '#a76528', light: '#ffe6a2', kind: 'gas', rings: true },
  { name: '幽冥星', color: '#34184d', light: '#d07afa', kind: 'magma' },
  { name: '极昼星', color: '#384d8d', light: '#a6baff', kind: 'ice' },
  { name: '绯红星', color: '#8b1636', light: '#ff90ae', kind: 'gas', rings: true },
  { name: '毒沼星', color: '#45652c', light: '#d5ff70', kind: 'rock' },
  { name: '星砂星', color: '#b68d69', light: '#ffffeb', kind: 'ice' },
  { name: '脉冲星', color: '#143062', light: '#3998ff', kind: 'magma', rings: true },
  { name: '风暴星', color: '#171e66', light: '#92aaff', kind: 'gas' },
  { name: '霞光星', color: '#9b5572', light: '#ffd6db', kind: 'ice', rings: true },
  { name: '碧影星', color: '#164840', light: '#51f9c8', kind: 'magma' },
  { name: '玄岩星', color: '#251d30', light: '#cbb1db', kind: 'rock', rings: true },
  { name: '寂灭星', color: '#192339', light: '#98b8bf', kind: 'gas' },
  { name: '创世星', color: '#6f2717', light: '#ffe858', kind: 'magma', rings: true },
]

const series = ['星尘', '极光', '霜火', '湮灭', '天穹', '超新星', '奇点']
const models = ['脉冲', '光束', '涡流', '裂隙', '雷鸣', '星弧', '焰流', '离子', '耀斑', '共振']
export const grades = ['基础', '精良', '稀有', '史诗', '传说', '神话', '永恒']
export const colors = ['#62ecff', '#5fffb7', '#67aaff', '#c793ff', '#ffca63', '#ff7586', '#ff9aff']

// IDs retain the original save slots. Each family has a different cadence and effect.
export const weapons = Array.from({ length: 70 }, (_, id) => {
  const tier = Math.floor(id / models.length),
    model = id % models.length
  const period = [0.22, 0.105, 0.34, 0.42, 0.27][model % 5]
  return {
    id,
    tier,
    name: series[tier] + models[model],
    period,
    damage: Math.round(88 * period * 1.105 ** id),
    price: id ? Math.round(90 * 1.19 ** id) : 0,
    level: tier * 3 + 1,
    hue: (188 + id * 43) % 360,
  }
})

export type Effect = 'damage' | 'critical' | 'bonus' | 'combo' | 'coin' | 'xp' | 'speed' | 'auto' | 'burst'
interface Skill {
  id: string
  name: string
  effect: Effect
  value: number
  price: number
  max: number
}
const skill = (id: string, name: string, effect: Effect, value: number, price: number, max = 75): Skill => ({
  id,
  name,
  effect,
  value,
  price,
  max,
})
export const skills = [
  skill('click', '脉冲强化', 'damage', 10, 60),
  skill('crit', '精准感知', 'critical', 1, 100, 25),
  skill('critdmg', '临界放大', 'bonus', 15, 140),
  skill('combo', '连击共鸣', 'combo', 0.2, 180),
  skill('coin', '星币回收', 'coin', 12, 200),
  skill('xp', '深空学识', 'xp', 12, 230),
  skill('cd', '超频', 'speed', 3, 320, 25),
  skill('auto', '自动僚机', 'auto', 15, 350),
  skill('drone', '星际蜂群', 'auto', 30, 650),
  skill('pierce', '光能凝聚', 'damage', 15, 440),
  skill('chain', '闪电链', 'burst', 35, 900),
  skill('zoom', '弱点洞察', 'critical', 1, 420, 15),
  skill('planet', '行星猎手', 'coin', 25, 620),
  skill('boss', '重力坍缩', 'damage', 25, 1100),
  skill('overload', '过载核心', 'burst', 70, 1500),
  skill('stardust', '星尘风暴', 'damage', 35, 2100),
  skill('antimatter', '反物质', 'burst', 100, 3200),
  skill('quantum', '量子纠缠', 'bonus', 45, 5100),
  skill('ultimate', '极限超频', 'speed', 5, 9000, 25),
  skill('wealth', '星矿采集', 'coin', 65, 12000),
  skill('wisdom', '智慧之光', 'xp', 65, 12000),
  skill('luck', '幸运星', 'critical', 2, 8000, 10),
  skill('gravity', '引力井', 'combo', 0.6, 6000),
  skill('timewarp', '时间折叠', 'speed', 7, 15000, 25),
  skill('element', '元素注入', 'damage', 75, 20000),
  skill('nova', '新星爆发', 'bonus', 100, 25000),
  skill('singular', '奇点跃迁', 'burst', 200, 40000),
  skill('relic', '远古遗物', 'coin', 120, 60000),
  skill('core', '星核共振', 'damage', 150, 90000),
  skill('infinity', '无限循环', 'auto', 5000, 200000),
  skill('godhand', '银河之手', 'damage', 300, 500000),
  skill('creator', '创世之光', 'burst', 1000, 2000000),
]
export const labels: Record<Effect, string> = {
  damage: '基础伤害',
  critical: '暴击率',
  bonus: '暴击伤害',
  combo: '每次连击加成',
  coin: '星币获取',
  xp: '经验获取',
  speed: '攻击速度',
  auto: '自动秒伤',
  burst: '每十击额外伤害',
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const fmt = (n: number) =>
  n >= 1e8
    ? (n / 1e8).toFixed(1) + '亿'
    : n >= 1e5
      ? (n / 1e4).toFixed(1) + '万'
      : Math.floor(n).toLocaleString('en-US')
