import { spawn } from 'node:child_process'
import { setPriority } from 'node:os'
import { Chess } from 'chess.js'
import { play, position } from '../imports/pgn.js'

export const options = { Threads: 1, Hash: 64, MultiPV: 1 }
export const coachLevels = [600, 1000, 1400, 1800, 2200, 2600]
export function lineReader(onLine) {
  let partial = ''
  return (chunk) => {
    partial += chunk
    if (partial.length > 131072) throw Error('För lång motorrad')
    const lines = partial.split(/\r?\n/)
    partial = lines.pop()
    lines.forEach(onLine)
  }
}
export function parseInfo(line) {
  if (!line.startsWith('info depth ') || /\b(upperbound|lowerbound)\b/.test(line)) return
  const score = line.match(/\bscore (cp|mate) (-?\d+)\b/)
  const wdl = line
    .match(/\bwdl (\d+) (\d+) (\d+)\b/)
    ?.slice(1)
    .map(Number)
  const pv = line.split(' pv ')[1]?.trim().split(/\s+/)
  if (!score || !pv || (line.match(/\bmultipv (\d+)/)?.[1] ?? '1') !== '1') return
  return {
    depth: Number(line.split(' ')[2]),
    nodes: Number(line.match(/\bnodes (\d+)/)?.[1]),
    kind: score[1],
    raw: Number(score[2]),
    ...(wdl && wdl[0] + wdl[1] + wdl[2] === 1000 ? { wdl } : {}),
    pv,
  }
}

export function exact(lines, best, board) {
  const info = lines
    .map(parseInfo)
    .filter((x) => x && x.pv[0] === best && Number.isSafeInteger(x.nodes) && x.depth > 0)
    .sort((a, b) => b.depth - a.depth)[0]
  if (!info || !Number.isSafeInteger(info.raw) || (info.kind === 'mate' && !info.raw))
    return { kind: 'unknown' }
  const copy = new Chess(board.fen())
  const san = info.pv.map((code) => play(copy, code).san)
  // UCI reports win/draw/loss for the side to move. Keep White first on both orientations.
  if (info.wdl && board.turn() === 'b') info.wdl.reverse()
  return { ...info, san, best, white: board.turn() === 'w' ? info.raw : -info.raw }
}

export class Engine {
  constructor(path = process.env.STOCKFISH_PATH || '/usr/local/bin/stockfish') {
    this.path = path
  }
  send(line) {
    if (!this.child) throw Error('Motorn har stannat')
    this.child.stdin.write(line + '\n')
  }
  exchange(command, end, timeout = 15000) {
    if (!this.child) throw Error('Motorn har stannat')
    if (this.pending) throw Error('Motorn är upptagen')
    return new Promise((resolve, reject) => {
      const lines = []
      const timer = setTimeout(() => {
        if (end === 'bestmove') {
          this.send('stop')
          this.pending.stopped = true
          this.killTimer = setTimeout(() => this.fail(Error('Motorn svarade inte')), 1500)
        } else this.fail(Error('Motorns tidsgräns passerades'))
      }, timeout)
      this.pending = { end, lines, timer, reject, resolve }
      this.send(command)
    })
  }
  fail(error) {
    clearTimeout(this.killTimer)
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.reject(error)
      this.pending = null
    }
    this.child?.kill()
    this.child = null
  }
  async start() {
    const child = (this.child = spawn(this.path, [], {
      shell: false,
      windowsHide: true,
      stdio: 'pipe',
    }))
    const fail = (e) => {
      if (child === this.child) this.fail(e)
    }
    child.on('error', fail)
    child.on('exit', () => fail(Error('Stockfish stängdes')))
    child.stdin.on('error', fail)
    child.stderr.resume()
    if (child.pid)
      try {
        setPriority(child.pid, 10)
      } catch {}
    const read = lineReader((line) => {
      const p = this.pending
      if (!p) return
      if (p.lines.length >= 2000) throw Error('För stort motorsvar')
      p.lines.push(line)
      if (line.split(' ')[0] === p.end) {
        clearTimeout(p.timer)
        clearTimeout(this.killTimer)
        this.pending = null
        if (p.stopped) p.reject(Error('Sökningen tog för lång tid'))
        else p.resolve(p.lines)
      }
    })
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      if (child === this.child)
        try {
          read(chunk)
        } catch (e) {
          fail(e)
        }
    })
    const intro = await this.exchange('uci', 'uciok')
    this.id = intro.find((s) => s.startsWith('id name '))?.slice(8)
    this.net = intro.find((s) => s.startsWith('option name EvalFile '))?.split(' default ')[1]
    const elo = intro
      .find((s) => s.startsWith('option name UCI_Elo '))
      ?.match(/default (\d+) min (\d+) max (\d+)/)
    this.limits =
      elo &&
      ['UCI_LimitStrength', 'UCI_ShowWDL'].every((name) =>
        intro.some((s) => s.startsWith('option name ' + name + ' ')),
      )
        ? { default: Number(elo[1]), min: Number(elo[2]), max: Number(elo[3]) }
        : null
    for (const [name, value] of Object.entries(options)) {
      if (!intro.some((l) => l.startsWith('option name ' + name + ' ')))
        throw Error('Motorinställning saknas')
      this.send(`setoption name ${name} value ${value}`)
    }
    await this.exchange('isready', 'readyok')
    await this.reset()
  }
  async reset() {
    this.send('ucinewgame')
    await this.exchange('isready', 'readyok')
  }
  async search(game, index, budget, only) {
    return this.#evaluate(position(game, index), budget, only)
  }
  async #evaluate({ board, command }, budget, only) {
    if (board.isGameOver())
      return {
        kind: 'terminal',
        outcome: board.isCheckmate() ? (board.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2',
      }
    if (only) play(new Chess(board.fen()), only)
    if (budget !== 'mate' && (!Number.isInteger(budget) || budget < 1000 || budget > 2000000))
      throw Error('Ogiltig sökbudget')
    this.send(command)
    const lines = await this.exchange(
      'go ' +
        (budget === 'mate' ? 'mate 1' : 'nodes ' + budget) +
        (only ? ' searchmoves ' + only : ''),
      'bestmove',
      90000,
    )
    const best = lines.at(-1).split(' ')[1]
    if (only && best !== only) throw Error('Fel rot i motorsvar')
    return exact(lines, best, board)
  }
  async coach(game, elo = null, replyOnly = false) {
    if (elo !== null && !coachLevels.includes(elo))
      throw Object.assign(Error('Välj en giltig tränarnivå'), { status: 400 })
    const root = position(game, game.plies.length)
    // chess.js validates FEN syntax but also accepts a non-moving king in check.
    // Keep an invalid future training preset out of the native engine.
    const side = root.board.turn()
    const [king] = root.board.findPiece({ color: side === 'w' ? 'b' : 'w', type: 'k' })
    if (!king || root.board.isAttacked(king, side))
      throw Object.assign(Error('Ogiltig startställning'), { status: 400 })
    if (root.board.isGameOver()) throw Object.assign(Error('Partiet är slut'), { status: 409 })
    if (!this.limits) throw Error('Motorinställning saknas')
    try {
      // Strength-limited bestmove can differ from the principal variation. Measure
      // the position separately, with the same full strength at every level.
      let report = {}
      if (!replyOnly) {
        this.send('setoption name UCI_ShowWDL value true')
        await this.reset()
        let score = await this.#evaluate(root, 20000)
        if (!score.wdl) score = await this.#evaluate(root, 50000)
        if (!score.wdl) throw Error('Tränaren kunde inte bedöma ställningen. Försök igen.')
        const { best, white, kind, wdl } = score
        const line = []
        const preview = new Chess(root.board.fen())
        for (const code of score.pv.slice(0, 6)) {
          play(preview, code)
          line.push(code)
          if (preview.isGameOver()) break
        }
        report = { best, white, kind, wdl, line }
        // The sacrifice grade needs the engine's first move and the immediate reply.
        // Keep these internal to the saved assessment, independent of the bot's choice.
        if (kind === 'mate') {
          report.pv = score.pv.slice(0, 2)
          report.san = score.san.slice(0, 2)
        }
        if (elo === null) return report
      }

      // Below Stockfish 19's floor of 1320 these are practice presets, not calibrated ratings.
      const slip = elo === 600 ? 0.4 : elo === 1000 ? 0.18 : 0
      if (elo < this.limits.min && Math.random() < slip) {
        const legal = root.board.moves({ verbose: true })
        return { ...report, move: legal[Math.floor(Math.random() * legal.length)].lan }
      }
      const target = Math.min(this.limits.max, Math.max(this.limits.min, elo))
      this.send('setoption name UCI_LimitStrength value true')
      this.send('setoption name UCI_Elo value ' + target)
      await this.reset()
      this.send(root.command)
      const lines = await this.exchange('go nodes 20000', 'bestmove')
      const move = lines.at(-1).split(' ')[1]
      play(root.board, move)
      return { ...report, move }
    } finally {
      if (this.child) {
        this.send('setoption name UCI_LimitStrength value false')
        this.send('setoption name UCI_Elo value ' + this.limits.default)
        this.send('setoption name UCI_ShowWDL value false')
        await this.exchange('isready', 'readyok')
      }
    }
  }
  async close() {
    const child = this.child
    if (!child) return
    if (this.pending) return this.fail(Error('Avbruten'))
    await new Promise((resolve) => {
      const t = setTimeout(() => child.kill(), 1000)
      child.once('exit', () => {
        clearTimeout(t)
        resolve()
      })
      this.send('quit')
    })
  }
}
