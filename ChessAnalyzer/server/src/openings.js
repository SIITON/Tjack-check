import { start } from '../../shared/openings.js'
import { identify } from '../../shared/catalog.js'
import { positionKey } from '../../shared/repertoire.js'
import { reviewGame } from '../../shared/decisions.js'
import { filtered, phase } from './stats.js'
import { scores, comparisons } from './engine/analysis.js'
import { requireThat } from './queue/worker.js'

function selection(db, q) {
  const player = String(q.player || '').trim()
  requireThat(player && player.length <= 2048, 'Välj spelare')
  return filtered(db, { player, side: q.side, speed: q.speed }, 150)
}
function moves(db, g) {
  if (
    db.get('SELECT start FROM revisions WHERE game=? AND rev=?', g.id, g.revision).start !== start
  )
    return []
  return db.all(
    'SELECT * FROM plies WHERE game=? AND rev=? AND ply<=20 ORDER BY ply',
    g.id,
    g.revision,
  )
}
// Only fetch the player's own replies when explicitly launching a sparring board.
// Each game votes once per position. On ties, the most recent occurrence wins.
export function openingReplies(db, q) {
  requireThat(['w', 'b'].includes(q.side), 'Välj färg')
  const counts = new Map()
  for (const g of selection(db, q).rows) {
    const seen = new Set()
    const plies = moves(db, g)
    for (const [i, p] of plies.entries()) {
      if (p.mover !== g.side) continue
      const key = positionKey(i ? plies[i - 1].fen : start)
      if (seen.has(key)) continue
      seen.add(key)
      if (!counts.has(key)) counts.set(key, new Map())
      const votes = counts.get(key)
      votes.set(p.uci, (votes.get(p.uci) || 0) + 1)
    }
  }
  return Object.fromEntries(
    [...counts].map(([key, votes]) => {
      const [code, n] = [...votes].sort((a, b) => b[1] - a[1])[0]
      return [key, { code, n, total: [...votes.values()].reduce((a, b) => a + b, 0) }]
    }),
  )
}

// Use the same completed revision, perspective and grade rules as the game report.
// Only send the pre-move position. The client requests the saved lines after an attempt.
export function openingPractice(db, q) {
  const { rows, total } = selection(db, q)
  const positions = new Map(),
    families = new Map()
  const rank = { inaccuracy: 1, mistake: 2, blunder: 3 }
  let analysed = 0,
    eligible = 0
  for (const g of rows) {
    const plies = moves(db, g)
    if (!plies.length) continue
    eligible++
    const { book, opening } = identify(start, plies)
    const label = opening?.name.split(':')[0] || 'Övrigt'
    if (!families.has(label))
      families.set(label, {
        label,
        n: 0,
        analysed: 0,
        misses: 0,
        line: opening?.id,
        game: g.id,
        side: g.side,
      })
    const family = families.get(label)
    family.n++
    if (!g.run) continue
    analysed++
    family.analysed++
    const grades = reviewGame(start, plies, scores(db, g.run, 20), comparisons(db, g.run), book)
    let missed = false
    for (const [i, p] of plies.entries()) {
      if (p.mover !== g.side) continue
      const before = i ? plies[i - 1].fen : start
      if (phase(before, p.number) !== 'Öppning') continue
      const key = positionKey(before)
      const row = positions.get(key) || { visits: 0, misses: 0 }
      positions.set(key, row)
      row.visits++
      const d = grades[i]
      if (!rank[d?.grade] || !d.best?.pv?.length || d.best.best === p.uci) continue
      missed = true
      row.misses++
      if (
        !row.grade ||
        rank[d.grade] > rank[row.grade] ||
        (d.grade === row.grade && d.deep && !row.deep)
      )
        Object.assign(row, {
          game: g.id,
          rev: g.revision,
          run: g.run,
          opponent: g.opponent,
          side: g.side,
          number: p.number,
          ply: p.ply,
          fen: before,
          grade: d.grade,
          deep: d.deep,
          label,
          line: opening?.id,
        })
    }
    if (missed) family.misses++
  }
  const drills = [...positions.values()]
    .filter((r) => r.misses)
    .sort(
      (a, b) =>
        b.misses - a.misses || rank[b.grade] - rank[a.grade] || Number(b.deep) - Number(a.deep),
    )
  return {
    total,
    scanned: rows.length,
    eligible,
    analysed,
    drills,
    families: [...families.values()].sort((a, b) => b.n - a.n),
  }
}
