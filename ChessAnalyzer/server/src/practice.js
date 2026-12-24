import { Chess } from 'chess.js'
import { play } from './imports/pgn.js'
import { compare, day, schedule } from '../../shared/calc.js'
import { budgets, verify, checkpoint } from './engine/analysis.js'
import { requireThat } from './queue/worker.js'
import { now } from './db/store.js'

const current = ` FROM sources s JOIN cards c ON c.id=s.card JOIN runs r ON r.id=s.run AND r.state='done'
  JOIN games g ON g.id=r.game AND g.revision=r.rev WHERE c.active=1 `
export function due(db, at = now(), id) {
  const conditions = id ? ' AND c.id=?' : ' AND c.due<=?'
  return db.all(
    'SELECT DISTINCT c.id,c.fen,c.side,c.due,c.streak' + current + conditions + ' ORDER BY c.due,c.id',
    id || day(at),
  )
}
function source(db, id) {
  return requireThat(
    db.get(
      'SELECT s.*,r.game,c.fen,c.streak' + current + ' AND s.card=? ORDER BY s.run DESC LIMIT 1',
      id,
    ),
    'Övningen finns inte',
    404,
  )
}
function record(db, s, code, hint, answer) {
  const best = JSON.parse(s.best)
  const status = hint ? 'hint' : compare(best, answer, db.setting('preferences', {}).tolerance ?? 30)
  const { due, streak } = schedule(day(), s.streak, status === 'pass')
  const id = db.run(
    'INSERT INTO attempts(card,run,ply,stamp,move,status,hint,answer) VALUES(?,?,?,?,?,?,?,?)',
    s.card,
    s.run,
    s.ply,
    now(),
    code,
    status,
    Number(hint),
    JSON.stringify(answer),
  ).lastInsertRowid
  if (status !== 'verify') db.run('UPDATE cards SET streak=?,due=? WHERE id=?', streak, due, s.card)
  return id
}
export function solution(db, id) {
  const r = requireThat(
    db.get(
      `SELECT a.*,s.best,s.played,s.reason,r.game FROM attempts a JOIN sources s ON
    s.card=a.card AND s.run=a.run AND s.ply=a.ply JOIN runs r ON r.id=s.run WHERE a.id=?`,
      id,
    ),
    'Försöket saknas',
    404,
  )
  return {
    ...r,
    best: JSON.parse(r.best),
    played: JSON.parse(r.played),
    answer: JSON.parse(r.answer),
    sources: db.all('SELECT DISTINCT r.game,s.ply' + current + ' AND c.id=?', r.card),
  }
}
export function attempt(worker, id, { move, hint = false }) {
  const { db } = worker
  const s = source(db, id)
  requireThat(typeof hint === 'boolean', 'Ogiltigt val')
  let code = null
  if (!hint) {
    requireThat(typeof move === 'string' && move.length <= 12, 'Ange ett drag')
    const board = new Chess(s.fen)
    try {
      const m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
        ? play(board, move)
        : board.move(move, { strict: true })
      code = m.from + m.to + (m.promotion || '')
      if (m.from === m.to || move === '--') throw Error()
    } catch {
      requireThat(false, 'Draget är inte tillåtet')
    }
  }
  const best = JSON.parse(s.best)
  const answer = hint
    ? null
    : code === best.best
      ? best
      : code === s.original
        ? JSON.parse(s.played)
        : null
  if (hint || answer)
    return solution(
      db,
      db.tx(() => record(db, s, code, hint, answer)),
    )
  requireThat(worker.available, 'Motorn är inte tillgänglig', 503)
  const job = worker.enqueue(
    'attempt',
    'try/' + id + '/' + s.run + '/' + code,
    { card: id, move: code, ply: s.ply },
    1,
    100,
    false,
    s.run,
  )
  return { job }
}
export function bookmark(worker, run, ply) {
  return worker.enqueue('bookmark', 'mark/' + run + '/' + ply, { ply }, 2, 80, false, run)
}
export function installPractice(worker) {
  worker.handlers.attempt = async (ctx, job) => {
    const { card, move } = job.payload
    const s = source(ctx.db, card)
    requireThat(job.run === s.run, 'Övningen har uppdaterats', 409)
    const start = Date.now()
    const result = await ctx.engine.search(ctx.db.game(s.game), s.ply, budgets.deep, move)
    if (!ctx.valid(job)) return
    ctx.db.tx(() => {
      checkpoint(ctx.db, s.run, s.ply, 'attempt/' + move, result, Date.now() - start)
      job.payload.attempt = record(ctx.db, s, move, false, result)
      ctx.advance(job)
    })
  }
  worker.handlers.compare = worker.handlers.bookmark = async (ctx, job) => {
    const { db } = ctx
    const g = db.game(db.get('SELECT game FROM runs WHERE id=?', job.run).game)
    const i = job.payload.ply
    const start = Date.now(),
      only = job.progress ? g.plies[i].uci : undefined
    const result = await ctx.engine.search(g, i, budgets.deep, only)
    if (!ctx.valid(job)) return
    db.tx(() => {
      checkpoint(db, job.run, i, only || 'deep', result, Date.now() - start)
      if (job.kind === 'bookmark' && job.progress && g.notes.some((n) => n.ply === i && n.bookmark)) {
        const best = JSON.parse(
          db.get("SELECT score FROM positions WHERE run=? AND ply=? AND restriction='deep'", job.run, i)
            .score,
        )
        verify(db, g, job.run, i, best, result, true)
      }
      ctx.advance(job)
    })
  }
}
