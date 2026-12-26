import { Chess, DEFAULT_POSITION } from 'chess.js'
import { createHash } from 'node:crypto'

export const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const MAX_BYTES = 4 * 1024 * 1024
export const moveCode = (m) => m.from + m.to + (m.promotion || '')
export function play(board, code) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(code)) throw Error('Ogiltigt drag')
  const m = board.move({ from: code.slice(0, 2), to: code.slice(2, 4), promotion: code[4] })
  if (moveCode(m) !== code) throw Error('Ogiltig promovering')
  return m
}

// Token boundaries, not blank lines, determine where a game ends.
export function splitPGN(text) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > MAX_BYTES)
    throw Error('Ange PGN på högst 4 MiB')
  const games = []
  let game,
    start = 0,
    depth = 0,
    i = 0
  function reset() {
    game = { tags: Object.create(null), moves: [] }
  }
  function finish(end) {
    if (games.length >= 200) throw Error('Högst 200 partier åt gången')
    games.push({ ...game, pgn: text.slice(start, end) })
    start = end
    reset()
  }
  reset()
  const tag = /\[(\w+)\s+"((?:[^"\\\r\n]|\\["\\])*)"\s*\]/y
  const token = /[^\s;()[\]{}]+/y
  while (i < text.length) {
    const ch = text[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '{' || ch === ';' || (ch === '%' && (!i || text[i - 1] === '\n'))) {
      const end = text.indexOf(ch === '{' ? '}' : '\n', i + 1)
      if (end < 0 && ch === '{') game.error = 'Oavslutad kommentar'
      const comment = text.slice(i + 1, end < 0 ? text.length : end)
      const clk = comment.match(/\[%clk\s+(\d{1,4}):([0-5]\d):([0-5]\d(?:\.\d+)?)\]/)
      if (clk && !depth && game.moves.length)
        game.moves.at(-1).clock = 3600 * clk[1] + 60 * clk[2] + Number(clk[3])
      i = end < 0 ? text.length : end + 1
      continue
    }
    if (ch === '(') {
      if (++depth > 16) throw Error('Högst 16 nivåer av varianter')
      i++
      continue
    }
    if (ch === ')') {
      if (!depth) game.error = 'Oväntad parentes'
      else depth--
      i++
      continue
    }
    if (depth) {
      i++
      continue
    }
    if (ch === '[') {
      if (game.moves.length || game.result) finish(i)
      tag.lastIndex = i
      const match = tag.exec(text)
      if (!match) {
        game.error = 'Felaktig PGN-tagg'
        const nl = text.indexOf('\n', i)
        i = nl < 0 ? text.length : nl + 1
        continue
      }
      const [, name, value] = match
      if (name in game.tags || name.length > 64 || value.length > 2048 || /[\x00-\x1f]/.test(value))
        game.error = 'Ogiltig eller upprepad tagg'
      game.tags[name] = value.replace(/\\(["\\])/g, '$1')
      i = tag.lastIndex
      continue
    }
    token.lastIndex = i
    const t = token.exec(text)
    if (!t) {
      game.error = 'Felaktigt tecken'
      i++
      continue
    }
    if (game.result) finish(i)
    i = token.lastIndex
    const san = t[0]
      .replace(/^\d+\.(?:\.\.)?/, '')
      .replace(/\$\d+/g, '')
      .replace(/[!?]+$/, '')
    if (!san || san === '...') continue
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) {
      game.result = san
      continue
    }
    if (game.moves.length >= 600) game.error = 'Högst 600 halvdrag'
    else game.moves.push({ san })
  }
  if (depth) game.error = 'Oavslutad variant'
  finish(text.length)
  return games
}

export function replay(game) {
  const { tags: t, result, moves, pgn } = game
  if (game.error) throw Error(game.error)
  if (t.Variant && !/^(standard|chess|normal)$/i.test(t.Variant)) throw Error('Varianten stöds inte')
  if (!t.White?.trim() || !t.Black?.trim() || !t.Result) throw Error('White, Black och Result krävs')
  if (!result || result === '*' || t.Result === '*') throw Error('Partiet är inte avslutat')
  if (result !== t.Result) throw Error('Motstridiga resultat')
  if (!moves.length) throw Error('Inga drag')
  if (!['0', '1', undefined].includes(t.SetUp) || (t.SetUp === '1') !== !!t.FEN)
    throw Error('Kontrollera SetUp och FEN')
  const board = new Chess(t.FEN || DEFAULT_POSITION)
  const start = board.fen()
  if (t.FEN) {
    const other = board.turn() === 'b' ? 'w' : 'b'
    const king = board
      .board()
      .flat()
      .find((p) => p?.color === other && p.type === 'k')
    if (!king || board.isAttacked(king.square, board.turn()) || board.moveNumber() > 10000)
      throw Error('Ogiltig startställning')
  }
  const plies = moves.map(({ san, clock }, index) => {
    const ply = index + 1
    try {
      if (board.isGameOver() || san.length > 16 || san === '--') throw Error()
      const number = board.moveNumber()
      const m = board.move(
        san.replace(/^0-0(-0)?/, (s) => s.replaceAll('0', 'O')),
        { strict: true },
      )
      if (!m.from || m.from === m.to || m.captured === 'k') throw Error()
      return {
        ply,
        number,
        mover: m.color,
        san: m.san,
        uci: moveCode(m),
        fen: board.fen(),
        clock: clock ?? null,
      }
    } catch {
      throw Error(`Otillåtet drag vid halvdrag ${ply} (${san.slice(0, 16)})`)
    }
  })
  if (
    board.isGameOver() &&
    (board.isCheckmate() ? (board.turn() === 'b' ? '1-0' : '0-1') : '1/2-1/2') !== result
  )
    throw Error('Resultatet stämmer inte med slutställningen')
  const history = digest([start, plies.map((x) => x.uci)])
  const fingerprint = digest([
    history,
    t.White.toLowerCase(),
    t.Black.toLowerCase(),
    t.UTCDate || t.Date,
    t.UTCTime || t.StartTime,
    result,
  ])
  return { tags: t, pgn, start, result, plies, history, fingerprint }
}

export function position(game, index) {
  const board = new Chess(game.start)
  const moves = game.plies.slice(0, index).map((m) => {
    play(board, m.uci)
    return m.uci
  })
  const base = game.start === DEFAULT_POSITION ? 'startpos' : 'fen ' + new Chess(game.start).fen()
  return { board, command: 'position ' + base + (moves.length ? ' moves ' + moves.join(' ') : '') }
}
