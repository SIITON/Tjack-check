import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { Store } from '../src/db/store.js'
import { progress } from '../src/progress.js'
import { phase } from '../src/stats.js'
import { Engine } from '../src/engine/uci.js'
import { replay, splitPGN } from '../src/imports/pgn.js'
import { decision, report, reviewGame } from '../../shared/decisions.js'
import { openingGuide, lines } from '../../shared/openings.js'

const cp = (white, best = 'h2h3') => ({ kind: 'cp', white, best })
test('rank both players, count once, and break a streak on a gap or error', () => {
  const keys = [
    'excellent',
    'excellent',
    'good',
    'good',
    'inaccuracy',
    'inaccuracy',
    'mistake',
    'mistake',
    'blunder',
  ]
  for (const mover of ['w', 'b']) {
    const plies = keys.map(() => ({ mover, uci: 'g2g4' }))
    const marks = [0, 10, 11, 30, 31, 79, 80, 199, 200].map((n, i) =>
      decision(plies[i], 0, [cp(0), cp(mover === 'w' ? -n : n)]),
    )
    assert.deepEqual(
      marks.map((m) => m.grade),
      keys,
    )
    assert.equal(report(plies, marks, mover).longest, 4)
    marks[2] = null
    const tally = report(plies, marks, mover)
    assert.equal(tally.longest, 2)
    assert.equal(tally.covered, 8)
    assert.equal(
      Object.values(tally.counts).reduce((a, b) => a + b),
      8,
    )
    assert.equal(report(plies, marks, mover === 'w' ? 'b' : 'w').total, 0)
    assert.equal(
      decision(plies[0], 0, [cp(0), cp(0)], { best: cp(0), played: cp(mover === 'w' ? -230 : 230) })
        .grade,
      'blunder',
    )
  }
})
test('book lines are legal, require a matching start and prefix, and never hide big losses', () => {
  for (const [, line] of lines) {
    const board = new Chess()
    const moves = line.split(' ').map((san) => board.move(san, { strict: true }))
    assert.equal(openingGuide(DEFAULT_POSITION, moves).length, moves.length)
  }
  const plies = [
    { mover: 'w', san: 'e4', uci: 'e2e4' },
    { mover: 'b', san: 'a6', uci: 'a7a6' },
    { mover: 'w', san: 'Nf3', uci: 'g1f3' },
  ]
  assert.equal(openingGuide(DEFAULT_POSITION, plies).length, 1)
  assert.equal(openingGuide('custom', plies).length, 0)
  assert.equal(reviewGame(DEFAULT_POSITION, plies, [cp(20), cp(11)])[0].grade, 'book')
  assert.equal(reviewGame(DEFAULT_POSITION, plies, [cp(20), cp(-200)])[0].grade, 'blunder')
  assert.equal(reviewGame(DEFAULT_POSITION, plies, [])[0], null)
  assert.equal(phase(DEFAULT_POSITION, 1), 'Öppning')
  assert.equal(phase(DEFAULT_POSITION, 13), 'Mittspel')
  assert.equal(phase('5r1k/6pp/7N/8/8/8/8/K7 b - - 0 1', 1), 'Slutspel')
})
test(
  'Stockfish sees the queen sacrifice, the forced reply and checkmate',
  { skip: !process.env.STOCKFISH_PATH },
  async () => {
    const game = replay(
      splitPGN(
        '[White "Test"]\n[Black "Prov"]\n[Result "1-0"]\n[SetUp "1"]\n[FEN "5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1"]\n\n1. Qg8+ Rxg8 2. Nf7# 1-0',
      )[0],
    )
    const engine = new Engine()
    try {
      await engine.start()
      const pass = []
      for (let i = 0; i <= game.plies.length; i++) pass.push(await engine.search(game, i, 50000))
      const result = reviewGame(game.start, game.plies, pass)
      assert.deepEqual(
        result.map((d) => d.grade),
        ['brilliant', 'other', 'best'],
      )
      assert.equal(result[0].best.best, 'c4g8')
      assert.equal(report(game.plies, result, 'w').longest, 2)
      assert.notEqual(decision({ ...game.plies[0], san: 'Qxg8+' }, 0, pass).grade, 'brilliant')
      assert.notEqual(decision(game.plies[0], 0, [pass[0], cp(50)]).grade, 'brilliant')
      assert.notEqual(
        decision(game.plies[0], 0, [{ ...pass[0], pv: ['c4g8'] }, pass[1]]).grade,
        'brilliant',
      )
    } finally {
      await engine.close()
    }
  },
)
test('XP is durable, local to the Stockholm date, unique per position and reveal-safe', () => {
  const db = new Store()
  try {
    for (let i = 1; i <= 7; i++) db.run('INSERT INTO cards(id,key) VALUES(?,?)', i, String(i))
    const record = (card, stamp, status) =>
      db.run('INSERT INTO attempts(card,stamp,status) VALUES(?,?,?)', card, stamp, status)
    const at = '2026-03-30T06:00:00.000Z'
    assert.equal(progress(db, at).streak, 0)
    record(1, '2026-03-28T22:45:00.000Z', 'pass')
    record(1, '2026-03-28T23:15:00.000Z', 'fail')
    record(1, '2026-03-29T21:59:00.000Z', 'pass')
    record(1, '2026-03-29T22:00:00.000Z', 'hint')
    record(1, at, 'pass')
    record(2, at, 'verify')
    for (let i = 2; i <= 5; i++) record(i, at, 'pass')
    record(6, at, 'fail')
    record(6, at, 'pass')
    record(7, '2026-04-04T10:00:00.000Z', 'pass')
    const p = progress(db, at)
    assert.deepEqual(p.daily, { tried: 5, solved: 4, xp: 42 })
    assert.equal(p.xp, 54)
    assert.equal(p.level, 2)
    assert.equal(p.streak, 3)
    assert.deepEqual(
      p.week.map((d) => d.tried),
      [0, 0, 0, 0, 1, 1, 5],
    )
    assert.equal(progress(db, '2026-03-31T12:00:00.000Z').streak, 3)
    assert.equal(progress(db, '2026-04-01T12:00:00.000Z').streak, 0)
  } finally {
    db.close()
  }
})
