import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { Store } from '../src/db/store.js'
import { Engine, exact, coachLevels } from '../src/engine/uci.js'
import { Worker } from '../src/queue/worker.js'
import { play } from '../src/imports/pgn.js'

const game = (...moves) => ({ start: DEFAULT_POSITION, plies: moves.map((uci) => ({ uci })) })
const mate = game('f2f3', 'e7e5', 'g2g4')

test('coach WDL uses an exact principal line and White perspective regardless of turn', () => {
  const b = new Chess()
  b.move('e4')
  const good = 'info depth 5 score cp -32 wdl 30 900 70 nodes 860 pv c7c5'
  const bound = 'info depth 6 score cp -30 lowerbound wdl 50 920 30 nodes 1000 pv c7c5'
  const score = exact([good, bound], 'c7c5', b)
  assert.equal(score.white, 32)
  assert.deepEqual(score.wdl, [70, 900, 30])
  assert.equal(exact([good.replace('900', '899')], 'c7c5', b).wdl, undefined)
  assert.equal(exact([bound], 'c7c5', b).kind, 'unknown')
})

test('a failed limited search restores engine options before any further work', async () => {
  const engine = new Engine()
  const commands = []
  engine.child = true
  engine.limits = { min: 1320, max: 3190, default: 1320 }
  engine.send = (line) => commands.push(line)
  let queries = 0
  engine.exchange = async (command) => {
    commands.push(command)
    if (command === 'isready') return ['readyok']
    if (queries++) throw Error('failed search')
    return ['info depth 5 score cp 5 wdl 4 995 1 nodes 1000 pv e2e4', 'bestmove e2e4']
  }
  await assert.rejects(engine.coach(game(), 1800), /failed search/)
  assert.equal(queries, 2)
  assert.ok(commands.includes('setoption name UCI_Elo value 1800'))
  assert.deepEqual(commands.slice(-4), [
    'setoption name UCI_LimitStrength value false',
    'setoption name UCI_Elo value 1320',
    'setoption name UCI_ShowWDL value false',
    'isready',
  ])
  const n = commands.length
  await assert.rejects(engine.coach(game(), '1800\nquit'), { status: 400 })
  await assert.rejects(engine.coach(game('e2e4\nquit'), 1400))
  const invalid = { ...game(), start: '4k3/8/8/8/4R3/8/8/K7 w - - 0 1' }
  await assert.rejects(engine.coach(invalid, 1800), { status: 400 })
  await assert.rejects(engine.coach(game('f2f3', 'e7e5', 'g2g4', 'd8h4'), 2200), { status: 409 })
  assert.equal(commands.length, n)
})

test('queued coach turns preempt the next job only at a work boundary', async (t) => {
  const db = new Store()
  t.after(() => db.close())
  const gate = Promise.withResolvers()
  const order = []
  const engine = {
    child: true,
    async coach(_, elo) {
      order.push(elo)
      await Promise.resolve()
      order.push(-elo)
      return elo
    },
  }
  const w = new Worker(db, engine)
  await assert.rejects(w.coach(game()), { status: 503 })
  w.available = true
  w.handlers.sync = async (ctx, job) => {
    order.push('job')
    await gate.promise
    order.push('checkpoint')
    ctx.advance(job)
  }
  const id = w.enqueue('sync', 'fixture', {}, 2)
  const step = w.step()
  const turns = [600, 1000, 1400, 1800].map((n) => w.coach(game(), n))
  await assert.rejects(w.coach(game()), { status: 429 })
  assert.equal(w.running, id)
  assert.deepEqual(order, ['job'])
  gate.resolve()
  await step
  assert.deepEqual(await Promise.all(turns), [600, 1000, 1400, 1800])
  assert.deepEqual(order, ['job', 'checkpoint', 600, -600, 1000, -1000, 1400, -1400, 1800, -1800])
  assert.equal(w.running, false)
  assert.equal(w.last, null)
  assert.equal(db.get('SELECT count(*) n FROM jobs').n, 1)
  assert.equal(db.get('SELECT progress FROM jobs').progress, 1)
  await w.step()
  assert.equal(db.get('SELECT state FROM jobs').state, 'done')
  db.set('preferences', { paused: true })
  await assert.rejects(w.coach(game()), { status: 409 })
})

test('shutdown rejects both active and waiting coach requests', async (t) => {
  const db = new Store()
  t.after(() => db.close())
  const gate = Promise.withResolvers()
  const w = new Worker(db, {
    coach: () => gate.promise,
    close: () => gate.resolve(),
  })
  w.available = true
  const check = () => assert.rejects(w.coach(game(), 1800), { status: 503 })
  await Promise.all([check(), check(), w.stop()])
  assert.equal(w.running, false)
  assert.equal(w.coachQueue.length, 0)
})

test(
  'native Stockfish can play all levels and still analyse with full strength',
  {
    skip: !process.env.STOCKFISH_PATH,
  },
  async (t) => {
    const db = new Store()
    const w = new Worker(db)
    t.after(async () => {
      await w.stop()
      db.close()
    })
    await w.boot()
    assert.equal(w.available, true)
    assert.deepEqual(w.engine.limits, { min: 1320, max: 3190, default: 1320 })
    const scores = []
    for (const level of coachLevels) {
      const report = await w.coach(game('e2e4'), level)
      assert.equal(
        report.wdl.reduce((a, b) => a + b),
        1000,
      )
      assert.equal(report.kind, 'cp')
      assert.equal(report.pv, undefined)
      assert.equal(report.san, undefined)
      for (const code of [report.move, report.best]) {
        const b = new Chess()
        b.move('e4')
        play(b, code)
      }
      scores.push(report.white)
    }
    assert.equal(new Set(scores).size, 1)
    assert.deepEqual(await w.coach(mate), {
      best: 'd8h4',
      white: -1,
      kind: 'mate',
      wdl: [0, 0, 1000],
      pv: ['d8h4'],
      san: ['Qh4#'],
      line: ['d8h4'],
    })
    const analysis = await w.engine.search(mate, 3, 'mate')
    assert.equal(analysis.best, 'd8h4')
    assert.equal(analysis.wdl, undefined)
  },
)
