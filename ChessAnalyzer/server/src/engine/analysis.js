import { position, digest } from '../imports/pgn.js'
import { options } from './uci.js'
import { day, swing, compare } from '../../../shared/calc.js'
import { now } from '../db/store.js'

export const budgets = { quick: 50000, deep: 500000 }
export function createRun(db, game, preset, side, engine) {
  const config = {
    rev: game.rev,
    history: game.history,
    start: game.start,
    engine: engine.id,
    network: engine.net,
    build: engine.build,
    options,
    budget: budgets[preset],
    deep: budgets.deep,
    scoring: 1,
    side,
  }
  return db.run(
    'INSERT INTO runs(game,rev,identity,config,created) VALUES(?,?,?,?,?)',
    game.id,
    game.rev,
    digest(config),
    JSON.stringify(config),
    now(),
  ).lastInsertRowid
}
export function scores(db, run, end = 600) {
  return db
    .all(
      "SELECT ply,score,ms FROM positions WHERE run=? AND restriction='' AND ply<=? ORDER BY ply",
      run,
      end,
    )
    .map((p) => ({ ...JSON.parse(p.score), ms: p.ms }))
}
// A pair is usable only after both searches for the same decision have finished.
export function comparisons(db, run) {
  const rows = db.all(
    `SELECT b.ply, b.score AS best, a.score AS played
     FROM positions b JOIN runs r ON r.id=b.run
     JOIN plies p ON p.game=r.game AND p.rev=r.rev AND p.ply=b.ply+1
     JOIN positions a ON a.run=b.run AND a.ply=b.ply AND a.restriction=p.uci
     WHERE b.run=? AND b.restriction='deep'`,
    run,
  )
  return Object.fromEntries(
    rows.map(({ ply, best, played }) => [
      ply,
      { best: JSON.parse(best), played: JSON.parse(played) },
    ]),
  )
}
export function candidates(game, pass, side) {
  return game.plies
    .filter((p) => p.mover === side)
    .map((p) => {
      const i = p.ply - 1
      return { i, ...swing(pass[i], pass[i + 1], side) }
    })
    .filter(
      (c) =>
        c.weight >= 80 &&
        pass[c.i]?.best !== game.plies[c.i].uci &&
        position(game, c.i).board.moves().length > 1,
    )
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
}
export function verify(db, game, run, i, best, played, bookmark = false) {
  if ([best.kind, played.kind].includes('unknown')) return
  const { board } = position(game, i)
  if (board.moves().length < 2) return
  const original = game.plies[i].uci
  const diff = swing(best, played, board.turn())
  const provisional = scores(db, run)
  const first = swing(provisional[i], provisional[i + 1], board.turn())
  const agrees = diff.mate
    ? first.mate === diff.mate
    : first.cp != null && Math.abs(first.cp - diff.cp) <= Math.max(150, first.cp * 0.65)
  const confirmed =
    agrees &&
    best.best !== original &&
    (diff.weight >= 80 || diff.mate) &&
    (compare(best, played) === 'fail' ||
      (best.kind === 'mate' && best.raw === 1 && played.kind === 'cp'))
  if (!confirmed && !bookmark) return
  const key = digest(board.fen().split(' ').slice(0, 4))
  db.run(
    'INSERT INTO cards(key,fen,side,due) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET active=1',
    key,
    board.fen(),
    board.turn(),
    day(),
  )
  const card = db.get('SELECT id FROM cards WHERE key=?', key).id
  const reason = confirmed ? diff.mate || diff.cp + ' cp' : 'Bokmärke'
  db.run(
    'INSERT OR REPLACE INTO sources VALUES(?,?,?,?,?,?,?)',
    card,
    run,
    i,
    original,
    JSON.stringify(best),
    JSON.stringify(played),
    reason,
  )
  return card
}
export function checkpoint(db, run, i, restriction, score, ms) {
  if (score.kind === 'unknown') throw Error('Exakt motorlinje saknas. Prova igen.')
  db.run(
    'INSERT OR REPLACE INTO positions VALUES(?,?,?,?,?)',
    run,
    i,
    restriction,
    JSON.stringify(score),
    ms,
  )
}
export async function searchStep(ctx, job) {
  const { db, engine } = ctx
  const { game: id, side, preset } = job.payload
  const g = db.game(id)
  const n = g.plies.length + 1
  const run = job.run
  const i = job.progress
  const check = i >= n
  const k = check ? job.payload.checks[Math.floor((i - n) / 2)] : i
  const played = check && (i - n) % 2 === 1
  const only = played ? g.plies[k].uci : undefined
  const start = Date.now()
  const score = await engine.search(g, k, check ? budgets.deep : budgets[preset], only)
  if (!ctx.valid(job)) return
  db.tx(() => {
    checkpoint(db, run, k, check ? only || 'deep' : '', score, Date.now() - start)
    if (i === n - 1) {
      const picks = candidates(g, scores(db, run), side).map((c) => c.i)
      const marked = g.notes.filter((p) => p.bookmark && p.ply < n - 1).map((p) => p.ply)
      job.payload.checks = [...new Set([...picks, ...marked])]
      job.total = n + 2 * job.payload.checks.length
    }
    if (played) {
      const best = JSON.parse(
        db.get("SELECT score FROM positions WHERE run=? AND ply=? AND restriction='deep'", run, k)
          .score,
      )
      verify(
        db,
        g,
        run,
        k,
        best,
        score,
        g.notes.some((p) => p.ply === k && p.bookmark),
      )
    }
    if (i + 1 === job.total)
      db.run("UPDATE runs SET state='done',finished=? WHERE id=?", now(), run)
    ctx.advance(job)
  })
}
