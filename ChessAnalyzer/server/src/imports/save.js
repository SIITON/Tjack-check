export function gameURL(s) {
  const match =
    typeof s === 'string' &&
    /^https:\/\/(?:www\.)?chess\.com\/(?:game\/(live|daily)\/|(?:live|daily)\/game\/)(\d+)\/?(?:[?#].*)?$/i.exec(
      s,
    )
  return match
    ? 'https://www.chess.com/game/' + (match[1] || s.split('/')[3]).toLowerCase() + '/' + match[2]
    : null
}
function speed(control) {
  if (!/^\d+(\+\d+)?$/.test(control || '')) return control?.includes('/') ? 'daily' : null
  const [base, inc = 0] = control.split('+').map(Number)
  const seconds = base + 40 * inc
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : 'rapid'
}
function date(tags) {
  const day = (tags.UTCDate || tags.Date || '').replaceAll('.', '-')
  const time = tags.UTCTime || tags.StartTime || '12:00:00'
  const stamp = day + 'T' + time + 'Z'
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(stamp) && Number.isFinite(Date.parse(stamp))
    ? new Date(stamp).toISOString()
    : null
}
export function save(db, g, meta = {}) {
  const { tags: t, history, fingerprint, start, pgn, plies, result } = g
  const url = gameURL(meta.url) || gameURL(t.Link)
  const control = meta.time_control || t.TimeControl || null
  const info = [
    meta.white?.username || t.White,
    meta.black?.username || t.Black,
    result,
    meta.end_time ? new Date(meta.end_time * 1000).toISOString() : date(t),
    meta.white?.rating || Number(t.WhiteElo) || null,
    meta.black?.rating || Number(t.BlackElo) || null,
    meta.time_class || speed(control),
    control,
    meta.opening || t.Opening || t.ECO || null,
    t.Event || null,
    t.Round || null,
    meta.rated == null ? null : Number(meta.rated),
    meta.white ? JSON.stringify([meta.white.result, meta.black.result]) : null,
    fingerprint,
  ]
  return db.tx(() => {
    const matches = db.all(
      `SELECT g.*,a.url FROM games g LEFT JOIN aliases a ON a.game=g.id WHERE fingerprint=?`,
      fingerprint,
    )
    let existing =
      url && db.get('SELECT g.* FROM games g JOIN aliases a ON g.id=a.game WHERE url=?', url)
    if (!existing && matches.length === 1 && (!url || !matches[0].url)) existing = matches[0]
    if (!existing && !url) existing = matches.find((m) => !m.url)
    const ambiguous = !existing && matches.length > 0 && (!url || matches.some((m) => !m.url))
    const id =
      existing?.id ||
      db.run(
        `INSERT INTO games(white,black,result,ended,whiteRating,blackRating,speed,control,opening,event,round,rated,codes,fingerprint,ambiguous)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ...info,
        Number(ambiguous),
      ).lastInsertRowid
    if (url) db.run('INSERT OR IGNORE INTO aliases VALUES(?,?)', url, id)
    let rev = existing?.revision || 1
    if (existing) {
      const current = db.get('SELECT history FROM revisions WHERE game=? AND rev=?', id, rev)
      if (meta.white || current.history !== history)
        db.run(
          `UPDATE games SET white=?, black=?,result=?,ended=coalesce(?,ended),whiteRating=coalesce(?,whiteRating),
        blackRating=coalesce(?,blackRating),speed=coalesce(?,speed),control=coalesce(?,control),opening=coalesce(?,opening),
        event=coalesce(?,event),round=coalesce(?,round),rated=coalesce(?,rated),codes=coalesce(?,codes),fingerprint=? WHERE id=?`,
          ...info,
          id,
        )
      if (current.history === history) return { id, status: 'duplicate' }
      rev++
      db.run('UPDATE games SET revision=?,reviewed=0 WHERE id=?', rev, id)
      db.run(
        "UPDATE jobs SET state='cancelled' WHERE state IN ('queued','running','paused') AND run IN (SELECT id FROM runs WHERE game=?)",
        id,
      )
      db.run(
        'UPDATE cards SET active=0 WHERE id IN (SELECT card FROM sources JOIN runs ON runs.id=sources.run WHERE game=?) AND NOT EXISTS (SELECT 1 FROM sources s JOIN runs r ON r.id=s.run JOIN games g ON g.id=r.game AND g.revision=r.rev WHERE s.card=cards.id)',
        id,
      )
    }
    db.run('INSERT INTO revisions VALUES(?,?,?,?,?)', id, rev, pgn, start, history)
    for (const p of plies)
      db.run(
        'INSERT INTO plies VALUES(?,?,?,?,?,?,?,?,?)',
        id,
        rev,
        p.ply,
        p.number,
        p.mover,
        p.san,
        p.uci,
        p.fen,
        p.clock,
      )
    return { id, status: ambiguous ? 'ambiguous' : existing ? 'revised' : 'added' }
  })
}
