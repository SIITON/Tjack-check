import { t, locale } from './i18n.js'
import { reactive, ref } from 'vue'
export const error = ref(''),
  notice = ref('')
export const settings = reactive({ players: [], preferences: {}, engine: {} })
export const filters = reactive({
  player: '',
  side: '',
  speed: '',
  days: '',
  search: '',
  from: '',
  to: '',
  min: '',
  max: '',
  opening: '',
  event: '',
})
export const labels = {
  quick: 'Snabb',
  deep: 'Djup',
  queued: 'Väntar',
  paused: 'Pausad',
  cancelled: 'Avbruten',
  running: 'Pågår',
  failed: 'Fel',
  done: 'Klar',
  analysis: 'Analys',
  sync: 'Synkning',
  attempt: 'Nytt drag',
  bookmark: 'Bokmärke',
  compare: 'Dragjämförelse',
  added: 'Tillagt',
  valid: 'Redo',
  duplicate: 'Redan sparat',
  revised: 'Ny version',
  ambiguous: 'Kontrollera dubblett',
  error: 'Fel',
}
export const color = (side) => t(side === 'w' ? 'Vit' : 'Svart')
export const percent = (v) =>
  v == null ? '–' : v.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 })
export const date = (v) =>
  v ? new Date(v).toLocaleDateString(locale(), { timeZone: 'Europe/Stockholm' }) : '–'
export const instant = (v) =>
  v
    ? new Date(v).toLocaleString(locale(), {
        timeZone: 'Europe/Stockholm',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : t('Aldrig')
export function score(s) {
  if (s?.kind === 'terminal')
    return s.outcome === '1/2-1/2' ? t('Remi') : t('Matt') + ' · ' + s.outcome
  if (s?.kind === 'mate') return t((s.white > 0 ? 'Vit' : 'Svart') + ' matt i ' + Math.abs(s.white))
  if (s?.kind === 'cp')
    return (s.white / 100).toLocaleString(locale(), {
      minimumFractionDigits: 2,
      signDisplay: 'exceptZero',
    })
  return '–'
}
export async function api(path, body, method = body ? 'POST' : 'GET', keepalive = false) {
  try {
    const r = await fetch('/api/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(body),
      keepalive,
    })
    const data = await r.json()
    if (!r.ok) throw Error(data.error)
    return data
  } catch (e) {
    error.value =
      e instanceof TypeError
        ? 'Ingen kontakt. Kontrollera anslutningen och försök igen.'
        : e.message
    throw e
  }
}
export async function refresh() {
  Object.assign(settings, await api('settings'))
}
export function flash(msg) {
  notice.value = msg
  setTimeout(() => {
    if (notice.value === msg) notice.value = ''
  }, 3600)
}
const pending = new Map()
export function edit(path, data, key = path) {
  const old = pending.get(key)
  clearTimeout(old?.timer)
  pending.set(key, {
    path,
    data: { ...old?.data, ...data },
    timer: setTimeout(() => flush(key), 500),
  })
}
export async function flush(key) {
  const task = pending.get(key)
  if (!task || task.saving) return
  clearTimeout(task.timer)
  task.saving = true
  try {
    await api(task.path, task.data, 'PATCH', true)
    if (pending.get(key) === task) pending.delete(key)
  } catch {
    task.saving = false
  }
}
export const flushAll = () => Promise.all([...pending.keys()].map(flush))
window.addEventListener('pagehide', flushAll)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushAll()
})
