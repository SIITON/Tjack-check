import test from 'node:test'
import assert from 'node:assert/strict'
import { decision, arrowGeometry, advantage } from '../../shared/decisions.js'

const white = { mover: 'w', uci: 'g2g4' }
const black = { mover: 'b', uci: 'd8h4' }
const cp = (white, best = 'b1c3') => ({ kind: 'cp', white, best })
const mate = (white) => ({ kind: 'mate', white, best: 'a1a2' })
const grade = (move, before, after) => decision(move, 0, [before, after])

test('grade the mover and replace adjacent estimates with complete same-root pairs', () => {
  assert.equal(grade(white, cp(80), cp(-120)).label, 'Stort tapp')
  assert.equal(grade(black, cp(-80), cp(120)).label, 'Stort tapp')
  assert.equal(grade(black, cp(50), cp(-25)).tone, 'good')
  assert.equal(grade(white, cp(80, white.uci), cp(-180)).tone, 'best')
  assert.equal(grade(white, cp(80), cp(50)).tone, 'good')
  assert.equal(grade(white, cp(80), cp(49)).tone, 'caution')
  assert.equal(grade(white, cp(80), cp(0)).tone, 'danger')
  const pair = { best: cp(-12), played: cp(-20, white.uci) }
  assert.equal(decision(white, 0, [cp(80), cp(-180)], pair).tone, 'good')
  pair.played = cp(50, white.uci)
  assert.equal(decision(white, 0, [cp(80), cp(-180)], pair).label, 'Osäkert')
})
test('mate, draws and incomplete data remain separate from pawn losses', () => {
  assert.equal(grade(white, cp(-70), mate(-1)).label, 'Tillåter matt')
  assert.equal(grade(black, mate(-1), mate(-4)).label, 'Vinstväg')
  assert.equal(grade(black, mate(-1), { kind: 'terminal', outcome: '0-1' }).label, 'Schackmatt')
  assert.equal(grade(black, cp(10), { kind: 'terminal', outcome: '1/2-1/2' }).label, 'Remi')
  assert.equal(grade(black, mate(-1), cp(0)).label, 'Möjlig matt')
  assert.equal(grade(black, cp(100), { kind: 'unknown' }), null)
  assert.equal(grade(black, cp(100), undefined), null)
  assert.equal(advantage(mate(-2)), 'Svart matt i 2')
})
test('both endpoints of an arrow rotate with the board', () => {
  const front = arrowGeometry('b1c3', 'w'),
    back = arrowGeometry('b1c3', 'b')
  assert.equal(front.x + back.x, 800)
  assert.equal(front.y + back.y, 800)
  assert.equal(front.distance, back.distance)
  assert.equal(Math.round(Math.abs(front.angle - back.angle)), 180)
})
