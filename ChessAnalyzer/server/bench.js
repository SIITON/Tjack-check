import { Chess } from 'chess.js'
import { Engine } from './src/engine/uci.js'
import { replay, splitPGN } from './src/imports/pgn.js'
import { writeFileSync } from 'node:fs'
import { Store } from './src/db/store.js'
import { save } from './src/imports/save.js'
import { Worker } from './src/queue/worker.js'
import { scores } from './src/engine/analysis.js'
const engine = new Engine()
const db = new Store()
const worker = new Worker(db, engine)
await worker.boot()
if (!worker.available) throw Error(worker.problem)
if (process.argv[2]) writeFileSync(process.argv[2], String(engine.child.pid))
let seed = 12345678
const times = [],
  depths = []
try {
  for (const n of [24, 32, 40, 44, 52, 60, 64, 70, 80, 96]) {
    const b = new Chess()
    for (let i = 0; i < n && !b.isGameOver(); i++) {
      const moves = b.moves()
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      b.move(moves[seed % moves.length])
    }
    const result = b.isDraw() ? '1/2-1/2' : b.turn() === 'w' ? '0-1' : '1-0'
    b.header('White', 'Local' + n, 'Black', 'Player', 'Result', result)
    const game = replay(splitPGN(b.pgn())[0])
    const id = save(db, game).id
    const job = worker.analyze(id, 'quick', id % 2 ? 'w' : 'b')
    const start = Date.now()
    while (await worker.step()) {}
    const elapsed = Date.now() - start
    const j = db.get('SELECT * FROM jobs WHERE id=?', job)
    if (j.state !== 'done') throw Error(j.error)
    const pass = scores(db, j.run)
    times.push(elapsed)
    depths.push(...pass.filter((s) => s.depth).map((s) => s.depth))
    console.log(
      JSON.stringify({
        plies: game.plies.length,
        positions: pass.length,
        searchSteps: j.total,
        elapsed,
      }),
    )
  }
  const metrics = (a) => [0.5, 0.95].map((p) => a.sort((a, b) => a - b)[Math.ceil(a.length * p) - 1])
  console.log({ times: metrics(times), depths: metrics(depths), count: depths.length })
} finally {
  await engine.close()
  db.close()
}
