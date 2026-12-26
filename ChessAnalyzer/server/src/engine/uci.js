import { spawn } from 'node:child_process'
import { setPriority } from 'node:os'
import { Chess } from 'chess.js'
import { play, position } from '../imports/pgn.js'

export const options = { Threads: 1, Hash: 64, MultiPV: 1 }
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
  const pv = line.split(' pv ')[1]?.trim().split(/\s+/)
  if (!score || !pv || (line.match(/\bmultipv (\d+)/)?.[1] ?? '1') !== '1') return
  return {
    depth: Number(line.split(' ')[2]),
    nodes: Number(line.match(/\bnodes (\d+)/)?.[1]),
    kind: score[1],
    raw: Number(score[2]),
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
  return { ...info, san, best, white: board.turn() === 'w' ? info.raw : -info.raw }
}

export class Engine {
  constructor(path = process.env.STOCKFISH_PATH || '/usr/local/bin/stockfish') {
    this.path = path
  }
  send(line) {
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
    const child = (this.child = spawn(this.path, [], { shell: false, windowsHide: true, stdio: 'pipe' }))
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
    const { board, command } = position(game, index)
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
      'go ' + (budget === 'mate' ? 'mate 1' : 'nodes ' + budget) + (only ? ' searchmoves ' + only : ''),
      'bestmove',
      90000,
    )
    const best = lines.at(-1).split(' ')[1]
    if (only && best !== only) throw Error('Fel rot i motorsvar')
    return exact(lines, best, board)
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
