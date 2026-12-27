import { loss, sign } from './calc.js'
import { openingGuide } from './openings.js'

// One bucket per decision. The colours, symbols and order are shared by every view.
export const grades = {
  brilliant: ['Briljant', '!!', 'Motorns förstaval offrar en pjäs och leder till tvingande matt.'],
  best: ['Bäst', '★', 'Motorns förstaval eller direkt schackmatt.'],
  excellent: ['Utmärkt', '!', 'Högst 0,10 bonde i tapp eller en annan väg till matt.'],
  good: ['Bra', '✓', 'Högst 0,30 bonde i tapp.'],
  inaccuracy: ['Inexakt', '?!', 'Ett tapp på 0,31–0,79 bonde.'],
  mistake: ['Misstag', '?', 'Ett tapp på 0,80–1,99 bönder.'],
  blunder: ['Blunder', '??', 'Minst två bönder i tapp eller ett drag som tillåter tvingande matt.'],
  book: [
    'Bokdrag',
    '▤',
    'Känt drag eller känd ställning i öppningsguiden, med högst 0,30 bonde i tapp.',
  ],
  other: ['Övrigt', '•', 'Exempelvis remi eller en osäker mattbedömning.'],
}
export const errors = ['mistake', 'blunder']
export const positive = ['brilliant', 'best', 'excellent', 'good', 'book']
export const emptyCounts = () => Object.fromEntries(Object.keys(grades).map((k) => [k, 0]))

export function reviewGame(start, plies, pass, pairs = {}, named = {}) {
  const book = openingGuide(start, plies)
  return plies.map((move, i) =>
    decision(
      move,
      i,
      pass,
      pairs[i],
      book[i] ||
        (named[i] && {
          name: named[i],
          idea: 'Ställningen finns i öppningsguiden. Prova fortsättningen på brädet.',
        }),
    ),
  )
}

export function report(plies, decisions, side) {
  const counts = emptyCounts()
  let total = 0,
    covered = 0,
    streak = 0,
    longest = 0
  for (const [i, move] of plies.entries()) {
    if (move.mover !== side) continue
    total++
    const grade = decisions[i]?.grade
    if (grade) {
      counts[grade]++
      covered++
    }
    streak = positive.includes(grade) ? streak + 1 : 0
    longest = Math.max(longest, streak)
  }
  return { counts, total, covered, longest }
}

const number = (value) => value.toLocaleString('sv-SE', { maximumFractionDigits: 2 })
export function advantage(score) {
  if (score?.kind === 'terminal') return score.outcome === '1/2-1/2' ? 'Remi' : 'Schackmatt'
  if (score?.kind === 'mate')
    return (score.white > 0 ? 'Vit' : 'Svart') + ' matt i ' + Math.abs(score.white)
  if (score?.kind !== 'cp') return 'Ej bedömt'
  if (Math.abs(score.white) <= 30) return 'Jämnt'
  return (score.white > 0 ? 'Vit' : 'Svart') + ' bättre med ' + number(Math.abs(score.white) / 100)
}

// Index i is the position before the played move. Both stored scores are White-relative,
// including the restricted search whose root is the very same position as the best line.
export function decision(move, i, pass, pair, book) {
  const best = pair?.best ?? pass[i]
  const after = pass[i + 1]
  const played = pair?.played ?? after
  const side = sign(move.mover)
  const result = (grade, tone, label, reason) => ({
    grade,
    tone,
    label,
    reason,
    deep: !!pair,
    best,
    played,
  })
  if (after?.kind === 'terminal') {
    return after.outcome === '1/2-1/2'
      ? result('other', 'neutral', 'Remi', 'Partiet slutar i remi på brädet.')
      : result('best', 'best', 'Schackmatt', 'Kungen står i schack och kan inte räddas.')
  }
  if (!best?.best || best.kind === 'unknown' || !played || played.kind === 'unknown') return null
  const same = best.best === move.uci
  const mateFor = (s) => (s.kind === 'mate' ? Math.sign(s.white) * side : 0)
  if (mateFor(played) === 1) {
    // Conservative sacrifice test. Both searches must see mate. A non-capturing
    // piece move is met by a capture on its destination in the engine's line.
    if (
      same &&
      mateFor(best) === 1 &&
      /^[NBRQ]/.test(move.san) &&
      !move.san.includes('x') &&
      best.pv?.[1]?.slice(2, 4) === move.uci.slice(2, 4) &&
      best.san?.[1]?.includes('x')
    )
      return result(
        'brilliant',
        'best',
        'Matt med offer',
        'Du kan se hur motståndaren tar pjäsen på ' +
          move.uci.slice(2, 4) +
          '. Trots offret kan matt inte stoppas.',
      )
    return result(
      same ? 'best' : 'excellent',
      'best',
      same ? 'Motorns val' : 'Vinstväg',
      'Det finns en väg till matt även vid bästa försvar.',
    )
  }
  if (mateFor(played) === -1) {
    if (mateFor(best) === -1)
      return result(
        'other',
        'neutral',
        'Matt hotar',
        'Motorn ser en tvingande matt redan före draget.',
      )
    if (same)
      return result('other', 'neutral', 'Osäkert', 'Motorns sökningar ger olika besked om matt.')
    return result(
      'blunder',
      'danger',
      'Tillåter matt',
      'Motståndaren kan tvinga fram matt. Följ svaret på brädet.',
    )
  }
  if (mateFor(best) === 1 && !same)
    return result(
      'other',
      'caution',
      'Möjlig matt',
      'Motorn ser matt i sitt förslag men har inte bekräftat matt efter partiets drag.',
    )
  const cp = loss(best, played, move.mover)
  if (
    book &&
    cp !== null &&
    (same || cp <= 30) &&
    !(pair && side * (played.white - best.white) > 30)
  )
    return result('book', 'good', book.name, book.idea)
  if (same)
    return result(
      'best',
      'best',
      'Motorns val',
      'Samma drag som motorn valde i den här ställningen.',
    )
  if (cp === null || (pair && side * (played.white - best.white) > 30))
    return result('other', 'neutral', 'Osäkert', 'Sökningarna ger inget säkert svar om skillnaden.')
  if (cp <= 30)
    return result(
      cp <= 10 ? 'excellent' : 'good',
      'good',
      'Nära toppen',
      cp <= 10
        ? 'Nästan lika starkt som motorns val i den här analysen.'
        : 'Skillnaden ligger inom tre tiondelar av en bondes värde.',
    )
  const gap =
    'Motorns förslag värderas cirka ' +
    number(cp / 100) +
    (cp === 100 ? ' bonde' : ' bönder') +
    ' högre.'
  if (cp < 80) return result('inaccuracy', 'caution', 'Litet tapp', gap)
  return result(
    cp >= 200 ? 'blunder' : 'mistake',
    'danger',
    cp >= 200 ? 'Stort tapp' : 'Tydligt tapp',
    gap,
  )
}

export function arrowGeometry(code, side) {
  const center = (file, rank) => {
    const x = (file.charCodeAt(0) - 97) * 100 + 50,
      y = (8 - Number(rank)) * 100 + 50
    return side === 'b' ? [800 - x, 800 - y] : [x, y]
  }
  const [x, y] = center(code[0], code[1]),
    [tx, ty] = center(code[2], code[3])
  const distance = Math.hypot(tx - x, ty - y)
  const angle = (Math.atan2(ty - y, tx - x) * 180) / Math.PI
  return { x, y, distance, angle }
}
