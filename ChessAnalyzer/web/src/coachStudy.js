import { Chess } from 'chess.js'
import { frames, coachTip } from './guide.js'
import { tr, t } from './i18n.js'
const pieces = { q: 'dam', r: 'torn', b: 'löpare', n: 'springare', p: 'bonde', k: 'kung' }
const definite = {
  q: 'damen',
  r: 'tornet',
  b: 'löparen',
  n: 'springaren',
  p: 'bonden',
  k: 'kungen',
}

// Describe a concrete continuation. Avoid treating the strongest reply as a prediction
// of what the strength-limited opponent will play.
function effect(frame, before, targets) {
  const b = new Chess(frame.fen)
  if (b.isStalemate())
    return tr(
      'Kungen är inte i schack men har inget lagligt drag. Det blir patt och remi.',
      'The king is safe but there is no legal move. Stalemate makes the game a draw.',
    )
  if (b.isInsufficientMaterial())
    return tr(
      'Det finns inte tillräckligt med material för matt. Partiet blir remi.',
      'There is too little material left to checkmate. The game is drawn.',
    )
  if (frame.tactic) return frame.tactic.text
  if (b.isCheck())
    return tr(
      'Schacken tvingar fram ett svar innan något annat kan göras.',
      'Check forces an immediate response before anything else can be played.',
    )
  if (frame.promotion)
    return (
      tr('Bonden når sista raden och blir en ', 'The pawn reaches the last rank and becomes a ') +
      t(frame.promotion) +
      '.'
    )
  const other = b.turn()
  const mover = other === 'w' ? 'b' : 'w'
  const from = new Chess(before)
  const defended = from.get(frame.to)?.color === other
  if (defended && b.moves({ verbose: true }).some((m) => m.to === frame.to))
    return (
      tr('Pjäsen på ', 'The piece on ') +
      frame.to +
      tr(
        ' kan tas tillbaka. Jämför värdet på pjäserna i bytet.',
        ' can be recaptured. Compare the pieces involved in the trade.',
      )
    )
  const loose = b
    .board()
    .flat()
    .filter((p) => p && p.color === other && p.type !== 'k' && !b.attackers(p.square, other).length)
    .sort((a, b) => 'qrbnp'.indexOf(a.type) - 'qrbnp'.indexOf(b.type))
  for (const p of loose) {
    const src = b
      .attackers(p.square, mover)
      .find((s) => !from.attackers(p.square, mover).includes(s))
    if (!src) continue
    const piece = b.get(src).type
    targets.push(p.square)
    if (src !== frame.to) targets.push(src)
    return tr(
      `Nu angriper ${definite[piece]} på ${src} den oskyddade ${definite[p.type]} på ${p.square}.`,
      `The ${t(pieces[piece])} on ${src} now attacks the undefended ${t(pieces[p.type])} on ${p.square}.`,
    )
  }
  const tip = coachTip(frame)
  if (tip) return tip
  if (frame.icon[1] === 'p' && 'de'.includes(frame.to[0]) && '45'.includes(frame.to[1]))
    return (
      tr('Bonden tar plats i centrum på ', 'The pawn claims a central square on ') + frame.to + '.'
    )
  if (frame.icon[1] === 'k') {
    const near = b
      .board()
      .flat()
      .filter((p) => p?.type === 'p' && b.attackers(p.square, mover).includes(frame.to))
    if (near.length)
      return tr('Kungen når bonden på ', 'The king now reaches the pawn on ') + near[0].square + '.'
  }
  if ('nb'.includes(frame.icon[1]) && '18'.includes(frame.from[1]) && !'18'.includes(frame.to[1]))
    return tr(
      'Pjäsen lämnar första raden och kommer in i spelet.',
      'The piece comes off the back rank and into play.',
    )
}

// Start the reply branch after the submitted move. The alternative always starts
// at the same original decision, with no change to the saved game.
export function study(before, turn, branch, at) {
  const better = branch === 'idea'
  const after = frames(before, [turn.code])[1]
  const line = frames(better ? before : turn.fen, turn[branch])
  const index = Math.min(at, line.length - 1)
  const frame = line[index]
  const next = line[index + 1]
  const example = next || (index ? frame : after)
  const start = next ? frame.fen : index ? line[index - 1].fen : before
  const targets = [...(example.tactic?.targets || [])]
  const b = new Chess(example.fen)
  if (b.isCheck()) targets.push(...b.findPiece({ color: b.turn(), type: 'k' }))
  const why = effect(example, start, targets)
  return {
    fen: frame.fen,
    arrow: next?.code,
    last: frame.code || (!better ? turn.code : null),
    targets: [...new Set(targets)],
    text: example.text,
    effect: why,
    index,
    length: line.length - 1,
    better,
    turn,
  }
}
