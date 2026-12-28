import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_POSITION } from 'chess.js'
import { frames, routes, coachTip } from '../src/guide.js'
import { language, t } from '../src/i18n.js'
import { lines } from '../../shared/openings.js'
import { grades } from '../../shared/decisions.js'
const white = { mover: 'w', uci: 'g2g4' }
test('coach explains the resulting board in either language without exposing the next move', () => {
  const line = frames(DEFAULT_POSITION, ['e2e4', 'e7e5', 'g1f3'])
  assert.equal(coachTip(), undefined)
  assert.match(coachTip(line[1]), /d5 i centrum/)
  language.value = 'en'
  try {
    assert.match(coachTip(line[2]), /d4 in the centre/)
    assert.match(coachTip(line[3]), /d4 and e5/)
    assert.match(
      coachTip(frames('5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1', ['c4g8'])[1]),
      /one legal way/,
    )
    assert.match(coachTip(frames('7k/8/P7/8/8/8/8/7K w - - 0 1', ['a6a7'])[1]), /promotion/)
  } finally {
    language.value = 'sv'
  }
})
test('explain legal tactical consequences without suggesting a move on the prompt', () => {
  const fork = frames('3k3q/8/8/6N1/8/8/K7/8 w - - 0 1', ['g5f7'])
  assert.equal(fork[0].tactic, undefined)
  assert.deepEqual(fork[1].tactic.targets, ['d8', 'h8'])
  const mate = frames('5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1', ['c4g8', 'f8g8', 'h6f7'])
  assert.equal(mate[1].tactic.title, 'Tvingat svar')
  assert.equal(mate[2].tactic, undefined) // The knight could recapture the rook instead of mating.
  assert.equal(
    frames('7k/8/8/8/4q3/8/K7/4R3 w - - 0 1', ['e1e4'])[1].tactic.title,
    'Inget direkt återslag',
  )
  assert.equal(mate[3].tactic.title, 'Schackmatt')
})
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

test('switch languages during playback and cover every guide tip and grade definition', () => {
  const steps = frames(DEFAULT_POSITION, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])
  language.value = 'en'
  try {
    assert.equal(steps[4].text, 'Black moves the queen to h4 · Checkmate')
    assert.equal(
      t('Motorns förslag värderas cirka 1,3 bönder högre.'),
      'The engine’s move is worth about 1.3 pawns.',
    )
    for (const [, , text] of [...lines, ...Object.values(grades)]) assert.notEqual(t(text), text)
  } finally {
    language.value = 'sv'
  }
  assert.equal(steps[4].text, 'Svart flyttar damen till h4 · Schackmatt')
})
