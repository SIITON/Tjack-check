import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Store, migrations } from '../src/db/store.js'
import { api } from '../src/api.js'
import { Worker } from '../src/queue/worker.js'
import { compare, schedule, record, day, nightKey } from '../../shared/calc.js'
import { portable, restore } from '../src/db/portable.js'
import { summary, stats } from '../src/stats.js'
import { progress } from '../src/progress.js'
import { manual } from '../src/imports/import.js'
import { standings } from '../src/events.js'
const pgn = readFileSync(new URL('../../tests/mate.pgn', import.meta.url), 'utf8')
test('first success, reset, Stockholm midnight, alternate wins and score', () => {
  const a = record('WWWDDLLLLL'.split(''))
  assert.equal(a.score, 0.4)
  assert.equal(a.winRate, 0.3)
  assert.equal(day('2026-03-31T22:30Z'), '2026-04-01')
  assert.equal(nightKey(new Date('2026-03-31T23:30Z'), 22, 5), '2026-03-31')
  assert.deepEqual(schedule('2026-03-31', 1, true), { streak: 2, due: '2026-04-03' })
  assert.equal(schedule('2026-03-31', 3, false).due, '2026-04-01')
  const cp = (raw) => ({ raw, best: String(raw), kind: 'cp' })
  assert.equal(compare(cp(50), cp(20)), 'pass')
  assert.equal(compare(cp(50), cp(90)), 'verify')
  assert.equal(
    compare({ kind: 'mate', raw: 1, best: 'a' }, { kind: 'mate', raw: 5, best: 'b' }),
    'pass',
  )
})
test(
  'real analysis, hidden prompt, first try, inbox, dashboard token scope, origin and portable restore',
  { skip: !process.env.STOCKFISH_PATH },
  async () => {
    const db = new Store(),
      worker = new Worker(db)
    const app = api(worker, { APP_PASSWORD: 'test', DASHBOARD_READ_TOKEN: 'dashboard' }, () => {
      throw Error('Unexpected request')
    })
    const server = app.listen(0, '127.0.0.1')
    const owner = 'Basic ' + Buffer.from('user:test').toString('base64')
    const bearer = 'Bearer dashboard'
    async function call(
      path,
      body,
      status = 200,
      auth = owner,
      method = body ? 'POST' : 'GET',
      origin,
    ) {
      const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method,
        headers: {
          authorization: auth,
          'Content-Type': 'application/json',
          ...(origin ? { origin } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json()
      assert.equal(res.status, status, path + ' ' + JSON.stringify(data).slice(0, 200))
      return data
    }
    try {
      await worker.boot()
      assert.equal(worker.available, true)
      assert.deepEqual(await call('health', null, 200, ''), { ok: true })
      await call('games', null, 401, '')
      await call('games', null, 401, bearer)
      await call('sync', {}, 401, bearer)
      await call('settings', { limit: 1 }, 403, owner, 'PATCH', 'https://invalid')
      await call('dashboard/v1/summary', null, 401)
      await call('missing', null, 404)
      await call('imports/pgn', { pgn, confirm: true })
      await call('games/1/review', { reviewed: true }, 409, owner, 'PATCH')
      await call('games/1/analysis', { preset: 'bad' }, 400)
      await call('games/1/analysis', { preset: 'quick', side: 'w' }, 202)
      while (await worker.step()) {}
      const analysis = await call('games/1/analysis')
      assert.equal(analysis.positions.length, 5)
      assert.equal(analysis.positions[3].kind, 'mate')
      assert.equal(analysis.positions[4].outcome, '0-1')
      assert.equal(analysis.comparisons[2].played.best, 'g2g4')
      assert.equal(analysis.opening.name, "Barnes Opening: Fool's Mate")
      await call('openings', null, 400)
      const personal = await call('openings?player=fixturewhite')
      assert.equal(personal.analysed, 1)
      assert.equal(personal.drills[0].grade, 'blunder')
      assert.equal(personal.drills[0].ply, 3)
      assert.equal(personal.drills[0].fen, db.game(1).plies[1].fen)
      assert.doesNotMatch(JSON.stringify(personal), /g2g4|d8h4|best|played|pv/)
      assert.equal((await call('openings?player=FixtureWhite&side=b')).eligible, 0)
      assert.equal((await call('openings?player=Other')).total, 0)
      await call('openings/replies?player=FixtureWhite', null, 400)
      const replies = await call('openings/replies?player=FixtureWhite&side=w')
      assert.deepEqual(Object.values(replies), [
        { code: 'f2f3', n: 1, total: 1 },
        { code: 'g2g4', n: 1, total: 1 },
      ])
      assert.deepEqual(await call('openings/replies?player=FixtureWhite&side=b'), {})
      assert.equal((await call('games/1/performance?run=' + analysis.run.id)).unavailable, true)
      await call('games/1/performance?run=999', null, 409)
      const request = { run: analysis.run.id, ply: 1 }
      await call('games/1/analysis/compare', { ...request, ply: 4 }, 400)
      await call('games/1/analysis/compare', { ...request, run: 999 }, 409)
      const comparePath = 'games/1/analysis/compare'
      const requested = await call(comparePath, request, 202)
      assert.deepEqual(await call(comparePath, request, 202), requested)
      await worker.step()
      assert.equal((await call('games/1/analysis')).comparisons[1], undefined)
      await worker.step()
      const detailed = await call('games/1/analysis')
      assert.equal(detailed.comparisons[1].played.best, 'e7e5')
      assert.ok(detailed.comparisons[1].best.pv.length)
      assert.deepEqual(detailed.cards, analysis.cards)
      const snap = await call('dashboard/v1/summary', null, 200, bearer)
      assert.equal(snap.metrics.unreviewedGames, 1)
      assert.equal(snap.metrics.duePositions, analysis.cards.length)
      const card = analysis.cards.find((c) => c.ply === 2).card
      assert.ok(!JSON.stringify(snap).includes('Fixture'))
      assert.equal((await call('games?inbox=1')).rows.length, 1)
      assert.equal((await call('games?inbox=1&quality=1')).rows[0].grades, undefined)
      const prompts = await call('practice/due')
      assert.deepEqual(Object.keys(prompts[0]).sort(), ['due', 'fen', 'id', 'side', 'streak'])
      await call('practice/' + card + '/attempts', { move: 'a1a8' }, 400)
      const answer = await call('practice/' + card + '/attempts', { move: 'g2g4' })
      assert.equal(answer.status, 'fail')
      assert.equal(answer.played.kind, 'mate')
      assert.equal(
        (await call('practice/' + card + '/attempts', { move: answer.best.best })).status,
        'pass',
      )
      const alternative = answer.best.best === 'd2d4' ? 'e2e4' : 'd2d4'
      const queued = await call('practice/' + card + '/attempts', { move: alternative }, 202)
      await worker.step()
      const attemptJob = (await call('jobs')).find((j) => j.id === queued.job)
      assert.equal(attemptJob.state, 'done')
      const alternativeResult = await call('attempts/' + attemptJob.payload.attempt)
      assert.equal(alternativeResult.answer.best, alternative)
      assert.equal((await call('practice/' + card + '/attempts', { hint: true })).status, 'hint')
      await call('games/1/review', { reviewed: true }, 200, owner, 'PATCH')
      assert.deepEqual(summary(db).metrics, {
        unreviewedGames: 0,
        duePositions: analysis.cards.length - 1,
      })
      const s = await call('stats?player=FixtureWhite')
      assert.equal(s.overall.covered, 1)
      assert.equal(s.quality.covered, 2)
      assert.equal(s.quality.counts.blunder, 1)
      assert.equal(s.quality.samples.blunder.ply, 3)
      assert.equal(s.quality.phases[0].n, 2)
      const black = await call('stats?player=fixtureblack')
      assert.equal(black.quality.covered, 2)
      assert.equal(black.quality.counts.blunder, 0)
      assert.equal(black.quality.samples.best.side, 'b')
      assert.deepEqual(
        (await call('games?player=fixtureblack&quality=1')).rows[0].grades,
        black.quality.counts,
      )
      const practice = await call('practice/progress')
      assert.equal(practice.xp, 2)
      await call('practice/progress', null, 401, bearer)
      assert.equal(s.practice.passed, 0)
      assert.equal(s.practice.hints, 1)
      const backup = await call('export')
      const copy = new Store()
      restore(new Worker(copy), backup, 'ÅTERSTÄLL')
      assert.deepEqual(stats(copy, { player: 'FixtureWhite' }), s)
      assert.deepEqual(progress(copy), practice)
      copy.close()
      backup.data.plies[0].uci = 'a1b3'
      await call('import', { backup, confirm: 'ÅTERSTÄLL' }, 400)
      assert.equal(db.game(1).plies[0].uci, 'f2f3')
      const originalBackup = db.backup
      db.backup = () => {
        throw Error('disk full')
      }
      assert.throws(() => restore(worker, portable(db), 'ÅTERSTÄLL'), /disk full/)
      db.backup = originalBackup
      assert.equal(db.game(1).reviewed, 1)
    } finally {
      server.close()
      await worker.stop()
      db.close()
    }
  },
)
test('pre-migration, pre-restore, rollback protection and rotation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'efterdrag-'))
  let db = new Store(dir)
  try {
    await manual(db, { pgn, confirm: true })
    const exportData = portable(db)
    restore(new Worker(db), exportData, 'ÅTERSTÄLL')
    db.close()
    db = new Store(dir, [...migrations, 'CREATE TABLE example(x INTEGER)'])
    assert.equal(db.game(1).white, 'FixtureWhite')
    for (let i = 0; i < 32; i++) db.backup()
    const files = readdirSync(join(dir, 'backups'))
    assert.equal(files.length, 32)
    assert.ok(files.some((f) => f.startsWith('before-v' + (migrations.length + 1))))
    assert.ok(files.some((f) => f.startsWith('before-restore')))
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
