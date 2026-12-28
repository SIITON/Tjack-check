<script setup>
import { computed, ref, onUnmounted } from 'vue'
import {
  BookOpen,
  Swords,
  Search,
  Target,
  CheckCircle2,
  ArrowRight,
  GraduationCap,
  Compass,
  Trophy,
  Bot,
} from '@lucide/vue'
import { start, lines } from '../../shared/openings.js'
import { day } from '../../shared/calc.js'
import { repertoire } from '../../shared/repertoire.js'
import { api, filters, settings, color } from './api.js'
import { tr, t } from './i18n.js'
import { grades } from '../../shared/decisions.js'
import OpeningBoard from './OpeningBoard.vue'
import OpeningDiagram from './OpeningDiagram.vue'
import OpeningDaily from './OpeningDaily.vue'
import OpeningMastery from './OpeningMastery.vue'

const props = defineProps(['initial'])
const player = ref(filters.player || 'fabrikanten'),
  side = ref(''),
  speed = ref('')
const data = ref(),
  busy = ref(false),
  loaded = ref('')
const tab = ref(props.initial === 'mastery' ? 'mastery' : props.initial != null ? 'guide' : 'mine')
const lesson = ref(repertoire.find((r) => String(r.id) === props.initial))
const memory = ref(false)
const training = ref()
const challengeDay = ref('')
const daily = ref([])
const reviewDaily = ref(false)
const drill = ref(null),
  free = ref(''),
  limit = ref(12),
  personalLimit = ref(6)
const spar = ref(),
  unavailable = ref(false)
const scores = ref({})
const deck = computed(() => (challengeDay.value ? daily.value : data.value?.drills || []))
const nextIndex = computed(() =>
  deck.value.findIndex(
    (r, i) => i > drill.value && (!challengeDay.value || reviewDaily.value || !r.status),
  ),
)
const tried = computed(() => Object.keys(scores.value).length)
const correct = computed(() => Object.values(scores.value).filter(Boolean).length)
function record(result) {
  if (drill.value == null) return
  const item = deck.value[drill.value]
  if (challengeDay.value) {
    item.status = result.status
  } else {
    scores.value[drill.value] ??= result.status === 'pass'
  }
  if (result.first || challengeDay.value) return updateTraining()
}
const search = ref(''),
  level = ref('lessons')
const storage = 'efterdrag-lines-v1'
const completed = ref({})
try {
  const saved = JSON.parse(localStorage.getItem(storage))
  if (saved && typeof saved === 'object') completed.value = saved
} catch {}
function mark({ line, role }) {
  completed.value[line] = [...new Set([...(completed.value[line] || []), role])]
  try {
    localStorage.setItem(storage, JSON.stringify(completed.value))
  } catch {}
}

const guided = lines.map(([name, line, idea], i) => ({ name, line, idea, id: 'guide' + i }))
const featured = [5, 7, 9, 14, 19, 23, 26, 32, 36]
const lessons = [
  ...featured.map((i) => guided[i]),
  ...guided.filter((_, i) => !featured.includes(i)),
]
const clean = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}|\d+\.+/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
const results = computed(() => {
  const q = clean(search.value)
  const rows =
    level.value === 'lessons'
      ? lessons
      : level.value === 'all'
        ? [...lessons, ...repertoire]
        : repertoire
  return rows.filter(
    (r) =>
      (level.value !== 'long' || r.line.split(' ').length >= 14) &&
      (!q || clean([r.eco, r.name, t(r.name), r.line].join(' ')).includes(q)),
  )
})
function filter(value) {
  level.value = value
  limit.value = 12
}
function find() {
  if (level.value === 'long') limit.value = 12
  else filter(clean(search.value) ? 'all' : 'lessons')
}
let request = 0
async function updateTraining() {
  const current = ++request
  const profile = await api(
    'training?' + new URLSearchParams({ player: loaded.value || player.value }),
  )
  if (current === request) training.value = profile
}
function checkDay() {
  if (
    !document.hidden &&
    training.value &&
    training.value.today !== day() &&
    !busy.value &&
    drill.value == null
  )
    updateTraining()
}
const timer = setInterval(checkDay, 60000)
document.addEventListener('visibilitychange', checkDay)
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', checkDay)
})
async function load() {
  const name = player.value.trim()
  if (!name || busy.value) return
  busy.value = true
  unavailable.value = false
  data.value = null
  personalLimit.value = 6
  scores.value = {}
  training.value = undefined
  loaded.value = name
  try {
    const [positions] = await Promise.all([
      api(
        'openings?' + new URLSearchParams({ player: name, side: side.value, speed: speed.value }),
      ),
      updateTraining(),
    ])
    data.value = positions
  } finally {
    busy.value = false
  }
}
async function challenge(as) {
  if (busy.value) return
  const opponent = as === 'w' ? 'b' : 'w'
  busy.value = true
  try {
    const replies = await api(
      'openings/replies?' +
        new URLSearchParams({ player: loaded.value, side: opponent, speed: speed.value }),
    )
    unavailable.value = !Object.keys(replies).length
    if (unavailable.value) return
    spar.value = { as, replies, name: loaded.value }
    free.value = start
    window.scrollTo(0, 0)
  } finally {
    busy.value = false
  }
}
if (tab.value === 'mine') load()
else if (tab.value === 'mastery') updateTraining()
function select(value) {
  if (value !== 'free') tab.value = value
  if (value === 'mine' && !data.value) load()
  if (value === 'mastery' && !busy.value) updateTraining()
  if (value === 'free') free.value = start
}
function train(item, recall = false) {
  memory.value = recall
  lesson.value = item
  window.scrollTo(0, 0)
}
function study(id, recall) {
  const line = guided.find((r) => r.id === id) || repertoire[id]
  if (line) train(line, recall)
  else select('guide')
}
async function startDaily() {
  if (training.value.today !== day()) await updateTraining()
  const { items } = training.value.daily
  if (!items.length) return
  // Keep the active deck in order even as progress refreshes in the background.
  daily.value = items
  const pending = items.findIndex((r) => !r.status)
  reviewDaily.value = pending < 0
  challengeDay.value = training.value.today
  practice(reviewDaily.value ? 0 : pending)
}
function revisit(item) {
  if (training.value.today !== day()) return updateTraining()
  daily.value = [item]
  reviewDaily.value = true
  challengeDay.value = training.value.today
  practice(0)
}
function practice(index) {
  drill.value = index
  window.scrollTo(0, 0)
}
function explore(fen) {
  free.value = fen
  window.scrollTo(0, 0)
}
function exit() {
  if (free.value) {
    free.value = ''
    spar.value = null
  } else if (lesson.value && props.initial === String(lesson.value.id))
    location.hash = '/openings/guide'
  else {
    drill.value = null
    lesson.value = null
    challengeDay.value = ''
    daily.value = []
    checkDay()
  }
  window.scrollTo(0, 0)
}
</script>
<template>
  <OpeningBoard v-if="free" :free="free" :spar="spar" @exit="exit" />
  <OpeningBoard
    v-show="!free"
    v-if="lesson || drill != null"
    :key="lesson?.id ?? drill"
    :lesson="lesson"
    :memory="memory"
    :player="loaded || player"
    :item="deck[drill]"
    :day="challengeDay"
    :daily="daily"
    :step="drill"
    :next="drill != null && nextIndex >= 0"
    @exit="exit"
    @next="practice(nextIndex)"
    @explore="explore"
    @complete="mark"
    @answer="record"
    @reward="updateTraining"
  />
  <div v-else-if="!free" class="stack repertoire">
    <div class="tabs opening-tabs">
      <button :class="{ chosen: tab === 'mine' }" @click="select('mine')">
        <Target />{{ tr('Mina partier', 'My games') }}
      </button>
      <button :class="{ chosen: tab === 'guide' }" @click="select('guide')">
        <BookOpen />{{ tr('Guide', 'Guide') }}
      </button>
      <button :class="{ chosen: tab === 'mastery' }" @click="select('mastery')">
        <Trophy />{{ tr('Nivåer', 'Mastery') }}
      </button>
      <button class="self" @click="select('free')">
        <Swords />{{ tr('Spela själv', 'Self-play') }}
      </button>
      <a class="button" href="#/coach"><Bot />{{ tr('Spela mot coachen', 'Play the coach') }}</a>
    </div>
    <template v-if="tab === 'mastery'">
      <OpeningMastery
        v-if="training"
        :training="training"
        @guide="select('guide')"
        @study="study"
        @revisit="revisit"
      />
      <p v-else role="status">
        {{ tr('Hämtar träningsprofil…', 'Loading your training profile…') }}
      </p>
    </template>
    <template v-else-if="tab === 'mine'">
      <form class="row find-player" @submit.prevent="load">
        <label
          >{{ tr('Spelare i arkivet', 'Archive player')
          }}<input list="names" v-model="player" required maxlength="2048" :disabled="busy"
        /></label>
        <datalist id="names">
          <option v-for="p in settings.players" :key="p.id" :value="p.name" />
        </datalist>
        <select v-model="side" :disabled="busy" @change="load" :aria-label="t('Färg')">
          <option value="">{{ t('Båda färger') }}</option>
          <option value="w">{{ t('Som vit') }}</option>
          <option value="b">{{ t('Som svart') }}</option>
        </select>
        <select v-model="speed" :disabled="busy" @change="load" :aria-label="t('Tempo')">
          <option value="">{{ t('Alla tempon') }}</option>
          <option v-for="s in ['bullet', 'blitz', 'rapid', 'daily']" :key="s" :value="s">
            {{ s === 'daily' ? t('Dagligt') : s }}
          </option>
        </select>
        <button class="primary" :disabled="busy || !player.trim()">
          <Search />{{ tr('Visa', 'Show') }}
        </button>
      </form>
      <p v-if="busy" role="status">
        {{ tr('Letar efter träningslägen…', 'Finding practice positions…') }}
      </p>
      <template v-if="data">
        <OpeningDaily
          v-if="training.daily.items.length"
          :player="loaded"
          :daily="training.daily"
          @start="startDaily"
        />
        <div :class="training.daily.items.length ? 'panel spar browse' : 'studio'">
          <div class="blurb">
            <div class="eyebrow"><Target />{{ loaded }} · {{ tr('Drag 1–10', 'Moves 1–10') }}</div>
            <h2 v-if="!training.daily.items.length">
              {{
                data.drills.length
                  ? tr('Träna där du tappade greppet', 'Replay your turning points')
                  : tr('Bygg din repertoar', 'Build your repertoire')
              }}
            </h2>
            <p v-if="data.drills.length">
              {{ data.drills.length }}
              {{
                tr(
                  'ställningar att lösa. Börja med återkommande missar och jämför sedan dragen på brädet.',
                  'positions to solve. Start with recurring mistakes, then compare the moves on the board.',
                )
              }}
            </p>
            <p v-else-if="!data.eligible">
              {{
                tr(
                  'Importera och analysera ett avslutat parti från vanlig startställning. Missar i öppningen blir dagens utmaningar. Du kan börja i guiden direkt.',
                  'Import and analyse a finished game from the standard starting position. Opening mistakes become daily challenges. You can start with the guide right away.',
                )
              }}
            </p>
            <p v-else>
              {{
                tr(
                  'Inga missar att öva på i analyserade öppningar med detta urval.',
                  'No mistakes to practise in the analysed openings for this selection.',
                )
              }}
            </p>
          </div>
          <div class="row">
            <button
              v-if="data.drills.length"
              :class="training.daily.items.length ? 'primary' : 'gold'"
              @click="practice(0)"
            >
              {{ tr('Starta träning', 'Start training') }} <ArrowRight />
            </button>
            <a v-else-if="!data.eligible" href="#/import" class="button gold">{{
              t('Importera')
            }}</a>
            <a v-else-if="data.analysed < data.eligible" href="#/games" class="button gold">{{
              tr('Öppna arkivet', 'Open archive')
            }}</a>
            <button v-if="!training.daily.items.length" @click="select('guide')">
              <BookOpen />{{ tr('Utforska guiden', 'Explore guide') }}
            </button>
            <button v-else @click="select('mastery')">
              <Trophy />{{ tr('Mina framsteg', 'My progress') }}
            </button>
          </div>
        </div>
        <small
          >{{ data.analysed }} / {{ data.eligible }}
          {{
            tr('partier från vanlig startställning analyserade', 'standard-start games analysed')
          }}
          · {{ tr('Senaste', 'Latest') }} {{ data.scanned }} / {{ data.total }}</small
        >
        <section v-if="data.eligible" class="panel spar">
          <div>
            <h3><Swords /> {{ tr('Möt ditt tidigare jag', 'Play your past self') }}</h3>
            <p>
              {{
                tr(
                  'Välj din färg. Motståndaren spelar de vanligaste svaren från',
                  'Choose your colour. Your opponent uses the most frequent replies by',
                )
              }}
              {{ loaded }}.
            </p>
          </div>
          <div class="row">
            <button v-if="side !== 'w'" @click="challenge('w')">
              <i class="side w" />{{ t('Som vit') }}
            </button>
            <button v-if="side !== 'b'" @click="challenge('b')">
              <i class="side b" />{{ t('Som svart') }}
            </button>
          </div>
          <small v-if="unavailable" role="status">{{
            tr(
              'Inga drag sparade för motståndarfärgen. Prova den andra färgen.',
              'No moves saved for the opponent’s colour. Try the other side.',
            )
          }}</small>
        </section>
        <section v-if="data.drills.length" class="panel stack">
          <div class="row spread">
            <h2>{{ tr('Dina träningslägen', 'Your practice positions') }}</h2>
            <strong v-if="tried"
              >{{ correct }} / {{ tried }}
              {{ tr('rätt på första försöket', 'right on the first try') }}</strong
            >
          </div>
          <button
            class="position"
            v-for="(r, i) in data.drills.slice(0, personalLimit)"
            :key="i"
            @click="practice(i)"
          >
            <span :class="['grade-mark', 'g-' + r.grade]">{{ grades[r.grade][1] }}</span>
            <span
              ><strong>{{ t(r.label) }}</strong>
              <small
                >{{ t(grades[r.grade][0]) }} · {{ color(r.side) }} {{ r.number }} ·
                {{ tr('mot', 'vs') }} {{ r.opponent }}</small
              >
              <small v-if="i in scores">{{
                scores[i] ? tr('✓ Klar', '✓ Solved') : tr('Öva igen', 'Review again')
              }}</small></span
            >
            <span
              >{{ r.misses }} / {{ r.visits }}<small>{{ tr('missar', 'misses') }}</small></span
            >
            <ArrowRight />
          </button>
          <button v-if="personalLimit < data.drills.length" @click="personalLimit += 12">
            {{ tr('Visa fler', 'Show more') }}
          </button>
        </section>
        <section class="panel stack" v-if="data.families.length">
          <h2>{{ tr('Dina öppningar', 'Your openings') }}</h2>
          <p>
            {{
              tr(
                'Partier med minst en miss av alla analyserade per öppning. Välj en öppning för att öva på en variant från dina partier.',
                'The counts show games with a slip out of all games analysed for each opening. Pick a name to study a line you played.',
              )
            }}
          </p>
          <div v-for="r in data.families" :key="r.label" class="family">
            <button v-if="r.line != null" class="link" @click="train(repertoire[r.line])">
              <BookOpen />{{ t(r.label) }}
            </button>
            <a v-else :href="'#/game/' + r.game">{{ t(r.label) }}</a>
            <span>{{ r.misses }} / {{ r.analysed }}</span>
            <a :href="'#/game/' + r.game + '/0/' + r.side">{{ tr('Visa parti', 'View game') }}</a>
          </div>
        </section>
      </template>
    </template>
    <template v-else>
      <div class="studio library">
        <div class="eyebrow"><GraduationCap />{{ tr('Öppningsskolan', 'Opening school') }}</div>
        <h2>{{ tr('Lär dig en variant i taget', 'Learn one line at a time') }}</h2>
        <p>
          {{ lessons.length }} {{ tr('lektioner med tips och', 'guided lessons and') }}
          {{ repertoire.length }}
          {{
            tr(
              'namngivna varianter. Träna som vit, svart eller båda.',
              'named lines. Train as White, Black or both.',
            )
          }}
        </p>
        <b v-if="Object.keys(completed).length"
          ><CheckCircle2 /> {{ Object.keys(completed).length }}
          {{ tr('klara på enheten', 'completed on this device') }}</b
        >
      </div>
      <label class="search"
        ><Search /><input
          type="search"
          v-model="search"
          @input="find"
          :placeholder="tr('Sök t.ex. Najdorf, B90 eller e4 c5', 'Try Najdorf, B90 or e4 c5')"
          :aria-label="tr('Sök öppningar', 'Search openings')"
      /></label>
      <div class="row spread">
        <div class="tabs">
          <button :class="{ chosen: level === 'lessons' }" @click="filter('lessons')">
            {{ tr('Lektioner', 'Lessons') }}
          </button>
          <button :class="{ chosen: level === 'all' }" @click="filter('all')">
            {{ tr('Alla', 'All lines') }}
          </button>
          <button :class="{ chosen: level === 'long' }" @click="filter('long')">
            {{ tr('Fördjupning · 14+', 'Advanced · 14+') }}
          </button>
        </div>
        <small>{{ results.length }} {{ tr('varianter', 'lines') }}</small>
      </div>
      <p v-if="!results.length">
        {{
          tr(
            'Inga träffar. Prova ett engelskt namn eller ECO-koden.',
            'No results. Try an English opening name or ECO code.',
          )
        }}
      </p>
      <div class="collection">
        <button v-for="r in results.slice(0, limit)" :key="r.id" class="lesson" @click="train(r)">
          <span class="row spread">
            <span class="row"
              ><Compass />{{ r.eco || tr('Lektion', 'Lesson') }} · {{ r.line.split(' ').length }}
              {{ tr('steg', 'steps') }}</span
            >
            <CheckCircle2 v-if="completed[r.line]" :aria-label="tr('Klar', 'Done')" />
            <ArrowRight v-else />
          </span>
          <span class="preview">
            <OpeningDiagram :line="r.line" />
            <span>
              <strong>{{ t(r.name) }}</strong>
              <span v-if="r.idea">{{ t(r.idea) }}</span>
            </span>
          </span>
          <small>{{ r.line }}</small>
        </button>
      </div>
      <button v-if="limit < results.length" @click="limit += 24">
        {{ tr('Visa fler', 'Show more') }}
      </button>
      <small>{{ tr('Öppningsdata', 'Opening data') }} · lichess-org/chess-openings · CC0</small>
    </template>
  </div>
</template>
<style scoped>
.repertoire {
  gap: 18px;
}
.repertoire > .panel {
  margin-top: 0;
}
.blurb {
  display: grid;
  gap: 10px;
}
.blurb .eyebrow {
  margin: 0;
}
.opening-tabs .self {
  margin-left: auto;
}
.opening-tabs .button {
  color: var(--teal);
}
.spar,
.spar h3 {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.spar > div:first-child {
  flex: 1;
  min-width: min(100%, 260px);
  overflow-wrap: anywhere;
}
.spar p {
  font-size: 0.91rem;
  margin-top: 8px;
}
.spar h3 svg {
  color: var(--teal);
}
.find-player label {
  flex: 1;
  min-width: min(100%, 210px);
}
.find-player input,
.search input {
  width: 100%;
}
.studio {
  display: grid;
  justify-items: start;
  gap: 14px;
  color: #fffefa;
  background: radial-gradient(ellipse at 98% 0%, #276a61, transparent 58%), #163e40;
  border-radius: 20px;
  padding: clamp(20px, 4vw, 36px);
  overflow-wrap: anywhere;
}
.studio h2 {
  font-size: clamp(1.6rem, 3vw, 2.1rem);
}
.studio .eyebrow,
.studio b {
  color: #ffda92;
  margin: 0;
}
.studio p {
  color: #e1eeea;
  max-width: 60ch;
}
.studio b {
  display: flex;
  gap: 8px;
  align-items: center;
}
.position,
.family {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: 16px;
  text-align: left;
  overflow-wrap: anywhere;
}
.position small {
  display: block;
  margin-top: 4px;
}
.family {
  grid-template-columns: 1fr auto auto;
  align-items: center;
  border-top: 1px solid var(--rule);
  padding: 8px 0;
}
.family .link {
  justify-self: start;
  text-align: left;
}
.collection {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(265px, 100%), 1fr));
  gap: 14px;
}
.lesson {
  display: flex;
  align-items: stretch;
  flex-direction: column;
  text-align: left;
  justify-content: start;
  padding: 19px;
  gap: 12px;
  border-radius: 16px;
  box-shadow: 0 3px 8px #183a3706;
  overflow-wrap: anywhere;
}
.lesson .spread {
  color: var(--teal);
  font-size: 0.84rem;
}
.lesson strong {
  display: block;
  margin-bottom: 6px;
  font-size: 1.1rem;
  letter-spacing: -0.03em;
}
.preview {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 0.88rem;
}
.lesson > span:not(.row) {
  font-weight: 550;
  line-height: 1.55;
}
.lesson small {
  display: block;
  border-top: 1px solid var(--rule);
  padding-top: 12px;
  margin-top: auto;
}
@media (max-width: 1040px) {
  .opening-tabs button,
  .opening-tabs .button {
    padding-inline: 10px;
    font-size: 0.86rem;
  }
  .opening-tabs button:not(.self) svg {
    display: none;
  }
}
@media (max-width: 600px) {
  .opening-tabs {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    row-gap: 8px;
  }
  .opening-tabs button,
  .opening-tabs .button {
    font-size: 0.84rem;
    padding: 6px;
    gap: 5px;
  }
  .opening-tabs button {
    grid-column: span 2;
  }
  .opening-tabs .self,
  .opening-tabs .button {
    grid-column: span 3;
    margin: 0;
  }
  .opening-tabs .self:not(.chosen) {
    border-color: var(--rule);
    background: var(--paper);
  }
  .find-player {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }
  .find-player label {
    min-width: 100%;
    grid-column: span 4;
  }
  .find-player button {
    grid-area: 1/5/2/-1;
    font-size: 0.84rem;
    padding-inline: 5px;
  }
  .find-player select {
    grid-column: span 3;
    width: 100%;
    padding-inline: 5px;
  }
  .position,
  .family {
    gap: 9px;
    padding-inline: 8px;
  }
  .position {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .position > svg,
  .repertoire > .tabs svg {
    display: none;
  }
}
</style>
