<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { Chess } from 'chess.js'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  FlipVertical2,
  Lightbulb,
  Flag,
  Sparkles,
  Eye,
  EyeOff,
  UserRound,
  Download,
  RotateCcw,
  Trophy,
} from '@lucide/vue'
import sprite from 'cm-chessboard/assets/pieces/standard.svg?url'
import { grades, positive } from '../../shared/decisions.js'
import { api, color, settings, percent } from './api.js'
import { frames, coachTip } from './guide.js'
import { t, tr } from './i18n.js'
import { coachFor, courseName, phaseName, outcome, won } from './coaches.js'
import CoachPortrait from './CoachPortrait.vue'
import Board from './Board.vue'
import BoardStyle from './BoardStyle.vue'
import CoachRetry from './CoachRetry.vue'
import CoachLine from './CoachLine.vue'
import CoachReport from './CoachReport.vue'
import { study } from './coachStudy.js'

const props = defineProps(['id'])
const path = 'coach/' + props.id
const game = ref(),
  index = ref(0),
  facing = ref('w'),
  alternative = ref(false)
const history = ref(),
  boardArea = ref(),
  confirm = ref(false),
  busy = ref(false),
  pending = ref()
const showOdds = ref(true)
const reportSide = ref()
const pacing = ref('check')
try {
  const saved = localStorage.getItem('efterdrag-pauses')
  if (['check', 'inspect', 'move'].includes(saved)) pacing.value = saved
} catch {}
function changePacing(event) {
  pacing.value = event.target.value
  try {
    localStorage.setItem('efterdrag-pauses', pacing.value)
  } catch {}
}
try {
  showOdds.value = localStorage.getItem('efterdrag-odds') !== 'hidden'
} catch {}
function toggleOdds() {
  showOdds.value = !showOdds.value
  try {
    localStorage.setItem('efterdrag-odds', showOdds.value ? 'shown' : 'hidden')
  } catch {}
}
const human = computed(() => game.value.side)
const bot = computed(() => coachFor(game.value.elo))
const order = computed(() => (facing.value === 'w' ? ['b', 'w'] : ['w', 'b']))
const turns = computed(() => game.value.turns)
const previous = (i) => turns.value[i - 1]?.fen ?? game.value.start
const retry = ref(false)
const missed = computed(() =>
  turns.value.flatMap((p, i) =>
    p.mover === human.value &&
    ['blunder', 'mistake', 'inaccuracy'].includes(p.grade) &&
    p.best !== p.code
      ? [{ ...p, before: previous(i) }]
      : [],
  ),
)
function setRetry(value) {
  retry.value = value
  seek(game.value.ply)
  window.scrollTo(0, 0)
}
const reviewing = computed(() => index.value !== game.value.ply || alternative.value)
const exploring = ref(false),
  branch = ref('reply'),
  depth = ref(0)
const draft = computed(() => game.value?.draft)
const studyView = computed(() => {
  const item = draft.value || (exploring.value && step.value)
  if (!item || pending.value) return
  return study(previous(index.value - (draft.value ? 0 : 1)), item, branch.value, depth.value)
})
function selectBranch(value) {
  branch.value = value
  depth.value = 0
}
function openStudy(n) {
  seek(n, true)
  exploring.value = true
}
const playable = computed(
  () =>
    !busy.value &&
    !draft.value &&
    !reviewing.value &&
    !game.value.result &&
    settings.engine.ready &&
    !settings.preferences.paused,
)
const boardPhase = computed(() => turns.value[point.value]?.phase || game.value.phase)
const step = computed(() => turns.value[index.value - 1])
const focus = computed(() => {
  const i = index.value - (game.value.result || step.value?.mover === human.value ? 1 : 2)
  if (i < 0) return
  const p = turns.value[i]
  return {
    ...p,
    i,
    played: frames(previous(i), [p.code])[1],
    suggestion: frames(previous(i), [p.best])[1],
  }
})
const point = computed(() => (alternative.value ? focus.value.i : index.value))
const fen = computed(() => pending.value?.fen || studyView.value?.fen || previous(point.value))
const odds = computed(
  () => draft.value?.wdl ?? turns.value[point.value - 1]?.wdl ?? game.value.initial,
)
const chance = (s) => odds.value[s === 'w' ? 0 : s === 'b' ? 2 : 1] / 1000
const hint = computed(() =>
  game.value.hint && !reviewing.value && !pending.value
    ? frames(previous(index.value), [game.value.hint])[1]
    : null,
)
const cue = computed(() => (alternative.value ? focus.value.suggestion : hint.value))
const tip = computed(() => coachTip(cue.value))
const playedTip = computed(() => coachTip(focus.value?.played))
const endText = computed(
  () =>
    ({
      mate: t('Schackmatt'),
      stalemate: tr('Patt', 'Stalemate'),
      resign: tr('Du gav upp', 'You resigned'),
      material: tr('Otillräckligt material', 'Insufficient material'),
      repetition: tr('Upprepning', 'Repetition'),
      fifty: tr('50-dragsregeln', 'Fifty-move rule'),
      limit: tr('Draggräns', 'Move limit'),
    })[game.value.reason],
)
const inCheck = computed(() => new Chess(fen.value).isCheck())
const lastText = computed(() => {
  if (!step.value) return ''
  return frames(previous(index.value - 1), [step.value.code])[1]?.text
})
const captures = computed(() => {
  const taken = { w: [], b: [] }
  const board = new Chess(game.value.start)
  for (const p of turns.value.slice(0, point.value)) {
    const m = board.move(p.san, { strict: true })
    if (m.captured) taken[m.color].push(board.turn() + m.captured)
  }
  return taken
})
const phasePoints = computed(() => {
  const totals = {}
  for (const m of turns.value)
    if (m.mover === human.value) totals[m.phase] = (totals[m.phase] || 0) + m.xp
  return totals
})
function seek(n, scroll = false) {
  if (busy.value) return
  exploring.value = false
  selectBranch('reply')
  index.value = Math.max(0, Math.min(game.value.ply, n))
  alternative.value = false
  confirm.value = false
  nextTick(() => {
    const el = history.value?.querySelector('[aria-current=true]')
    if (el) history.value.scrollTop = el.offsetTop - history.value.clientHeight / 2
    if (scroll && window.innerWidth <= 950) boardArea.value?.scrollIntoView({ block: 'start' })
  })
}
function compare() {
  if (alternative.value) return seek(game.value.ply)
  alternative.value = true
  if (window.innerWidth <= 950) boardArea.value?.scrollIntoView({ block: 'start' })
}
function keys(e) {
  if (!game.value || busy.value || retry.value || e.target.matches('input,textarea,select')) return
  if (studyView.value) {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      depth.value = Math.max(
        0,
        Math.min(studyView.value.length, depth.value + (e.key === 'ArrowRight' ? 1 : -1)),
      )
    }
    if (e.key === 'Escape' && exploring.value) seek(game.value.ply)
    return
  }
  const destinations = {
    ArrowLeft: index.value - 1,
    ArrowRight: index.value + 1,
    Home: 0,
    End: game.value.ply,
    Escape: game.value.ply,
  }
  if (Object.hasOwn(destinations, e.key)) {
    e.preventDefault()
    seek(destinations[e.key])
  }
}
let disposed = false
const failed = ref(false)
async function load() {
  failed.value = false
  let data
  try {
    data = await api(path)
  } catch {
    failed.value = true
    return
  }
  if (disposed) return
  game.value = data
  reportSide.value = data.side
  facing.value = data.side
  seek(data.ply, !!data.draft)
}
onMounted(() => {
  window.addEventListener('keydown', keys)
  load()
})
onUnmounted(() => {
  disposed = true
  window.removeEventListener('keydown', keys)
})
async function send(action, move) {
  if (busy.value || reviewing.value || game.value.result) return
  if (move && action !== 'retry') pending.value = frames(previous(game.value.ply), [move])[1]
  busy.value = true
  confirm.value = false
  try {
    const [data] = await Promise.all([
      api(path, { action, ply: game.value.ply, move }),
      move && action !== 'retry'
        ? new Promise((r) =>
            setTimeout(
              r,
              window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 140 : 680,
            ),
          )
        : null,
    ])
    if (disposed) return
    game.value = data
    index.value = data.ply
  } catch {
    // A competing tab may already have advanced the game. Keep the saved turn authoritative.
    const data = await api(path)
    game.value = data
    index.value = data.ply
  } finally {
    pending.value = null
    busy.value = false
    seek(index.value, !!draft.value || action === 'retry' || action === 'keep')
  }
}
async function rematch() {
  busy.value = true
  try {
    const { setup, side, elo } = game.value
    const g = await api('coach', { setup, side, elo })
    if (!disposed) location.hash = '/coach/game/' + g.id
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <CoachRetry v-if="retry" :items="missed" :side="human" @exit="setRetry(false)" />
  <div v-else-if="game" class="coach-play stack">
    <div class="row spread tools">
      <a class="row" href="#/coach"><ArrowLeft />{{ tr('Träningsrum', 'Training room') }}</a>
      <div class="row">
        <BoardStyle />
        <button class="odds-toggle" @click="toggleOdds" :aria-pressed="showOdds">
          <component :is="showOdds ? Eye : EyeOff" />{{ tr('Vinstchans', 'Win chance') }}
        </button>
        <button
          class="icon"
          :title="tr('Vänd brädet', 'Flip board')"
          :aria-label="tr('Vänd brädet', 'Flip board')"
          @click="facing = facing === 'w' ? 'b' : 'w'"
        >
          <FlipVertical2 />
        </button>
      </div>
    </div>
    <div class="arena" :class="{ studying: studyView }">
      <section ref="boardArea" class="match-board">
        <template v-for="(s, i) in order" :key="s">
          <div
            class="seat"
            :class="{ active: !game.result && !reviewing && (pending ? s !== human : s === human) }"
          >
            <template v-if="s === human">
              <span class="person"><UserRound /></span>
              <strong>{{ tr('Du', 'You') }}</strong>
            </template>
            <template v-else>
              <CoachPortrait :elo="bot.elo" />
              <strong
                >{{ bot.name }} <small>≈ {{ bot.elo }}</small></strong
              >
            </template>
            <span class="taken" aria-hidden="true">
              <svg v-for="(piece, k) in captures[s]" :key="k" viewBox="0 0 40 40">
                <use :href="sprite + '#' + piece" />
              </svg>
            </span>
            <span
              class="compact-grade"
              v-if="
                s === human &&
                focus &&
                focus.mover === human &&
                !pending &&
                !alternative &&
                !studyView
              "
              :class="'g-' + focus.grade"
              >{{ t(grades[focus.grade][0]) }}</span
            >
            <span class="points" v-if="s === human"><Sparkles />+{{ game.xp }} XP</span>
            <small v-else><i :class="['side', s]" />{{ color(s) }}</small>
          </div>
          <div v-if="i === 0" class="board-row">
            <div
              v-if="showOdds"
              class="odds-rail"
              :class="{
                waiting: pending,
                previewing: studyView && (studyView.better || studyView.index),
              }"
              aria-hidden="true"
            >
              <div
                v-for="c in [order[0], 'd', order[1]]"
                :key="c"
                :class="'chance-' + c"
                :style="{ height: 100 * chance(c) + '%' }"
              />
            </div>
            <Board
              :fen="fen"
              :side="facing"
              :last="
                studyView ? studyView.last : pending?.code || (!alternative ? step?.code : null)
              "
              :interactive="playable && !confirm"
              @move="(code) => send(pacing, code)"
              :arrow="studyView?.arrow || (alternative ? focus.best : undefined)"
              :tone="studyView && !studyView.better ? 'danger' : 'best'"
              :grade="(!pending && !alternative && !studyView && step?.grade) || undefined"
              :targets="studyView?.targets || (hint ? [hint.from, hint.to] : undefined)"
            />
          </div>
        </template>
        <template v-if="!studyView">
          <div v-if="showOdds" class="probabilities">
            <span v-for="s in ['w', 'd', 'b']" :key="s">
              <i :class="'chance-' + s" />{{ s === 'd' ? t('Remi') : color(s) }}
              <b>{{ pending ? '…' : percent(chance(s)) }}</b>
            </span>
          </div>
          <div class="transport">
            <button
              :disabled="busy || index === 0"
              @click="seek(index - 1)"
              :aria-label="tr('Föregående drag', 'Previous move')"
            >
              <ChevronLeft />
            </button>
            <span>{{ index }} / {{ game.ply }}</span>
            <button
              :disabled="busy || index === game.ply"
              @click="seek(index + 1)"
              :aria-label="tr('Nästa drag', 'Next move')"
            >
              <ChevronRight />
            </button>
            <button v-if="reviewing" class="primary" @click="seek(game.ply)">
              <ChevronsRight />{{ tr('Till partiet', 'Return to game') }}
            </button>
            <button
              v-else-if="!game.result"
              :disabled="!playable || !!hint || confirm"
              @click="send('hint')"
            >
              <Lightbulb />{{ tr('Ledtråd', 'Hint') }}
            </button>
            <button v-else :disabled="busy" @click="seek(0)">
              <RotateCcw />{{ tr('Spela upp', 'Replay') }}
            </button>
          </div>
          <div class="coach-cue" v-if="cue" role="status">
            <Lightbulb />
            <div>
              {{ cue.text }} · {{ cue.from }} → {{ cue.to }}<small v-if="tip">{{ tip }}</small>
            </div>
          </div>
          <div v-else-if="pending" class="thinking" role="status">
            <i /><i /><i />{{ bot.name }} · {{ tr('Granskar draget', 'Checking your move') }}
          </div>
          <small v-else-if="game.retried && !reviewing">{{
            tr('Nytt försök · 0 XP för det här draget', 'Second chance · 0 XP for this turn')
          }}</small>
          <small v-else-if="!game.result && !reviewing">{{
            tr(
              'En ledtråd visar motorns val och ger 0 XP för draget.',
              'A hint shows the engine move and gives 0 XP for that turn.',
            )
          }}</small>
        </template>
      </section>
      <div class="stack match-info">
        <CoachLine
          v-if="studyView"
          :view="studyView"
          :draft="!!draft"
          :bot="bot"
          :busy="busy"
          :disabled="!settings.engine.ready || settings.preferences.paused"
          @branch="selectBranch"
          @step="depth = $event"
          @keep="send('keep', draft.code)"
          @retry="send('retry', draft.code)"
          @close="seek(index)"
        />
        <template v-else>
          <section class="live-panel" aria-live="polite">
            <div class="eyebrow">
              <Trophy v-if="won(game)" />{{ courseName(game.setup) }} · {{ phaseName(boardPhase) }}
            </div>
            <h2 v-if="alternative">{{ tr('Motorns val', 'Engine choice') }}</h2>
            <h2 v-else-if="reviewing">
              {{ tr('Genomgång', 'Review') }} · {{ index }} / {{ game.ply }}
            </h2>
            <h2 v-else-if="game.result">{{ outcome(game) }} · {{ game.result }}</h2>
            <h2 v-else-if="pending">{{ bot.name }} {{ tr('tänker…', 'is thinking…') }}</h2>
            <h2 v-else>
              {{ inCheck ? tr('Schack! ', 'Check! ') : '' }}{{ tr('Ditt drag', 'Your turn') }}
            </h2>
            <p v-if="alternative">
              {{ focus.suggestion.text }}<template v-if="tip">. {{ tip }}</template>
            </p>
            <p v-else-if="game.result && !reviewing">{{ endText }}</p>
            <p v-else>
              {{
                pending?.text ||
                lastText ||
                tr(
                  'Dra en pjäs eller tryck på pjäsen och sedan på en markerad ruta.',
                  'Drag a piece or tap it and choose a highlighted square.',
                )
              }}
            </p>
            <div v-if="game.result" class="row awards">
              <span v-for="(v, k) in phasePoints" :key="k">{{ phaseName(k) }} +{{ v }} XP</span>
            </div>
          </section>
          <label v-if="!game.result" class="pacing"
            >{{ tr('Pausa före svar', 'Pause before reply') }}
            <select :value="pacing" @change="changePacing" :disabled="busy">
              <option value="check">{{ tr('Vid missar', 'On mistakes') }}</option>
              <option value="inspect">{{ tr('Varje drag', 'Every move') }}</option>
              <option value="move">{{ tr('Aldrig', 'Never') }}</option>
            </select>
          </label>
          <button v-if="game.result && missed.length" class="gold" @click="setRetry(true)">
            <RotateCcw />{{ tr('Öva på missarna', 'Retry missed moves') }} · {{ missed.length }}
          </button>
          <section v-if="game.result" class="row rematch">
            <button
              class="primary"
              :disabled="busy || !settings.engine.ready || settings.preferences.paused"
              @click="rematch"
            >
              <RotateCcw />{{ tr('Revansch', 'Rematch') }}
            </button>
            <a class="button" :href="'/api/' + path + '/pgn'" download><Download /> PGN</a>
          </section>
          <CoachReport
            v-if="game.report"
            :game="game"
            :index="index"
            :odds="showOdds"
            v-model:side="reportSide"
            @show="openStudy"
            @seek="seek($event)"
          />
          <section v-if="focus && !pending" class="panel stack feedback">
            <div class="row spread">
              <div class="row">
                <span :class="['grade-mark', 'g-' + focus.grade]">{{
                  grades[focus.grade][1]
                }}</span>
                <strong>{{ t(grades[focus.grade][0]) }}</strong>
              </div>
              <small
                >{{ phaseName(focus.phase) }} ·
                {{ focus.mover === human ? '+' + focus.xp + ' XP' : bot.name }}</small
              >
            </div>
            <p>{{ focus.played.text }}. {{ t(focus.reason) }}</p>
            <p v-if="playedTip && !alternative && positive.includes(focus.grade)">
              {{ playedTip }}
            </p>
            <button v-if="game.result" class="engine-option" @click="openStudy(index)">
              <Lightbulb />{{ tr('Utforska draget', 'Explore this move') }}<ArrowRight />
            </button>
            <button
              v-else-if="focus.best !== focus.code"
              class="engine-option"
              :disabled="busy"
              @click="compare"
            >
              <Lightbulb />{{
                alternative
                  ? tr('Tillbaka till partiet', 'Back to game')
                  : tr('Visa motorns drag', 'Show engine move')
              }}<ArrowRight />
            </button>
          </section>
        </template>
        <section
          v-if="!game.result && (!settings.engine.ready || settings.preferences.paused)"
          class="warn"
        >
          {{
            settings.preferences.paused
              ? t('Kön är pausad. Återuppta kön för att träna.')
              : t('Motor frånkopplad')
          }}
          <a href="#/queue">{{ t('Kö') }} →</a>
        </section>
        <template v-if="!studyView">
          <section class="panel stack record">
            <h3>{{ tr('Partidrag', 'Moves') }}</h3>
            <a v-if="game.opening" :href="'#/openings/' + game.opening.id"
              >{{ game.opening.eco }} · {{ game.opening.name }} →</a
            >
            <div class="past-moves" ref="history" v-if="turns.length">
              <button
                v-for="(p, i) in turns"
                :key="i"
                :aria-current="index === i + 1"
                :disabled="busy"
                @click="seek(i + 1, true)"
              >
                <span>{{ p.number }}{{ p.mover === 'w' ? '.' : '…' }}</span
                >{{ p.san }}
                <span
                  v-if="p.grade"
                  :class="['grade-mark', 'g-' + p.grade]"
                  :title="t(grades[p.grade][0])"
                  >{{ grades[p.grade][1] }}</span
                >
              </button>
            </div>
            <p v-else>
              {{
                tr(
                  'Här visas dina drag, betyg och tränarens svar.',
                  'Your moves, grades and coach replies will appear here.',
                )
              }}
            </p>
          </section>
          <details class="rules">
            <summary>{{ tr('Om vinstchans och XP', 'About win chances and XP') }}</summary>
            <p>
              {{
                tr(
                  'Stockfish bedömer vit vinst, remi och svart vinst vid starkt spel. Det är en bedömning av ställningen, oberoende av tränarens nivå.',
                  'Stockfish estimates a White win, draw and Black win under strong play. The estimates describe the position, independently of the coach level.',
                )
              }}
            </p>
            <p>
              {{
                tr(
                  'Bra drag eller bättre ger 3 XP, andra drag ger 1 XP. Ledtrådar ger 0 XP. Högst 60 tränarpoäng per dag.',
                  'Good moves or better earn 3 XP, other moves 1 XP. Hints give 0 XP. Coach games award up to 60 XP a day.',
                )
              }}
            </p>
          </details>
        </template>
        <div v-if="!game.result && !reviewing" class="row spread">
          <a href="#/coach">{{ tr('Spara och lämna', 'Save and exit') }}</a>
          <button v-if="!confirm" class="link resign" :disabled="busy" @click="confirm = true">
            <Flag />{{ tr('Ge upp', 'Resign') }}
          </button>
          <template v-else>
            <button :disabled="busy" @click="confirm = false">{{ t('Avbryt') }}</button>
            <button class="resign" :disabled="busy" @click="send('resign')">
              {{ tr('Bekräfta förlust', 'Confirm resignation') }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="panel stack" role="status">
    <a class="row" href="#/coach"><ArrowLeft />{{ tr('Träningsrum', 'Training room') }}</a>
    <button v-if="failed" @click="load"><RotateCcw />{{ tr('Försök igen', 'Try again') }}</button>
    <p v-else>{{ tr('Hämtar träningspartiet…', 'Loading training game…') }}</p>
  </div>
</template>
<style scoped>
.pacing,
.thinking {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.88rem;
  color: var(--teal);
  font-weight: 750;
}
.pacing {
  justify-content: space-between;
}
.pacing select {
  min-width: 0;
}
.thinking i {
  background: currentColor;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
@media (prefers-reduced-motion: no-preference) {
  .thinking i {
    animation: pulse 850ms ease-in-out infinite alternate;
  }
  .thinking i:nth-child(2) {
    animation-delay: 140ms;
  }
  .thinking i:nth-child(3) {
    animation-delay: 280ms;
  }
}
@keyframes pulse {
  from {
    opacity: 0.35;
  }
  to {
    transform: translateY(-4px);
  }
}
@media (min-width: 951px) {
  .match-board {
    position: sticky;
    top: 10px;
  }
}
@media (max-width: 950px) {
  .arena.studying {
    gap: 8px;
  }
  .studying .seat {
    display: none;
  }
  .studying .match-board {
    max-width: min(100%, max(305px, calc(100dvh - 467px)));
  }
}
.coach-play {
  gap: 12px;
}
.arena {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(335px, 1fr);
  align-items: start;
  gap: clamp(20px, 3vw, 40px);
}
.match-board {
  width: 100%;
  max-width: 680px;
  justify-self: center;
  scroll-margin-top: 8px;
}
.board-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
}
.board-row .board {
  min-width: 0;
  align-self: start;
  box-shadow: 0 6px 20px #153d3f0f;
}
.odds-rail {
  width: 17px;
  border-radius: 8px;
  overflow: hidden;
  flex-shrink: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}
.odds-rail:after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #13363844;
  background: linear-gradient(transparent 49.8%, #e99e33 49.8% 50.2%, transparent 50.2%);
}
.odds-rail div {
  transition: height 0.25s ease-out;
}
.chance-w {
  background: #fff;
}
.chance-d {
  background: #9fb7b6;
}
.chance-b {
  background: #183439;
}
.waiting {
  opacity: 0.55;
}
.previewing {
  visibility: hidden;
}
@media (max-width: 410px) {
  .tools .odds-toggle svg {
    display: none;
  }
  .tools :deep(.icon) {
    width: 34px;
  }
  .tools .row {
    gap: 1px;
  }
  .tools > a {
    gap: 4px;
    font-size: 0.86rem;
  }
}
.probabilities {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.86rem;
  background: #fffefa;
  border: 1px solid var(--rule);
  padding: 11px 15px;
  gap: 6px;
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}
.probabilities span {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.probabilities i {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px #173a3e55;
}
.seat,
.points,
.person,
.taken,
.coach-cue,
.transport {
  display: flex;
  align-items: center;
  gap: 10px;
}
.seat {
  font-size: 1.04rem;
  min-height: 58px;
  --size: 40px;
}
.seat > small {
  display: flex;
  align-items: center;
}
.seat strong {
  white-space: nowrap;
}
.seat.active .portrait,
.seat.active .person {
  outline: 2px solid #198473;
  border-radius: 50%;
  outline-offset: 1px;
}
.compact-grade {
  font-weight: 800;
  font-size: 0.84rem;
  padding: 5px 9px;
  border-radius: 9px;
  color: var(--tone);
  background: var(--tint);
}
.person {
  width: 36px;
  height: 36px;
  border-radius: 100%;
  background: #dfebe2;
  justify-content: center;
  flex-shrink: 0;
  color: var(--teal);
}
.taken {
  margin-right: auto;
  gap: 0;
  flex-wrap: wrap;
  min-width: 0;
}
.taken svg {
  width: 22px;
  height: 22px;
  margin-left: -7px;
  stroke-width: initial;
}
.points {
  padding: 5px 9px;
  border-radius: 9px;
  color: #245449;
  background: #d9ecdd;
  gap: 4px;
  font-size: 0.86rem;
  font-weight: 800;
  white-space: nowrap;
}
.points svg {
  width: 16px;
}
.transport {
  margin: 12px 0;
  gap: 8px;
}
.transport span {
  font-size: 0.92rem;
  font-weight: 700;
  min-width: 58px;
  text-align: center;
}
.transport button:last-child {
  margin-left: auto;
}
.coach-cue {
  color: #184936;
  background: #dceee4;
  padding: 12px;
  border-radius: 12px;
  font-weight: 750;
}
.coach-cue small {
  display: block;
  color: inherit;
  margin-top: 3px;
  font-weight: 550;
}
.live-panel {
  background: radial-gradient(ellipse at 93% 4%, #266455, transparent 71%), #143b3c;
  color: white;
  border-radius: 18px;
  padding: 22px 24px;
  overflow-wrap: anywhere;
}
.live-panel .eyebrow {
  letter-spacing: 0.11em;
  color: #ffdb97;
}
.live-panel h2 {
  font-size: clamp(1.4rem, 2vw, 2rem);
}
.live-panel p {
  color: #e2eeea;
  margin-top: 8px;
}
.awards span {
  margin-top: 12px;
  background: #ffffff1a;
  color: #ffde9e;
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 0.87rem;
  font-weight: 750;
}
.rematch > * {
  flex: 1;
}
.match-info {
  gap: 14px;
}
.match-info .panel {
  padding: 19px;
  gap: 12px;
  margin: 0;
  overflow-wrap: anywhere;
}
.engine-option {
  background: #e5f1e9;
  color: #125948;
  border-color: transparent;
}
.engine-option svg:last-child {
  margin-left: auto;
}
.past-moves {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  max-height: 210px;
  overflow: auto;
}
.past-moves button {
  justify-content: start;
  padding: 5px 10px;
  border-color: transparent;
  background: #f6f5f0;
}
.past-moves button span:first-child {
  font-weight: 550;
}
.past-moves .grade-mark {
  margin-left: auto;
  width: 24px;
  height: 24px;
  font-size: 0.85rem;
}
.past-moves [aria-current='true'] {
  border-color: #196453;
  background: #d7eadd;
}
.rules {
  color: var(--muted);
  font-size: 0.88rem;
}
.rules p {
  margin-block: 8px;
}
.resign {
  color: #963d27;
}
@media (min-width: 951px) {
  .match-board {
    max-width: min(100%, max(390px, calc(100dvh - 337px)));
  }
}
@media (max-width: 950px) {
  .arena {
    grid-template-columns: minmax(0, 1fr);
    gap: 15px;
  }
  .tools,
  .match-info,
  .match-board {
    width: 100%;
    max-width: 590px;
    margin: auto;
  }
  .seat {
    min-height: 48px;
    --size: 34px;
  }
  .board-row {
    gap: 6px;
  }
  .odds-rail {
    width: 12px;
  }
}
@media (max-width: 600px) {
  .coach-play {
    gap: 4px;
  }
  .probabilities {
    padding: 10px 8px;
    font-size: 0.8rem;
  }
  .probabilities span {
    gap: 4px;
  }
  .probabilities i {
    width: 9px;
    height: 9px;
  }
  .person {
    width: 30px;
    height: 30px;
  }
  .tools,
  .tools .row {
    gap: 5px;
  }
  .tools .odds-toggle {
    padding: 6px 9px;
  }
  .transport button {
    padding-inline: 10px;
  }
  .live-panel {
    padding: 17px;
  }
  .match-info .panel {
    padding: 15px;
  }
  .taken svg {
    width: 17px;
    height: 17px;
  }
  .seat {
    gap: 7px;
  }
  .compact-grade,
  .points {
    font-size: 0.77rem;
    padding-inline: 6px;
  }
  .taken {
    max-height: 34px;
    overflow: hidden;
  }
}
@media (max-width: 365px) {
  .tools,
  .tools button {
    font-size: 0.85rem;
  }
  .tools .icon {
    width: 36px;
  }
  .tools .odds-toggle svg {
    display: none;
  }
  .probabilities i {
    display: none;
  }
  .transport {
    gap: 5px;
  }
  .transport button:last-child {
    padding-inline: 8px;
  }
  .transport span {
    min-width: 46px;
  }
  .seat strong small {
    display: none;
  }
}
</style>
