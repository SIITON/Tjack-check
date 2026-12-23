export function day(instant = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(instant))
}
export function localHour(instant) {
  return Number(
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Stockholm',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(instant),
  )
}
export function offset(date, days) {
  const d = new Date(date + 'T12:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export function nightKey(now, start, end) {
  const h = localHour(now)
  if (start < end) return h >= start && h < end ? day(now) : null
  return h >= start ? day(now) : h < end ? offset(day(now), -1) : null
}
export function schedule(today, streak, success) {
  const next = success ? streak + 1 : 0
  return { streak: next, due: offset(today, [1, 3, 7, 14, 30][Math.max(0, Math.min(next - 1, 4))]) }
}
export const sign = (mover) => (mover === 'w' ? 1 : -1)
export const loss = (a, b, mover) =>
  a?.kind === 'cp' && b?.kind === 'cp' ? Math.max(0, sign(mover) * (a.white - b.white)) : null
export function swing(a, b, mover) {
  const cp = loss(a, b, mover)
  if (cp !== null) return { cp, weight: cp / (Math.abs(a.white) > 500 ? 4 : 1) }
  if (!a || !b || [a.kind, b.kind].includes('unknown')) return {}
  const winning = (s) => s.kind === 'mate' && s.white * sign(mover) > 0
  const losing = (s) => s.kind === 'mate' && s.white * sign(mover) < 0
  if (winning(a) && !winning(b) && b.kind !== 'terminal')
    return { mate: 'Möjlig missad matt', weight: 10000 }
  if (!losing(a) && losing(b)) return { mate: 'Tillåter matt', weight: 10000 }
  return {}
}
export function compare(best, answer, tolerance = 30) {
  if (best.best === answer.best) return 'pass'
  if (best.kind === 'cp' && answer.kind === 'cp') {
    const delta = best.raw - answer.raw
    return delta < -tolerance ? 'verify' : delta <= tolerance ? 'pass' : 'fail'
  }
  if (best.kind === 'mate' && answer.kind === 'mate') {
    if (best.raw > 0 && answer.raw > 0) return 'pass'
    if (best.raw > 0 && answer.raw < 0) return 'fail'
    return 'verify'
  }
  if (best.kind === 'cp' && answer.kind === 'mate' && answer.raw < 0) return 'fail'
  return 'verify'
}
export function record(results) {
  const n = results.length,
    wins = results.filter((v) => v === 'W').length,
    draws = results.filter((v) => v === 'D').length
  return {
    n,
    wins,
    draws,
    losses: n - wins - draws,
    score: n ? (wins + draws / 2) / n : null,
    winRate: n ? wins / n : null,
  }
}
export function view(game, player) {
  const side = player?.toLowerCase() === game.black.toLowerCase() ? 'b' : 'w'
  const opponent = side === 'w' ? game.black : game.white
  const result =
    game.result === '1/2-1/2' ? 'D' : game.result === (side === 'w' ? '1-0' : '0-1') ? 'W' : 'L'
  return { side, opponent, result, rating: side === 'w' ? game.whiteRating : game.blackRating }
}
export function series(scores) {
  return scores.map((s, i) =>
    s?.kind === 'cp' ? { x: i, y: 50 - 46 * Math.tanh(s.white / 450) } : null,
  )
}
