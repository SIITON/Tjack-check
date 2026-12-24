import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_POSITION } from 'chess.js'
import { frames, routes } from '../src/guide.js'
const white = { mover: 'w', uci: 'g2g4' }
test('guided branches start on the same board and narrate verified consequences', () => {
  const start = frames(DEFAULT_POSITION, ['f2f3', 'e7e5'])[2].fen
  const options = routes(
    start,
    white,
    {
      best: { best: 'b1c3', pv: ['b1c3', 'b8c6'] },
      played: { pv: ['d8h4'] },
      tone: 'danger',
    },
    true,
  )
  assert.equal(options[0].steps[0].fen, options[1].steps[0].fen)
  assert.match(options[0].steps[2].text, /damen till h4 · Schackmatt/)
  assert.equal(options[1].steps[1].text, 'Vit flyttar springaren till c3')
  assert.match(frames('7k/P7/8/8/8/8/8/7K w - - 0 1', ['a7a8n'])[1].text, /får en springare/)
  const castle = frames('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 17', ['e8g8', 'e1c1'])
  assert.equal(castle[1].text, 'Svart gör kort rockad')
  assert.equal(castle[2].text, 'Vit gör lång rockad')
})
