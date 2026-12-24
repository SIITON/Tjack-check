import { loss, sign } from './calc.js'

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
export function decision(move, i, pass, pair) {
  const best = pair?.best ?? pass[i]
  const after = pass[i + 1]
  const played = pair?.played ?? after
  const side = sign(move.mover)
  const result = (tone, label, reason) => ({ tone, label, reason, deep: !!pair, best, played })
  if (after?.kind === 'terminal') {
    return after.outcome === '1/2-1/2'
      ? result('neutral', 'Remi', 'Partiet slutar i remi på brädet.')
      : result('best', 'Schackmatt', 'Kungen står i schack och kan inte räddas.')
  }
  if (!best?.best || !played || played.kind === 'unknown') return null
  const same = best.best === move.uci
  const mateFor = (s) => (s.kind === 'mate' ? Math.sign(s.white) * side : 0)
  if (mateFor(played) === 1) {
    return result(
      'best',
      same ? 'Motorns val' : 'Vinstväg',
      'Det finns en väg till matt även vid bästa försvar.',
    )
  }
  if (mateFor(played) === -1) {
    if (mateFor(best) === -1)
      return result('neutral', 'Matt hotar', 'Motorn ser en tvingande matt redan före draget.')
    if (same) return result('neutral', 'Osäkert', 'Motorns sökningar ger olika besked om matt.')
    return result('danger', 'Tillåter matt', 'Motståndaren kan tvinga fram matt. Följ svaret på brädet.')
  }
  if (mateFor(best) === 1 && !same)
    return result(
      'caution',
      'Möjlig matt',
      'Motorn ser matt i sitt förslag men har inte bekräftat matt efter partiets drag.',
    )
  if (same) return result('best', 'Motorns val', 'Samma drag som motorn valde i den här ställningen.')
  const cp = loss(best, played, move.mover)
  if (cp === null || (pair && side * (played.white - best.white) > 30))
    return result('neutral', 'Osäkert', 'Sökningarna ger inget säkert svar om skillnaden.')
  if (cp <= 30)
    return result(
      'good',
      'Nära toppen',
      'Skillnaden ligger inom tre tiondelar av en bondes värde eller till det spelade dragets fördel.',
    )
  const gap =
    'Motorns förslag värderas cirka ' +
    number(cp / 100) +
    (cp === 100 ? ' bonde' : ' bönder') +
    ' högre.'
  if (cp < 80) return result('caution', 'Litet tapp', gap)
  return result('danger', cp >= 200 ? 'Stort tapp' : 'Tydligt tapp', gap)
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
