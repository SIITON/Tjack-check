import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { now } from '../db/store.js'
import { Engine } from '../engine/uci.js'
import { searchStep, createRun, budgets } from '../engine/analysis.js'
import { replay, splitPGN } from '../imports/pgn.js'
import { nightKey } from '../../../shared/calc.js'

export function requireThat(value, message, status = 400) {
  if (!value) throw Object.assign(Error(message), { status })
  return value
}
export class Worker {
  constructor(db, engine = new Engine()) {
    this.db = db
    this.engine = engine
    this.handlers = { analysis: searchStep }
    this.available = false
    this.running = false
    this.coachQueue = []
  }
  async boot() {
    this.available = false
    try {
      this.engine.build = createHash('sha256').update(readFileSync(this.engine.path)).digest('hex')
      await this.engine.start()
      const g = replay(
        splitPGN('[White "Test"]\n[Black "Motor"]\n[Result "0-1"]\n1.f3 e5 2.g4 Qh4# 0-1')[0],
      )
      const r = await this.engine.search(g, 3, 'mate')
      if (r.best !== 'd8h4' || r.kind !== 'mate' || r.raw !== 1) throw Error('Ogiltigt testsvar')
      this.available = true
      this.problem = null
      this.last = null
    } catch {
      this.available = false
      this.problem = 'Stockfish kunde inte starta. Kontrollera sökväg och nätverk.'
      await this.engine.close()
    }
  }
  enqueue(kind, key, payload, total, priority = 10, night = false, run = null) {
    const active = this.db.get(
      "SELECT id FROM jobs WHERE jobKey=? AND state IN ('queued','running','paused')",
      key,
    )
    if (active) return active.id
    return this.db.run(
      'INSERT INTO jobs(kind,jobKey,payload,total,priority,night,run,created) VALUES(?,?,?,?,?,?,?,?)',
      kind,
      key,
      JSON.stringify(payload),
      total,
      priority,
      Number(night),
      run,
      now(),
    ).lastInsertRowid
  }
  analyze(id, preset = 'quick', side = 'w', night = false, priority = 10) {
    requireThat(this.available, this.problem || 'Motorn startar', 503)
    const game = this.db.game(id)
    requireThat(game, 'Okänt parti', 404)
    requireThat(
      typeof preset === 'string' && Object.hasOwn(budgets, preset) && ['w', 'b'].includes(side),
      'Ogiltig analys',
    )
    const key = ['analysis', id, game.rev, side, preset].join('/')
    return this.db.tx(() => {
      const old = this.db.get(
        "SELECT id FROM jobs WHERE jobKey=? AND state IN ('queued','running','paused')",
        key,
      )
      if (old) return old.id
      const run = createRun(this.db, game, preset, side, this.engine)
      return this.enqueue(
        'analysis',
        key,
        { game: id, preset, side },
        game.plies.length + 1,
        priority,
        night,
        run,
      )
    })
  }
  change(id, action) {
    const job = requireThat(this.db.get('SELECT * FROM jobs WHERE id=?', id), 'Okänt jobb', 404)
    const states = {
      pause: ['queued', 'running'],
      resume: ['paused'],
      cancel: ['queued', 'running', 'paused'],
      retry: ['failed', 'cancelled'],
      first: ['queued', 'running', 'paused'],
    }
    requireThat(typeof action === 'string' && Object.hasOwn(states, action), 'Okänd åtgärd')
    requireThat(states[action].includes(job.state), 'Jobbets status har ändrats', 409)
    if (action === 'first')
      return this.db.run(
        'UPDATE jobs SET priority=(SELECT max(priority)+1 FROM jobs) WHERE id=?',
        id,
      )
    if (action === 'retry') {
      requireThat(
        !this.db.get(
          "SELECT id FROM jobs WHERE jobKey=? AND state IN ('queued','paused','running')",
          job.jobKey,
        ),
        'Redan i kön',
        409,
      )
      if (job.run)
        requireThat(
          this.db.get(
            'SELECT runs.id FROM runs JOIN games ON games.id=runs.game AND games.revision=runs.rev WHERE runs.id=?',
            job.run,
          ),
          'Partiet har ändrats',
          409,
        )
    }
    const state = { pause: 'paused', resume: 'queued', cancel: 'cancelled', retry: 'queued' }[
      action
    ]
    this.db.run('UPDATE jobs SET state=?,tries=0,lease=NULL,error=NULL WHERE id=?', state, id)
  }
  claim() {
    const db = this.db
    return db.tx(() => {
      db.run(
        "UPDATE jobs SET state='queued',lease=NULL WHERE state='running' AND lease<?",
        Date.now(),
      )
      const cfg = db.setting('preferences', {})
      if (cfg.paused) return
      const night = nightKey(new Date(), cfg.start ?? 1, cfg.end ?? 6)
      const used = db.get('SELECT count(*) n FROM jobs WHERE night=1 AND startedDay=?', night).n
      const job = db.get(
        `SELECT * FROM jobs WHERE state='queued' AND (night=0 OR (? IS NOT NULL AND (startedDay=? OR ?<?)))
        AND (kind='sync' OR ?=1) ORDER BY priority DESC,id LIMIT 1`,
        night,
        night,
        used,
        cfg.limit ?? 3,
        Number(this.available),
      )
      if (!job) return
      db.run(
        "UPDATE jobs SET state='running',lease=?,startedDay=CASE WHEN night=1 THEN ? ELSE NULL END WHERE id=?",
        Date.now() + 30000,
        night,
        job.id,
      )
      job.payload = JSON.parse(job.payload)
      return job
    })
  }
  valid(job) {
    return (
      !this.stopping &&
      this.db.get('SELECT state FROM jobs WHERE id=?', job.id)?.state === 'running'
    )
  }
  advance(job) {
    const state = job.progress + 1 >= job.total ? 'done' : 'queued'
    this.db.run(
      'UPDATE jobs SET state=?,progress=progress+1,total=?,payload=?,lease=NULL,tries=0,error=NULL WHERE id=?',
      state,
      job.total,
      JSON.stringify(job.payload),
      job.id,
    )
  }
  // Interactive positions are transient. Only the server-owned training game
  // survives a restart. No coach work goes into archive runs or the export queue.
  checkCoach() {
    requireThat(!this.stopping && this.available, this.problem || 'Motorn är inte tillgänglig', 503)
    requireThat(!this.blocked, 'Motorn är upptagen', 409)
    requireThat(
      !this.db.setting('preferences', {}).paused,
      'Kön är pausad. Återuppta kön för att träna.',
      409,
    )
  }
  async coach(game, elo = null, replyOnly = false) {
    this.checkCoach()
    requireThat(this.coachQueue.length < 4, 'Motorn är upptagen', 429)
    return new Promise((resolve, reject) => {
      this.coachQueue.push({ game, elo, replyOnly, resolve, reject })
      if (!this.running) this.coaching = this.#serveCoach()
    })
  }
  async #serveCoach() {
    this.running = 'coach'
    this.last = null
    try {
      while (this.coachQueue.length) {
        const request = this.coachQueue.shift()
        try {
          this.checkCoach()
          const result = await this.engine.coach(request.game, request.elo, request.replyOnly)
          requireThat(!this.stopping, 'Avbruten', 503)
          request.resolve(result)
        } catch (e) {
          request.reject(
            e.status
              ? e
              : Object.assign(Error('Tränaren kunde inte bedöma ställningen. Försök igen.'), {
                  status: 503,
                }),
          )
          if (!e.status && !this.stopping && this.available && !this.engine.child) await this.boot()
        }
      }
    } finally {
      this.running = false
    }
  }
  async step() {
    if (this.running || this.stopping || this.blocked) return
    const job = this.claim()
    if (!job) return
    this.running = job.id
    const beat = setInterval(
      () =>
        this.db.run(
          "UPDATE jobs SET lease=? WHERE id=? AND state='running'",
          Date.now() + 30000,
          job.id,
        ),
      8000,
    )
    try {
      if (job.kind !== 'sync') {
        const config = JSON.parse(this.db.get('SELECT config FROM runs WHERE id=?', job.run).config)
        requireThat(
          config.build === this.engine.build,
          'Motorversionen har ändrats. Starta en ny analys.',
          409,
        )
        if (this.last !== job.id) {
          await this.engine.reset()
          this.last = job.id
        }
      }
      if (this.valid(job)) await this.handlers[job.kind](this, job)
    } catch (e) {
      if (this.valid(job)) {
        const again = job.kind !== 'sync' && !e.status && job.tries < 2
        this.db.run(
          'UPDATE jobs SET state=?,lease=NULL,tries=tries+1,error=? WHERE id=?',
          again ? 'queued' : 'failed',
          e.message.slice(0, 250),
          job.id,
        )
        if (!this.engine.child && job.kind !== 'sync') await this.boot()
      }
    } finally {
      clearInterval(beat)
      this.db.run(
        "UPDATE jobs SET state='queued',lease=NULL WHERE id=? AND state='running'",
        job.id,
      )
      this.running = false
      if (this.coachQueue.length) this.coaching = this.#serveCoach()
    }
    return true
  }
  start() {
    this.loop = (async () => {
      await this.boot()
      while (!this.stopping) {
        this.schedule?.()
        if (!(await this.step())) await wait(400)
      }
    })()
  }
  async stop() {
    this.stopping = true
    for (const request of this.coachQueue.splice(0))
      request.reject(Object.assign(Error('Avbruten'), { status: 503 }))
    this.abort?.abort()
    await this.engine.close()
    await this.coaching
    await this.loop
    await this.engine.close()
  }
}
