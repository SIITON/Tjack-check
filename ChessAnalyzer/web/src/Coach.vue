<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  Play,
  Swords,
  Sparkles,
  Crown,
} from '@lucide/vue'
import { course, courses } from '../../shared/coach.js'
import { api, instant, color, settings } from './api.js'
import { tr, t } from './i18n.js'
import { coaches, coachFor, courseName, phaseName, outcome } from './coaches.js'
import CoachPortrait from './CoachPortrait.vue'
import CoachGame from './CoachGame.vue'
import Board from './Board.vue'
import Endgames from './Endgames.vue'

const props = defineProps(['route'])
const gameId = props.route[1] === 'game' ? Number(props.route[2]) : null
const endings = props.route[1] === 'endgames'
const linked =
  props.route[1] === 'line' && (course(props.route[2])?.line || course(props.route[2])?.solution)
    ? props.route[2]
    : null
const selected = ref(linked || 'standard')
const side = ref(props.route[3] === 'b' ? 'b' : 'w')
const elo = ref(1000)
const history = ref(),
  page = ref(1),
  progress = ref(),
  busy = ref(false)
const coach = computed(() => coachFor(elo.value))
let disposed = false
onUnmounted(() => {
  disposed = true
})
const preview = computed(() => {
  const c = course(selected.value)
  const board = new Chess(c.fen)
  for (const san of c.line?.split(' ') || []) board.move(san, { strict: true })
  return board
})
const available = computed(
  () => settings.engine.ready && !settings.preferences.paused && !preview.value.isGameOver(),
)
onMounted(async () => {
  if (gameId || endings) return
  await Promise.all([load(1), api('practice/progress').then((p) => (progress.value = p))])
})
async function load(n) {
  const response = await api('coach?page=' + n)
  page.value = n
  history.value = response
}
async function start() {
  if (!available.value || busy.value) return
  busy.value = true
  try {
    const g = await api('coach', { setup: selected.value, side: side.value, elo: elo.value })
    if (!disposed) location.hash = '/coach/game/' + g.id
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <CoachGame v-if="gameId" :id="gameId" />
  <Endgames v-else-if="endings" :id="route[2]" />
  <div v-else class="stack lobby">
    <div class="setup">
      <section class="stack">
        <div class="matchup">
          <div class="intro">
            <div class="eyebrow"><Swords />{{ tr('Din motståndare', 'Your opponent') }}</div>
            <h2>
              {{ coach.name }} <span>≈ {{ elo }} Elo</span>
            </h2>
            <p>
              {{
                tr(
                  'Få tips på brädet och se hur varje drag påverkar partiet.',
                  'Get hints on the board and see how each move changes the game.',
                )
              }}
            </p>
          </div>
          <CoachPortrait :elo="elo" />
        </div>
        <div class="row spread">
          <h2>{{ tr('Välj tränare', 'Choose a coach') }}</h2>
          <a
            class="row"
            v-if="history?.total"
            href="#coach-history"
            @click.prevent="$refs.games.scrollIntoView()"
            ><History />{{ tr('Historik', 'History') }} · {{ history.total }}</a
          >
        </div>
        <div class="opponents">
          <button
            v-for="c in coaches"
            :key="c.elo"
            :disabled="busy"
            :aria-pressed="elo === c.elo"
            @click="elo = c.elo"
            :aria-label="c.name + ' ' + c.elo + ' Elo'"
          >
            <CoachPortrait :elo="c.elo" />
            <span
              ><strong>{{ c.name }}</strong
              ><small>≈ {{ c.elo }} Elo</small></span
            >
            <Check v-if="elo === c.elo" />
          </button>
        </div>
        <small>{{
          tr(
            'Ungefärliga nivåer. 600 och 1000 blandar in slumpdrag under Stockfishs lägsta nivå.',
            'Levels are approximate. At 600 and 1000 the coach mixes in random legal moves below Stockfish’s lowest setting.',
          )
        }}</small>
        <div class="choices-row">
          <label
            >{{ tr('Startläge', 'Starting position') }}
            <select v-model="selected" :disabled="busy">
              <option v-if="linked" :value="linked">{{ courseName(linked) }}</option>
              <option v-for="c in courses" :key="c.id" :value="c.id">{{ tr(...c.title) }}</option>
            </select>
          </label>
          <div>
            <span>{{ tr('Din färg', 'Your colour') }}</span>
            <div class="colour-options">
              <button
                v-for="s in ['w', 'b']"
                :key="s"
                :disabled="busy"
                :aria-pressed="s === side"
                @click="side = s"
              >
                <i :class="['side', s]" />{{ color(s) }}
              </button>
            </div>
          </div>
        </div>
        <details v-if="selected !== 'standard'" class="phone-preview">
          <summary>
            {{ tr('Visa startläget', 'Preview position') }} · {{ color(preview.turn()) }}
            {{ t('vid draget') }}
          </summary>
          <h3>{{ courseName(selected) }}</h3>
          <Board
            :fen="preview.fen()"
            :side="side"
            :last="preview.history({ verbose: true }).at(-1)?.lan"
          />
        </details>
        <small v-if="!available" role="status">
          <a v-if="settings.preferences.paused" href="#/queue"
            >{{ t('Kön är pausad. Återuppta kön för att träna.') }} →</a
          >
          <template v-else-if="preview.isGameOver()">{{ t('Varianten är redan slut') }}</template>
          <template v-else>{{
            settings.engine.problem ? t('Motor frånkopplad') : t('Startar motorn')
          }}</template>
        </small>
        <div class="row launch">
          <button class="primary" :disabled="!available || busy" @click="start">
            <Play />{{
              busy
                ? tr('Förbereder…', 'Preparing…')
                : tr('Starta träningsparti', 'Start training game')
            }}
          </button>
        </div>
        <div class="lines">
          <a class="button" href="#/openings/guide"
            ><BookOpen />{{ tr('Välj öppning', 'Choose opening') }}</a
          >
          <a class="button" href="#/coach/endgames"
            ><Crown />{{ tr('Träna slutspel', 'Train endgames') }}</a
          >
        </div>
      </section>
      <section class="preview stack panel">
        <div class="row spread">
          <div class="eyebrow">{{ tr('Förhandsvisning', 'Preview') }}</div>
          <small>{{ color(preview.turn()) }} {{ t('vid draget') }}</small>
        </div>
        <h3>{{ courseName(selected) }}</h3>
        <Board
          :fen="preview.fen()"
          :side="side"
          :last="preview.history({ verbose: true }).at(-1)?.lan"
        />
        <div class="row spread">
          <strong class="row"
            ><Sparkles />{{ tr('Träningsnivå', 'Training level') }}
            {{ progress?.level ?? 1 }}</strong
          ><strong>{{ progress?.xp ?? 0 }} XP</strong>
        </div>
        <div class="xp-track"><i :style="{ width: ((progress?.xp ?? 0) % 50) * 2 + '%' }" /></div>
      </section>
    </div>
    <div v-if="progress" class="phase-progress">
      <a
        v-for="key in ['opening', 'middle', 'end', 'practice']"
        :key="key"
        :href="
          key === 'opening'
            ? '#/openings/mastery'
            : key === 'practice'
              ? '#/practice'
              : key === 'end'
                ? '#/coach/endgames'
                : undefined
        "
      >
        <small
          >{{ phaseName(key) }}<ArrowRight v-if="['opening', 'practice', 'end'].includes(key)"
        /></small>
        <strong>{{ progress.phases[key] }} <span>XP</span></strong>
      </a>
    </div>
    <section class="panel stack training-games" ref="games" id="coach-history">
      <div class="row spread">
        <h2>{{ tr('Träningspartier', 'Training history') }}</h2>
        <small
          >{{ history?.total ?? 0 }} {{ history?.total === 1 ? t('parti') : t('partier') }}</small
        >
      </div>
      <p>
        {{
          tr(
            'Dina partier mot tränaren sparas här, separat från spelararkivet och statistiken.',
            'Games against the coach are saved here, separate from your player archive and statistics.',
          )
        }}
      </p>
      <a v-for="g in history?.rows" :key="g.id" :href="'#/coach/game/' + g.id" class="past-game">
        <CoachPortrait :elo="g.elo" />
        <div>
          <strong>{{ coachFor(g.elo).name }} · {{ g.elo }}</strong
          ><small>{{ instant(g.updated) }}</small>
        </div>
        <div>
          <b>{{ courseName(g.setup) }}</b><small>{{ color(g.side) }} · {{ outcome(g) }}</small>
        </div>
        <span>+{{ g.xp }} XP</span>
        <b>{{ g.result ? tr('Visa', 'Review') : tr('Fortsätt', 'Resume') }}<ChevronRight /></b>
      </a>
      <div class="row" v-if="history?.total > 10">
        <button :disabled="page === 1" @click="load(page - 1)">
          <ChevronLeft />{{ tr('Föregående', 'Previous') }}
        </button>
        {{ page }} / {{ Math.ceil(history.total / 10) }}
        <button :disabled="page * 10 >= history.total" @click="load(page + 1)">
          {{ tr('Nästa', 'Next') }}<ChevronRight />
        </button>
      </div>
    </section>
  </div>
</template>
<style scoped>
.lines {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.lines a {
  white-space: normal;
  text-align: center;
  padding: 9px;
  font-size: 0.92rem;
}
.lines a:last-child {
  background: #ffefd1;
  color: #684513;
  border-color: #efcf90;
}
.lines svg {
  flex-shrink: 0;
}
.lobby {
  gap: 26px;
}
.setup {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(325px, 1fr);
  align-items: start;
  gap: clamp(22px, 3vw, 42px);
}
.matchup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 24px 28px;
  border-radius: 22px;
  position: relative;
  overflow: hidden;
  background: radial-gradient(circle at 90% 30%, #286760, #113a3d 72%);
  color: var(--paper);
}
.matchup:before {
  content: '';
  position: absolute;
  inset: -40% -20% -30% 52%;
  transform: rotate(-18deg);
  background: repeating-conic-gradient(#ffffff0b 0% 25%, transparent 25% 50%) 0 0/76px 76px;
  mask-image: linear-gradient(to right, transparent, black);
}
.matchup .eyebrow {
  color: #ffdc98;
  letter-spacing: 0.13em;
}
.matchup h2 {
  font-size: clamp(1.7rem, 2.7vw, 2.6rem);
}
.matchup h2 span {
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: 0;
  margin-left: 6px;
  color: #eddfbd;
}
.matchup p {
  font-size: 0.92rem;
  color: #deeeeb;
  margin-top: 8px;
  max-width: 38ch;
}
.matchup .portrait {
  --size: clamp(90px, 9vw, 140px);
  z-index: 1;
  transform: rotate(6deg);
  filter: drop-shadow(0 10px 12px #11232336);
}
.opponents {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.opponents button {
  padding: 14px 10px;
  justify-content: start;
  position: relative;
  border-radius: 15px;
  gap: 9px;
}
.opponents .portrait {
  --size: clamp(36px, 3.8vw, 52px);
}
.opponents strong,
.opponents small {
  display: block;
  text-align: left;
}
.opponents strong {
  font-size: 1.04rem;
}
.opponents small {
  margin-top: 5px;
  font-weight: 750;
}
.opponents button > [class*='lucide'] {
  position: absolute;
  top: 7px;
  right: 7px;
  color: var(--teal);
  width: 16px;
}
button[aria-pressed='true'] {
  background: #e2f1e9;
  color: #0b5b51;
  border-color: var(--teal);
  box-shadow: inset 0 0 0 1px var(--teal);
}
.choices-row {
  display: flex;
  align-items: end;
  gap: 14px;
  flex-wrap: wrap;
  font-size: 0.9rem;
  font-weight: 750;
}
.choices-row label {
  flex: 1;
  min-width: min(100%, 165px);
}
select {
  width: 100%;
  text-overflow: ellipsis;
}
.colour-options {
  display: flex;
  gap: 6px;
  margin-top: 5px;
}
.colour-options button {
  gap: 5px;
}
.side {
  margin: 0;
}
.launch {
  gap: 20px;
  margin-top: 2px;
}
.launch button {
  flex: 1;
  min-height: 54px;
  font-size: 1rem;
}
.preview {
  padding: clamp(16px, 2vw, 26px);
  gap: 14px;
  min-width: 0;
}
.preview h3 {
  overflow-wrap: anywhere;
}
.preview .eyebrow {
  margin: 0;
}
.phone-preview {
  display: none;
}
.xp-track {
  height: 8px;
  background: #dfe9e1;
  overflow: hidden;
  border-radius: 8px;
}
.xp-track i {
  height: 100%;
  display: block;
  background: var(--teal);
}
.phase-progress {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.phase-progress a {
  padding: 16px 21px;
  border-radius: 14px;
  border: 1px solid var(--rule);
  background: var(--paper);
  min-width: 0;
}
.phase-progress small,
.past-game > b {
  display: flex;
  align-items: center;
  gap: 5px;
}
.phase-progress svg {
  width: 15px;
}
.phase-progress strong {
  display: block;
  font-size: 1.55rem;
  color: var(--ink);
  margin-top: 5px;
}
.phase-progress strong span {
  font-size: 0.8rem;
  color: var(--teal);
}
.past-game {
  display: grid;
  grid-template-columns: 54px minmax(0, 1fr) minmax(0, 1fr) auto 100px;
  align-items: center;
  gap: 16px;
  overflow-wrap: anywhere;
  padding-block: 14px 0;
  border-top: 1px solid var(--rule);
}
.past-game small {
  display: block;
  margin-top: 6px;
}
.past-game div {
  color: var(--ink);
}
.past-game > b {
  justify-self: end;
}
@media (max-width: 1200px) and (min-width: 951px) {
  .opponents button {
    flex-direction: column;
    padding: 11px 6px;
  }
  .opponents strong,
  .opponents small {
    text-align: center;
  }
}
@media (max-width: 950px) {
  .setup {
    grid-template-columns: 1fr;
  }
  .preview {
    display: none;
  }
  .phone-preview {
    display: block;
    max-width: 400px;
    overflow-wrap: anywhere;
  }
  .phone-preview h3 {
    margin-block: 12px;
  }
  .phase-progress {
    grid-template-columns: repeat(2, 1fr);
  }
  .past-game {
    grid-template-columns: 44px minmax(0, 1fr) auto;
    gap: 7px 12px;
  }
  .past-game .portrait {
    --size: 44px;
  }
  .past-game div:nth-child(3) {
    grid-column: 2;
    grid-row: 2;
  }
  .past-game span {
    grid-row: 1;
    grid-column: 3;
    text-align: right;
  }
  .past-game > b {
    grid-row: 2;
    grid-column: 3;
  }
}
@media (max-width: 580px) {
  .lobby {
    gap: 18px;
  }
  .setup > .stack {
    gap: 13px;
  }
  .matchup {
    padding: 18px;
    gap: 6px;
  }
  .matchup p {
    font-size: 0.85rem;
  }
  .matchup .portrait {
    --size: 76px;
  }
  .matchup h2 span {
    display: inline-block;
    font-size: 0.86rem;
  }
  .opponents {
    gap: 7px;
  }
  .opponents button {
    flex-direction: column;
    gap: 4px;
    padding: 9px 5px;
  }
  .opponents .portrait {
    --size: 42px;
  }
  .opponents strong,
  .opponents small {
    text-align: center;
  }
  .opponents small {
    margin-top: 2px;
  }
  .choices-row {
    gap: 10px;
  }
  .colour-options {
    gap: 4px;
  }
  .colour-options button {
    padding: 8px;
  }
  .launch {
    gap: 12px;
  }
  .launch button {
    flex-basis: 100%;
  }
  .launch a {
    margin: auto;
  }
  .phase-progress a {
    padding: 12px 15px;
  }
}
</style>
