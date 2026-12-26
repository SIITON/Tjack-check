import { record } from '../../shared/calc.js'

// Only finished games count. A pairing is shared by the two players.
export function standings(db, event) {
  const events = db.all(
    "SELECT event,count(*) n FROM games WHERE event IS NOT NULL AND event NOT IN ('?','-','') GROUP BY event ORDER BY max(ended) DESC",
  )
  const games = db.all(
    'SELECT id,round,white,black,result FROM games WHERE event=? ORDER BY CAST(round AS INTEGER), ended,id',
    event || events[0]?.event || '',
  )
  const players = new Map()
  function player(name) {
    const key = name.toLowerCase()
    if (!players.has(key)) players.set(key, { name, results: [], opponents: [], points: 0 })
    return players.get(key)
  }
  for (const g of games) {
    const w = player(g.white),
      b = player(g.black)
    const result = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5
    for (const [p, opponent, score] of [
      [w, b, result],
      [b, w, 1 - result],
    ]) {
      p.opponents.push({ opponent, score })
      p.results.push(score === 1 ? 'W' : score === 0 ? 'L' : 'D')
      p.points += score
    }
  }
  const rows = [...players.values()]
    .map(({ name, points, results, opponents }) => ({
      name,
      points,
      ...record(results),
      sb: opponents.reduce((n, x) => n + x.score * x.opponent.points, 0),
    }))
    .sort((a, b) => b.points - a.points || b.sb - a.sb || a.name.localeCompare(b.name, 'sv'))
  return { events, rows, games }
}
