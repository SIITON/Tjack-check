<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { grades, report, reviewGame, errors } from '../../shared/decisions.js'
import Performance from './Performance.vue'
import GradeCard from './GradeCard.vue'
import Duel from './Duel.vue'
import { frames } from './guide.js'
import MoveInsight from './MoveInsight.vue'
import Playback from './Playback.vue'
import './review.css'
import {
  ArrowLeftRight,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  ArrowRight,
  Play,
  ChartNoAxesColumn,
  Swords,
  X,
} from '@lucide/vue'
import { swing, view } from '../../shared/calc.js'
import { api, filters, settings, edit, flush, score, color, flash, refresh, date } from './api.js'
import Board from './Board.vue'
import EvalGraph from './EvalGraph.vue'
import Line from './Line.vue'
const props = defineProps(['id', 'index', 'perspective', 'initialRun', 'initialRev'])
const g = ref(),
  analysis = ref({ positions: [], cards: [] }),
  index = ref(0),
  side = ref('w'),
  me = ref('w'),
  tab = ref('Drag')
const preset = ref('quick'),
  variation = ref(null),
  variantDepth = ref(0),
  job = ref(null),
  moves = ref()
const fen = computed(() => (index.value ? g.value.plies[index.value - 1].fen : g.value.start))
const decisions = computed(() =>
  reviewGame(
    g.value.start,
    g.value.plies,
    pass.value,
    analysis.value.comparisons,
    analysis.value.book,
  ),
)
const summary = computed(() => report(g.value.plies, decisions.value, me.value))
const showReport = ref(false),
  chosenGrade = ref(''),
  duel = ref(false)
const matches = computed(() =>
  myMoves.value.filter((p) => decisions.value[p.ply - 1]?.grade === chosenGrade.value),
)
const challenges = computed(() =>
  myMoves.value.filter((p) => errors.includes(decisions.value[p.ply - 1]?.grade)),
)
function jumpToGrade(key) {
  chosenGrade.value = key
  const ply = (matches.value.find((p) => p.ply > index.value) ?? matches.value[0])?.ply
  if (ply) go(ply, true)
}
function showBoard() {
  nextTick(() => {
    const board = document.querySelector('.play')
    if (board && (window.innerWidth <= 950 || board.getBoundingClientRect().bottom < 0))
      board.scrollIntoView({ block: 'start' })
  })
}
function openReport() {
  showReport.value = true
  variation.value = null
  nextTick(() => document.querySelector('.game-report')?.scrollIntoView({ block: 'start' }))
}
function changeSide(c) {
  me.value = side.value = c
  chosenGrade.value = ''
  variation.value = null
}
const last = computed(() => g.value.plies[index.value - 1])
const before = computed(() =>
  index.value > 1 ? g.value.plies[index.value - 2].fen : g.value.start,
)
const verdict = computed(() => decisions.value[index.value - 1])
const myMoves = computed(() => g.value.plies.filter((p) => p.mover === me.value))
const comparing = ref([])
const frame = computed(() => variation.value?.steps[variantDepth.value])
const display = computed(() => frame.value?.fen ?? fen.value)
const arrow = computed(() =>
  variation.value
    ? (frame.value.code ?? variation.value.steps[1].code)
    : verdict.value
      ? last.value.uci
      : undefined,
)
const pass = computed(() => analysis.value.positions)
const current = computed(() => pass.value[index.value])
const card = computed(
  () =>
    analysis.value.cards.find((c) => c.ply === index.value - 1) ??
    analysis.value.cards.find((c) => c.ply === index.value),
)
const played = computed(() => g.value.plies[index.value])
const critical = computed(() =>
  g.value.plies
    .map((p, i) => ({ i, mover: p.mover, ...swing(pass.value[i], pass.value[i + 1], p.mover) }))
    .filter(
      (c) =>
        c.mover === me.value && (c.weight >= 80 || analysis.value.cards.some((v) => v.ply === c.i)),
    )
    .sort((a, b) => b.weight - a.weight),
)
const note = computed(() => {
  let entry = g.value.notes.find((n) => n.ply === index.value)
  if (!entry) {
    g.value.notes.push({ ply: index.value, note: '', tags: '', bookmark: 0 })
    entry = g.value.notes.at(-1)
  }
  return entry
})
let timer
const path = 'games/' + props.id
let disposed = false
// A challenge or an explicit selection takes precedence over background analysis.
let pinned = [props.initialRun, props.initialRev].every((n) => Number.isSafeInteger(n) && n > 0)
let runId = pinned ? props.initialRun : null
function selectRun(id) {
  pinned = true
  runId = id
  return load()
}
async function load() {
  const requested = runId
  const data = await api(path + '/analysis' + (requested ? '?run=' + requested : ''))
  const revision =
    data.run && data.run.rev !== g.value.rev ? await api(path + '?rev=' + data.run.rev) : null
  if (disposed || requested !== runId) return
  analysis.value = data
  if (revision) {
    g.value = revision
    go(0)
  }
}
async function check() {
  if (disposed) return
  const jobs = await api('jobs')
  job.value = jobs.find(
    (j) =>
      j.kind === 'analysis' &&
      j.payload.game === props.id &&
      ['running', 'queued', 'paused'].includes(j.state),
  )
  if (job.value && !pinned) runId = job.value.run
  comparing.value = jobs.filter(
    (j) => ['compare', 'bookmark'].includes(j.kind) && ['running', 'queued'].includes(j.state),
  )
  await load()
  clearTimeout(timer)
  if (disposed) return
  if (job.value || comparing.value.some((j) => j.run === analysis.value.run?.id))
    timer = setTimeout(check, 1500)
  else refresh()
}
onMounted(async () => {
  g.value = await api(path + (pinned ? '?rev=' + props.initialRev : ''))
  me.value = side.value = ['w', 'b'].includes(props.perspective)
    ? props.perspective
    : view(g.value, filters.player || settings.players[0]?.name || 'fabrikanten').side
  go(props.index)
  await check()
  if (!disposed) window.addEventListener('keydown', keys)
})
onUnmounted(() => {
  disposed = true
  clearTimeout(timer)
  window.removeEventListener('keydown', keys)
})
function go(n, keepGrade = false) {
  const fromReport = showReport.value && pass.value.length
  variation.value = null
  if (!keepGrade) chosenGrade.value = ''
  index.value = Math.max(0, Math.min(n, g.value.plies.length))
  showReport.value = !index.value
  if (fromReport && index.value) showBoard()
  nextTick(() => {
    const el = moves.value?.querySelector('.selected')
    const tile = document.querySelector('.tiles [aria-current]')
    if (tile) tile.parentElement.scrollLeft = tile.offsetLeft - tile.parentElement.clientWidth / 2
    if (el)
      moves.value.scrollTop = el.offsetTop - moves.value.offsetTop - moves.value.clientHeight / 2
  })
}
function keys(e) {
  if (duel.value || e.target.matches('input,textarea,select')) return
  if (variation.value && ['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) {
    e.preventDefault()
    if (e.key === 'Escape') variation.value = null
    else
      variantDepth.value = Math.max(
        0,
        Math.min(
          variation.value.steps.length - 1,
          variantDepth.value + (e.key === 'ArrowRight' ? 1 : -1),
        ),
      )
    return
  }
  const positions = {
    ArrowLeft: index.value - 1,
    ArrowRight: index.value + 1,
    Home: 0,
    End: g.value.plies.length,
  }
  if (Object.hasOwn(positions, e.key)) {
    e.preventDefault()
    go(positions[e.key])
  }
}
function nextCritical() {
  const order = critical.value.map((c) => c.i + 1).sort((a, b) => a - b)
  go(order.find((i) => i > index.value) ?? order[0])
}
async function start() {
  await api(path + '/analysis', { preset: preset.value, side: me.value })
  pinned = false
  runId = null
  await check()
}
async function reviewed() {
  const result = await api(path + '/review', { reviewed: !g.value.reviewed }, 'PATCH')
  g.value.reviewed = result.reviewed
  await refresh()
}
function save() {
  const key = path + '/' + index.value
  edit(path + '/notes', { ...note.value, rev: g.value.rev }, key)
  return key
}
async function mark() {
  note.value.bookmark = +!note.value.bookmark
  await flush(save())
  flash(note.value.bookmark ? 'Bokmärke tillagt' : 'Bokmärke borttaget')
  await check()
}
function preview(route, step = 0) {
  variation.value = route
  variantDepth.value = step
  if (window.innerWidth <= 950) document.querySelector('.play')?.scrollIntoView({ block: 'start' })
}
function line(v, k) {
  preview({ name: 'Nästa drag', tone: 'best', steps: frames(fen.value, v.pv) }, k)
}
async function deepen() {
  await api(path + '/analysis/compare', { run: analysis.value.run.id, ply: index.value - 1 })
  await check()
}
function nextOwn() {
  go((myMoves.value.find((p) => p.ply > index.value) ?? myMoves.value[0]).ply)
}
function endDuel(ply) {
  duel.value = false
  go(ply)
  if (!ply) openReport()
}
</script>
<template>
  <Duel
    v-if="duel"
    :game="g"
    :moves="challenges"
    :decisions="decisions"
    :side="me"
    @exit="endDuel"
  />
  <template v-else-if="g">
    <div class="review" :class="{ 'with-report': showReport && pass.length }">
      <div class="play">
        <div class="row spread player" v-for="c in [side === 'w' ? 'b' : 'w']" :key="c">
          <strong
            ><i :class="['side', c]"></i>{{ c === 'w' ? g.white : g.black }}
            <small>{{ c === 'w' ? g.whiteRating : g.blackRating }}</small></strong
          ><small>{{ g.result }} · {{ g.control || g.speed || date(g.ended) }}</small>
        </div>
        <Board
          :fen="display"
          :side="side"
          :last="variation ? frame.code : last?.uci"
          :arrow="arrow"
          :tone="variation?.tone ?? verdict?.tone"
          :grade="!variation ? verdict?.grade : undefined"
          :targets="frame?.tactic?.targets"
        />
        <div class="row spread player">
          <strong
            ><i :class="['side', side]"></i>{{ side === 'w' ? g.white : g.black }}
            <small>{{ side === 'w' ? g.whiteRating : g.blackRating }}</small></strong
          ><button
            class="icon"
            :title="$t('Vänd brädet')"
            :aria-label="$t('Vänd brädet')"
            @click="side = side === 'w' ? 'b' : 'w'"
          >
            <ArrowLeftRight />
          </button>
        </div>
        <div class="navboard" v-if="!variation">
          <button @click="go(0)" :disabled="!index" :aria-label="$t('Första')">
            <ChevronFirst />
          </button>
          <button @click="go(index - 1)" :disabled="!index" :aria-label="$t('Föregående')">
            <ChevronLeft />
          </button>
          <span>{{ index }} / {{ g.plies.length }}</span>
          <button
            @click="go(index + 1)"
            :disabled="index === g.plies.length"
            :aria-label="$t('Nästa')"
          >
            <ChevronRight />
          </button>
          <button
            @click="go(g.plies.length)"
            :disabled="index === g.plies.length"
            :aria-label="$t('Sista')"
          >
            <ChevronLast />
          </button>
        </div>
        <Playback
          v-else
          :route="variation"
          :step="variantDepth"
          @step="variantDepth = $event"
          @exit="go(index)"
        />
        <div v-if="pass.length && myMoves.length && !variation" class="quality-strip">
          <div class="row spread">
            <strong>{{ $t('Mina drag ·') }} {{ color(me) }}</strong>
            <button class="link" @click="nextOwn">
              {{ $t('Nästa eget drag') }} <ArrowRight />
            </button>
          </div>
          <div class="tiles">
            <button
              v-for="p in myMoves"
              :key="p.ply"
              :class="decisions[p.ply - 1] ? 'g-' + decisions[p.ply - 1].grade : ''"
              :aria-current="index === p.ply ? 'step' : null"
              :title="$t(grades[decisions[p.ply - 1]?.grade]?.[0])"
              :aria-label="
                $t('Drag') +
                ' ' +
                p.number +
                ' · ' +
                ($t(grades[decisions[p.ply - 1]?.grade]?.[0]) || $t('Väntar'))
              "
              @click="go(p.ply)"
            >
              {{ p.number }}
              <b aria-hidden="true">{{ grades[decisions[p.ply - 1]?.grade]?.[1] }}</b>
            </button>
          </div>
        </div>
      </div>
      <section v-if="showReport && pass.length" class="panel stack game-report">
        <div class="row spread">
          <h2>{{ $t('Partirapport') }}</h2>
          <button
            class="link"
            v-if="index"
            @click="
              showReport = false;
              showBoard()
            "
          >
            <X /> {{ $t('Till draget') }}
          </button>
        </div>
        <a v-if="job" href="#/queue"
          >{{ $t('Analyserar ·') }} {{ job.progress }} {{ $t('av') }} {{ job.total }}
          {{ $t('steg') }}</a
        >
        <div class="report-players">
          <button v-for="c in ['w', 'b']" :key="c" :aria-pressed="me === c" @click="changeSide(c)">
            <i :class="['side', c]"></i><span>{{ c === 'w' ? g.white : g.black }}</span>
          </button>
        </div>
        <Performance
          v-if="analysis.run?.state === 'done'"
          :key="analysis.run.id"
          :game="g"
          :run="analysis.run.id"
          :side="me"
        />
        <a v-if="analysis.opening" :href="'#/openings/' + analysis.opening.id" class="study-link">
          {{ $tr('Studera varianten', 'Study this line') }} · {{ analysis.opening.eco }}
          {{ analysis.opening.name }} →
        </a>
        <GradeCard v-bind="summary" @pick="jumpToGrade" />
        <button class="primary" v-if="myMoves.length" @click="nextOwn">
          {{
            index
              ? $t('Nästa drag för') + ' ' + color(me).toLowerCase()
              : $t('Visa mitt första drag')
          }}
          <ArrowRight />
        </button>
        <button
          class="duel-launch"
          v-if="analysis.run?.state === 'done' && challenges.length"
          @click="
            duel = true;
            showBoard()
          "
        >
          <Swords /> {{ $t('Dragduellen ·') }} {{ Math.min(5, challenges.length) }} {{ $t('val') }}
        </button>
      </section>
      <section class="panel stack">
        <div v-if="!showReport && pass.length" class="row spread report-link">
          <button class="link" @click="openReport">
            <ChartNoAxesColumn /> {{ $t('Alla betyg') }}
          </button>
          <button
            v-if="matches.length > 1 && verdict?.grade === chosenGrade"
            class="link"
            @click="jumpToGrade(chosenGrade)"
          >
            {{ $t(grades[chosenGrade][0]) }} · {{ matches.findIndex((p) => p.ply === index) + 1 }} /
            {{ matches.length }} <ArrowRight />
          </button>
        </div>
        <MoveInsight
          v-if="verdict && !showReport"
          :decision="verdict"
          :move="last"
          :fen="before"
          :own="last.mover === me"
          :active="variation?.name"
          :allow="settings.engine.ready && analysis.run?.state === 'done' && g.rev === g.revision"
          :busy="comparing.some((j) => j.run === analysis.run?.id && j.payload.ply === index - 1)"
          @preview="preview"
          @deepen="deepen"
        />
        <div class="row spread">
          <strong
            >{{ variation ? $t('Partiet ·') + ' ' : ''
            }}{{ index ? $t('Efter') + ' ' + g.plies[index - 1].san : $t('Startställning') }}
            {{ played ? $t('· före') + ' ' + played.san : $t('· slut') }}</strong
          ><button
            :class="['icon', { chosen: note.bookmark }]"
            @click="mark"
            :aria-label="$t('Bokmärke')"
            :disabled="g.rev !== g.revision"
            :aria-pressed="!!note.bookmark"
          >
            <Bookmark />
          </button>
        </div>
        <div class="row" v-if="critical.length || card">
          <button v-if="critical.length" @click="nextCritical">
            {{ $t('Nästa kritiska läge') }} <ArrowRight />
          </button>
          <a v-if="card" class="button primary" :href="'#/practice/' + card.card">{{
            $t('Försök igen')
          }}</a>
        </div>
        <div class="row" :class="{ recheck: pass.length && !job }">
          <label
            >{{ $t('Min färg')
            }}<select v-model="me" @change="changeSide(me)">
              <option value="w">{{ $t('Vit') }}</option>
              <option value="b">{{ $t('Svart') }}</option>
            </select></label
          >
          <label
            >{{ $t('Sökdjup i noder')
            }}<select v-model="preset">
              <option value="quick">50 000</option>
              <option value="deep">500 000</option>
            </select></label
          >
          <button
            class="primary"
            @click="start"
            :disabled="!!job || !settings.engine.ready || g.rev !== g.revision"
          >
            <Play />{{
              job
                ? job.progress + ' / ' + job.total
                : pass.length
                  ? $t('Analysera igen')
                  : $t('Analysera')
            }}
          </button>
        </div>
        <div v-if="job">
          <progress :value="job.progress" :max="job.total"></progress
          ><a href="#/queue">{{ $t('Visa i kön') }}</a>
        </div>
        <div class="tabs">
          <button
            v-for="name in ['Drag', 'Lägen', 'Noteringar']"
            :key="name"
            :class="{ chosen: tab === name }"
            @click="tab = name"
          >
            {{ name === 'Drag' ? $tr('Drag', 'Moves') : $t(name) }}
          </button>
        </div>
        <div v-if="tab === 'Drag'" class="moves" ref="moves">
          <div v-if="g.plies[0].mover === 'b'"></div>
          <button
            v-for="p in g.plies"
            :key="p.ply"
            :class="{ selected: index === p.ply }"
            @click="go(p.ply)"
          >
            <span>{{ p.number }}{{ p.mover === 'w' ? '.' : '…' }}</span> {{ p.san }}
            <i
              v-if="decisions[p.ply - 1]"
              :class="['grade-mark', 'g-' + decisions[p.ply - 1].grade]"
              :title="$t(grades[decisions[p.ply - 1].grade][0])"
              role="img"
              :aria-label="$t(grades[decisions[p.ply - 1].grade][0])"
              >{{ grades[decisions[p.ply - 1].grade][1] }}</i
            >
            <small v-if="p.clock != null">{{ Math.round(p.clock) }} s</small
            ><Bookmark v-if="g.notes.some((n) => n.ply === p.ply && n.bookmark)" />
          </button>
        </div>
        <div v-if="tab === 'Lägen'" class="stack scroll">
          <p v-if="!critical.length">
            {{ $t('Inga stora svängningar hittades för') }} {{ color(me).toLowerCase() }}.
          </p>
          <button v-for="c in critical" :key="c.i" @click="go(c.i + 1)">
            {{ $t('Drag') }} {{ g.plies[c.i].number }} · {{ $t(c.mate) || c.cp + ' cp' }}
            <span>{{
              analysis.cards.some((a) => a.ply === c.i) ? $t('Kontrollerat') : $t('Preliminärt')
            }}</span>
          </button>
        </div>
        <div v-if="tab === 'Noteringar'" class="stack">
          <label
            >{{ $t('Anteckning')
            }}<textarea
              rows="3"
              v-model="note.note"
              @input="save"
              maxlength="4000"
              :disabled="g.rev !== g.revision"
            ></textarea>
          </label>
          <label
            >{{ $t('Taggar')
            }}<input
              v-model="note.tags"
              :placeholder="$t('Tidsnöd, Missad gaffel')"
              @input="save"
              maxlength="200"
              :disabled="g.rev !== g.revision"
          /></label>
          <div class="row">
            <button
              v-for="n in g.notes.filter((n) => n.bookmark || n.note || n.tags)"
              :key="n.ply"
              @click="go(n.ply)"
            >
              #{{ n.ply }} {{ n.tags }}
            </button>
          </div>
        </div>
        <details v-if="current" class="eval">
          <summary>{{ $t('Motordata ·') }} {{ score(current) }} {{ $t('i partiet') }}</summary>
          <p>
            {{
              $t(
                'Värdena anges i bönder. Plus gynnar vit. Första analysen jämför före och efter draget. En djupkontroll jämför båda valen från samma läge med 500 000 noder per sökning.',
              )
            }}
          </p>
          <div class="row spread">
            <strong>{{ score(current) }}</strong><small v-if="current.depth"
              >{{ $t('Djup') }} {{ current.depth }} ·
              {{ current.nodes.toLocaleString($t('sv-SE')) }} {{ $t('noder') }}</small
            >
          </div>
          <Line
            :line="current"
            :title="$t('Fortsättning från aktuell ställning')"
            :active="variation ? variantDepth : 0"
            @select="line"
          />
        </details>
      </section>
    </div>
    <section class="panel stack" v-if="pass.length">
      <div class="row spread">
        <h3>{{ $t('Utvärdering för vit') }}</h3>
        <small>{{ $t('Över mitten gynnar vit · Orange punkt visar matt') }}</small>
      </div>
      <EvalGraph :scores="pass" :index="index" :count="g.plies.length" @select="go" />
    </section>
    <div class="row spread section-title">
      <a :href="'/api/' + path + '/pgn?rev=' + g.rev">{{ $t('Ladda ned PGN') }}</a>
      <select
        :aria-label="$t('Analysversion')"
        :value="analysis.run?.id"
        @change="selectRun(Number($event.target.value))"
        v-if="analysis.runs?.length"
      >
        <option v-for="r in analysis.runs" :key="r.id" :value="r.id">
          #{{ r.id }} · v{{ r.rev }} · {{ r.config.engine }} · {{ r.config.budget }} ·
          {{ color(r.config.side) }} {{ r.state === 'done' ? '' : $t('(delvis)') }}
        </option>
      </select>
      <button v-if="analysis.run?.state === 'done' && g.rev === g.revision" @click="reviewed">
        <Check />{{ g.reviewed ? $t('Markera som ogranskat') : $t('Markera som granskat') }}
      </button>
    </div>
  </template>
</template>
