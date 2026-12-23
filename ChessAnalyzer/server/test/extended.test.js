import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/db/store.js'
import { manual } from '../src/imports/import.js'
import { Worker } from '../src/queue/worker.js'
import { standings } from '../src/events.js'
import { filtered, stats } from '../src/stats.js'
import { Engine } from '../src/engine/uci.js'
import { summary } from '../src/stats.js'
import { replay, splitPGN } from '../src/imports/pgn.js'
const games = [
  ['Alice', 'Bob', '1-0'],
  ['Carol', 'Alice', '0-1'],
  ['Bob', 'Carol', '1/2-1/2'],
].map(
  ([w, b, r], i) =>
    `[Event "Träning"]\n[Round "${i + 1}"]\n[White "${w}"]\n[Black "${b}"]\n[TimeControl "600"]\n[Result "${r}"]\n1.e4 e5 2.Nf3 Nc6 ${r}`,
)
test('shared event standings, single-side filters and unknown ratings', async () => {
  const db = new Store()
  await manual(db, { pgn: games.join('\n\n'), confirm: true })
  const table = standings(db, 'Träning')
  assert.equal(table.rows.length, 3)
  assert.equal(table.rows[0].points, 2)
  assert.equal(table.rows[0].sb, 1)
  assert.equal(filtered(db, { player: 'alice', side: 'b', speed: 'rapid' }).total, 1)
  assert.equal(stats(db, { player: 'alice' }).overall.wins, 2)
  assert.equal(stats(db, { player: 'alice' }).ratings[0].label, 'Okänd')
  db.close()
})
test('unavailable engine leaves replay intact, analysis cannot start', async () => {
  const db = new Store(),
    w = new Worker(db, new Engine('missing-engine-efterdrag-99'))
  await w.boot()
  assert.equal(w.available, false)
  await manual(db, { pgn: games[0], confirm: true })
  assert.equal(db.game(1).plies.length, 4)
  assert.throws(() => w.analyze(1), { status: 503 })
  assert.equal(summary(db).metrics.unreviewedGames, 0)
  db.close()
})
test('timeouts stop or isolate hanging child', async () => {
  const e = new Engine()
  const sent = []
  e.child = { stdin: { write: (s) => sent.push(s.trim()) }, kill: () => sent.push('kill') }
  await assert.rejects(e.exchange('go nodes 50000', 'bestmove', 5), /svarade inte/)
  assert.deepEqual(sent, ['go nodes 50000', 'stop', 'kill'])
  assert.equal(e.child, null)
})
test('no general position access through PGN variants, missing setup, unfinished games', () => {
  for (const tag of ['[SetUp "1"]', '[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]', '[Variant "Chess960"]']) {
    assert.throws(() => replay(splitPGN(tag + '\n' + games[0])[0]))
  }
})
