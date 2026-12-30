import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { api } from '../src/api.js'
import { Store } from '../src/db/store.js'
import { Worker } from '../src/queue/worker.js'
import { play, replay, splitPGN } from '../src/imports/pgn.js'
import { repertoire } from '../../shared/repertoire.js'
import { course } from '../../shared/coach.js'

const start = { setup: 'standard', elo: 1400, side: 'w' }
const turn = (ply, move) => ({ action: 'move', ply, move })
const credentials = 'Basic ' + Buffer.from('local:fixture').toString('base64')

async function localServer(dir) {
  const db = new Store(dir)
  const worker = new Worker(db)
  const server = api(worker, { APP_PASSWORD: 'fixture', DASHBOARD_READ_TOKEN: 'dashboard' }, () => {
    throw Error('Unexpected archive request')
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const host = 'http://127.0.0.1:' + server.address().port + '/api/'
  const request = (path, body, auth = credentials) =>
    fetch(host + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: auth, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
  async function call(path, body, status = 200) {
    const res = await request(path, body)
    const data = await res.json()
    assert.equal(res.status, status, path + ' ' + JSON.stringify(data).slice(0, 180))
    return data
  }
  async function close() {
    await Promise.all([new Promise((resolve) => server.close(resolve)), worker.stop()])
    db.close()
  }
  return { db, worker, request, call, close }
}

function verifyTurns(game) {
  const b = new Chess(game.start)
  assert.equal(game.ply, game.turns.length)
  for (const t of game.turns) {
    assert.equal(t.number, b.moveNumber())
    assert.equal(t.mover, b.turn())
    if (t.mover === game.side || game.result) play(new Chess(b.fen()), t.best)
    else assert.equal(t.best, undefined)
    assert.equal(t.san, play(b, t.code).san)
    assert.equal(t.fen, b.fen())
    assert.equal(
      t.wdl.reduce((s, n) => s + n),
      1000,
    )
  }
  if (!game.result) assert.equal(b.turn(), game.side)
  return b
}

test('only owner-created coach sessions accept moves, never arbitrary positions', async (t) => {
  const { call, request, close } = await localServer()
  t.after(close)
  assert.equal((await request('coach', start, 'Bearer dashboard')).status, 401)
  const terminal = repertoire.find((r) => r.line === 'f3 e5 g4 Qh4#')
  for (const patch of [
    { fen: DEFAULT_POSITION },
    { plies: [] },
    { setup: DEFAULT_POSITION },
    { setup: 'guide99' },
    { setup: String(terminal.id) },
    { setup: '../' },
    { side: 'both' },
    { elo: '1400' },
    { elo: 800 },
    { elo: '1400\nquit' },
  ])
    await call('coach', { ...start, ...patch }, 400)
  await call('coach/0', null, 400)
  await call('coach/1000', null, 404)
  await call('coach?page=-1', null, 400)
  await call('coach', start, 503)
  assert.equal((await call('coach')).total, 0)
})

test('coach repetition uses full history and the draw is final', async (t) => {
  const { worker, call, close } = await localServer()
  t.after(close)
  const cycle = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
  worker.coach = async (g, elo) => {
    const best = cycle[g.plies.length % cycle.length]
    return { kind: 'cp', white: 0, best, wdl: [20, 960, 20], move: elo ? best : undefined }
  }
  let game = await call('coach', start, 201)
  const path = 'coach/' + game.id
  for (const ply of [0, 2, 4, 6]) game = await call(path, turn(ply, cycle[ply % 4]))
  assert.equal(verifyTurns(game).isThreefoldRepetition(), true)
  assert.equal(game.result, '1/2-1/2')
  assert.equal(game.reason, 'repetition')
  assert.equal(game.report.w.total, 4)
  assert.equal(game.report.b.counts.other, 1)
  assert.equal(game.report.b.longest, 3)
  assert.deepEqual(game.turns.at(-1).wdl, [0, 1000, 0])
  await call(path, turn(8, 'e2e4'), 409)
  await call(path, { action: 'hint', ply: 8 }, 409)
  assert.deepEqual(await call(path), game)
})

test(
  'a saved checkpoint precedes the bot reply, retries are assisted and kept moves count once',
  { skip: !process.env.STOCKFISH_PATH },
  async (t) => {
    const { db, worker, call, close } = await localServer()
    t.after(close)
    await worker.boot()
    const search = worker.coach.bind(worker)
    let replies = 0
    worker.coach = (g, elo, only) => {
      if (elo) replies++
      return search(g, elo, only)
    }
    const path = 'coach/' + (await call('coach', start, 201)).id
    const act = (action, move = 'g2g4', ply = 0) => ({ action, move, ply })
    const waiting = await call(path, act('check'))
    assert.equal(waiting.draft.warn, true)
    assert.ok(waiting.draft.reply.length)
    assert.equal(waiting.draft.code, 'g2g4')
    assert.equal(waiting.ply, 0)
    assert.equal(waiting.xp, 0)
    assert.equal(replies, 0)
    assert.equal(db.get('select count(*) n from coachMoves').n, 0)
    assert.deepEqual(await call(path), waiting)
    await call(path, act('keep', 'a2a3'), 409)
    await call(path, act('move'), 409)
    await call(path, act('retry', 'g1f3'), 409)
    const backup = await call('export')
    const bad = structuredClone(backup)
    const saved = JSON.parse(bad.data.coach[0].data)
    saved.draft.assessment.line = ['d8d1']
    bad.data.coach[0].data = JSON.stringify(saved)
    await call('import', { backup: bad, confirm: 'ÅTERSTÄLL' }, 400)
    await call('import', { backup, confirm: 'ÅTERSTÄLL' })
    assert.deepEqual(await call(path), waiting)
    const reset = await call(path, act('retry'))
    assert.equal(reset.draft, undefined)
    assert.equal(reset.retried, true)
    assert.equal(reset.hint, undefined)
    await call(path, act('keep'), 409)
    const chosen = waiting.draft.idea[0]
    const ready = await call(path, act('inspect', chosen))
    assert.equal(ready.draft.warn, false)
    assert.equal(replies, 0)
    const next = await call(path, act('keep', chosen))
    assert.equal(next.ply, 2)
    assert.equal(replies, 1)
    assert.equal(next.xp, 0)
    assert.equal(next.turns[0].hint, true)
    assert.equal(next.turns[1].best, undefined)
    assert.equal(next.turns[0].idea, undefined)
    assert.equal(next.report, undefined)
    const other = 'coach/' + (await call('coach', start, 201)).id
    await call(other, act('check'))
    const kept = await call(other, act('keep'))
    assert.equal(kept.xp, 1)
    await call(other, act('keep'), 409)
    assert.equal(replies, 2)
    const done = await call(other, { action: 'resign', ply: 2 })
    assert.equal(done.report.w.counts[waiting.draft.grade], 1)
    assert.equal(done.report.b.covered, 1)
    assert.deepEqual(done.turns[0].reply, waiting.draft.reply)
    assert.equal(db.get('select count(*) n from coachMoves').n, 1)
  },
)

test(
  'native coach keeps concurrent moves atomic and never awards hinted moves',
  {
    skip: !process.env.STOCKFISH_PATH,
  },
  async (t) => {
    const { db, worker, call, request, close } = await localServer()
    t.after(close)
    await worker.boot()
    const game = await call('coach', start, 201)
    const path = 'coach/' + game.id
    assert.equal(game.start, DEFAULT_POSITION)
    assert.equal(
      game.initial.reduce((s, n) => s + n),
      1000,
    )
    assert.equal(game.phase, 'opening')
    assert.equal(game.hint, undefined)
    assert.equal(game.best, undefined)
    assert.deepEqual(game.turns, [])
    await call(path + '/pgn', null, 409)
    for (const body of [
      turn(0, 'e7e5'),
      turn(0, 'e2e5'),
      turn(0, 'e2e4\nquit'),
      turn(0, []),
      { ...turn(0, 'e2e4'), fen: DEFAULT_POSITION },
      { action: 'hint', ply: 0, best: 'a2a3' },
    ])
      await call(path, body, 400)
    db.set('preferences', { paused: true })
    await call(path, turn(0, 'e2e4'), 409)
    assert.deepEqual(await call(path), game)
    db.set('preferences', { paused: false })
    const replies = await Promise.all(['e2e4', 'd2d4'].map((m) => request(path, turn(0, m))))
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409])
    await replies.find((r) => !r.ok).json()
    const active = await replies.find((r) => r.ok).json()
    assert.equal(active.ply, 2)
    assert.ok([1, 3].includes(active.xp))
    assert.equal(active.turns[0].phase, 'opening')
    assert.equal(active.turns[0].hint, false)
    assert.equal(active.turns[0].xp, active.xp)
    await call(path, turn(0, 'd2d4'), 409)
    const board = verifyTurns(active)
    const hint = await call(path, { action: 'hint', ply: 2 })
    play(board, hint.hint)
    assert.equal((await call(path)).hint, hint.hint)
    const helped = await call(path, turn(2, hint.hint))
    verifyTurns(helped)
    assert.equal(helped.hint, undefined)
    assert.equal(helped.turns[2].best, hint.hint)
    assert.equal(helped.turns[2].hint, true)
    assert.equal(helped.turns[2].xp, 0)
    assert.equal(helped.xp, active.xp)
    assert.equal((await call('practice/progress')).phases.opening, active.xp)
    assert.equal(db.get('SELECT count(*) n FROM coachMoves').n, 1)
    const black = await call('coach', { ...start, side: 'b' }, 201)
    assert.equal(black.ply, 1)
    assert.equal(black.xp, 0)
    verifyTurns(black)
    const resigned = await call('coach/' + black.id, { action: 'resign', ply: 1 })
    assert.equal(resigned.result, '1-0')
    assert.equal(resigned.reason, 'resign')
  },
)

test(
  'native starts include the chosen opening prefix and credit the actual phase',
  {
    skip: !process.env.STOCKFISH_PATH,
  },
  async (t) => {
    const { worker, request, call, close } = await localServer()
    t.after(close)
    await worker.boot()
    for (const [setup, side, phase] of [
      ['guide5', 'b', 'opening'],
      ['middle', 'w', 'middle'],
      ['pawn', 'w', 'end'],
      ['rook', 'w', 'end'],
    ]) {
      const game = await call('coach', { setup, side, elo: 1800 }, 201)
      const preset = course(setup)
      const board = new Chess(preset.fen)
      if (preset.line) for (const san of preset.line.split(' ')) board.move(san)
      assert.equal(game.start, board.fen())
      assert.equal(game.phase, phase)
      const path = 'coach/' + game.id
      const active = await call(path, turn(0, board.moves({ verbose: true })[0].lan))
      assert.equal(active.turns[0].phase, phase)
      assert.ok(active.xp > 0)
      const after = verifyTurns(active)
      const finished = await call(path, { action: 'resign', ply: active.ply })
      const pgn = await (await request(path + '/pgn')).text()
      const exported = replay(splitPGN(pgn)[0])
      assert.equal(exported.start, preset.fen || DEFAULT_POSITION)
      assert.equal(exported.plies.length, board.history().length + active.ply)
      assert.equal(exported.plies.at(-1).fen, after.fen())
      assert.equal(exported.result, finished.result)
    }
    const { phases } = await call('practice/progress')
    assert.ok(phases.opening && phases.middle && phases.end)
    assert.equal(phases.practice, 0)
  },
)

test(
  'coach grades the queen sacrifice as Brilliant without exposing the mating line',
  { skip: !process.env.STOCKFISH_PATH },
  async (t) => {
    const { worker, call, close } = await localServer()
    t.after(close)
    await worker.boot()
    const fresh = await call('coach', { ...start, setup: 'sacrifice' }, 201)
    const path = 'coach/' + fresh.id
    assert.doesNotMatch(JSON.stringify(fresh), /c4g8|Qg8|f8g8|Rxg8/)
    const active = await call(path, turn(0, 'c4g8'))
    assert.equal(active.turns[0].grade, 'brilliant')
    assert.equal(active.turns[0].xp, 3)
    assert.equal(active.turns[1].san, 'Rxg8')
    assert.doesNotMatch(JSON.stringify(active), /h6f7|Nf7|"pv"/)
    const backup = await call('export')
    const stored = JSON.parse(backup.data.coach[0].data)
    assert.deepEqual(stored.initial.pv, ['c4g8', 'f8g8'])
    assert.deepEqual(stored.initial.san, ['Qg8+', 'Rxg8'])
    for (const change of [
      { pv: ['c4g8', 'f8f6'] },
      { san: ['Qg8+', 'Rg8'] },
      { pv: ['c4g8', 'f8g8', 'h6f7'], san: ['Qg8+', 'Rxg8', 'Nf7#'] },
      { san: undefined },
      { kind: 'cp' },
    ]) {
      const bad = structuredClone(backup)
      bad.data.coach[0].data = JSON.stringify({
        ...stored,
        initial: { ...stored.initial, ...change },
      })
      await call('import', { backup: bad, confirm: 'ÅTERSTÄLL' }, 400)
    }
    await call('import', { backup, confirm: 'ÅTERSTÄLL' })
    assert.deepEqual(await call(path), active)
    const won = await call(path, turn(2, 'h6f7'))
    assert.equal(won.reason, 'mate')
    assert.deepEqual(
      won.turns.map((m) => m.san),
      ['Qg8+', 'Rxg8', 'Nf7#'],
    )
  },
)

test(
  'mate, PGN, restart and staged restore keep training out of the game archive',
  {
    skip: !process.env.STOCKFISH_PATH,
  },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'efterdrag-coach-'))
    let app
    try {
      app = await localServer(dir)
      await app.worker.boot()
      const session = await app.call('coach', start, 201)
      const activePath = 'coach/' + session.id
      await app.call(activePath, { action: 'hint', ply: 0 })
      const active = await app.call(activePath, turn(0, 'e2e4'))
      assert.equal(active.ply, 2)
      assert.equal(active.xp, 0)
      const fresh = await app.call('coach', { ...start, setup: 'mate' }, 201)
      const path = 'coach/' + fresh.id
      const won = await app.call(path, turn(0, 'h1h8'))
      assert.ok(verifyTurns(won).isCheckmate())
      assert.equal(won.result, '1-0')
      assert.equal(won.reason, 'mate')
      assert.equal(won.turns[0].grade, 'best')
      assert.equal(won.xp, 3)
      assert.deepEqual(won.turns[0].wdl, [1000, 0, 0])
      await app.call(path, turn(0, 'h1h8'), 409)
      const download = await app.request(path + '/pgn')
      assert.match(download.headers.get('content-disposition'), /training-\d+\.pgn/)
      const parsed = replay(splitPGN(await download.text())[0])
      assert.equal(parsed.start, won.start)
      assert.equal(parsed.plies[0].san, 'Rh8#')
      const backup = await app.call('export')
      assert.equal(backup.data.coach.length, 2)
      assert.equal(backup.data.coachMoves.length, 1)
      await app.close()
      app = null
      app = await localServer(dir)
      assert.deepEqual(await app.call(path), won)
      assert.deepEqual(await app.call(activePath), active)
      await app.call(activePath, { action: 'resign', ply: 2 })
      await app.call('import', { backup, confirm: 'ÅTERSTÄLL' })
      assert.deepEqual(await app.call(activePath), active)
      assert.deepEqual(await app.call(path), won)
      for (const corrupt of [
        (d) => {
          d.moves[0].code = 'e2e4'
        },
        (d) => {
          d.moves[0].assessment.wdl = [0, 0, 1000]
        },
        (d) => {
          d.moves[0].assessment.wdl = '1000,0,0'
        },
        (d) => {
          d.moves[0].xp = 1
        },
      ]) {
        const bad = structuredClone(backup)
        const row = bad.data.coach.find((c) => c.id === won.id)
        const d = JSON.parse(row.data)
        corrupt(d)
        row.data = JSON.stringify(d)
        await app.call('import', { backup: bad, confirm: 'ÅTERSTÄLL' }, 400)
      }
      assert.deepEqual(await app.call(path), won)
      assert.equal((await app.call('coach')).total, 2)
      assert.equal((await app.call('practice/progress')).phases.end, 3)
      assert.equal((await app.call('games')).total, 0)
      assert.equal((await app.call('stats')).quality.covered, 0)
      assert.equal((await app.call('settings')).unreviewedGames, 0)
      for (const table of [
        'games',
        'revisions',
        'plies',
        'runs',
        'attempts',
        'cards',
        'jobs',
        'aliases',
      ])
        assert.equal(app.db.get('SELECT count(*) n FROM ' + table).n, 0)
    } finally {
      await app?.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
