import { view, day, record, swing, offset } from '../../shared/calc.js'
import { scores, comparisons } from './engine/analysis.js'
import { errors, emptyCounts, reviewGame, report } from '../../shared/decisions.js'
import { due } from './practice.js'
import { now } from './db/store.js'
import { identify } from '../../shared/catalog.js'

export const lastRun =
  "(SELECT max(r.id) FROM runs r WHERE r.game=g.id AND r.rev=g.revision AND r.state='done')"
export function summary(db, asOf = now()) {
  return {
    schemaVersion: 1,
    source: 'chess-analyzer',
    asOf,
    metrics: {
      unreviewedGames: db.get(
        'SELECT count(*) n FROM games g WHERE reviewed=0 AND ' + lastRun + ' IS NOT NULL',
      ).n,
      duePositions: due(db, asOf).length,
    },
    actionPath: '/#/review',
  }
}
export function filtered(db, q = {}, limit = 0, skip = 0) {
  const where = [],
    args = []
  function add(sql, ...values) {
    where.push(sql)
    args.push(...values)
  }
  const player = String(q.player || '')
  if (q.inbox === '1') add('g.reviewed=0 AND ' + lastRun + ' IS NOT NULL')
  if (player) {
    if (q.side === 'w' || q.side === 'b') add(q.side === 'w' ? 'g.white=?' : 'g.black=?', player)
    else add('(g.white=? OR g.black=?)', player, player)
  }
  if (q.search)
    add(
      "instr(lower(g.white||' '||g.black||' '||coalesce(g.event,'')||' '||coalesce(g.opening,'')),lower(?))>0",
      String(q.search),
    )
  if (q.speed) add('g.speed=?', String(q.speed))
  if (q.opening) add('g.opening=?', String(q.opening))
  if (q.event) add('g.event=?', String(q.event))
  if (q.from || q.days) {
    const days = Number(q.days || 1)
    if (!Number.isSafeInteger(days) || days < 1 || days > 36500)
      throw Object.assign(Error('Ogiltigt dagintervall'), { status: 400 })
    add('substr(g.ended,1,10)>=?', String(q.from || offset(day(), 1 - days)))
  }
  if (q.to) add('substr(g.ended,1,10)<=?', String(q.to))
  if (q.min)
    add('(CASE WHEN g.black=? THEN g.blackRating ELSE g.whiteRating END)>=?', player, Number(q.min))
  if (q.max)
    add('(CASE WHEN g.black=? THEN g.blackRating ELSE g.whiteRating END)<=?', player, Number(q.max))
  if (q.pending === '1') add(lastRun + ' IS NULL')
  const from = ' FROM games g ' + (where.length ? 'WHERE ' + where.join(' AND ') : '')
  const total = db.get('SELECT count(*) n' + from, ...args).n
  const rows = db.all(
    `SELECT g.*,${lastRun} run,
    (SELECT j.state FROM jobs j JOIN runs t ON j.run=t.id WHERE j.kind='analysis' AND t.game=g.id AND t.rev=g.revision ORDER BY j.id DESC LIMIT 1) jobState` +
      from +
      ' ORDER BY g.ended DESC,g.id DESC LIMIT ? OFFSET ?',
    ...args,
    limit || -1,
    skip,
  )
  return { total, rows: rows.map((g) => ({ ...g, ...view(g, player) })) }
}
export function groupStats(items, key) {
  const groups = new Map()
  for (const item of items) {
    const value = key(item)
    if (!groups.has(value)) groups.set(value, [])
    groups.get(value).push(item)
  }
  return [...groups]
    .map(([label, list]) => {
      const decisions = list.flatMap((r) => r.decisions)
      const eligible = decisions.filter((m) => m.cp != null)
      const first = list
        .map((r) => r.decisions.find((m) => m.weight >= 100)?.number)
        .filter(Boolean)
        .sort((a, b) => a - b)
      const replies = Object.create(null)
      for (const r of list) if (r.reply) replies[r.reply] = (replies[r.reply] || 0) + 1
      return {
        label,
        ...record(list.map((g) => g.result)),
        covered: list.filter((r) => r.run).length,
        cp: eligible.length
          ? Math.round(eligible.reduce((n, m) => n + m.cp, 0) / eligible.length)
          : null,
        count: eligible.length,
        first: first[Math.floor(first.length / 2)] ?? null,
        replies: Object.entries(replies)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4),
      }
    })
    .sort((a, b) => b.n - a.n)
}
// A material-based endgame takes precedence, including in custom starting positions.
export function phase(fen, number) {
  const value = { n: 3, b: 3, r: 5, q: 9 }
  let material = 0
  for (const piece of fen.split(' ')[0].toLowerCase()) material += value[piece] ?? 0
  return material <= 14 ? 'Slutspel' : number <= 10 ? 'Öppning' : 'Mittspel'
}
function readGrades(db, game) {
  const plies = db.all(
    'SELECT number,mover,san,clock,uci,fen FROM plies WHERE game=? AND rev=? ORDER BY ply',
    game.id,
    game.revision,
  )
  if (!game.run) return { plies }
  const pass = scores(db, game.run)
  const start = db.get(
    'SELECT start FROM revisions WHERE game=? AND rev=?',
    game.id,
    game.revision,
  ).start
  const grades = reviewGame(
    start,
    plies,
    pass,
    comparisons(db, game.run),
    identify(start, plies).book,
  )
  return { plies, pass, start, grades }
}
export function archive(db, q, limit, skip) {
  const page = filtered(db, q, limit, skip)
  if (q.quality === '1' && q.inbox !== '1') {
    for (const game of page.rows) {
      if (!game.run) continue
      const { plies, grades } = readGrades(db, game)
      game.grades = report(plies, grades, game.side).counts
    }
  }
  return page
}
export function stats(db, q) {
  const { rows } = filtered(db, q)
  const quality = {
    counts: emptyCounts(),
    samples: {},
    moves: 0,
    covered: 0,
    phases: ['Öppning', 'Mittspel', 'Slutspel'].map((label) => ({ label, n: 0, errors: 0 })),
  }
  const clocks = new Map(),
    numbers = new Map()
  const push = (map, label, d) => {
    if (!map.has(label)) map.set(label, { label, n: 0, swings: 0 })
    const row = map.get(label)
    row.n++
    if (d.weight >= 100) row.swings++
  }
  for (const r of rows) {
    const { plies, pass, start, grades } = readGrades(db, r)
    r.sequence = plies
      .slice(0, 4)
      .map((p) => p.san)
      .join(' ')
    r.reply = plies[4]?.san
    r.decisions = []
    if (!r.run) continue
    let previous = null
    plies.forEach((p, i) => {
      if (p.mover !== r.side) return
      quality.moves++
      const grade = grades[i]?.grade
      if (grade) {
        quality.covered++
        quality.counts[grade]++
        const sample = {
          game: r.id,
          ply: i + 1,
          number: p.number,
          side: r.side,
          opponent: r.opponent,
        }
        quality.samples[grade] ??= sample
        const label = phase(i ? plies[i - 1].fen : start, p.number)
        const group = quality.phases.find((row) => row.label === label)
        if (grade !== 'other') group.n++
        if (errors.includes(grade)) {
          group.errors++
          group.sample ??= sample
        }
      }
      const d = { ...swing(pass[i], pass[i + 1], p.mover), number: p.number }
      r.decisions.push(d)
      const simple = /^\d+(\+\d+)?$/.test(r.control)
      const clock =
        !simple || previous == null ? 'Okänd tid' : previous < 30 ? 'Under 30 s' : 'Minst 30 s'
      previous = p.clock
      if (d.weight != null) {
        push(clocks, clock, d)
        push(numbers, p.number, d)
      }
    })
  }
  const segment = (r) => (r.side === 'w' ? 'Vit' : 'Svart') + ' · ' + (r.speed || 'Okänd')
  const firstTries = db.all(
    'SELECT status FROM attempts WHERE id IN (SELECT min(id) FROM attempts GROUP BY card)',
  )
  return {
    quality,
    overall: groupStats(rows, () => 'Alla')[0] || record([]),
    segments: groupStats(rows, segment),
    openings: groupStats(
      rows,
      (r) => segment(r) + ' · ' + r.sequence + (r.opening ? ' · ' + r.opening : ''),
    ),
    ratings: groupStats(rows, (r) =>
      r.rating
        ? Math.floor(r.rating / 200) * 200 + '–' + (Math.floor(r.rating / 200) * 200 + 199)
        : 'Okänd',
    ),
    opponents: groupStats(rows, (r) => r.opponent),
    events: groupStats(rows, (r) => r.event || 'Utan tävling'),
    clocks: [...clocks.values()],
    numbers: [...numbers.values()].sort((a, b) => a.label - b.label),
    practice: {
      first: firstTries.length,
      passed: firstTries.filter((a) => a.status === 'pass').length,
      hints: db.get('SELECT count(*) n FROM attempts WHERE hint=1').n,
    },
  }
}
