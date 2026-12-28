import { Chess } from 'chess.js'
import { language, t, tr } from './i18n.js'

const piece = { p: 'bonde', r: 'torn', b: 'löpare', n: 'springare', q: 'dam', k: 'kung' }
const definite = {
  p: 'bonden',
  r: 'tornet',
  b: 'löparen',
  n: 'springaren',
  q: 'damen',
  k: 'kungen',
}
const owner = { w: 'Vit', b: 'Svart' }

export function describe(move) {
  const who = owner[move.color]
  if (language.value === 'en') {
    if (move.isKingsideCastle()) return t(who) + ' castles kingside'
    if (move.isQueensideCastle()) return t(who) + ' castles queenside'
    return (
      t(who) +
      ' moves the ' +
      t(piece[move.piece]) +
      ' to ' +
      move.to +
      (move.captured
        ? ', taking the ' + t(piece[move.captured]) + (move.isEnPassant() ? ' en passant' : '')
        : '') +
      (move.promotion ? ', promoting to a ' + t(piece[move.promotion]) : '')
    )
  }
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

// Teach an observable consequence, without guessing the player's intention.
function tactic(b, m) {
  if (b.isCheckmate())
    return {
      title: 'Schackmatt',
      get text() {
        return t('Det går varken att fly, slå den hotande pjäsen eller blockera schacken.')
      },
    }
  if (b.isDraw()) return
  if (m.piece === 'n' || (m.piece === 'p' && !m.promotion)) {
    const targets = b
      .board()
      .flat()
      .filter(
        (p) =>
          p &&
          p.color !== m.color &&
          'kqr'.includes(p.type) &&
          b.attackers(p.square, m.color).includes(m.to),
      )
    if (targets.length >= 2)
      return {
        title: 'Gaffel',
        get text() {
          if (language.value === 'en')
            return (
              'From ' +
              m.to +
              ' the ' +
              t(piece[m.piece]) +
              ' attacks both the ' +
              targets
                .slice(0, 2)
                .map((p) => t(piece[p.type]) + ' on ' + p.square)
                .join(' and the ') +
              '.'
            )
          return (
            'Från ' +
            m.to +
            ' angriper ' +
            definite[m.piece] +
            ' både ' +
            definite[targets[0].type] +
            ' på ' +
            targets[0].square +
            ' och ' +
            definite[targets[1].type] +
            ' på ' +
            targets[1].square +
            '.'
          )
        },
        targets: targets.map((p) => p.square),
      }
  }
  const next = owner[b.turn()]
  if (b.isCheck() && b.moves().length === 1)
    return {
      title: 'Tvingat svar',
      get text() {
        return (
          t(next) +
          tr(
            ' har bara ett lagligt drag för att komma ur schacken.',
            ' has only one legal way out of check.',
          )
        )
      },
    }
  if (m.captured && !b.moves({ verbose: true }).some((r) => r.to === m.to))
    return {
      title: 'Inget direkt återslag',
      get text() {
        return (
          t(next) +
          tr(' kan inte slå tillbaka på ', ' cannot recapture on ') +
          m.to +
          tr(' i nästa drag.', ' on the next move.')
        )
      },
    }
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
      get text() {
        return describe(m) + (effect ? ' · ' + t(effect.slice(3)) : '')
      },
      icon: m.color + m.piece,
      name: piece[m.piece],
      from: m.from,
      to: m.to,
      promotion: piece[m.promotion],
      event: !!(m.captured || m.promotion || effect),
      tactic: steps.length <= 4 ? tactic(b, m) : undefined,
    })
  }
  return steps
}

// Describe what changes on the board, without guessing at the engine's plan.
export function coachTip(frame) {
  if (!frame) return
  if (frame.tactic) return frame.tactic.text
  const b = new Chess(frame.fen)
  if (b.isGameOver()) return
  const { color, type } = b.get(frame.to)
  if (type === 'k' && Math.abs(frame.from.charCodeAt(0) - frame.to.charCodeAt(0)) === 2)
    return tr(
      'Rockaden flyttar kungen från centrum och aktiverar tornet i samma drag.',
      'Castling moves the king away from the centre and brings the rook into play in one turn.',
    )
  const attacks = (square) => b.attackers(square, color).includes(frame.to)
  const threat = b
    .board()
    .flat()
    .find((p) => p && p.color !== color && p.type === 'q' && attacks(p.square))
  if (threat)
    return tr('Draget angriper damen på ', 'This move attacks the queen on ') + threat.square + '.'
  const centre = ['d4', 'e4', 'd5', 'e5'].filter(attacks)
  if (centre.length)
    return (
      tr('Från ', 'From ') +
      frame.to +
      tr(' bevakar pjäsen ', ', the piece covers ') +
      centre.join(tr(' och ', ' and ')) +
      tr(' i centrum.', ' in the centre.')
    )
  if (type === 'p' && (color === 'w' ? frame.to[1] === '7' : frame.to[1] === '2'))
    return tr('Bonden är nu ett steg från förvandling.', 'The pawn is now one step from promotion.')
}

// Until a paired search is available, append the engine reply from the resulting position.
export function routes(before, move, d, own) {
  const played = d.deep ? d.played.pv : [move.uci, ...(d.played?.pv ?? [])]
  const choices = [{ name: own ? 'Ditt drag' : 'Motståndarens drag', codes: played, tone: d.tone }]
  if (d.best?.pv && d.best.best !== move.uci)
    choices.push({ name: 'Motorns val', codes: d.best.pv, tone: 'best' })
  return choices.map((c) => ({ ...c, steps: frames(before, c.codes) }))
}
