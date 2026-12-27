<script setup>
import { ref, computed, nextTick } from 'vue'
import { Chess } from 'chess.js'
import {
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  RotateCcw,
  FlipVertical2,
  Undo2,
  Swords,
  Trophy,
} from '@lucide/vue'
import { start } from '../../shared/openings.js'
import { positionKey } from '../../shared/repertoire.js'
import { decision } from '../../shared/decisions.js'
import { api, color } from './api.js'
import { frames } from './guide.js'
import { t, tr } from './i18n.js'
import Board from './Board.vue'
import MoveInsight from './MoveInsight.vue'
import Playback from './Playback.vue'

const props = defineProps(['lesson', 'item', 'free', 'next', 'spar'])
const emit = defineEmits(['exit', 'complete', 'next', 'explore', 'answer'])
const side = ref(props.spar?.as || props.item?.side || props.free?.split(' ')[1] || 'w')
const role = ref('w'),
  guided = ref(true),
  hint = ref(false),
  index = ref(0),
  miss = ref(false)
const solved = ref(0),
  attempts = ref(0),
  helped = ref(false)
const sides = computed(() => [
  { id: 'w', label: color('w') },
  { id: 'b', label: color('b') },
  { id: 'both', label: tr('Båda', 'Both') },
])
const steps = computed(() => {
  if (!props.lesson) return []
  const b = new Chess()
  return frames(
    start,
    props.lesson.line.split(' ').map((san) => b.move(san, { strict: true }).lan),
  )
})
const goal = computed(() => steps.value[index.value + 1])
const visible = computed(() => goal.value && (guided.value || hint.value))
function showBoard() {
  if (window.innerWidth <= 950)
    nextTick(() =>
      document.querySelector('.studio-board .play')?.scrollIntoView({ block: 'start' }),
    )
}
function retry() {
  index.value = role.value === 'b' ? 1 : 0
  miss.value = false
  hint.value = false
  helped.value = false
  solved.value = 0
  attempts.value = 0
  answer.value = null
  variation.value = null
  history.value = []
  manual.value = false
  reply()
  showBoard()
}
function setRole(c) {
  role.value = c
  if (c !== 'both') side.value = c
  retry()
}
function solve(code) {
  attempts.value++
  miss.value = goal.value.code !== code
  if (miss.value) return
  solved.value++
  hint.value = false
  index.value = Math.min(steps.value.length - 1, index.value + (role.value === 'both' ? 1 : 2))
  if (!goal.value) emit('complete', { line: props.lesson.line, role: role.value })
}
function changeMode() {
  guided.value = !guided.value
  retry()
}
function showHint() {
  hint.value = true
  helped.value = true
}

// The free board only replays legal local moves. No engine request is available here.
const history = ref([])
const manual = ref(false)
const freeGame = computed(() => {
  if (!props.free) return
  const b = new Chess(props.free)
  for (const code of history.value)
    b.move({ from: code.slice(0, 2), to: code.slice(2, 4), promotion: code[4] })
  return b
})
const sparring = computed(() => props.spar && !manual.value)
const outside = computed(
  () =>
    sparring.value &&
    !freeGame.value.isGameOver() &&
    (freeGame.value.turn() !== props.spar.as || history.value.length >= 20),
)
const lastReply = computed(() => {
  if (!sparring.value) return
  const move = freeGame.value.history({ verbose: true }).at(-1)
  if (!move || move.color === props.spar.as) return
  return {
    ...props.spar.replies[positionKey(move.before)],
    text: frames(move.before, [move.lan])[1].text,
  }
})
function reply() {
  if (
    !sparring.value ||
    freeGame.value.turn() === props.spar.as ||
    freeGame.value.isGameOver() ||
    history.value.length >= 20
  )
    return
  const choice = props.spar.replies[positionKey(freeGame.value.fen())]
  if (choice) history.value.push(choice.code)
}
function undo() {
  history.value.pop()
  if (sparring.value && freeGame.value.turn() !== props.spar.as) history.value.pop()
}
reply()
const answer = ref(null),
  pending = ref(false),
  variation = ref(),
  depth = ref(0)
async function compare(code) {
  const r = props.item
  pending.value = true
  try {
    const path = 'games/' + r.game
    const [g, a] = await Promise.all([
      api(path + '?rev=' + r.rev),
      api(path + '/analysis?run=' + r.run),
    ])
    const i = r.ply - 1
    const move = g.plies[i]
    const verdict = decision(move, i, a.positions, a.comparisons[i])
    if (!verdict?.best?.best) return
    answer.value = {
      move,
      verdict,
      guess: code,
      frame: frames(r.fen, [code || verdict.best.best])[1],
    }
    emit('answer', code === verdict.best.best)
    preview(null)
  } finally {
    pending.value = false
  }
}
function preview(route, n = 0) {
  variation.value = route
  depth.value = n
  showBoard()
}
function explore() {
  const fen = frame.value.fen
  variation.value = null
  emit('explore', fen)
}
function play(code) {
  if (props.free) {
    history.value.push(code)
    reply()
  } else if (props.lesson) solve(code)
  else compare(code)
}
const frame = computed(() => {
  if (props.free) return { fen: freeGame.value.fen(), code: history.value.at(-1) }
  if (props.lesson) return steps.value[index.value]
  return variation.value?.steps[depth.value] || answer.value?.frame || props.item
})
const interactive = computed(() =>
  props.free
    ? !freeGame.value.isGameOver() && !outside.value
    : props.lesson
      ? !!goal.value
      : !pending.value && !answer.value,
)
const turn = computed(() => color(frame.value.fen.split(' ')[1]))
const matched = computed(() => answer.value?.guess === answer.value?.verdict.best.best)
const prompt = computed(() => {
  if (freeGame.value?.isCheckmate()) return t('Schackmatt')
  if (freeGame.value?.isDraw()) return t('Remi')
  if (outside.value) return tr('Slut på sparade svar', 'No more saved replies')
  if (props.lesson && !goal.value) return tr('Varianten klar', 'Line complete')
  if (variation.value) return t(variation.value.name)
  if (answer.value)
    return answer.value.guess ? tr('Ditt försök', 'Your try') : tr('Motorns val', 'Engine choice')
  return turn.value + tr(' vid draget', ' to move')
})
</script>
<template>
  <div class="stack studio-board">
    <div class="row spread">
      <button class="link" @click="emit('exit')"><ArrowLeft />{{ tr('Tillbaka', 'Back') }}</button>
      <button class="link" @click="side = side === 'w' ? 'b' : 'w'">
        <FlipVertical2 />{{ tr('Vänd brädet', 'Flip board') }}
      </button>
    </div>
    <div class="review">
      <div class="play stack">
        <div class="row spread">
          <h2 aria-live="polite">{{ prompt }}</h2>
          <strong v-if="lesson">{{ index }} / {{ steps.length - 1 }}</strong>
          <span v-if="item">{{ t('Drag') }} {{ item.number }}</span>
        </div>
        <Board
          :fen="frame.fen"
          :side="side"
          :last="frame.code"
          :interactive="interactive"
          @move="play"
          :targets="visible ? [goal.from, goal.to] : variation ? frame.tactic?.targets : undefined"
          :arrow="variation ? variation.steps[depth || 1].code : answer?.frame.code"
          :tone="variation?.tone || (!answer?.guess || matched ? 'best' : 'neutral')"
        />
        <Playback
          v-if="variation"
          :route="variation"
          :step="depth"
          @step="depth = $event"
          @exit="preview(null)"
        />
        <template v-if="lesson">
          <progress
            :max="steps.length - 1"
            :value="index"
            :aria-label="tr('Framsteg', 'Progress')"
          />
          <div class="cue" aria-live="polite" v-if="goal">
            <div v-if="miss">
              {{
                tr(
                  'Lagligt alternativ. Försök igen med varianten du övar på.',
                  'Legal alternative. Try again with the line you are learning.',
                )
              }}
            </div>
            <strong v-if="visible">{{ goal.text }} · {{ goal.from }} → {{ goal.to }}</strong>
            <template v-else>
              <span>{{
                tr('Välj pjäs och sedan målruta.', 'Tap a piece and its destination.')
              }}</span>
              <button class="link" @click="showHint">
                <Lightbulb />{{ tr('Ledtråd', 'Hint') }}
              </button>
            </template>
          </div>
          <div v-else class="cue">
            <Trophy />{{ solved }} / {{ attempts }} {{ tr('rätt', 'correct') }} ·
            {{
              guided
                ? tr('Guidad', 'Guided')
                : helped
                  ? tr('Med ledtråd', 'With hints')
                  : tr('Ur minnet', 'From memory')
            }}
          </div>
        </template>
        <div v-if="lastReply" class="cue" aria-live="polite">
          <strong>{{ lastReply.text }}</strong><span
            >{{ lastReply.n }} / {{ lastReply.total }}
            {{
              tr(
                lastReply.total === 1 ? 'parti' : 'partier',
                lastReply.total === 1 ? 'game' : 'games',
              )
            }}</span
          >
        </div>
        <div v-if="free" class="row">
          <button @click="undo" :disabled="history.length <= (sparring && spar.as === 'b' ? 1 : 0)">
            <Undo2 />{{ tr('Ångra', 'Undo') }}
          </button>
          <button @click="retry"><RotateCcw />{{ tr('Börja om', 'Restart') }}</button>
          <button
            v-if="sparring && !freeGame.isGameOver()"
            :class="{ primary: outside }"
            @click="manual = true"
          >
            {{ tr('Spela båda sidor', 'Play both sides') }}
          </button>
        </div>
        <div v-if="item && answer" class="row">
          <button @click="retry"><RotateCcw />{{ tr('Prova igen', 'Try again') }}</button>
          <button v-if="next" class="primary" @click="emit('next')">
            {{ tr('Nästa läge', 'Next position') }}<ArrowRight />
          </button>
          <button v-else class="primary" @click="emit('exit')">
            {{ tr('Visa resultat', 'See results') }}<ArrowRight />
          </button>
        </div>
      </div>
      <div class="panel stack">
        <template v-if="free">
          <div class="eyebrow"><Swords />{{ tr('Spela själv', 'Self-play') }}</div>
          <template v-if="sparring">
            <h2>{{ color(spar.as) }} {{ tr('mot', 'vs') }} {{ spar.name }}</h2>
            <p>
              {{
                tr(
                  'Svar från upp till 150 partier med motståndarens färg, fram till drag 10. Vid lika antal väljs det senaste draget.',
                  'Replies from up to 150 games as the opposing colour, through move 10. The most recent move breaks ties.',
                )
              }}
            </p>
          </template>
          <template v-else>
            <h2>{{ tr('Spela båda sidor', 'Play both sides') }}</h2>
            <p>
              {{
                tr(
                  'Testa din egen fortsättning. Ångra för att prova en annan idé. Partiet sparas inte.',
                  'Try your own continuation. Undo to explore another idea. This game won’t be saved.',
                )
              }}
            </p>
          </template>
          <b v-if="freeGame.isCheck() && !freeGame.isGameOver()">{{ t('Schack') }}</b>
          <p class="history">{{ freeGame.history().join(' ') }}</p>
        </template>
        <template v-else-if="lesson">
          <small v-if="lesson.eco">{{ lesson.eco }}</small>
          <h2>{{ t(lesson.name) }}</h2>
          <p v-if="lesson.eco">
            {{
              tr(
                'Även fällor och svaga drag ingår i namngivna varianter. Här tränar du på att känna igen dem.',
                'Named lines include traps and weak moves. Use this drill to recognise the sequence.',
              )
            }}
          </p>
          <p v-if="lesson.idea && (guided || !goal)">{{ t(lesson.idea) }}</p>
          <div class="tabs">
            <button
              v-for="c in sides"
              :key="c.id"
              :disabled="c.id === 'b' && steps.length === 2"
              :class="{ chosen: role === c.id }"
              @click="setRole(c.id)"
            >
              {{ c.label }}
            </button>
          </div>
          <p>
            {{
              role === 'both'
                ? tr('Du gör alla drag.', 'You play every move.')
                : tr(
                    'Motståndarens drag spelas automatiskt.',
                    'The other side replies automatically.',
                  )
            }}
          </p>
          <button class="primary" @click="changeMode">
            {{
              guided ? tr('Spela ur minnet', 'Play from memory') : tr('Visa stegen', 'Guided mode')
            }}
          </button>
          <button @click="retry"><RotateCcw />{{ tr('Börja om', 'Restart') }}</button>
          <p v-if="index">{{ frame.text }}</p>
          <details v-if="guided || !goal">
            <summary>{{ tr('Hela varianten', 'Full line') }}</summary>
            <ol>
              <li v-for="s in steps.slice(1)" :key="s.fen">{{ s.text }}</li>
            </ol>
          </details>
        </template>
        <template v-else-if="!answer">
          <small
            >{{ tr('Från ditt parti mot', 'From your game against') }} {{ item.opponent }}</small
          >
          <h2>{{ tr('Hitta motorns drag', 'Find the engine move') }}</h2>
          <p>
            {{
              tr(
                'Tryck på en pjäs och sedan på rutan dit den ska. Efter försöket kan du spela upp båda varianterna.',
                'Tap a piece and then its destination. After your attempt you can play through both lines.',
              )
            }}
          </p>
          <button @click="compare()" :disabled="pending">
            <Lightbulb />{{ tr('Visa lösning', 'Reveal answer') }}
          </button>
        </template>
        <template v-else>
          <small>{{ t(item.label) }} · {{ item.opponent }}</small>
          <h2 v-if="answer.guess">
            {{
              matched
                ? tr('Rätt! Motorns förstaval', 'Correct! Engine’s top choice')
                : tr('Ett annat drag än motorns', 'Different from the engine’s choice')
            }}
          </h2>
          <p v-if="answer.guess">
            {{ answer.frame.text }}.
            <span v-if="!matched">{{
              tr(
                'Betyget nedan gäller originalpartiet.',
                'The grade below is for the original game.',
              )
            }}</span>
          </p>
          <MoveInsight
            :decision="answer.verdict"
            :move="answer.move"
            :fen="item.fen"
            :own="true"
            :active="variation?.name"
            @preview="preview"
          />
          <a :href="'#/game/' + item.game + '/' + item.ply + '/' + item.side"
            >{{ tr('Se hela partiet', 'Review full game') }} →</a
          >
        </template>
        <button v-if="!free && (lesson || answer)" @click="explore">
          <Swords />{{ tr('Spela vidare själv', 'Continue in self-play') }}
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.studio-board,
.play {
  gap: 10px;
}
.cue {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  color: var(--teal);
  background: #e2eee7;
  padding: 12px 16px;
  gap: 6px;
  border-radius: 12px;
  font-weight: 650;
}
.cue div {
  flex-basis: 100%;
}
progress {
  width: 100%;
  height: 8px;
  accent-color: var(--teal);
}
.history,
.panel {
  overflow-wrap: anywhere;
}
.history {
  max-height: 14rem;
  overflow: auto;
}
summary {
  padding: 10px 0;
}
li {
  margin-block: 6px;
}
</style>
