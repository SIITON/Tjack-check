import { day, offset } from '../../shared/calc.js'
import { now } from './db/store.js'

// Rebuild from saved attempts so refresh, historical games and portable restore agree.
// A reveal spends the day's chance for this card. An inconclusive search does not.
export function progress(db, at = now()) {
  const today = day(at)
  const days = new Map()
  const seen = new Set()
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' })
  let xp = 0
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
    const saved = days.get(date) ?? { tried: 0, solved: 0, xp: 0 }
    saved.tried++
    const won = status === 'pass'
    if (won) saved.solved++
    saved.xp += won ? 10 : 2
    xp += won ? 10 : 2
    days.set(date, saved)
  }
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
    level: 1 + Math.floor(xp / 50),
    daily: days.get(today) ?? { tried: 0, solved: 0, xp: 0 },
  }
}
