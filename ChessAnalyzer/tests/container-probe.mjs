import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const base = 'http://127.0.0.1:8080'
const post = async (path, data) => {
  const res = await fetch(base + '/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  assert.ok(res.ok, await res.text())
}
const get = async (path) => (await fetch(base + '/api/' + path)).json()
for (let i = 0; i < 60; i++) {
  try {
    if ((await get('settings')).engine.ready) break
  } catch {}
  await wait(500)
}
assert.equal((await get('settings')).engine.ready, true)
assert.deepEqual(await get('health'), { ok: true })
assert.match(await (await fetch(base)).text(), /<div id="app">/)
if (process.argv[2] !== 'restart') {
  const pgn = '[White "Local"]\n[Black "Fixture"]\n[Result "0-1"]\n1.f3 e5 2.g4 Qh4# 0-1'
  await post('imports/pgn', { pgn, confirm: true })
  await post('games/1/analysis', { preset: 'quick', side: 'w' })
  for (let i = 0; i < 180; i++) {
    if ((await get('jobs'))[0]?.state === 'done') break
    await wait(500)
  }
  assert.equal((await get('jobs'))[0]?.state, 'done')
  const res = await fetch(base + '/api/games/1/review', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: '{"reviewed":true}',
  })
  assert.ok(res.ok)
}
assert.ok(existsSync('/data/chess-analyzer.db'))
const game = await get('games/1')
assert.equal(game.plies.length, 4)
assert.equal(game.reviewed, 1)
const { positions, opening, run } = await get('games/1/analysis')
assert.equal(opening.name, "Barnes Opening: Fool's Mate")
const { drills } = await get('openings?player=Local')
assert.equal(drills[0].ply, 3)
assert.equal(drills[0].grade, 'blunder')
assert.equal(drills[0].fen, game.plies[1].fen)
assert.equal(Object.keys(await get('openings/replies?player=Local&side=w')).length, 2)
assert.equal((await get('games/1/performance?run=' + run.id)).unavailable, true)
assert.equal(positions.length, 5)
assert.equal(positions[3].best, 'd8h4')
assert.equal(positions[4].outcome, '0-1')
const { quality } = await get('stats?player=Local')
assert.equal(quality.covered, 2)
assert.equal(quality.counts.blunder, 1)
assert.equal(quality.samples.blunder.ply, 3)
assert.equal((await get('practice/progress')).xp, 0)
console.log(
  'Verified',
  process.argv[2],
  process.version,
  positions[3].san[0],
  await get('settings').then((s) => s.engine),
)
