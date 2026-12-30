import { ref } from 'vue'
import english from './en.json' with { type: 'json' }
const key = 'efterdrag-language'
export const language = ref('sv')
try {
  if (globalThis.localStorage?.getItem(key) === 'en') language.value = 'en'
} catch {}
export function switchLanguage() {
  language.value = language.value === 'sv' ? 'en' : 'sv'
  try {
    localStorage.setItem(key, language.value)
  } catch {}
}
export const tr = (sv, en) => (language.value === 'sv' ? sv : en)
export const locale = () => tr('sv-SE', 'en-GB')

// Translate application copy only. Player names, PGNs and notes pass through untouched.
export function t(value) {
  if (language.value === 'sv' || typeof value !== 'string') return value
  if (Object.hasOwn(english, value)) return english[value]
  return value
    .replace(
      /^Motorns förslag värderas cirka ([\d,]+) (bonde|bönder) högre\.$/,
      (_, n) =>
        'The engine’s move improves the position by about ' +
        n.replace(',', '.') +
        (n === '1' ? ' pawn.' : ' pawns.'),
    )
    .replace(
      /^Du kan se hur motståndaren tar pjäsen på (..)\..*$/,
      'Your opponent captures the piece on $1, but cannot stop mate.',
    )
    .replace(
      /^(Vit|Svart) (matt i|bättre med) ([\d,]+)$/,
      (_, side, action, n) =>
        t(side) + (action === 'matt i' ? ' mates in ' : ' ahead by ') + n.replace(',', '.'),
    )
    .replace(/^Otillåtet drag vid halvdrag /, 'Illegal move at half-move ')
    .replace(/^Vänta till /, 'Wait until ')
    .replace(/^Arkivfel /, 'Archive error ')
    .replace(/^Försök senare · /, 'Try again later · ')
    .replace(/nätfel$/, 'network error')
    .replace(/^(\d+) partier i kön$/, '$1 games queued')
}
export function segmentLabel(label) {
  return label
    .split(' · ')
    .map((part, i) => (i < 2 ? t(part) : part))
    .join(' · ')
}
