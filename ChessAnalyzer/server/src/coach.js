import { seed, append, ending, terminal } from './coach-state.js'
import { requireThat } from './queue/worker.js'
import { now } from './db/store.js'
import { phase } from './stats.js'
import { identify } from '../../shared/catalog.js'
import { positive, reviewGame, report } from '../../shared/decisions.js'
import { coachAward } from './training.js'

const current = (d) => d.moves.at(-1)?.assessment || d.initial
const segment = (b, setup) =>
  setup === 'sacrifice'
    ? 'end'
    : { Öppning: 'opening', Mittspel: 'middle', Slutspel: 'end' }[phase(b.fen(), b.moveNumber())]
const summary = (row, d) => ({
  id: row.id,
  updated: row.updated,
  setup: d.setup,
  elo: d.elo,
  side: d.side,
  ply: d.moves.length,
  result: d.result,
  reason: d.reason,
  xp: d.moves.reduce((sum, m) => sum + (m.xp || 0), 0),
})
function replay(d) {
  const ctx = seed(d)
  for (const entry of d.moves) append(ctx, entry.code)
  return ctx
}
const variation = (a) => a.line ?? a.pv ?? (a.best ? [a.best] : [])
// In a training game, distinguish giving up forced mate for a draw from
// successfully holding a drawn position. Archive classifications stay unchanged.
function coachVerdict(verdict, before, after, side) {
  if (
    after?.outcome === '1/2-1/2' &&
    before?.kind === 'mate' &&
    (before.white > 0 ? 'w' : 'b') === side
  )
    return {
      ...verdict,
      grade: 'blunder',
      reason: 'Matt fanns, men draget ger remi. Jämför med motorns väg till matt.',
    }
  return verdict
}
function evaluate(ctx, before, after) {
  const { start, plies } = ctx.game
  const { book, opening } = identify(start, plies)
  const i = plies.length - 1
  const verdict = coachVerdict(
    reviewGame(start, plies, [...Array(i), before, after], {}, book)[i],
    before,
    after,
    plies[i].mover,
  )
  const missedWin =
    before.kind === 'mate' &&
    (before.white > 0 ? 'w' : 'b') === plies[i].mover &&
    after.kind !== 'mate' &&
    after.outcome !== '1-0' &&
    after.outcome !== '0-1'
  const concededDraw =
    after.outcome === '1/2-1/2' && before.wdl[plies[i].mover === 'w' ? 0 : 2] >= 500
  const warn =
    ['inaccuracy', 'mistake', 'blunder'].includes(verdict?.grade) || missedWin || concededDraw
  return { verdict, warn, label: opening?.name.split(':')[0] || 'Övrigt' }
}

function present(row, d) {
  const ctx = seed(d)
  const start = ctx.board.fen()
  const plies = d.moves.map((entry) => {
    const number = ctx.board.moveNumber()
    const group = entry.phase ?? segment(ctx.board, d.setup)
    const m = append(ctx, entry.code)
    return { uci: m.lan, mover: m.color, number, phase: group, san: m.san, fen: m.after }
  })
  const { book, opening } = identify(ctx.game.start, ctx.game.plies)
  const offset = ctx.game.plies.length - plies.length
  const scores = [d.initial, ...d.moves.map((m) => m.assessment)]
  // The full move prefix matters even for exercises that start mid-opening.
  const decisions = reviewGame(
    ctx.game.start,
    ctx.game.plies,
    [...Array(offset), ...scores],
    {},
    book,
  )
  const turns = plies.map((p, i) => {
    const saved = d.moves[i]
    const turn = {
      code: p.uci,
      phase: p.phase,
      fen: p.fen,
      number: p.number,
      san: p.san,
      mover: p.mover,
      wdl: saved.assessment.wdl,
    }
    if (p.mover === d.side || d.result) {
      const verdict = coachVerdict(decisions[i + offset], scores[i], saved.assessment, p.mover)
      Object.assign(turn, {
        ...(p.mover === d.side ? { xp: saved.xp, hint: saved.hint } : {}),
        best: scores[i].best,
        grade: verdict?.grade,
        reason: verdict?.reason,
        label: verdict?.label,
        ...(d.result ? { idea: variation(scores[i]), reply: variation(saved.assessment) } : {}),
      })
    }
    return turn
  })
  let draft
  if (d.draft) {
    const { code, assessment } = d.draft
    const before = current(d)
    const m = append(ctx, code)
    const { verdict, warn } = evaluate(ctx, before, assessment)
    draft = {
      code,
      fen: m.after,
      grade: verdict.grade,
      reason: verdict.reason,
      warn,
      wdl: assessment.wdl,
      idea: variation(before),
      reply: variation(assessment),
    }
    ctx.board.undo()
  }
  return {
    ...summary(row, d),
    draft,
    retried: d.retried,
    ...(d.result ? { report: { w: report(plies, turns, 'w'), b: report(plies, turns, 'b') } } : {}),
    start,
    initial: d.initial.wdl,
    turns,
    opening,
    phase: segment(ctx.board, d.setup),
    hint: !d.result && !d.draft && d.helped ? current(d).best : undefined,
  }
}

// Search only the server-owned line. Persist the human turn and bot reply together.
async function assess(worker, ctx, d, entry) {
  const end = ending(ctx)
  if (end) {
    Object.assign(d, end)
    entry.assessment = terminal(end)
    return
  }
  // The limited opponent is only consulted once the human turn has been accepted.
  entry.assessment ??= await worker.coach(ctx.game)
  if (ctx.board.turn() !== d.side) {
    const { move } = await worker.coach(ctx.game, d.elo, true)
    append(ctx, move)
    const reply = { code: move }
    d.moves.push(reply)
    await assess(worker, ctx, d, reply)
  }
}

export function installCoach(app, worker, safe) {
  const { db } = worker
  function read(id) {
    return requireThat(
      db.get('SELECT * FROM coach WHERE id=?', id),
      'Träningspartiet finns inte',
      404,
    )
  }
  app.get('/api/coach', (req, res) => {
    const page = Number(req.query.page || 1)
    requireThat(Number.isSafeInteger(page) && page >= 1 && page <= 100000, 'Ogiltig sida')
    const rows = db.all(
      'SELECT * FROM coach ORDER BY updated DESC,id DESC LIMIT 10 OFFSET ?',
      10 * (page - 1),
    )
    res.json({
      total: db.get('SELECT count(*) n FROM coach').n,
      rows: rows.map((r) => summary(r, JSON.parse(r.data))),
    })
  })
  app.get('/api/coach/:id', (req, res) => {
    const row = read(req.key)
    res.json(present(row, JSON.parse(row.data)))
  })
  app.get('/api/coach/:id/pgn', (req, res) => {
    const row = read(req.key)
    const d = JSON.parse(row.data)
    requireThat(d.result, 'Partiet är inte avslutat', 409)
    const { board } = replay(d)
    const bot = 'Coach ' + d.elo
    board.header(
      'Event',
      'Efterdrag training',
      'White',
      d.side === 'w' ? 'You' : bot,
      'Black',
      d.side === 'b' ? 'You' : bot,
      'Result',
      d.result,
      'Date',
      row.created.slice(0, 10).replaceAll('-', '.'),
    )
    res
      .attachment('training-' + row.id + '.pgn')
      .type('application/x-chess-pgn')
      .send(board.pgn())
  })
  app.post(
    '/api/coach',
    safe(async (req, res) => {
      const { setup, side, elo } = req.body
      requireThat(Object.keys(req.body).length === 3, 'Ogiltig träningsstart')
      const d = { setup, side, elo, moves: [], helped: false }
      const ctx = seed(d)
      const first = {}
      await assess(worker, ctx, d, first)
      d.initial = first.assessment
      const stamp = now()
      const row = db.get(
        'INSERT INTO coach(created,updated,state,data) VALUES(?,?,?,?) RETURNING *',
        stamp,
        stamp,
        d.result ? 'finished' : 'active',
        JSON.stringify(d),
      )
      res.status(201).json(present(row, d))
    }),
  )
  const busy = new Set()
  app.post(
    '/api/coach/:id',
    safe(async (req, res) => {
      const id = req.key
      const row = read(id)
      const d = JSON.parse(row.data)
      const { action, ply, move } = req.body
      requireThat(
        !busy.has(id) && row.state === 'active' && ply === d.moves.length,
        'Träningspartiet har ändrats',
        409,
      )
      const withMove = ['move', 'check', 'inspect', 'keep', 'retry'].includes(action)
      requireThat(
        (withMove || ['hint', 'resign'].includes(action)) &&
          Object.keys(req.body).length === (withMove ? 3 : 2) &&
          (!withMove || (typeof move === 'string' && move.length <= 5)),
        'Ogiltig träningsåtgärd',
      )
      requireThat(
        action === 'resign' ||
          (d.draft
            ? ['keep', 'retry'].includes(action) && move === d.draft.code
            : !['keep', 'retry'].includes(action)),
        'Träningspartiet har ändrats',
        409,
      )
      busy.add(id)
      try {
        let entry
        if (action === 'resign') {
          delete d.draft
          d.result = d.side === 'w' ? '0-1' : '1-0'
          d.reason = 'resign'
        } else if (action === 'hint') {
          d.helped = true
        } else if (action === 'retry') {
          delete d.draft
          d.retried = true
        } else {
          const ctx = replay(d)
          const before = current(d)
          const group = segment(ctx.board, d.setup)
          try {
            append(ctx, move)
          } catch {
            requireThat(false, 'Ogiltigt drag')
          }
          const end = ending(ctx)
          const assessment =
            d.draft?.assessment ?? (end ? terminal(end) : await worker.coach(ctx.game))
          const { verdict, warn, label } = evaluate(ctx, before, assessment)
          if (end?.reason !== 'mate' && (action === 'inspect' || (action === 'check' && warn))) {
            d.draft = { code: move, assessment }
          } else {
            entry = {
              code: move,
              phase: group,
              hint: d.helped || !!d.retried,
              label,
              assessment,
              correct: positive.includes(verdict?.grade),
            }
            delete d.draft
            delete d.retried
            d.helped = false
            d.moves.push(entry)
            await assess(worker, ctx, d, entry)
          }
        }
        const updated = db.tx(() => {
          requireThat(read(id).data === row.data, 'Träningspartiet har ändrats', 409)
          if (entry)
            entry.xp = entry.hint
              ? 0
              : coachAward(db, {
                  id,
                  ply: ply + 1,
                  phase: entry.phase,
                  label: entry.label,
                  correct: entry.correct,
                })
          return db.get(
            'UPDATE coach SET updated=?,state=?,data=? WHERE id=? RETURNING *',
            now(),
            d.result ? 'finished' : 'active',
            JSON.stringify(d),
            id,
          )
        })
        res.json(present(updated, d))
      } finally {
        busy.delete(id)
      }
    }),
  )
}
