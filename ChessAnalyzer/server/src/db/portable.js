import { Store, now } from './store.js'
import { splitPGN, replay, play, digest } from '../imports/pgn.js'
import { username } from '../imports/sync.js'
import { requireThat } from '../queue/worker.js'
import { Chess } from 'chess.js'
import { validateTraining } from '../training.js'
import { validateCoach } from '../coach-state.js'

const trainingTables = ['coach', 'coachMoves', 'dailyDrills', 'openingTries', 'lessonTries']
const tables = [
  'players',
  'games',
  'aliases',
  'revisions',
  'plies',
  'notes',
  'rejected',
  'runs',
  'positions',
  'cards',
  'sources',
  'attempts',
  'settings',
  'jobs',
  ...trainingTables,
]
export function portable(db) {
  const data = {}
  for (const name of tables) data[name] = db.all('SELECT * FROM ' + name)
  data.settings = data.settings.filter((s) => s.key === 'preferences')
  data.jobs = data.jobs
    .filter((j) => j.kind !== 'sync')
    .map((j) => ({
      ...j,
      lease: null,
      state: ['running', 'queued'].includes(j.state) ? 'paused' : j.state,
    }))
  return { format: 'efterdrag', version: 2, created: now(), data }
}
function replace(db, data) {
  db.tx(() => {
    for (const table of tables.slice().reverse()) db.run('DELETE FROM ' + table)
    db.run('DELETE FROM checkpoints')
    for (const table of tables) {
      const cols = db.all('PRAGMA table_info(' + table + ')').map((c) => c.name)
      const sql = db.db.prepare(
        'INSERT INTO ' + table + ' VALUES(' + cols.map(() => '?').join(',') + ')',
      )
      for (const row of data[table]) {
        if (Object.keys(row).length !== cols.length || !cols.every((c) => Object.hasOwn(row, c)))
          throw Error()
        sql.run(...cols.map((c) => row[c]))
      }
    }
  })
}
export function validatePreferences(p) {
  requireThat(p && typeof p === 'object' && !Array.isArray(p), 'Ogiltiga inställningar')
  const limits = { start: [0, 23], end: [0, 23], limit: [1, 30], tolerance: [0, 150] }
  for (const [key, value] of Object.entries(p)) {
    if (key === 'paused') requireThat(typeof value === 'boolean', 'Ogiltigt pausvärde')
    else
      requireThat(
        Object.hasOwn(limits, key) &&
          Number.isInteger(value) &&
          value >= limits[key][0] &&
          value <= limits[key][1],
        'Kontrollera värdet',
      )
  }
  requireThat((p.start ?? 1) !== (p.end ?? 6), 'Välj skilda klockslag')
}
function validate(db, data) {
  if (!data.players.some((p) => p.id === 1)) throw Error()
  for (const p of data.players) username(p.name)
  for (const s of data.settings) {
    if (s.key !== 'preferences') throw Error()
    validatePreferences(JSON.parse(s.value))
  }
  for (const g of data.games)
    if (!db.game(g.id) || !['1-0', '0-1', '1/2-1/2'].includes(g.result)) throw Error()
  for (const r of data.revisions) {
    const games = splitPGN(r.pgn)
    const parsed = replay(games[0])
    const stored = db.game(r.game, r.rev)
    if (
      games.length !== 1 ||
      parsed.history !== r.history ||
      parsed.start !== r.start ||
      parsed.plies.length !== stored.plies.length ||
      parsed.plies.some((p, i) => Object.entries(p).some(([k, v]) => v !== stored.plies[i][k]))
    )
      throw Error()
  }
  for (const c of data.cards) new Chess(c.fen)
  for (const r of data.runs) {
    const c = JSON.parse(r.config),
      g = db.game(r.game, r.rev)
    if (
      digest(c) !== r.identity ||
      c.history !== g.history ||
      c.start !== g.start ||
      !['done', 'partial'].includes(r.state)
    )
      throw Error()
    if (
      r.state === 'done' &&
      db.get("SELECT count(*) n FROM positions WHERE run=? AND restriction=''", r.id).n !==
        g.plies.length + 1
    )
      throw Error()
  }
  function validateLine(value, run, ply) {
    const s = JSON.parse(value)
    const row = db.get(
      'SELECT coalesce(p.fen,v.start) fen FROM runs r JOIN revisions v ON v.game=r.game AND v.rev=r.rev LEFT JOIN plies p ON p.game=v.game AND p.rev=v.rev AND p.ply=? WHERE r.id=? AND (p.ply IS NOT NULL OR ?=0)',
      ply,
      run,
      ply,
    )
    if (!row) throw Error()
    if (s.kind === 'terminal') {
      if (!['1-0', '0-1', '1/2-1/2'].includes(s.outcome)) throw Error()
      return
    }
    const b = new Chess(row.fen)
    if (
      !['mate', 'cp'].includes(s.kind) ||
      !Number.isInteger(s.raw) ||
      s.white !== (b.turn() === 'w' ? s.raw : -s.raw) ||
      !Array.isArray(s.pv) ||
      s.pv.length === 0 ||
      s.best !== s.pv[0] ||
      s.pv.length !== s.san.length ||
      s.pv.some((code, i) => play(b, code).san !== s.san[i])
    )
      throw Error()
  }
  for (const p of data.positions) validateLine(p.score, p.run, p.ply)
  for (const s of data.sources) {
    validateLine(s.best, s.run, s.ply)
    validateLine(s.played, s.run, s.ply)
  }
  for (const a of data.attempts) if (!a.hint) validateLine(a.answer, a.run, a.ply)
  for (const row of data.coach) validateCoach(row)
  validateTraining(db, data)
  for (const j of data.jobs) {
    const p = JSON.parse(j.payload)
    const run = db.get('SELECT * FROM runs WHERE id=?', j.run)
    if (
      !run ||
      !['analysis', 'attempt', 'bookmark', 'compare'].includes(j.kind) ||
      (j.kind === 'compare' &&
        (run.game !== p.game ||
          !Number.isInteger(p.ply) ||
          p.ply < 0 ||
          p.ply >= db.game(run.game, run.rev).plies.length ||
          j.total !== 2)) ||
      !['paused', 'cancelled', 'done', 'failed'].includes(j.state) ||
      (j.kind === 'analysis' && (run.game !== p.game || !['quick', 'deep'].includes(p.preset)))
    )
      throw Error()
  }
}
export function restore(worker, backup, confirm) {
  requireThat(confirm === 'ÅTERSTÄLL', 'Bekräfta ersättning av arkivet', 409)
  requireThat(
    !worker.running && !worker.blocked && !worker.importing,
    'Vänta på pågående arbete eller pausa kön',
    409,
  )
  requireThat(backup?.format === 'efterdrag' && [1, 2].includes(backup.version), 'Okänt format')
  worker.blocked = true
  const staging = new Store()
  const data = { ...backup.data }
  try {
    try {
      // Older exports cannot supply any of the new tables under a legacy version.
      if (backup.version === 1) {
        for (const name of trainingTables) {
          if (Object.hasOwn(data, name)) throw Error()
          data[name] = []
        }
      }
      if (
        Object.keys(data).length !== tables.length ||
        !tables.every((k) => Array.isArray(data[k]))
      )
        throw Error()
      replace(staging, data)
      validate(staging, data)
    } catch {
      requireThat(false, 'Säkerhetskopian är ogiltig')
    }
    worker.db.backup('before-restore')
    replace(worker.db, data)
  } finally {
    staging.close()
    worker.blocked = false
  }
}
