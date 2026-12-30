import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { Store, migrations } from '../src/db/store.js'
import { portable, restore } from '../src/db/portable.js'
import { Worker } from '../src/queue/worker.js'
import { api } from '../src/api.js'
import { checkpoint, createRun } from '../src/engine/analysis.js'
import { manual } from '../src/imports/import.js'
import { training, openingAttempt, finishLesson, coachAward } from '../src/training.js'
import { progress } from '../src/progress.js'
import { repertoire } from '../../shared/repertoire.js'
import { endgames } from '../../shared/endgames.js'
import { seed, append } from '../src/coach-state.js'

test('all endgames replay, reward only complete lines and restore outside opening mastery', (t) => {
  const db = new Store()
  t.after(() => db.close())
  const worker = new Worker(db)
  for (const { id, fen, solution, tips } of endgames) {
    const role = new Chess(fen).turn()
    const ctx = seed({ setup: id, side: role, elo: 1800 })
    const moves = []
    for (const code of solution) {
      assert.equal(ctx.board.isGameOver(), false, id)
      const m = append(ctx, code)
      if (m.color === role) moves.push(m.lan)
    }
    assert.equal(tips.length, moves.length, id)
    if (['end-wall', 'end-net', 'end-box', 'end-rook'].includes(id))
      assert.equal(ctx.board.isCheckmate(), true, id)
    if (['end-square', 'end-behind'].includes(id)) assert.equal(ctx.board.isDraw(), true, id)
    const data = { id, moves, role, memory: false }
    assert.throws(() => finishLesson(db, { ...data, role: 'both' }))
    assert.throws(() => finishLesson(db, { ...data, moves: moves.slice(1) }))
    assert.equal(finishLesson(db, data).xp, 3)
    assert.equal(finishLesson(db, { ...data, memory: true }).xp, 9)
    assert.equal(finishLesson(db, { ...data, memory: true }).xp, 0)
  }
  const saved = portable(db)
  restore(worker, saved, 'ÅTERSTÄLL')
  assert.equal(progress(db).phases.end, endgames.length * 12)
  assert.equal(progress(db).phases.opening, 0)
  assert.deepEqual(training(db, 'Local').mastery, [])
})

const player = 'Synthetic'
const pgn =
  '[White "Synthetic"]\n[Black "Local"]\n[Result "1-0"]\n\n1.a3 a6 2.b3 b6 3.c3 c6 4.d3 d6 5.e3 e6 1-0'
const at = '2026-03-29T21:59:59.000Z'
const midnight = '2026-03-29T22:00:00.000Z'
const lesson = { id: 'guide1', role: 'w', moves: ['e2e4'], memory: false }
function store(t) {
  const db = new Store()
  t.after(() => db.close())
  return db
}

// Synthetic exact lines keep these tests independent of engine version and speed.
function analyse(db, best = 'h2h4') {
  const game = db.game(1)
  const run = createRun(db, game, 'quick', 'w', { id: 'fixture' })
  for (let i = 0; i <= game.plies.length; i++) {
    const board = new Chess(i ? game.plies[i - 1].fen : game.start)
    const code = i % 2 ? game.plies[i].uci : best
    const m = board.move({ from: code.slice(0, 2), to: code.slice(2) })
    const white = i % 2 ? -220 : 0
    checkpoint(
      db,
      run,
      i,
      '',
      { kind: 'cp', white, raw: Math.abs(white), best: code, pv: [code], san: [m.san] },
      1,
    )
  }
  db.run("UPDATE runs SET state='done' WHERE id=?", run)
  return run
}

test('daily challenges pin three positions, rotate at Stockholm midnight and reward only a first legal try', async (t) => {
  const db = store(t)
  await manual(db, { pgn, confirm: true })
  assert.equal(training(db, player, at).daily.items.length, 0)
  const run = analyse(db)
  const { today, daily } = training(db, player, at)
  assert.equal(today, '2026-03-29')
  assert.equal(daily.items.length, 3)
  assert.equal(training(db, 'Local', at).daily.items.length, 0)
  assert.doesNotMatch(JSON.stringify(daily), /h2h4|best|pv|played/)
  assert.deepEqual(training(db, 'SYNTHETIC', at).daily, daily)
  const args = { day: today, player, run, ply: daily.items[0].ply, move: 'h2h4' }
  assert.throws(() => openingAttempt(db, { ...args, move: 'h2h6' }, at), /tillåtet/)
  assert.throws(() => openingAttempt(db, { ...args, player: 'Local' }, at), /utmaning/)
  assert.throws(() => openingAttempt(db, { ...args, ply: 9 }, at), /utmaning/)
  assert.deepEqual(openingAttempt(db, args, at), {
    first: true,
    correct: true,
    status: 'pass',
    xp: 10,
  })
  assert.equal(openingAttempt(db, { ...args, day: undefined }, at).xp, 0)
  const revealed = { ...args, ply: daily.items[1].ply }
  assert.equal(openingAttempt(db, { ...revealed, move: null }, at).status, 'hint')
  assert.deepEqual(openingAttempt(db, revealed, at), {
    first: false,
    correct: true,
    status: 'hint',
    xp: 0,
  })
  assert.equal(
    openingAttempt(db, { ...args, ply: daily.items[2].ply, day: undefined, move: 'h2h3' }, at).xp,
    2,
  )
  const result = training(db, player, at)
  assert.equal(result.daily.xp, 12)
  assert.equal(result.daily.done, 3)
  assert.equal(result.daily.solved, 1)
  assert.equal(result.phases.opening, 12)
  assert.equal(result.mastery[0].tries, 3)
  assert.equal(result.mastery[0].percent, 11)
  assert.equal(result.mastery[0].weak, true)
  const next = analyse(db, 'g2g4')
  assert.deepEqual(training(db, player, at), result)
  assert.throws(() => openingAttempt(db, args, midnight), /utmaning/)
  const fresh = training(db, player, midnight)
  assert.equal(fresh.daily.done, 0)
  assert.equal(fresh.daily.items[0].run, next)
  assert.equal(fresh.daily.items[0].ply, 7)
  const again = openingAttempt(db, { player, run: next, ply: args.ply, move: 'g2g4' }, midnight)
  assert.equal(again.xp, 10)
  assert.equal(progress(db, midnight).streak, 2)
})

test('a revised game cannot silently replace today’s pinned position or change its player', async (t) => {
  const db = store(t)
  const original = '[Link "https://www.chess.com/game/live/90001"]\n' + pgn
  await manual(db, { pgn: original, confirm: true })
  const run = analyse(db)
  const { today, daily } = training(db, player, at)
  const revised = original
    .replace('a3', 'a4')
    .replace('Local', 'Guest')
    .replace('Synthetic', 'Another')
  const result = await manual(db, { pgn: revised, confirm: true })
  assert.equal(result.rows[0].status, 'revised')
  assert.deepEqual(training(db, player, at).daily, daily)
  const request = { player, run, ply: 3, move: 'h2h4' }
  assert.throws(() => openingAttempt(db, request, at), /övning/)
  assert.equal(openingAttempt(db, { ...request, day: today }, at).xp, 10)
  const copy = store(t)
  restore(new Worker(copy), portable(db), 'ÅTERSTÄLL')
  assert.deepEqual(training(copy, player, at), training(db, player, at))
  assert.equal(training(copy, player, midnight).daily.items.length, 0)
})

test('lessons validate the whole line and limit overlapping guide, catalogue and memory rewards', (t) => {
  const db = store(t)
  assert.equal(finishLesson(db, lesson, at).xp, 3)
  const catalogue = repertoire.find((r) => r.line === 'e4 e5')
  assert.equal(finishLesson(db, { ...lesson, id: catalogue.id }, at).xp, 0)
  const memory = { ...lesson, memory: true }
  assert.equal(finishLesson(db, memory, at).xp, 9)
  assert.equal(finishLesson(db, memory, at).xp, 0)
  assert.throws(() => finishLesson(db, { ...memory, role: 'both' }, at), /varianten/)
  assert.throws(() => finishLesson(db, { ...memory, moves: ['d2d4'] }, at), /varianten/)
  assert.throws(() => finishLesson(db, { ...memory, id: 'pawn' }, at), /övning/)
  assert.throws(
    () => finishLesson(db, { ...memory, id: 'guide0', role: 'b', moves: [] }, at),
    /övning/,
  )
  assert.equal(finishLesson(db, memory, midnight).xp, 12)
  assert.equal(finishLesson(db, lesson, midnight).xp, 0)
  const profile = training(db, player, midnight)
  assert.equal(profile.mastery[0].days, 2)
  assert.equal(profile.mastery[0].memory, 2)
  assert.equal(profile.mastery[0].guided, 1)
  assert.equal(profile.mastery[0].percent, 40)
  assert.equal(profile.xp, 24)
})

test('coach phases and XP have a single per-day cap, separate from archive metrics', (t) => {
  const db = store(t)
  db.run("INSERT INTO coach VALUES(1,?,?,'active','{}')", at, at)
  const input = { id: 1, ply: 1, phase: 'opening', label: 'Sicilian Defense', correct: true }
  assert.equal(coachAward(db, input, at), 3)
  assert.equal(coachAward(db, input, midnight), 0)
  assert.equal(coachAward(db, { ...input, phase: 'middle', ply: 3 }, at), 3)
  for (let ply = 5; ply <= 55; ply += 2) coachAward(db, { ...input, phase: 'end', ply }, at)
  assert.equal(coachAward(db, { ...input, ply: 57, correct: false }, at), 0)
  assert.deepEqual(progress(db, at).phases, { practice: 0, opening: 3, middle: 3, end: 54 })
  assert.equal(coachAward(db, { ...input, ply: 59, correct: false }, midnight), 1)
  const profile = training(db, player, midnight)
  assert.equal(profile.mastery[0].coach, 3)
  assert.equal(profile.mastery[0].xp, 4)
  assert.equal(profile.level, 2)
  assert.equal(db.get('SELECT count(*) n FROM games').n, 0)
})

test('v1 sqlite and portable upgrades preserve games, v2 restores drills and rejects tampering before replacement', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'efterdrag-training-'))
  let db = new Store(dir, migrations.slice(0, 1))
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await manual(db, { pgn, confirm: true })
  db.close()
  db = new Store(dir)
  assert.equal(db.get('PRAGMA user_version').user_version, 2)
  assert.ok(readdirSync(join(dir, 'backups')).some((s) => s.startsWith('before-v2-')))
  assert.equal(db.game(1).white, player)
  const run = analyse(db)
  const { today } = training(db, player, at)
  openingAttempt(db, { player, day: today, run, ply: 1, move: 'h2h4' }, at)
  finishLesson(db, lesson, at)
  finishLesson(db, { ...lesson, memory: true }, at)
  const backup = portable(db)
  assert.equal(backup.version, 2)
  const copy = store(t)
  const worker = new Worker(copy)
  const replace = (b) => restore(worker, b, 'ÅTERSTÄLL')
  replace(backup)
  const expected = training(db, player, at)
  assert.deepEqual(training(copy, player, at), expected)
  for (const corrupt of [
    (b) => (b.data.openingTries[0].status = 'fail'),
    (b) => (b.data.dailyDrills[0].key = 'other'),
    (b) => (b.data.lessonTries[0].xp = 12),
    (b) => (b.version = 1),
    (b) => delete b.data.coach,
  ]) {
    const bad = structuredClone(backup)
    corrupt(bad)
    assert.throws(() => replace(bad), /ogiltig/)
    assert.deepEqual(training(copy, player, at), expected)
  }
  const old = structuredClone(backup)
  old.version = 1
  for (const k of ['coach', 'coachMoves', 'dailyDrills', 'openingTries', 'lessonTries'])
    delete old.data[k]
  replace(old)
  assert.equal(copy.game(1).white, player)
  assert.equal(progress(copy, at).xp, 0)
})

test('training endpoints require owner access and never trust client XP or an answer', async (t) => {
  const db = store(t)
  await manual(db, { pgn, confirm: true })
  const run = analyse(db)
  const server = api(new Worker(db), {
    APP_PASSWORD: 'test',
    DASHBOARD_READ_TOKEN: 'dashboard',
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const owner = 'Basic ' + Buffer.from('user:test').toString('base64')
  const call = (path, body, authorization = owner) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/training' + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await call('?player=' + player, undefined, 'Bearer dashboard')).status, 401)
  const profile = await (await call('?player=' + player)).json()
  const answer = await (
    await call('/attempt', {
      player,
      run,
      day: profile.today,
      ply: 1,
      move: 'h2h3',
      xp: 999,
      correct: true,
    })
  ).json()
  assert.deepEqual(answer, { correct: false, status: 'fail', first: true, xp: 2 })
  assert.equal((await (await call('/lesson', lesson)).json()).xp, 3)
})
