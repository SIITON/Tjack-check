import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { Store } from '../src/db/store.js'
import { manual } from '../src/imports/import.js'
import { createRun, checkpoint } from '../src/engine/analysis.js'
import { start } from '../../shared/openings.js'
import { identify } from '../../shared/catalog.js'
import { repertoire, positionKey } from '../../shared/repertoire.js'
import keys from '../../shared/eco-positions.json' with { type: 'json' }
import { openingPractice } from '../src/openings.js'
import { profile, estimate, performanceEstimate } from '../src/performance.js'

test('named opening positions include transpositions but exclude custom starts', () => {
  assert.equal(new Set(keys).size, 3865)
  assert.equal(keys.length, repertoire.length)
  const b = new Chess()
  const plies = 'e4 e5 Bc4 Nc6 Nf3'.split(' ').map((san) => ({ san, fen: b.move(san).after }))
  const { opening, book } = identify(start, plies)
  assert.equal(book[4], 'Italian Game')
  assert.equal(opening.eco, 'C50')
  assert.equal(keys[opening.id], positionKey(b.fen()))
  assert.equal(identify(plies[0].fen, plies.slice(1)).opening, undefined)
})

test('rating comparisons exclude theory, unknowns, decided positions and repeated players', () => {
  const move = { mover: 'b', uci: 'a7a5' }
  const cp = (white) => ({ kind: 'cp', white, best: 'a7a6' })
  const result = profile(
    Array(7).fill(move),
    [
      cp(-20),
      cp(81),
      cp(100),
      cp(600),
      cp(0),
      { kind: 'mate', white: 2 },
      cp(0),
      { kind: 'unknown' },
    ],
    { 2: 'Book' },
    'b',
  )
  assert.deepEqual(result, { n: 3, cost: (101 / 200 + 19 / 200 + 1) / 3, misses: 2 / 3 })
  const target = { n: 12, cost: 0.2, misses: 0.1 }
  const peers = Array.from({ length: 8 }, (_, i) => ({
    ...target,
    rating: 1500 + 100 * i,
    name: 'Other' + i,
  }))
  assert.deepEqual(estimate(target, peers, 'Me'), {
    moves: 12,
    peers: 8,
    rating: 1850,
    low: 1600,
    high: 2000,
  })
  assert.equal(estimate({ ...target, n: 7 }, peers, 'Me').rating, undefined)
  assert.equal(estimate(target, [...peers, ...peers], 'OTHER0').rating, undefined)
  assert.equal(estimate({ ...target, cost: 0.6 }, peers, 'Me').peers, 0)
})

test('personal repeats and player-level estimates use finished, distinct, comparable games', async (t) => {
  const db = new Store()
  t.after(() => db.close())
  for (let i = 0; i < 10; i++) {
    const b = new Chess()
    for (const san of 'f3 e5 g4 d5 d3 Nc6 a3 a6 b3 b6 h3 h6 e3 f6 c3 g6 Ra2 Rh7 Rhh2 Rg7 Rag2 Ra7 Ne2 Nge7'.split(
      ' ',
    ))
      b.move(san)
    b.move(b.moves()[i])
    const pgn = `[White "Local"]
[Black "Peer${i}"]
[WhiteElo "1700"]
[BlackElo "${1600 + 50 * i}"]
[TimeControl "300"]
[Result "1-0"]

${b.history().join(' ')} 1-0`
    const saved = await manual(db, { pgn, confirm: true })
    assert.equal(saved.valid, 1, JSON.stringify(saved))
    const g = db.game(saved.rows[0].id)
    const run = createRun(db, g, i === 9 ? 'deep' : 'quick', 'w', { id: 'Fixture' })
    for (let n = 0; n <= g.plies.length; n++) {
      const best = n === 2 ? 'd2d3' : g.plies[n]?.uci
      checkpoint(db, run, n, '', { kind: 'cp', white: n === 3 ? -100 : 0, best, pv: [best] }, 0)
    }
    db.run("UPDATE runs SET state='done' WHERE id=?", run)
  }
  const drills = openingPractice(db, { player: 'Local', speed: 'blitz' }).drills
  assert.equal(drills[0].misses, 10)
  assert.equal(drills[0].visits, 10)
  assert.equal(drills[0].ply, 3)
  assert.equal(openingPractice(db, { player: 'Local', speed: 'rapid' }).total, 0)
  const perf = () => performanceEstimate(db, db.game(1), 1)
  assert.equal(perf().w.rating, 1850)
  assert.equal(perf().w.peers, 8)
  db.run('UPDATE games SET rated=0 WHERE id=2')
  assert.equal(perf().w.rating, undefined)
  db.run("UPDATE runs SET state='partial' WHERE id=3")
  assert.equal(openingPractice(db, { player: 'Local' }).analysed, 9)
})
