import { Chess } from 'chess.js'

// Only animate a verifiable single ply. Jumping between unrelated puzzles must
// never look like a chess move. In reverse replay we animate the same path back.
export function travel(before, after) {
  const b = new Chess(before),
    a = new Chess(after)
  const ply = (board) => board.moveNumber() * 2 + Number(board.turn() === 'b')
  const delta = ply(a) - ply(b)
  if (Math.abs(delta) !== 1) return
  const [from, to] = delta > 0 ? [b, a] : [a, b]
  const side = from.turn()
  const changed = (first, second) =>
    first
      .board()
      .flat()
      .filter((p) => p?.color === side && second.get(p.square)?.color !== side)
  const gone = changed(from, to),
    added = changed(to, from)
  if (!gone.length || gone.length > 2 || added.length !== gone.length) return
  const pick = (pieces) => (pieces.length === 1 ? pieces[0] : pieces.find((p) => p.type === 'k'))
  const src = pick(gone),
    dst = pick(added)
  if (!src || !dst) return
  let m
  try {
    m = from.move({
      from: src.square,
      to: dst.square,
      promotion: src.type !== dst.type ? dst.type : undefined,
    })
  } catch {
    return
  }
  if (m.after !== to.fen()) return
  const paths = [[src.square, dst.square]]
  if (m.isKingsideCastle()) paths.push(['h' + src.square[1], 'f' + src.square[1]])
  if (m.isQueensideCastle()) paths.push(['a' + src.square[1], 'd' + src.square[1]])
  return {
    paths: delta > 0 ? paths : paths.map((p) => p.reverse()),
    capture: delta > 0 && m.captured ? (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) : null,
  }
}

export function animateBoard(el, route, dropped, captured) {
  const cell = (square) => el.querySelector('[data-square="' + square + '"]')
  const duration = dropped ? 125 : 255
  for (const [src, dst] of route.paths) {
    const piece = cell(dst)?.querySelector('svg')
    if (!piece) continue
    const a = cell(src).getBoundingClientRect(),
      b = cell(dst).getBoundingClientRect()
    const translate =
      dropped === dst ? 'scale(1.13)' : `translate(${a.left - b.left}px,${a.top - b.top}px)`
    piece.animate(
      [
        { transform: translate, zIndex: 4 },
        { transform: 'none', zIndex: 4 },
      ],
      { duration, easing: 'cubic-bezier(.22,.72,.24,1)' },
    )
  }
  if (captured) {
    cell(route.capture).append(captured)
    captured
      .animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.55)' }], {
        duration: duration * 0.8,
        fill: 'forwards',
      })
      .finished.then(
        () => captured.remove(),
        () => captured.remove(),
      )
  }
}
