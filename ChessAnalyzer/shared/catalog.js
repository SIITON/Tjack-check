import keys from './eco-positions.json' with { type: 'json' }
import { repertoire, positionKey } from './repertoire.js'
import { start } from './openings.js'

const positions = new Map(repertoire.map((r) => [keys[r.id], r]))
const prefixes = new Set()
let length = 0
for (const { line } of repertoire) {
  const san = line.split(' ')
  length = Math.max(length, san.length)
  for (let n = 1; n <= san.length; n++) prefixes.add(san.slice(0, n).join(' '))
}

// Include FEN matches after a different move order. Never infer a name from a later move.
export function identify(fen, plies) {
  const book = {}
  let opening
  if (fen === start) {
    let sequence = ''
    for (const [i, p] of plies.slice(0, length).entries()) {
      sequence = (sequence + ' ' + p.san).trim()
      const exact = positions.get(positionKey(p.fen))
      if (exact) {
        const { id, eco, name } = exact
        opening = { id, eco, name, ply: i + 1 }
        book[i] = name
      } else if (prefixes.has(sequence)) book[i] = 'Öppningsteori'
    }
  }
  return { book, opening }
}
