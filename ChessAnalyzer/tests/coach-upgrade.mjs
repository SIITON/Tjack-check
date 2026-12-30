// Run only in isolated test containers with the same fresh, throwaway /data volume.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const stage = process.argv[2]
const request = async (path, body) => {
  const res = await fetch(
    'http://127.0.0.1:8080/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : undefined,
  )
  const data = await res.json()
  assert.ok(res.ok, JSON.stringify(data))
  return data
}
for (let n = 0; n < 80; n++) {
  try {
    if ((await request('settings')).engine.ready) break
  } catch {}
  await wait(400)
}
assert.equal((await request('settings')).engine.ready, true)
assert.equal((await request('games')).total, 0)
if (stage === 'seed') {
  assert.equal((await request('coach')).total, 0)
  await request('coach', { setup: 'mate', side: 'w', elo: 1400 })
  await request('coach/1', { action: 'move', move: 'h1h8', ply: 0 })
  await request('coach', { setup: 'standard', side: 'w', elo: 1400 })
}
const game = await request('coach/1')
assert.equal(game.result, '1-0')
assert.equal(game.xp, 3)
assert.equal((await request('coach')).total, 2)
if (stage === 'upgrade') {
  assert.equal(game.report.w.counts.best, 1)
  assert.deepEqual(game.turns[0].idea, ['h1h8'])
  const draft = await request('coach/2', { action: 'check', ply: 0, move: 'g2g4' })
  assert.equal(draft.ply, 0)
  assert.equal(draft.draft.warn, true)
  await request('coach/2', { action: 'retry', ply: 0, move: 'g2g4' })
  const saved = await request('coach/2', { action: 'move', ply: 0, move: 'e2e4' })
  assert.equal(saved.ply, 2)
  assert.equal(saved.xp, 0)
}
if (stage === 'rollback') {
  assert.equal((await request('coach/2')).turns[0].code, 'e2e4')
  const done = await request('coach/2', { action: 'resign', ply: 2 })
  assert.equal(done.result, '0-1')
}
console.log('Coach compatibility', stage, 'passed')
