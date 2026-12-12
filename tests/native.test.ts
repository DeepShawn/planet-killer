import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../src/native.ts'
import { fresh, load } from '../src/profile.ts'

const send = (op: string, n = 0, x = 0, y = 0, data = '') => JSON.parse(handle(op, n, x, y, data))

test('native and browser profiles round-trip, including inventory and stage', () => {
  const p = fresh()
  p.coins = 500
  p.stage = 4
  p.planet = 8
  const state = send('load', 0, 0, 0, JSON.stringify(p))
  assert.equal(state.stage, 4)
  assert.equal(state.index, 8)
  assert.equal(send('list', 0, 0, 0, 'modes').length, 5)
  assert.equal(send('list', 0, 0, 0, 'skills').length, 32)
  assert.equal(send('list', 0, 0, 0, 'arsenal').length, 70)
  assert.equal(send('list', 0, 0, 0, 'medals').length, 88)
  send('equip', 1)
  const save = send('skill', 0).saved
  const restored = load({ getItem: () => save, setItem: () => {} })
  assert.equal(restored.equipped, 1)
  assert.equal(restored.skills.click, 1)
  assert.equal(restored.stage, 4)
  assert.ok(restored.coins < 500)
})

test('native touch release stops damage, pause freezes timers and both players can score', () => {
  send('select', 0)
  send('start')
  const hit = send('down', 1)
  send('up')
  assert.equal(send('tick', 0.25).hp, hit.hp)
  send('home')
  send('select', 4)
  send('start')
  send('down', 1)
  const tied = send('down', 2)
  assert.equal(tied.damage, 20)
  assert.equal(tied.rival, 20)
  send('pause')
  for (let i = 0; i < 6; i++) send('tick', 0.25)
  assert.equal(send('resume').remaining, 30)
  for (let i = 0; i < 122; i++) send('tick', 0.25)
  assert.equal(send('tick', 0.25).result, '平局')
})
