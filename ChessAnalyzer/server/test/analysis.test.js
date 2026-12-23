import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { replay, splitPGN, position } from '../src/imports/pgn.js'
import { save } from '../src/imports/save.js'
import { Store } from '../src/db/store.js'
import { Engine, exact, lineReader } from '../src/engine/uci.js'
import { Worker } from '../src/queue/worker.js'
import { loss, swing } from '../../shared/calc.js'
const pgn = (moves, tags = '', res = '1-0') =>
  `[White "A"]\n[Black "B"]\n[Result "${res}"]\n${tags}\n\n${moves} ${res}`
const read = (...args) => replay(splitPGN(pgn(...args))[0])
const fen = (s) => `[SetUp "1"]\n[FEN "${s}"]`
test('PGN tags, SAN, variations, annotations, errors and limits', () => {
  const text =
    pgn('1.e4 {[%clk 0:02:06.3]} (1.d4 (1.c4)) e5\n\n2.Nf3 $3', '[Event "A \\"quote\\""]') +
    '\n' +
    pgn('1.d4')
  const games = splitPGN(text)
  assert.equal(games.length, 2)
  assert.equal(games.map((g) => g.pgn).join(''), text)
  assert.equal(replay(games[0]).tags.Event, 'A "quote"')
  assert.equal(replay(games[0]).plies[0].clock, 126.3)
  assert.throws(() => read('e4 e3'), /halvdrag 2/)
  assert.throws(() => read('e4', '', '*'))
  assert.throws(() => splitPGN('('.repeat(17)))
  assert.throws(() => replay(splitPGN(pgn('e4').replace(/1-0$/, '0-1'))[0]))
  assert.throws(() => read('e4', '[Variant "Crazyhouse"]'))
})
test('promotion, en passant, both castlings, Black start, verified draws', async () => {
  assert.equal(read('a8=N', fen('7k/P7/8/8/8/8/8/7K w - - 0 1'), '1/2-1/2').plies[0].uci, 'a7a8n')
  assert.equal(read('e4 a6 e5 d5 exd6').plies[4].uci, 'e5d6')
  const g = read('17...O-O 18.O-O-O', fen('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 17'))
  assert.equal(g.plies[0].number, 17)
  assert.match(position(g, 2).command, /17 moves e8g8 e1c1/)
  const rep = read('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8', '', '1/2-1/2')
  assert.equal((await new Engine().search(rep, 8)).outcome, '1/2-1/2')
  const stale = read('Qg6', fen('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1'), '1/2-1/2')
  assert.ok(position(stale, 1).board.isStalemate())
  for (const reason of ['resignation', 'time forfeit'])
    assert.ok(!position(read('d4', '[Termination "' + reason + '"]'), 1).board.isGameOver())
})
test('fragmented bounded PV, bad continuation, score perspective', () => {
  const lines = []
  const feed = lineReader((s) => lines.push(s))
  feed('info depth 10 score cp 20 nodes 410 pv e2')
  feed('e4 e7e5\r\ninfo depth 11 score cp 40 upperbound nodes 500 pv d2d4\n')
  assert.equal(exact(lines, 'e2e4', new Chess()).depth, 10)
  assert.equal(exact(lines, 'd2d4', new Chess()).kind, 'unknown')
  assert.throws(() => exact([lines[0] + ' a1a8'], 'e2e4', new Chess()))
  const cp = (white) => ({ kind: 'cp', white })
  assert.equal(loss(cp(80), cp(-120), 'w'), 200)
  assert.equal(loss(cp(-80), cp(120), 'b'), 200)
  assert.equal(loss(cp(50), cp(-25), 'b'), 0)
  assert.equal(swing({ kind: 'mate', white: 1 }, { kind: 'mate', white: 3 }, 'w').weight, undefined)
})
test('atomic claim, deduplication, checkpoint, pause, expired lease, cancellation, retry, priority', async () => {
  const db = new Store()
  save(db, read('e4 e5'))
  const engine = {
    build: 'a',
    child: true,
    reset() {},
    search() {
      return { kind: 'cp', white: 10 }
    },
  }
  const create = () => Object.assign(new Worker(db, engine), { available: true })
  const w = create()
  const id = w.analyze(1)
  assert.equal(id, w.analyze(1))
  await w.step()
  assert.equal(db.get('select progress from jobs').progress, 1)
  w.change(id, 'pause')
  assert.equal(w.claim(), undefined)
  w.change(id, 'resume')
  w.claim()
  const next = create()
  assert.equal(next.claim(), undefined)
  db.run('update jobs set lease=0')
  await next.step()
  next.change(id, 'cancel')
  assert.equal(db.get('select state from runs').state, 'partial')
  next.change(id, 'retry')
  const second = next.analyze(1, 'deep')
  next.change(second, 'first')
  await next.step()
  assert.equal(db.get('select progress from jobs where id=?', second).progress, 1)
  next.change(second, 'cancel')
  await next.step()
  assert.equal(db.get('select state from runs where id=1').state, 'done')
  db.close()
})
