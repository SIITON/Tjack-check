import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../src/db/store.js'
import { replay, splitPGN, position } from '../src/imports/pgn.js'
import { save } from '../src/imports/save.js'
import { Engine } from '../src/engine/uci.js'

test(
  'one finished game → real UCI mate → durable review',
  { skip: !process.env.STOCKFISH_PATH },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'efterdrag-'))
    let db = new Store(dir)
    const engine = new Engine()
    try {
      const fixture = readFileSync(new URL('../../tests/mate.pgn', import.meta.url), 'utf8')
      const g = replay(splitPGN(fixture)[0])
      assert.equal(save(db, g).status, 'added')
      assert.equal(save(db, g).status, 'duplicate')
      const game = db.game(1)
      assert.equal(game.plies.length, 4)
      assert.equal(position(game, 4).board.isCheckmate(), true)
      assert.equal(position(game, 3).command, 'position startpos moves f2f3 e7e5 g2g4')
      await engine.start()
      const result = await engine.search(game, 3, 'mate')
      console.log(engine.id, engine.net, result)
      assert.equal(result.best, 'd8h4')
      assert.equal(result.san[0], 'Qh4#')
      assert.equal(result.white, -1)
      db.run('UPDATE games SET reviewed=1 WHERE id=1')
      db.run('INSERT INTO notes(game,rev,ply,note) VALUES(1,1,3,?)', result.san[0])
      db.close()
      db = new Store(dir)
      assert.equal(db.game(1).reviewed, 1)
      assert.equal(db.game(1).notes[0].note, 'Qh4#')
    } finally {
      await engine.close()
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
