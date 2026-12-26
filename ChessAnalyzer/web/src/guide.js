import { Chess } from 'chess.js'

const piece = { p: 'bonde', r: 'torn', b: 'löpare', n: 'springare', q: 'dam', k: 'kung' }
const definite = { p: 'bonden', r: 'tornet', b: 'löparen', n: 'springaren', q: 'damen', k: 'kungen' }
const owner = { w: 'Vit', b: 'Svart' }

export function describe(move) {
  const who = owner[move.color]
  if (move.isKingsideCastle()) return who + ' gör kort rockad'
  if (move.isQueensideCastle()) return who + ' gör lång rockad'
  const action = move.captured
    ? ' tar ' +
      definite[move.captured] +
      ' med ' +
      definite[move.piece] +
      (move.isEnPassant() ? ' en passant' : '') +
      ' på '
    : ' flyttar ' + definite[move.piece] + ' till '
  return (
    who +
    action +
    move.to +
    (move.promotion
      ? ' och får ' + (move.promotion === 'r' ? 'ett ' : 'en ') + piece[move.promotion]
      : '')
  )
}

export function frames(fen, codes) {
  const b = new Chess(fen)
  const steps = [{ fen }]
  for (const code of codes) {
    if (b.isGameOver()) break
    const m = b.move({ from: code.slice(0, 2), to: code.slice(2, 4), promotion: code[4] })
    const effect = b.isCheckmate()
      ? ' · Schackmatt'
      : b.isCheck()
        ? ' · Schack'
        : b.isDraw()
          ? ' · Remi'
          : ''
    steps.push({
      fen: b.fen(),
      code,
      text: describe(m) + effect,
      icon: m.color + m.piece,
      name: piece[m.piece],
      from: m.from,
      to: m.to,
      promotion: piece[m.promotion],
      event: !!(m.captured || m.promotion || effect),
    })
  }
  return steps
}

// Until a paired search is available, append the engine reply from the resulting position.
export function routes(before, move, d, own) {
  const played = d.deep ? d.played.pv : [move.uci, ...(d.played?.pv ?? [])]
  const choices = [{ name: own ? 'Ditt drag' : 'Motståndarens drag', codes: played, tone: d.tone }]
  if (d.best?.pv && d.best.best !== move.uci)
    choices.push({ name: 'Motorns val', codes: d.best.pv, tone: 'best' })
  return choices.map((c) => ({ ...c, steps: frames(before, c.codes) }))
}
