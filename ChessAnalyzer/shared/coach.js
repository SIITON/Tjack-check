import { lines, start } from './openings.js'
import { repertoire } from './repertoire.js'
import { endgames } from './endgames.js'

// Fixed training positions only. The client never supplies a FEN or a move history.
export const courses = [
  { id: 'standard', title: ['Helt parti', 'Full game'], fen: start },
  {
    id: 'middle',
    title: ['Italienskt mittspel', 'Italian middlegame'],
    line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 Nbd2 Be6 Bc2 Qd7',
  },
  { id: 'pawn', title: ['Bondeslutspel', 'Pawn ending'], fen: '8/4k3/8/3KP3/8/8/8/8 w - - 0 1' },
  { id: 'rook', title: ['Kung och torn', 'King and rook'], fen: '4k3/8/8/8/3K4/8/7R/8 w - - 0 1' },
  { id: 'mate', title: ['Matt i ett', 'Mate in one'], fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1' },
  {
    id: 'sacrifice',
    title: ['Damoffer', 'Queen sacrifice'],
    fen: '5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1',
  },
]

export function course(key) {
  if (typeof key !== 'string') return
  const preset = (key.startsWith('end-') ? endgames : courses).find((c) => c.id === key)
  if (preset) return preset
  if (/^guide(0|[1-9]\d?)$/.test(key)) {
    const row = lines[Number(key.slice(5))]
    if (row) return { id: key, name: row[0], line: row[1] }
  }
  if (/^(0|[1-9]\d{0,4})$/.test(key)) return repertoire[Number(key)]
}
