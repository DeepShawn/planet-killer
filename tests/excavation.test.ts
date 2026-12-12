import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Excavation, type Vec } from '../src/excavation.ts'
import { Session } from '../src/session.ts'
import { fresh } from '../src/profile.ts'
import { sampleCount, synthesize } from '../src/impactAudio.ts'

const north = { x: 0, y: 0, z: 1 },
  south = { x: 0, y: 0, z: -1 },
  right = { x: 1, y: 0, z: 0 }

function drill(terrain: Excavation, entry: Vec, ray: Vec) {
  let previous = 0
  for (let i = 1; i <= 5; i++) {
    const shot = terrain.strike(entry, ray, false, 0)
    assert.ok(shot.depth > previous && shot.depth <= 1)
    assert.equal(shot.pierced, i === 5)
    if (i === 1) assert.ok(shot.depth > 0.03 && shot.depth < 0.09)
    previous = shot.depth
  }
  assert.equal(previous, 1)
}
test('a localized bowl deepens, punches an exit and then widens; a side ray still sees a wall', () => {
  const v = new Excavation()
  assert.ok(v.sample(0, 0, 0) < 0)
  drill(v, north, south)
  assert.equal(v.contact(south, north, 2), 2)
  assert.equal(v.contact(north, south, 2), 2)
  assert.equal(v.contact(right, { x: -1, y: 0, z: 0 }, 2), 0)
  assert.ok(v.sample(0.5, 0, 0.5) < 0)
  const width = v.cut(0, 0, 0)
  assert.ok(width > 0)
  assert.equal(v.strike(north, south, false, 0).pierced, false)
  assert.ok(v.cut(0, 0, 0) > width)
  v.clear()
  assert.equal(v.contact(north, south, 2), 0)
  assert.equal(v.contact(south, north, 2), 0)
})
test('oblique bores follow the body, exit on the same chord and never fill an earlier crater', () => {
  const v = new Excavation()
  const ray = { x: -0.48, y: -0.36, z: -0.8 }
  const entry = { x: 0.48, y: 0.36, z: 0.8 }
  drill(v, entry, ray)
  const old = v.data.slice()
  v.strike({ x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 }, true, 2)
  assert.ok(v.data.every((value, i) => value >= old[i]))
  assert.equal(v.contact(ray, entry, 2), 2)
  assert.equal(v.contact(entry, ray, 2), 2)
  const side = { x: 0.8, y: 0, z: 0.6 },
    back = { x: 0.8, y: 0, z: -0.6 }
  v.clear()
  for (let i = 0; i < 4; i++) v.strike(side, south, false, 0)
  assert.equal(v.contact(back, north, 1.2), 1.2)
  assert.equal(v.contact({ x: -0.8, y: 0, z: -0.6 }, north, 1.2), 0)
})
test('the attack button can penetrate without manual aiming and then moves on', () => {
  const g = new Session(fresh(), 'campaign', () => 0.8)
  g.advance(1.45, { attack: true, aim: null })
  const shots = g.events.filter((e) => e.type === 'hit')
  assert.equal(shots.length, 7)
  assert.ok(shots.slice(0, 6).every((s) => s.point.x === 0 && s.point.y === 0))
  assert.ok(Math.hypot(shots[6].point.x, shots[6].point.y) > 0.4)
})
test('procedural impact audio has a short attack and a distinct delayed breakthrough', () => {
  function wave(deep: boolean) {
    const buffer = new Float32Array(sampleCount(deep))
    synthesize(buffer, deep)
    assert.ok(buffer.every(Number.isFinite))
    assert.ok(buffer.slice(0, 1200).some((x) => Math.abs(x) > 0.1))
    return buffer
  }
  const shallow = wave(false),
    deep = wave(true)
  assert.ok(deep.length > shallow.length)
  assert.ok(deep.slice(shallow.length).some((x) => Math.abs(x) > 0.002))
})
