import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/db/store.js'
import { Worker } from '../src/queue/worker.js'
import { enqueueSync, installSync, monthsFor } from '../src/imports/sync.js'
import { manual } from '../src/imports/import.js'
const pgn = '[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n1.e4 e5 1-0'
const m = {
  pgn,
  white: { username: 'ALICE', rating: 1220, result: 'win' },
  black: { username: 'Bob', result: 'timeout' },
  url: 'https://www.chess.com/game/live/1',
  rules: 'chess',
  end_time: 1700000000,
  fen: 'bad final position',
}
const archives = ['2026/01', '2026/02'].map(
  (month) => 'https://api.chess.com/pub/player/alice/games/' + month,
)
const reply = (object, status = 200) =>
  new Response(object ? JSON.stringify(object) : null, {
    status,
    headers: { etag: 'fixture', 'last-modified': 'Sat, 03 Jan 2026 10:00:00 GMT', 'retry-after': '1' },
  })
async function drain(w) {
  while (await w.step()) {}
}
test('serial mock, case, cache and merging, unsupported, missing, unique namespaces and revision', async () => {
  const db = new Store(),
    w = new Worker(db)
  await manual(db, { pgn, confirm: true })
  db.run("INSERT INTO notes(game,rev,ply,note) VALUES(1,1,1,'test')")
  let active = 0,
    peak = 0,
    calls = [],
    delay = 0,
    fail = true
  installSync(
    w,
    async (path, options) => {
      active++
      peak = Math.max(active, peak)
      await new Promise((resolve) => setImmediate(resolve))
      active--
      calls.push(path)
      assert.equal(options.redirect, 'error')
      if (calls.length === 1) return reply(null, 429)
      if (options.headers['If-None-Match']) {
        assert.ok(options.headers['If-Modified-Since'])
        return reply(null, 304)
      }
      if (path.endsWith('archives')) return reply({ archives })
      if (path.endsWith('/01') && fail) return reply(null, 503)
      return reply({
        games: [
          m,
          m,
          { ...m, url: m.url.replace('live', 'daily') },
          { ...m, rules: '960' },
          { ...m, pgn: null },
        ],
      })
    },
    async (ms) => {
      delay += ms
    },
  )
  const id = enqueueSync(w, { name: ' Alice ' })
  assert.equal(enqueueSync(w, { name: 'alice' }), id)
  await Promise.all([drain(w), drain(w)])
  assert.equal(peak, 1)
  assert.ok(delay >= 1000)
  assert.ok(calls[2].endsWith('02'))
  assert.equal(db.get('select state from jobs').state, 'failed')
  assert.equal(db.get('select count(*) n from games').n, 2)
  assert.equal(db.get('select count(*) n from rejected').n, 2)
  assert.equal(db.game(1).notes[0].note, 'test')
  assert.equal(db.game(1).ended, '2023-11-14T22:13:20.000Z')
  fail = false
  w.change(id, 'retry')
  await drain(w)
  assert.equal(db.get('select state from jobs').state, 'done')
  enqueueSync(w, { name: 'ALICE', rescan: true })
  await drain(w)
  assert.ok(
    JSON.parse(db.get('select payload from jobs where id=2').payload).outcomes.every(
      (v) => v.status === '304',
    ),
  )
  assert.equal(db.all('select * from players').length, 2)
  const updated = '[Link "' + m.url + '"]\n' + pgn.replace('e4', 'd4')
  await manual(db, { pgn: updated, confirm: true })
  assert.equal(db.game(1).revision, 2)
  assert.equal(db.game(1, 1).notes[0].note, 'test')
  assert.equal(db.game(1).notes.length, 0)
  db.close()
})
test('invalid player, fake endpoint, 404/410, cache lifetime', async () => {
  assert.throws(() => monthsFor('Alice', ['https://other.invalid/' + archives[0]]))
  const db = new Store(),
    w = new Worker(db)
  assert.throws(() => enqueueSync(w, { name: '../Alice' }))
  let calls = 0
  installSync(w, async () => reply(null, ++calls === 1 ? 404 : 410))
  for (const name of ['Alice', 'Bob']) enqueueSync(w, { name })
  await drain(w)
  assert.equal(calls, 2)
  assert.match(db.get('select error from jobs where id=1').error, /404/)
  assert.match(db.get('select error from jobs where id=2').error, /410/)
  installSync(w, async () => {
    calls++
    return new Response('{"archives":[]}', { headers: { 'cache-control': 'max-age=600' } })
  })
  for (let i = 0; i < 2; i++) {
    enqueueSync(w, { name: 'Bob' })
    await drain(w)
  }
  assert.equal(calls, 3)
  db.close()
})
