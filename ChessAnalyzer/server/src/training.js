import { Chess } from 'chess.js'
import { day } from '../../shared/calc.js'
import { start } from '../../shared/openings.js'
import { course } from '../../shared/coach.js'
import { identify } from '../../shared/catalog.js'
import { positionKey } from '../../shared/repertoire.js'
import { decision } from '../../shared/decisions.js'
import { now } from './db/store.js'
import { play, splitPGN } from './imports/pgn.js'
import { comparisons, scores } from './engine/analysis.js'
import { requireThat } from './queue/worker.js'
import { openingPractice } from './openings.js'
import { progress, trainingEvents } from './progress.js'
import { phase } from './stats.js'

const invalid = 'Ogiltig öppningsövning'
const changed = 'Dagens utmaning har bytts ut'
const coachLimit = 60
const points = { pass: 10, fail: 2, hint: 0 }

function playerName(s) {
  requireThat(typeof s === 'string' && s.trim() && s.length <= 2048, 'Välj spelare')
  return s.trim()
}

// A challenge pins the original saved search, even if a game is analysed again.
// Resolve the board and answer from the database, never from a browser-supplied FEN.
function drill(db, run, ply, deep) {
  requireThat(
    Number.isSafeInteger(run) && run > 0 && Number.isInteger(ply) && ply >= 1 && ply <= 20,
    invalid,
  )
  const g = db.get(
    `SELECT r.game,r.rev,v.start,g.white,g.black,g.revision,
    CASE WHEN r.rev<>g.revision THEN v.pgn END historical
    FROM runs r JOIN revisions v ON v.game=r.game AND v.rev=r.rev JOIN games g ON g.id=r.game
    WHERE r.id=? AND r.state='done'`,
    run,
  )
  requireThat(g?.start === start, invalid)
  // The games row follows the latest revision. Historical drills must continue
  // to identify the original participants even after a corrected PGN arrives.
  if (g.historical) {
    const [{ tags }] = splitPGN(g.historical)
    g.white = tags.White
    g.black = tags.Black
  }
  const plies = db.all(
    'SELECT * FROM plies WHERE game=? AND rev=? AND ply<=20 ORDER BY ply',
    g.game,
    g.rev,
  )
  const i = ply - 1,
    move = plies[i]
  const fen = i ? plies[i - 1]?.fen : start
  requireThat(move && fen && phase(fen, move.number) === 'Öppning', invalid)
  const pair = deep === 0 ? undefined : comparisons(db, run)[i]
  const d = decision(move, i, scores(db, run, 20), pair)
  requireThat(
    ['blunder', 'mistake', 'inaccuracy'].includes(d?.grade) &&
      d.best.pv?.length &&
      d.best.best !== move.uci &&
      (deep == null || deep === Number(d.deep)),
    invalid,
  )
  const { opening } = identify(start, plies)
  const white = move.mover === 'w'
  const item = {
    game: g.game,
    rev: g.rev,
    run,
    ply,
    fen,
    number: move.number,
    side: move.mover,
    opponent: white ? g.black : g.white,
    label: opening?.name.split(':')[0] || 'Övrigt',
    grade: d.grade,
    deep: d.deep,
    line: opening?.id ?? null,
  }
  return {
    item,
    player: white ? g.white : g.black,
    current: g.rev === g.revision,
    key: positionKey(fen),
    best: d.best.best,
  }
}

// Prefer new or least recently assigned positions. Keep the existing repeat count
// and severity ordering when two positions were last seen on the same day.
function dailySet(db, player, today) {
  const read = () =>
    db.all(
      `SELECT d.*,t.status FROM dailyDrills d LEFT JOIN openingTries t ON t.day=d.day AND t.key=d.key
     WHERE d.day=? AND d.player=? ORDER BY d.slot`,
      today,
      player,
    )
  let rows = read()
  if (!rows.length) {
    const { drills } = openingPractice(db, { player })
    if (drills.length) {
      const seen = new Map(
        db
          .all(
            'SELECT key,max(day) last FROM dailyDrills WHERE player=? AND day<? GROUP BY key',
            player,
            today,
          )
          .map((r) => [r.key, r.last]),
      )
      const last = (r) => seen.get(positionKey(r.fen)) || ''
      const picked = drills.sort((a, b) => last(a).localeCompare(last(b))).slice(0, 3)
      db.tx(() =>
        picked.forEach((r, i) => {
          db.run(
            'INSERT INTO dailyDrills VALUES(?,?,?,?,?,?,?,?,?)',
            today,
            player,
            i + 1,
            positionKey(r.fen),
            r.run,
            r.ply,
            r.misses,
            r.visits,
            Number(r.deep),
          )
        }),
      )
      rows = read()
    }
  }
  const items = rows.map(({ run, ply, deep, status, misses, visits }) => ({
    ...drill(db, run, ply, deep).item,
    visits,
    misses,
    status,
    xp: points[status] ?? 0,
  }))
  return {
    items,
    done: items.filter((i) => i.status).length,
    solved: items.filter((i) => i.status === 'pass').length,
    xp: items.reduce((sum, i) => sum + i.xp, 0),
  }
}

function outcome(position, move) {
  if (move === null) return 'hint'
  try {
    if (typeof move !== 'string') throw Error()
    play(new Chess(position.item.fen), move)
  } catch {
    requireThat(false, 'Draget är inte tillåtet')
  }
  return move === position.best ? 'pass' : 'fail'
}

export function openingAttempt(db, { player, run, ply, move, day: requested }, stamp = now()) {
  player = playerName(player)
  const today = day(stamp)
  let selected
  if (requested !== undefined) {
    requireThat(requested === today, changed, 409)
    requireThat(Number.isSafeInteger(run) && Number.isSafeInteger(ply), invalid)
    selected = requireThat(
      db.get(
        'SELECT deep FROM dailyDrills WHERE day=? AND player=? AND run=? AND ply=?',
        today,
        player,
        run,
        ply,
      ),
      changed,
      409,
    )
  }
  const p = drill(db, run, ply, selected?.deep)
  requireThat(selected || (p.current && p.player.toLowerCase() === player.toLowerCase()), invalid)
  const result = outcome(p, move)
  const first =
    db.run(
      `INSERT INTO openingTries VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(day,key) DO NOTHING`,
      today,
      p.key,
      stamp,
      run,
      ply,
      move,
      result,
      Number(p.item.deep),
      p.item.label,
      p.item.line,
    ).changes === 1
  const status = first
    ? result
    : db.get('SELECT status FROM openingTries WHERE day=? AND key=?', today, p.key).status
  return { correct: result === 'pass', first, xp: first ? points[result] : 0, status }
}

function study(id, role) {
  requireThat(
    (typeof id === 'string' || Number.isSafeInteger(id)) && ['w', 'b', 'both'].includes(role),
    invalid,
  )
  const lesson = course(String(id))
  if (lesson?.solution) {
    const b = new Chess(lesson.fen)
    requireThat(role === b.turn(), invalid)
    const human = lesson.solution
      .map((code) => play(b, code))
      .filter((m) => m.color === role)
      .map((m) => m.lan)
    return { human, moves: lesson.id + ' ' + lesson.solution.join(' '), label: lesson.id }
  }
  requireThat(lesson?.name && lesson.line, invalid)
  const board = new Chess()
  const plies = lesson.line.split(' ').map((san) => {
    const m = board.move(san, { strict: true })
    return { san, fen: m.after, side: m.color, code: m.lan }
  })
  const { opening } = identify(start, plies)
  const human = plies.filter((p) => role === 'both' || role === p.side).map((p) => p.code)
  requireThat(human.length, invalid)
  return { human, moves: lesson.line, label: (opening?.name || lesson.name).split(':')[0] }
}

// Guidance and memory share a reward ceiling for the same line and role.
// Different catalogue aliases for an identical line cannot award twice.
export function finishLesson(db, { id, role, memory, moves }, stamp = now()) {
  const today = day(stamp)
  const lesson = study(id, role)
  requireThat(
    typeof memory === 'boolean' &&
      Array.isArray(moves) &&
      moves.length === lesson.human.length &&
      moves.every((m, i) => lesson.human[i] === m),
    'Spela hela varianten',
  )
  const { earned } = db.get(
    'SELECT coalesce(sum(xp),0) earned FROM lessonTries WHERE day=? AND moves=? AND role=?',
    today,
    lesson.moves,
    role,
  )
  const xp = Math.max(0, (memory ? 12 : 3) - earned)
  if (xp)
    db.run(
      'INSERT INTO lessonTries VALUES(?,?,?,?,?,?,?,?)',
      today,
      lesson.moves,
      role,
      Number(memory),
      stamp,
      String(id),
      lesson.label,
      xp,
    )
  return { first: xp > 0, xp, label: lesson.label }
}

// Called inside the coach transaction. A retried HTTP request or a stale tab
// cannot award the same move again, even across a midnight boundary.
export function coachAward(db, { id, ply, phase, label, correct }, stamp = now()) {
  const today = day(stamp)
  const earned = db.get('SELECT coalesce(sum(xp),0) total FROM coachMoves WHERE day=?', today).total
  const reward = correct ? 3 : 1
  const xp = earned + reward <= coachLimit ? reward : 0
  const row = db.run(
    'INSERT INTO coachMoves VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(coach,ply) DO NOTHING',
    id,
    ply,
    stamp,
    today,
    phase,
    label,
    Number(correct),
    xp,
  )
  return row.changes ? xp : 0
}

function mastery(events) {
  const groups = new Map()
  for (const e of events) {
    if (e.phase !== 'opening') continue
    if (!groups.has(e.label))
      groups.set(e.label, {
        label: e.label,
        xp: 0,
        guided: 0,
        memory: 0,
        coach: 0,
        tries: 0,
        correct: 0,
        dates: new Set(),
        recent: [],
      })
    const row = groups.get(e.label)
    row.last = e.day
    row.xp += e.xp
    if (e.line != null) row.line = String(e.line).startsWith('guide') ? e.line : Number(e.line)
    if (e.kind === 'guided') {
      row.guided++
      continue
    }
    if (e.kind === 'memory') row.memory++
    if (e.kind === 'coach') row.coach++
    row.dates.add(e.day)
    row.tries++
    const correct = Number(e.status === 'pass')
    row.correct += correct
    row.recent.push(correct)
    if (row.recent.length > 20) row.recent.shift()
  }
  return [...groups.values()]
    .map(({ dates, recent, ...r }) => {
      const days = dates.size
      const rate = recent.length ? recent.reduce((a, b) => a + b) / recent.length : 0
      return {
        ...r,
        days,
        percent: Math.round(100 * rate * Math.min(1, r.tries / 5, days / 3)),
        weak: rate < 0.7,
      }
    })
    .sort(
      (a, b) =>
        Number(b.weak) - Number(a.weak) || a.percent - b.percent || b.last.localeCompare(a.last),
    )
}

export function training(db, player, stamp = now()) {
  player = playerName(player)
  const events = trainingEvents(db, stamp)
  const { today, xp, level, streak, phases } = progress(db, stamp, events)
  return {
    today,
    xp,
    level,
    streak,
    phases,
    daily: dailySet(db, player, today),
    mastery: mastery(events),
  }
}

export function installTraining(app, worker) {
  const { db } = worker
  app.get('/api/training/endgames', (req, res) => {
    const rows = db.all(
      "SELECT lesson, max(memory) recalled,sum(xp) xp FROM lessonTries WHERE lesson LIKE 'end-%' GROUP BY lesson",
    )
    res.json({
      xp: progress(db).phases.end,
      lessons: Object.fromEntries(rows.map((row) => [row.lesson, row])),
    })
  })
  app.get('/api/training', (req, res) => res.json(training(db, req.query.player)))
  app.post('/api/training/attempt', (req, res) => res.json(openingAttempt(db, req.body)))
  app.post('/api/training/lesson', (req, res) => res.json(finishLesson(db, req.body)))
}

// Verify the same references used by scoring before publishing a restored store.
// In particular, a valid game alone does not authorise unrelated XP entries.
export function validateTraining(db, data) {
  const check = (condition) => {
    if (!condition) throw Error(invalid)
  }
  function checkTime(row) {
    check(new Date(row.stamp).toISOString() === row.stamp && day(row.stamp) === row.day)
  }
  for (const row of data.dailyDrills) {
    check(new Date(row.day).toISOString().slice(0, 10) === row.day)
    check(
      Number.isInteger(row.slot) &&
        Number.isSafeInteger(row.visits) &&
        Number.isSafeInteger(row.misses),
    )
    const p = drill(db, row.run, row.ply, row.deep)
    check(p.key === row.key && p.player.toLowerCase() === playerName(row.player).toLowerCase())
  }
  for (const row of data.openingTries) {
    checkTime(row)
    const p = drill(db, row.run, row.ply, row.deep)
    check(
      row.key === p.key &&
        row.label === p.item.label &&
        row.line === p.item.line &&
        outcome(p, row.move) === row.status,
    )
  }
  for (const row of data.lessonTries) {
    checkTime(row)
    const lesson = study(row.lesson, row.role)
    check(lesson.moves === row.moves && lesson.label === row.label)
    const guided = db.get(
      'SELECT stamp FROM lessonTries WHERE day=? AND moves=? AND role=? AND memory=0',
      row.day,
      row.moves,
      row.role,
    )
    check(
      row.memory === 0
        ? row.xp === 3
        : row.memory === 1 && (guided ? guided.stamp <= row.stamp && row.xp === 9 : row.xp === 12),
    )
  }
  const games = new Map(data.coach.map((r) => [r.id, JSON.parse(r.data).moves]))
  const totals = new Map()
  for (const row of data.coachMoves) {
    checkTime(row)
    const moves = games.get(row.coach)
    const m = moves?.[row.ply - 1]
    check(
      Number.isInteger(row.ply) &&
        m?.hint === false &&
        m.phase === row.phase &&
        m.label === row.label &&
        Number(m.correct) === row.correct &&
        row.xp === m.xp &&
        (row.xp === 0 || row.xp === (m.correct ? 3 : 1)),
    )
    const total = (totals.get(row.day) ?? 0) + row.xp
    check(total <= coachLimit)
    totals.set(row.day, total)
    moves[row.ply - 1] = null
  }
  for (const moves of games.values()) check(!moves.some((m) => m?.hint === false))
}
