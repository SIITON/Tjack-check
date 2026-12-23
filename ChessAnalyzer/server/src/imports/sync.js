import { setTimeout as wait } from 'node:timers/promises'
import { now } from '../db/store.js'
import { day, localHour } from '../../../shared/calc.js'
import { archiveGames } from './import.js'
import { requireThat } from '../queue/worker.js'

const origin = 'https://api.chess.com'
const monthPattern = /^20\d\d-(0[1-9]|1[0-2])$/
export function username(value) {
  const name = typeof value === 'string' ? value.trim() : ''
  requireThat(
    /^[a-z0-9][a-z0-9_-]{1,48}[a-z0-9]$/i.test(name),
    'Kontrollera användarnamnet på Chess.com',
  )
  return name
}
const base = (name) => '/pub/player/' + encodeURIComponent(username(name).toLowerCase()) + '/games/'
export function monthsFor(name, list) {
  requireThat(Array.isArray(list), 'Arkivlistan saknas')
  const prefix = origin + base(name)
  return [
    ...new Set(
      list.map((s) => {
        requireThat(typeof s === 'string' && s.toLowerCase().startsWith(prefix), 'Ogiltig arkivadress')
        const month = s.slice(prefix.length)
        requireThat(/^20\d\d\/(0[1-9]|1[0-2])$/.test(month), 'Ogiltig arkivmånad')
        return month.replace('/', '-')
      }),
    ),
  ]
    .sort()
    .reverse()
}
function selectMonths(months, p) {
  if (p.mode === 'all') return months
  if (p.mode === 'range') return months.filter((m) => m >= p.from && m <= p.to)
  return months.slice(0, 3)
}
export function enqueueSync(worker, params) {
  const name = username(params.name)
  const { mode = 'recent', from, to, rescan = false } = params
  requireThat(
    ['all', 'recent', 'range'].includes(mode) && typeof rescan === 'boolean',
    'Ogiltigt intervall',
  )
  if (mode === 'range')
    requireThat(monthPattern.test(from) && monthPattern.test(to) && from <= to, 'Kontrollera månaderna')
  worker.db.run('INSERT OR IGNORE INTO players(name) VALUES(?)', name)
  return worker.enqueue(
    'sync',
    'sync/' + name.toLowerCase(),
    { name, mode, from, to, rescan, outcomes: [] },
    1,
    5,
  )
}
async function request(db, path, prev, signal, fetcher, delay) {
  const headers = {
    'User-Agent':
      'Efterdrag/1.0 (standalone chess archive' +
      (process.env.SYNC_CONTACT ? ' ' + process.env.SYNC_CONTACT : '') +
      ')',
  }
  if (prev?.etag) headers['If-None-Match'] = prev.etag
  if (prev?.modified) headers['If-Modified-Since'] = prev.modified
  for (let n = 0; n < 3; n++) {
    const until = db.setting('retryAfter', 0)
    if (until > Date.now()) throw Error('Vänta till ' + new Date(until).toISOString())
    let r
    try {
      r = await fetcher(origin + path, {
        headers,
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      })
    } catch {
      if (signal.aborted || n === 2) throw Error('Arkivet svarar inte')
    }
    if (r?.status === 200 || (r?.status === 304 && prev)) return r
    await r?.body?.cancel()
    if (r?.status === 404) throw Error('404 · Hittade inte arkivet. Kontrollera användarnamnet.')
    if (r?.status === 410) throw Error('410 · Arkivet har tagits bort.')
    if (r && r.status !== 429 && r.status < 500) throw Error('Arkivfel ' + r.status)
    const retry = r?.headers.get('retry-after')
    const ms =
      (retry && (/^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now())) ||
      500 * 2 ** n
    const backoff = Math.max(ms, 0) + Math.floor(Math.random() * 250)
    if (r?.status === 429 && (n === 2 || backoff > 15000))
      db.set('retryAfter', Date.now() + Math.min(backoff, 8e15))
    if (n === 2 || backoff > 15000) throw Error('Försök senare · ' + (r?.status ?? 'nätfel'))
    await delay(backoff, undefined, { signal })
  }
}
async function readJSON(r) {
  const buffers = []
  let bytes = 0
  for await (const chunk of r.body) {
    bytes += chunk.length
    if (bytes > 64 * 1024 * 1024) throw Error('Arkivet är för stort')
    buffers.push(chunk)
  }
  return JSON.parse(Buffer.concat(buffers).toString())
}
async function endpoint(ctx, job, month, fetcher, delay) {
  const { db } = ctx
  const p = job.payload
  const path = base(p.name) + (month ? month.replace('-', '/') : 'archives')
  const prev = db.get('SELECT * FROM checkpoints WHERE path=?', path)
  const today = new Date()
  const last = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7)
  const cached = prev && (prev.expires > Date.now() || (!p.rescan && month && month < last))
  if (cached) return month ? { month, status: 'cache' } : JSON.parse(prev.months)
  const r = await request(db, path, prev, ctx.abort.signal, fetcher, delay)
  const same = r.status === 304
  let months = prev?.months ?? null,
    summary = prev?.summary ?? null
  if (!same) {
    const data = await readJSON(r)
    if (!month) months = JSON.stringify(monthsFor(p.name, data.archives))
    else {
      requireThat(Array.isArray(data.games), 'Partier saknas')
      summary = JSON.stringify(await archiveGames(db, path, data.games, () => ctx.valid(job)))
    }
  }
  if (!ctx.valid(job)) throw Error('Avbruten')
  const maxAge = Number(r.headers.get('cache-control')?.match(/\bmax-age=(\d+)/i)?.[1] || 0)
  const expires = maxAge
    ? Date.now() + Math.max(0, maxAge - Number(r.headers.get('age') || 0)) * 1000
    : Date.parse(r.headers.get('expires')) || 0
  db.run(
    'INSERT OR REPLACE INTO checkpoints VALUES(?,?,?,?,?,?,?)',
    path,
    r.headers.get('etag') ?? (same ? prev.etag : null),
    r.headers.get('last-modified') ?? (same ? prev.modified : null),
    expires,
    months,
    now(),
    summary,
  )
  return month ? { month, status: same ? '304' : 'ok', ...JSON.parse(summary) } : JSON.parse(months)
}
export function installSync(worker, fetcher = fetch, delay = wait) {
  worker.handlers.sync = async (ctx, job) => {
    const p = job.payload
    ctx.abort = new AbortController()
    if (!job.progress) {
      p.months = selectMonths(await endpoint(ctx, job, null, fetcher, delay), p)
      job.total = p.months.length + 1
    } else {
      const month = p.months[job.progress - 1]
      try {
        p.outcomes[job.progress - 1] = await endpoint(ctx, job, month, fetcher, delay)
      } catch (e) {
        p.outcomes[job.progress - 1] = { month, status: e.message }
        ctx.db.run('UPDATE jobs SET payload=? WHERE id=?', JSON.stringify(p), job.id)
        throw e
      }
    }
    if (ctx.valid(job))
      ctx.db.tx(() => {
        if (job.progress + 1 === job.total)
          ctx.db.run('UPDATE players SET lastSync=? WHERE name=?', now(), p.name)
        ctx.advance(job)
      })
  }
  let next = 0
  worker.schedule = () => {
    if (Date.now() < next || worker.blocked) return
    next = Date.now() + 60000
    const today = day()
    if (localHour(new Date()) < 4) return
    for (const p of worker.db.all('SELECT * FROM players WHERE daily=1 AND lastDay IS NOT ?', today)) {
      enqueueSync(worker, { name: p.name })
      worker.db.run('UPDATE players SET lastDay=? WHERE id=?', today, p.id)
    }
  }
}
