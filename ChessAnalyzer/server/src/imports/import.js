import { setImmediate as yieldTurn } from 'node:timers/promises'
import { replay, splitPGN } from './pgn.js'
import { save } from './save.js'
import { now } from '../db/store.js'
import { requireThat } from '../queue/worker.js'

function reject(db, source, reason, pgn) {
  db.run(
    'INSERT OR IGNORE INTO rejected(source,reason,pgn,stamp) VALUES(?,?,?,?)',
    source,
    reason,
    pgn || '',
    now(),
  )
  return { status: 'error', reason }
}
export async function manual(db, { pgn, confirm = false }) {
  let games
  try {
    games = splitPGN(pgn)
  } catch (e) {
    requireThat(false, e.message)
  }
  requireThat(typeof confirm === 'boolean', 'Välj förhandsvisning eller import')
  const rows = []
  for (const item of games) {
    let game
    try {
      game = replay(item)
    } catch (e) {
      rows.push(
        confirm ? reject(db, 'PGN', e.message, item.pgn) : { status: 'error', reason: e.message },
      )
      continue
    }
    const result = confirm ? save(db, game) : { status: 'valid' }
    rows.push({
      ...result,
      white: game.tags.White,
      black: game.tags.Black,
      moves: game.plies.length,
      result: game.result,
    })
    await yieldTurn()
  }
  return { rows, valid: rows.filter((r) => r.status !== 'error').length, total: rows.length }
}
export async function archiveGames(db, source, games, valid) {
  const summary = { added: 0, revised: 0, duplicate: 0, error: 0, ambiguous: 0 }
  for (const meta of games) {
    if (!valid()) throw Error('Avbruten')
    let game
    try {
      if (meta?.rules !== 'chess') throw Error('Varianten stöds inte')
      if (typeof meta.pgn !== 'string' || !meta.pgn.trim()) throw Error('PGN saknas')
      const list = splitPGN(meta.pgn)
      if (list.length !== 1) throw Error('Förväntade ett parti')
      game = replay(list[0])
      if (
        !['white', 'black'].every(
          (s) =>
            typeof meta[s]?.username === 'string' &&
            meta[s].username.toLowerCase() ===
              game.tags[s === 'white' ? 'White' : 'Black'].toLowerCase(),
        )
      )
        throw Error('Spelarnamnen avviker')
      if (!Number.isSafeInteger(meta.end_time) || meta.end_time <= 0 || meta.end_time > 1e10)
        throw Error('Sluttid saknas')
      const winner =
        meta.white.result === 'win' ? '1-0' : meta.black.result === 'win' ? '0-1' : '1/2-1/2'
      if (meta.white.result && meta.black.result && game.result !== winner)
        throw Error('Motstridiga resultat')
    } catch (e) {
      summary.error++
      reject(
        db,
        source + ' ' + String(meta?.url || '').slice(0, 200),
        e.message,
        typeof meta?.pgn === 'string' ? meta.pgn : '',
      )
      continue
    }
    if (typeof meta.opening !== 'string')
      meta.opening = typeof meta.eco === 'string' ? meta.eco.split('/').pop().replaceAll('-', ' ') : null
    summary[save(db, game, meta).status]++
    await yieldTurn()
  }
  return summary
}
