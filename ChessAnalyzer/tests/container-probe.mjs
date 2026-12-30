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
if (process.argv[2] !== 'restart') {
  assert.equal((await get('practice/progress')).xp, 0)
  const { daily, today } = await get('training?player=Local')
  const first = daily.items[0]
  assert.equal(first.ply, 3)
  await post('training/attempt', {
    run: first.run,
    ply: first.ply,
    day: today,
    player: 'Local',
    move: 'g2g4',
  })
  await post('coach', { setup: 'mate', elo: 1400, side: 'w' })
  await post('coach/1', { action: 'move', move: 'h1h8', ply: 0 })
  await post('coach', { setup: 'standard', elo: 1400, side: 'b' })
  await post('coach', { setup: 'end-rook', elo: 1800, side: 'w' })
  await post('coach/3', { action: 'check', move: 'c7c8q', ply: 0 })
  await post('training/lesson', {
    id: 'end-rook',
    role: 'w',
    memory: true,
    moves: ['c7c8r', 'c8a8'],
  })
}
const progress = await get('practice/progress')
assert.equal(progress.xp, 17)
assert.equal(progress.phases.opening, 2)
assert.equal(progress.phases.end, 15)
assert.equal((await get('coach/1')).result, '1-0')
assert.equal((await get('coach/1')).report.w.counts.best, 1)
assert.equal((await get('coach/2')).turns.length, 1)
const pending = await get('coach/3')
assert.equal(pending.ply, 0)
assert.equal(pending.draft.grade, 'blunder')
assert.equal(pending.draft.idea[0], 'c7c8r')
assert.equal((await get('training/endgames')).lessons['end-rook'].recalled, 1)
assert.equal((await get('coach')).total, 3)
assert.equal((await get('games')).total, 1)
console.log(
  'Verified',
  process.argv[2],
  process.version,
  positions[3].san[0],
  await get('settings').then((s) => s.engine),
)
