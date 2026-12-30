import { Chess } from 'chess.js'
import { course } from '../../shared/coach.js'
import { start } from '../../shared/openings.js'
import { coachLevels } from './engine/uci.js'
import { play } from './imports/pgn.js'
import { requireThat } from './queue/worker.js'

export function seed({ setup, elo, side }) {
  const opening = course(setup)
  requireThat(
    opening && coachLevels.includes(elo) && ['w', 'b'].includes(side),
    'Ogiltig träningsstart',
  )
  const board = new Chess(opening.fen || start)
  if (opening.line) for (const san of opening.line.split(' ')) board.move(san, { strict: true })
  requireThat(!board.isGameOver(), 'Varianten är redan slut')
  return {
    board,
    game: {
      start: opening.fen || start,
      plies: board
        .history({ verbose: true })
        .map((m) => ({ uci: m.lan, san: m.san, fen: m.after })),
    },
  }
}

export function append(ctx, code) {
  const m = play(ctx.board, code)
  ctx.game.plies.push({ uci: m.lan, san: m.san, fen: m.after, mover: m.color })
  return m
}

export function ending({ board, game }) {
  if (board.isCheckmate()) return { result: board.turn() === 'w' ? '0-1' : '1-0', reason: 'mate' }
  if (board.isDraw())
    return {
      result: '1/2-1/2',
      reason: board.isStalemate()
        ? 'stalemate'
        : board.isThreefoldRepetition()
          ? 'repetition'
          : board.isInsufficientMaterial()
            ? 'material'
            : 'fifty',
    }
  if (game.plies.length >= 600) return { result: '1/2-1/2', reason: 'limit' }
}

export function terminal({ result }) {
  return {
    kind: 'terminal',
    outcome: result,
    wdl: result === '1-0' ? [1000, 0, 0] : result === '0-1' ? [0, 0, 1000] : [0, 1000, 0],
  }
}

// Rebuild every stored position during staging. No user-provided engine command is restored.
export function validateCoach(row) {
  const d = JSON.parse(row.data)
  const ctx = seed(d)
  const check = (ok) => {
    if (!ok) throw Error('Ogiltigt träningsparti')
  }
  check(
    Number.isSafeInteger(row.id) &&
      row.id > 0 &&
      Number.isFinite(Date.parse(row.created)) &&
      Number.isFinite(Date.parse(row.updated)),
  )
  check(
    Array.isArray(d.moves) &&
      d.moves.length + ctx.game.plies.length <= 600 &&
      typeof d.helped === 'boolean',
  )
  function verify(a) {
    check(
      Array.isArray(a.wdl) &&
        a.wdl.length === 3 &&
        a.wdl.every((n) => Number.isInteger(n) && n >= 0) &&
        a.wdl[0] + a.wdl[1] + a.wdl[2] === 1000,
    )
    const hasLine = Object.hasOwn(a, 'pv') || Object.hasOwn(a, 'san')
    const end = ending(ctx)
    if (end) {
      check(
        !hasLine &&
          a.line === undefined &&
          a.kind === 'terminal' &&
          a.outcome === end.result &&
          terminal(end).wdl.every((n, i) => a.wdl[i] === n),
      )
      return
    }
    check(
      ['cp', 'mate'].includes(a.kind) &&
        Number.isSafeInteger(a.white) &&
        typeof a.best === 'string',
    )
    if (a.line !== undefined) {
      check(
        Array.isArray(a.line) && a.line.length >= 1 && a.line.length <= 6 && a.line[0] === a.best,
      )
      const variation = new Chess(ctx.board.fen())
      for (const code of a.line) {
        check(typeof code === 'string' && !variation.isGameOver())
        play(variation, code)
      }
    }
    const copy = new Chess(ctx.board.fen())
    // Older mate assessments only stored the best move.
    if (!hasLine) return play(copy, a.best)
    check(
      a.kind === 'mate' &&
        Array.isArray(a.pv) &&
        Array.isArray(a.san) &&
        a.pv.length >= 1 &&
        a.pv.length <= 2 &&
        a.san.length === a.pv.length &&
        a.pv[0] === a.best,
    )
    for (const [i, code] of a.pv.entries())
      check(typeof code === 'string' && play(copy, code).san === a.san[i])
  }
  verify(d.initial)
  for (const entry of d.moves) {
    check(!ending(ctx) && typeof entry.code === 'string')
    if (ctx.board.turn() === d.side) {
      check(
        ['opening', 'middle', 'end'].includes(entry.phase) &&
          typeof entry.hint === 'boolean' &&
          typeof entry.correct === 'boolean' &&
          typeof entry.label === 'string' &&
          entry.label.length <= 256,
      )
      check([0, 1, 3].includes(entry.xp) && (!entry.hint || entry.xp === 0))
    } else check(Object.keys(entry).every((key) => ['assessment', 'code'].includes(key)))
    append(ctx, entry.code)
    verify(entry.assessment)
  }
  const end = ending(ctx)
  check(d.retried === undefined || typeof d.retried === 'boolean')
  if (d.draft !== undefined) {
    check(
      row.state === 'active' &&
        !end &&
        ctx.board.turn() === d.side &&
        typeof d.draft.code === 'string',
    )
    append(ctx, d.draft.code)
    verify(d.draft.assessment)
    check(!ctx.board.isCheckmate())
    ctx.board.undo()
  }
  if (end) check(row.state === 'finished' && d.reason === end.reason && d.result === end.result)
  else {
    check(ctx.board.turn() === d.side)
    if (row.state === 'active') check(d.result == null && d.reason == null)
    else
      check(
        row.state === 'finished' &&
          d.reason === 'resign' &&
          d.result === (d.side === 'w' ? '0-1' : '1-0'),
      )
  }
}
