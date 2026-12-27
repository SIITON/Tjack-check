// Run from server after placing the five pinned CC0 tables in ../.local/eco.
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { createHash } from 'node:crypto'

const hashes = [
  '3282e4c9155289a29224f9a85fba0decb46efa35c2fa5e39662d2ac48fb0f793',
  '2744a3890879bd9dce79093147fe5b6c3a9d9d42a3388af698e67b6829be1c48',
  '447bbd4b15d68067b150faf12bf66aa14b18582cf80d736aaa7c0081131806ef',
  '1cf4057a8aece94f27bb3f278ad410ee2844831a642364eeceaaFa091dbcceda',
  '48c6f6645b031a5937c8386839debab0e2e48837251687ba1afb6369677f8546',
]
const rows = []
for (const [i, v] of [...'abcde'].entries()) {
  const data = readFileSync('../.local/eco/' + v + '.tsv')
  if (createHash('sha256').update(data).digest('hex') !== hashes[i].toLowerCase())
    throw Error('Unexpected data for ' + v)
  for (const entry of data.toString('utf8').trim().split(/\r?\n/).slice(1)) {
    const [eco, name, pgn] = entry.split('\t')
    const board = new Chess()
    const moves = pgn
      .replace(/\d+\. */g, '')
      .trim()
      .split(/\s+/)
      .map((san) => board.move(san, { strict: true }).san)
    rows.push([eco, name, moves.join(' '), board.fen().split(' ').slice(0, 4).join(' ')])
  }
}
// Only send the human-readable list to browsers. The server indexes positions by row.
function write(file, items) {
  writeFileSync(
    '../shared/' + file + '.json',
    '[\n' + items.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n',
  )
}
write(
  'eco',
  rows.map((r) => r.slice(0, 3)),
)
write(
  'eco-positions',
  rows.map((r) => r[3]),
)
console.log(rows.length, 'legal lines,', new Set(rows.map((r) => r[3])).size, 'positions')
