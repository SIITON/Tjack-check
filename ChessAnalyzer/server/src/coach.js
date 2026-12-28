import { seed, append, ending, terminal } from './coach-state.js'
import { requireThat } from './queue/worker.js'
import { now } from './db/store.js'
import { phase } from './stats.js'
import { identify } from '../../shared/catalog.js'
import { positive, reviewGame } from '../../shared/decisions.js'
import { coachAward } from './training.js'

const current = (d) => d.moves.at(-1)?.assessment || d.initial
const segment = (b) =>
  ({ Öppning: 'opening', Mittspel: 'middle', Slutspel: 'end' })[phase(b.fen(), b.moveNumber())]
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

function present(row, d) {
  const ctx = seed(d)
  const start = ctx.board.fen()
  const plies = d.moves.map((entry) => {
    const number = ctx.board.moveNumber()
    const group = segment(ctx.board)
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
    if (p.mover === d.side) {
      const verdict = decisions[i + offset]
      Object.assign(turn, {
        xp: saved.xp,
        hint: saved.hint,
        best: scores[i].best,
        grade: verdict?.grade,
        reason: verdict?.reason,
        label: verdict?.label,
      })
    }
    return turn
  })
  return {
    ...summary(row, d),
    start,
    initial: d.initial.wdl,
    turns,
    opening,
    phase: segment(ctx.board),
    hint: !d.result && d.helped ? current(d).best : undefined,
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
  const bot = ctx.board.turn() !== d.side
  const { move, ...assessment } = await worker.coach(ctx.game, bot ? d.elo : null)
  entry.assessment = assessment
  if (bot) {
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
      requireThat(
        ['hint', 'resign', 'move'].includes(action) &&
          Object.keys(req.body).length === (action === 'move' ? 3 : 2),
        'Ogiltig träningsåtgärd',
      )
      busy.add(id)
      try {
        let entry
        if (action === 'resign') {
          d.result = d.side === 'w' ? '0-1' : '1-0'
          d.reason = 'resign'
        } else if (action === 'hint') {
          d.helped = true
        } else {
          const ctx = replay(d)
          const before = current(d)
          const group = segment(ctx.board)
          requireThat(typeof move === 'string' && move.length <= 5, 'Ogiltigt drag')
          try {
            append(ctx, move)
          } catch {
            requireThat(false, 'Ogiltigt drag')
          }
          const { book, opening } = identify(ctx.game.start, ctx.game.plies)
          const label = opening?.name.split(':')[0] || 'Övrigt'
          const i = ctx.game.plies.length - 1
          entry = { code: move, phase: group, hint: d.helped, label }
          d.helped = false
          d.moves.push(entry)
          await assess(worker, ctx, d, entry)
          const verdict = reviewGame(
            ctx.game.start,
            ctx.game.plies,
            [...Array(i), before, entry.assessment],
            {},
            book,
          )[i]
          entry.correct = positive.includes(verdict?.grade)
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
