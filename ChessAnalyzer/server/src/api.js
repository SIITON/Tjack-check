import { standings } from './events.js'
import express from 'express'
import { createHash, timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { installSync, enqueueSync, username } from './imports/sync.js'
import { manual } from './imports/import.js'
import { requireThat } from './queue/worker.js'
import { summary, stats, filtered, archive } from './stats.js'
import { scores, comparisons } from './engine/analysis.js'
import { installPractice, due, attempt, solution, bookmark } from './practice.js'
import { portable, restore, validatePreferences } from './db/portable.js'
import { position } from './imports/pgn.js'
import { day } from '../../shared/calc.js'
import { progress } from './progress.js'
import { identify } from '../../shared/catalog.js'
import { openingPractice, openingReplies } from './openings.js'
import { performanceEstimate } from './performance.js'
import { installCoach } from './coach.js'
import { installTraining } from './training.js'

const hash = (s) => createHash('sha256').update(s).digest()
const equal = (a, b) => timingSafeEqual(hash(a), hash(b))
const id = (s) =>
  requireThat(
    typeof s === 'string' && /^\d+$/.test(s) && Number.isSafeInteger(+s) && +s > 0,
    'Ogiltigt id',
  ) && +s
const safe = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res))
    .catch(next)
const owner = (password, req) => {
  if (!password) return !req.headers.authorization?.startsWith('Bearer ')
  const header = req.headers.authorization || ''
  const value = Buffer.from(header.slice(6), 'base64').toString()
  return (
    header.startsWith('Basic ') &&
    value.includes(':') &&
    equal(value.slice(value.indexOf(':') + 1), password)
  )
}
const defaults = { paused: false, start: 1, end: 6, limit: 3, tolerance: 30 }
export function api(worker, env = process.env, fetcher) {
  const { db } = worker
  installSync(worker, fetcher)
  installPractice(worker)
  const app = express()
  app.disable('x-powered-by')
  app.set('query parser', 'simple')
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('X-Content-Type-Options', 'nosniff')
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    )
    next()
  })
  app.get('/api/health', (req, res) => res.json({ ok: true }))
  app.get('/api/dashboard/v1/summary', (req, res) => {
    const token = env.DASHBOARD_READ_TOKEN
    requireThat(token, 'Sidan finns inte', 404)
    requireThat(equal(req.headers.authorization || '', 'Bearer ' + token), 'Åtkomst nekad', 401)
    res.json(summary(db))
  })
  app.use((req, res, next) => {
    if (!owner(env.APP_PASSWORD, req))
      return res
        .status(401)
        .set('WWW-Authenticate', 'Basic realm="Efterdrag"')
        .json({ error: 'Inloggning krävs' })
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.get('origin')
      requireThat(
        !origin || origin === (env.APP_ORIGIN || req.protocol + '://' + req.get('host')),
        'Okänt ursprung',
        403,
      )
      requireThat(req.is('application/json'), 'Använd JSON', 400)
    }
    next()
  })
  app.post('/api/import', express.json({ limit: '256mb' }), (req, res) => {
    restore(worker, req.body.backup, req.body.confirm)
    res.json({ ok: true })
  })
  app.use(express.json({ limit: '12mb' }))
  app.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method))
      requireThat(
        req.body && typeof req.body === 'object' && !Array.isArray(req.body),
        'Förväntade ett objekt',
      )
    next()
  })
  app.get('/api/export', (req, res) =>
    res.attachment('efterdrag-export-' + day() + '.json').json(portable(db)),
  )
  app.post(
    '/api/imports/pgn',
    safe(async (req, res) => {
      requireThat(!worker.importing, 'Import pågår', 409)
      worker.importing = true
      try {
        res.json(await manual(db, req.body))
      } finally {
        worker.importing = false
      }
    }),
  )
  app.get('/api/imports/issues', (req, res) =>
    res.json(db.all('SELECT id,source,reason,stamp FROM rejected ORDER BY id DESC LIMIT 100')),
  )
  app.get('/api/settings', (req, res) =>
    res.json({
      preferences: { ...defaults, ...db.setting('preferences', {}) },
      players: db.all('SELECT * FROM players ORDER BY id'),
      engine: { ready: worker.available, id: worker.engine.id, problem: worker.problem },
      ...summary(db).metrics,
    }),
  )
  app.patch('/api/settings', (req, res) => {
    const cfg = { ...defaults, ...db.setting('preferences', {}), ...req.body }
    validatePreferences(cfg)
    db.set('preferences', cfg)
    res.json(cfg)
  })
  app.post('/api/players', (req, res) => {
    const name = username(req.body.name)
    requireThat(!db.get('SELECT id FROM players WHERE name=?', name), 'Spelaren finns redan', 409)
    db.run('INSERT INTO players(name) VALUES(?)', name)
    res.json({ ok: true })
  })
  app.patch('/api/players/:id', (req, res) => {
    const player = requireThat(
      db.get('SELECT * FROM players WHERE id=?', id(req.params.id)),
      'Spelaren saknas',
      404,
    )
    const daily = req.body.daily ?? !!player.daily
    requireThat(typeof daily === 'boolean', 'Ogiltigt val')
    if (req.body.remove) {
      requireThat(player.id !== 1, 'Behåll huvudprofilen', 409)
      db.run('DELETE FROM players WHERE id=?', player.id)
    } else db.run('UPDATE players SET daily=? WHERE id=?', Number(daily), player.id)
    res.json({ ok: true })
  })
  app.post('/api/sync', (req, res) => res.status(202).json({ job: enqueueSync(worker, req.body) }))
  app.get('/api/sync/status', (req, res) =>
    res.json({
      players: db.all(
        'SELECT p.*,(SELECT max(ended) FROM games WHERE white=p.name OR black=p.name) newest FROM players p',
      ),
      months: db.all(
        'SELECT path,stamp,summary FROM checkpoints WHERE months IS NULL ORDER BY stamp DESC',
      ),
      runs: db
        .all(
          "SELECT id,state,payload,error,created FROM jobs WHERE kind='sync' ORDER BY id DESC LIMIT 20",
        )
        .map((j) => ({ ...j, payload: JSON.parse(j.payload) })),
    }),
  )
  app.get('/api/games', (req, res) => {
    const limit = Math.min(100, id(req.query.limit || '30'))
    res.json(archive(db, req.query, limit, (id(req.query.page || '1') - 1) * limit))
  })
  app.get('/api/events', (req, res) => res.json(standings(db, String(req.query.event || ''))))
  app.get('/api/stats', (req, res) => res.json(stats(db, req.query)))
  app.get('/api/practice/progress', (req, res) => res.json(progress(db)))
  installCoach(app, worker, safe)
  installTraining(app, worker)
  app.get('/api/openings', (req, res) => res.json(openingPractice(db, req.query)))
  app.get('/api/openings/replies', (req, res) => res.json(openingReplies(db, req.query)))
  app.post('/api/batch', (req, res) => {
    const night = req.body.night
    requireThat(typeof night === 'boolean', 'Välj körsätt')
    const list = filtered(db, { player: req.body.player, pending: '1' }, night ? 100 : 10).rows
    const ownerName = db.get('SELECT name FROM players WHERE id=1')?.name.toLowerCase()
    res.status(202).json({
      jobs: list.map((g) =>
        worker.analyze(
          g.id,
          'quick',
          !req.body.player && g.black.toLowerCase() === ownerName ? 'b' : g.side,
          night,
          1,
        ),
      ),
    })
  })
  app.param('id', (req, res, next, v) => {
    req.key = id(v)
    next()
  })
  app.use('/api/games/:id', (req, res, next) => {
    req.game = requireThat(
      db.game(req.key, req.query.rev ? id(req.query.rev) : undefined),
      'Partiet finns inte',
      404,
    )
    if (req.method !== 'GET')
      requireThat(req.game.rev === req.game.revision, 'Ny version finns', 409)
    next()
  })
  app.get('/api/games/:id', (req, res) => res.json(req.game))
  app.get('/api/games/:id/performance', (req, res) =>
    res.json(performanceEstimate(db, req.game, id(req.query.run))),
  )
  app.get('/api/games/:id/pgn', (req, res) =>
    res
      .attachment('efterdrag-' + req.key + '.pgn')
      .type('text/plain')
      .send(req.game.pgn),
  )
  app.post('/api/games/:id/analysis', (req, res) =>
    res.status(202).json({ job: worker.analyze(req.key, req.body.preset, req.body.side) }),
  )
  app.get('/api/games/:id/analysis', (req, res) => {
    const runs = db
      .all('SELECT * FROM runs WHERE game=? ORDER BY id DESC', req.key)
      .map((r) => ({ ...r, config: JSON.parse(r.config) }))
    const run = req.query.run
      ? runs.find((r) => r.id === id(req.query.run))
      : runs.find((r) => r.rev === req.game.rev && r.state === 'done') ||
        runs.find((r) => r.rev === req.game.rev)
    const cards =
      run?.state === 'done' ? db.all('SELECT card,ply,reason FROM sources WHERE run=?', run.id) : []
    const game = run && run.rev !== req.game.rev ? db.game(req.key, run.rev) : req.game
    res.json({
      ...identify(game.start, game.plies),
      run,
      runs,
      cards,
      positions: run ? scores(db, run.id) : [],
      comparisons: run?.state === 'done' ? comparisons(db, run.id) : {},
    })
  })
  app.post('/api/games/:id/analysis/compare', (req, res) => {
    const { run, ply } = req.body
    requireThat(
      Number.isSafeInteger(run) && Number.isInteger(ply) && ply >= 0 && ply < req.game.plies.length,
      'Välj ett spelat drag',
    )
    const record = requireThat(
      db.get(
        "SELECT config FROM runs WHERE id=? AND game=? AND rev=? AND state='done'",
        run,
        req.key,
        req.game.rev,
      ),
      'Välj en färdig analys av aktuell version',
      409,
    )
    requireThat(worker.available, 'Motorn är inte tillgänglig', 503)
    requireThat(
      JSON.parse(record.config).build === worker.engine.build,
      'Starta en ny analys med aktuell motor',
      409,
    )
    const job = worker.enqueue(
      'compare',
      'compare/' + run + '/' + ply,
      { ply, game: req.key },
      2,
      90,
      false,
      run,
    )
    res.status(202).json({ job })
  })
  app.patch('/api/games/:id/review', (req, res) => {
    const { reviewed } = req.body
    requireThat(typeof reviewed === 'boolean', 'Ogiltig granskning')
    requireThat(
      db.get("SELECT id FROM runs WHERE state='done' AND game=? AND rev=?", req.key, req.game.rev),
      'Analysera partiet först',
      409,
    )
    db.run('UPDATE games SET reviewed=? WHERE id=?', Number(reviewed), req.key)
    res.json({ reviewed })
  })
  app.patch('/api/games/:id/notes', (req, res) => {
    const { ply, rev } = req.body
    const g = req.game
    requireThat(g.rev === rev, 'Läs in den nya versionen', 409)
    requireThat(
      Number.isInteger(ply) && ply >= 0 && ply <= g.plies.length,
      'Kontrollera dragnumret',
    )
    const prev = g.notes.find((n) => n.ply === ply)
    const { note = '', tags = '', bookmark: marked = 0 } = { ...prev, ...req.body }
    requireThat(
      typeof note === 'string' &&
        note.length <= 4000 &&
        typeof tags === 'string' &&
        tags.length <= 200 &&
        [0, 1, true, false].includes(marked),
      'Ogiltig anteckning',
    )
    db.run(
      'INSERT OR REPLACE INTO notes VALUES(?,?,?,?,?,?)',
      g.id,
      g.rev,
      ply,
      note,
      tags,
      Number(marked),
    )
    const run = db.get(
      "SELECT id FROM runs WHERE game=? AND rev=? AND state='done' ORDER BY id DESC LIMIT 1",
      g.id,
      rev,
    )
    if (
      run &&
      marked &&
      !prev?.bookmark &&
      ply < g.plies.length &&
      position(g, ply).board.moves().length > 1
    )
      bookmark(worker, run.id, ply)
    res.json({ ok: true })
  })
  app.get('/api/jobs', (req, res) =>
    res.json(
      db
        .all(
          `SELECT j.*,g.white,g.black FROM jobs j LEFT JOIN runs r ON j.run=r.id LEFT JOIN games g ON g.id=r.game
    ORDER BY j.state IN ('running','queued','paused','failed') DESC,j.priority DESC,j.id DESC LIMIT 250`,
        )
        .map((j) => ({ ...j, payload: JSON.parse(j.payload) })),
    ),
  )
  app.patch('/api/jobs/:id', (req, res) => {
    worker.change(req.key, req.body.action)
    res.json({ ok: true })
  })
  app.get('/api/practice/due', (req, res) =>
    res.json(due(db, undefined, req.query.id ? id(req.query.id) : null)),
  )
  app.post('/api/practice/:id/attempts', (req, res) => {
    const answer = attempt(worker, req.key, req.body)
    res.status(answer.job ? 202 : 200).json(answer)
  })
  app.get('/api/attempts/:id', (req, res) => res.json(solution(db, req.key)))
  app.use('/api', (req, res) => res.status(404).json({ error: 'Okänd API-adress' }))
  const web = fileURLToPath(new URL('../../web/dist/', import.meta.url))
  app.use(express.static(web))
  app.get('*', (req, res) => res.sendFile(web + 'index.html'))
  app.use((err, req, res, next) => {
    const status = err.status || 500
    if (status === 500 && env.NODE_ENV === 'test') console.error(err.stack)
    res.status(status).json({
      error:
        status === 500 ? 'Serverfel' : err.type ? 'Kontrollera format och storlek' : err.message,
    })
  })
  return app
}
