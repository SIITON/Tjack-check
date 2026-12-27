import { identify } from '../../shared/catalog.js'
import { start } from '../../shared/openings.js'
import { sign, loss } from '../../shared/calc.js'
import { lastRun } from './stats.js'
import { scores } from './engine/analysis.js'
import { requireThat } from './queue/worker.js'

// Use the same first-pass budget throughout. Extra deep checks are concentrated on
// mistakes and would otherwise systematically favour one colour in the comparison.
export function profile(plies, pass, book, side) {
  let n = 0,
    cost = 0,
    misses = 0
  for (const [i, p] of plies.entries()) {
    if (p.mover !== side || book[i]) continue
    const a = pass[i],
      b = pass[i + 1]
    if (a?.kind !== 'cp' || !a.best || Math.abs(a.white) > 500) continue
    const cp = loss(a, b, side)
    const allowsMate = b?.kind === 'mate' && b.white * sign(side) < 0 && p.uci !== a.best
    if (cp === null && !allowsMate) continue
    n++
    // A missed mate defence counts as a major error, never a centipawn evaluation.
    if (allowsMate || (p.uci !== a.best && cp >= 80)) misses++
    cost += allowsMate ? 1 : p.uci === a.best ? 0 : Math.min(cp / 200, 1)
  }
  return { n, cost: n ? cost / n : 0, misses: n ? misses / n : 0 }
}
export function estimate(target, others, name) {
  const pool = new Map()
  for (const p of others) {
    const key = p.name.toLowerCase()
    if (
      key === name.toLowerCase() ||
      p.n < 8 ||
      !Number.isInteger(p.rating) ||
      p.rating < 100 ||
      p.rating > 4000
    )
      continue
    const distance = Math.abs(target.cost - p.cost) + Math.abs(target.misses - p.misses)
    if (distance <= 0.2 && distance < (pool.get(key)?.distance ?? Infinity))
      pool.set(key, { distance, rating: p.rating })
  }
  const peers = [...pool.values()]
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 11)
    .map((p) => p.rating)
    .sort((a, b) => a - b)
  const base = { moves: target.n, peers: peers.length }
  if (target.n < 8 || peers.length < 8) return base
  const at = (f) => peers[Math.floor((peers.length - 1) * f)]
  const median = (at(0.5) + peers[Math.floor(peers.length / 2)]) / 2
  return { ...base, rating: 50 * Math.round(median / 50), low: at(0.25), high: at(0.75) }
}
export function performanceEstimate(db, g, run) {
  const r = requireThat(
    db.get(
      "SELECT config FROM runs WHERE id=? AND game=? AND rev=? AND state='done'",
      run,
      g.id,
      g.rev,
    ),
    'Välj en färdig analys av aktuell version',
    409,
  )
  if (g.start !== start || !g.speed) return { unavailable: true }
  const config = JSON.parse(r.config)
  const source = db.all(
    `SELECT g.white,g.black,g.whiteRating,g.blackRating,r.id AS run,v.history
    FROM games g JOIN revisions v ON v.game=g.id AND v.rev=g.revision JOIN runs r ON r.id=${lastRun}
    WHERE g.id<>? AND v.start=? AND g.speed=? AND (g.codes IS NULL)=? AND g.rated IS NOT 0
      AND json_extract(r.config,'$.budget')=? AND json_extract(r.config,'$.engine')=?
    ORDER BY g.ended DESC,g.id DESC LIMIT 150`,
    g.id,
    start,
    g.speed,
    Number(g.codes == null),
    config.budget,
    config.engine,
  )
  const used = new Set([g.history])
  const others = []
  const pass = scores(db, run),
    book = identify(start, g.plies).book
  const w = profile(g.plies, pass, book, 'w'),
    b = profile(g.plies, pass, book, 'b')
  if (w.n >= 8 || b.n >= 8)
    for (const row of source) {
      if (used.has(row.history)) continue
      used.add(row.history)
      const plies = db.all(
        'SELECT mover,uci,san,fen FROM plies p JOIN runs r ON r.game=p.game AND r.rev=p.rev WHERE r.id=? ORDER BY p.ply',
        row.run,
      )
      const scoresForGame = scores(db, row.run)
      const known = identify(start, plies).book
      for (const side of ['w', 'b']) {
        const player = side === 'w' ? 'white' : 'black'
        others.push({
          ...profile(plies, scoresForGame, known, side),
          name: row[player],
          rating: row[player + 'Rating'],
        })
      }
    }
  return { w: estimate(w, others, g.white), b: estimate(b, others, g.black) }
}
