import { day, offset } from '../../shared/calc.js'
import { now } from './db/store.js'

// Keep training separate from the archive and scheduled practice. Each row is
// already unique at its award boundary (position, lesson role, or coach ply).
export function trainingEvents(db, at) {
  return db.all(
    `SELECT stamp, day, 'opening' phase, label, line, 'drill' kind, status,
       CASE status WHEN 'pass' THEN 10 WHEN 'fail' THEN 2 ELSE 0 END xp
     FROM openingTries WHERE stamp<=?
     UNION ALL SELECT stamp, day, CASE WHEN lesson LIKE 'end-%' THEN 'end' ELSE 'opening' END, label, lesson,
       CASE memory WHEN 1 THEN 'memory' ELSE 'guided' END, 'pass', xp
     FROM lessonTries WHERE stamp<=?
     UNION ALL SELECT stamp, day, phase, label, NULL, 'coach',
       CASE correct WHEN 1 THEN 'pass' ELSE 'fail' END, xp
     FROM coachMoves WHERE stamp<=?
     ORDER BY stamp`,
    at,
    at,
    at,
  )
}

// Rebuild from saved attempts so refresh, historical games and portable restore agree.
// A reveal spends the day's chance for this card. An inconclusive search does not.
export function progress(db, at = now(), events = trainingEvents(db, at)) {
  const today = day(at)
  const days = new Map()
  const seen = new Set()
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' })
  const phases = { practice: 0, opening: 0, middle: 0, end: 0 }
  function add(date, phase, won, xp) {
    const saved = days.get(date) ?? { tried: 0, solved: 0, xp: 0 }
    saved.tried++
    if (won) saved.solved++
    saved.xp += xp
    phases[phase] += xp
    days.set(date, saved)
  }
  for (const { card, stamp, status } of db.all(
    "SELECT card,stamp,status FROM attempts WHERE status IN ('pass','fail','hint') AND stamp<=? ORDER BY id",
    at,
  )) {
    if (!Number.isFinite(Date.parse(stamp))) continue
    const date = format.format(new Date(stamp))
    const key = date + '/' + card
    if (seen.has(key)) continue
    seen.add(key)
    if (status === 'hint') continue
    const won = status === 'pass'
    add(date, 'practice', won, won ? 10 : 2)
  }
  for (const event of events)
    if (event.status !== 'hint') add(event.day, event.phase, event.status === 'pass', event.xp)
  const xp = Object.values(phases).reduce((a, b) => a + b, 0)
  let streak = 0
  let cursor = days.has(today) ? today : offset(today, -1)
  while (days.has(cursor)) {
    streak++
    cursor = offset(cursor, -1)
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = offset(today, i - 6)
    return { date, tried: days.get(date)?.tried ?? 0 }
  })
  return {
    today,
    week,
    streak,
    xp,
    phases,
    level: 1 + Math.floor(xp / 50),
    daily: days.get(today) ?? { tried: 0, solved: 0, xp: 0 },
  }
}
