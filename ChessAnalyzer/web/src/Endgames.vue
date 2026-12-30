<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Crown,
  Check,
  Lightbulb,
  RotateCcw,
  Swords,
  Sparkles,
} from '@lucide/vue'
import { endgames } from '../../shared/endgames.js'
import { api, color } from './api.js'
import { tr, t } from './i18n.js'
import { frames } from './guide.js'
import Board from './Board.vue'
import BoardStyle from './BoardStyle.vue'
import OpeningDiagram from './OpeningDiagram.vue'

const props = defineProps(['id'])
const list = '#/coach/endgames'
const lesson = endgames.find((row) => row.id === props.id)
const labels = {
  all: ['Alla', 'All'],
  mate: ['Mattbilder', 'Checkmates'],
  pawn: ['Bönder', 'Pawns'],
  defence: ['Försvar', 'Defence'],
}
const group = ref('all')
const progress = ref()
const rows = computed(() =>
  endgames.filter((row) => group.value === 'all' || group.value === row.group),
)
const marks = computed(() => progress.value?.lessons || {})
const cleared = computed(() => Object.values(marks.value).filter((s) => s.recalled).length)
const following = lesson ? endgames[endgames.indexOf(lesson) + 1] : null
const side = lesson?.fen.split(' ')[1]
const steps = lesson ? frames(lesson.fen, lesson.solution) : []
const at = ref(0),
  mode = ref('learn'),
  hint = ref(false),
  assisted = ref(false),
  mistake = ref(''),
  waiting = ref(false)
const earned = ref(),
  saving = ref(false)
const played = ref([])
const done = computed(() => at.value === steps.length - 1)
const step = computed(() => steps[at.value])
const goal = computed(() => steps[at.value + 1])
const visible = computed(
  () => !waiting.value && goal.value && (mode.value === 'learn' || hint.value),
)
const tip = computed(() => lesson.tips[Math.floor(at.value / 2)])
let timer
let disposed = false
async function refresh() {
  progress.value = await api('training/endgames')
}
onMounted(refresh)
onUnmounted(() => {
  disposed = true
  clearTimeout(timer)
})
function restart(which) {
  clearTimeout(timer)
  at.value = 0
  mode.value = which
  assisted.value = false
  mistake.value = ''
  hint.value = false
  earned.value = undefined
  played.value = []
  waiting.value = false
}
function reveal() {
  hint.value = assisted.value = true
}
async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const result = await api('training/lesson', {
      id: lesson.id,
      role: side,
      moves: played.value,
      memory: mode.value === 'recall' && !assisted.value,
    })
    earned.value = result.xp
    if (!disposed) await refresh()
  } finally {
    saving.value = false
  }
}
function move(code) {
  if (waiting.value || done.value) return
  if (code !== goal.value.code) {
    assisted.value = true
    const test = new Chess(step.value.fen)
    test.move({ from: code.slice(0, 2), to: code.slice(2, 4), promotion: code[4] })
    mistake.value = test.isStalemate() ? 'stalemate' : 'different'
    return
  }
  played.value.push(code)
  mistake.value = ''
  hint.value = false
  at.value++
  if (done.value) return save()
  waiting.value = true
  timer = setTimeout(() => {
    at.value++
    waiting.value = false
    if (done.value) save()
  }, 620)
}
</script>
<template>
  <div v-if="!lesson" class="stack endings">
    <a class="row" href="#/coach"><ArrowLeft />{{ tr('Träningsrum', 'Training room') }}</a>
    <section class="banner">
      <div>
        <div class="eyebrow"><Crown />{{ tr('Slutspel', 'Endgames') }}</div>
        <h2>{{ tr('Spela hela vägen', 'Finish the game') }}</h2>
        <p>
          {{
            tr(
              'Lär dig tekniken, testa ur minnet och prova mot en coach som väljer egna svar.',
              'Learn the technique, test it from memory, then play a coach who chooses their own replies.',
            )
          }}
        </p>
      </div>
      <div class="completion">
        <strong>{{ cleared }} / {{ endgames.length }}</strong>
        <span>{{ tr('Klarade ur minnet', 'Recalled without help') }}</span>
        <div class="meter"><i :style="{ width: (cleared / endgames.length) * 100 + '%' }" /></div>
        <b><Sparkles /> {{ progress?.xp ?? 0 }} {{ tr('XP i slutspel', 'endgame XP') }}</b>
      </div>
    </section>
    <div class="tabs">
      <button
        v-for="(label, id) in labels"
        :key="id"
        :class="{ chosen: group === id }"
        :aria-pressed="group === id"
        @click="group = id"
      >
        {{ tr(...label) }}
      </button>
    </div>
    <div class="lessons">
      <a v-for="r in rows" :key="r.id" class="lesson-card" :href="list + '/' + r.id">
        <OpeningDiagram :fen="r.fen" :side="r.fen.split(' ')[1]" />
        <div>
          <small>{{ tr(...labels[r.group]) }} · {{ color(r.fen.split(' ')[1]) }}</small>
          <h3>{{ tr(...r.title) }}</h3>
          <p>{{ tr(...r.goal) }}</p>
          <strong v-if="marks[r.id]"
            ><Check />{{
              marks[r.id].recalled ? tr('Ur minnet', 'Recalled') : tr('Genomförd', 'Completed')
            }}
            · {{ marks[r.id].xp }} XP</strong
          >
          <strong v-else
            >{{ r.tips.length }} {{ tr('egna drag', r.tips.length === 1 ? 'move' : 'moves') }}
            <ArrowRight
          /></strong>
        </div>
      </a>
    </div>
  </div>
  <div v-else class="stack end-lesson">
    <div class="row spread">
      <a class="row" :href="list"><ArrowLeft />{{ tr('Alla slutspel', 'All endgames') }}</a>
      <BoardStyle />
    </div>
    <div class="review">
      <div class="play stack">
        <div class="row spread">
          <h2>{{ tr(...lesson.title) }}</h2>
          <strong>{{ played.length }} / {{ lesson.tips.length }}</strong>
        </div>
        <p>{{ tr(...lesson.goal) }}</p>
        <Board
          :fen="step.fen"
          :side="side"
          :last="step.code"
          :interactive="!done && !waiting"
          :targets="visible ? [goal.from, goal.to] : undefined"
          @move="move"
        />
        <div class="row spread" v-if="!done">
          <strong>{{ color(step.fen.split(' ')[1]) }} {{ t('vid draget') }}</strong>
          <button :disabled="waiting" @click="restart(mode)">
            <RotateCcw />{{ tr('Börja om', 'Restart') }}
          </button>
          <button v-if="mode === 'recall'" :disabled="hint || waiting" @click="reveal">
            <Lightbulb />{{ tr('Ledtråd', 'Hint') }}
          </button>
        </div>
      </div>
      <div class="stack">
        <section class="panel stack">
          <div class="row">
            <button
              :class="{ chosen: mode === 'learn' }"
              :disabled="saving"
              @click="restart('learn')"
            >
              <BookOpen />{{ tr('Guidad', 'Guided') }}
            </button>
            <button
              :class="{ chosen: mode === 'recall' }"
              :disabled="saving"
              @click="restart('recall')"
            >
              <Brain />{{ tr('Ur minnet', 'From memory') }}
            </button>
          </div>
          <div class="advice stack" aria-live="polite">
            <template v-if="done">
              <h2><Check /> {{ tr('Övning klar', 'Exercise complete') }}</h2>
              <p>{{ step.text }}</p>
              <strong v-if="earned != null" class="end-reward"
                >+{{ earned }} XP ·
                {{
                  earned === 0
                    ? tr('Redan räknat idag', 'Already counted today')
                    : mode === 'recall' && !assisted
                      ? tr('Perfekt minne', 'Perfect recall')
                      : tr('Genomförd', 'Completed')
                }}</strong
              >
              <button v-else-if="!saving" @click="save">
                {{ tr('Försök spara igen', 'Retry saving') }}
              </button>
            </template>
            <p v-else-if="waiting">{{ step.text }}</p>
            <template v-else>
              <p class="miss" v-if="mistake">
                {{
                  mistake === 'stalemate'
                    ? tr(
                        'Det ger patt. Motståndaren har inget lagligt drag och står inte i schack. Försök igen.',
                        'That stalemates. Your opponent has no legal move and is not in check. Try again.',
                      )
                    : tr(
                        'Lagligt drag, men övningen visar en annan väg. Försök igen.',
                        'Legal move. This exercise teaches a different line. Try again.',
                      )
                }}
              </p>
              <template v-if="visible">
                <strong>{{ goal.text }}</strong>
                <p>{{ tr(...tip) }}</p>
              </template>
              <p v-else>
                {{ tr('Hitta nästa drag utan hjälp.', 'Find the next move without help.') }}
              </p>
            </template>
          </div>
          <button class="primary" v-if="done" :disabled="saving" @click="restart('recall')">
            <Brain />{{ tr('Spela ur minnet', 'Play from memory') }}
          </button>
          <a class="button gold" :href="'#/coach/line/' + lesson.id + '/' + side"
            ><Swords />{{ tr('Spela mot coachen', 'Play the coach') }}</a
          >
          <a v-if="done && following" class="row" :href="list + '/' + following.id"
            >{{ tr('Nästa övning', 'Next exercise') }}<ArrowRight
          /></a>
        </section>
        <small>{{
          tr(
            'En exempelvariant med fasta svar. Fler drag kan fungera. En guidad övning ger 3 XP, felfritt ur minnet ger totalt 12 XP per dag. Coachen startar från samma läge.',
            'This example uses fixed replies. Other moves can work. Earn 3 XP guided or up to 12 XP per day with perfect recall. The coach starts from the same position.',
          )
        }}</small>
      </div>
    </div>
  </div>
</template>
<style scoped>
.endings {
  gap: 22px;
}
.banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 26px;
  padding: clamp(22px, 3vw, 40px);
  background: radial-gradient(circle at 85% 30%, #38786a, transparent 58%), #11383b;
  border-radius: 22px;
  color: white;
}
.banner h2 {
  font-size: clamp(1.7rem, 3vw, 2.4rem);
}
.banner p {
  max-width: 49ch;
  margin-top: 8px;
  color: #e3efea;
}
.eyebrow,
.completion strong {
  color: #ffdc94;
}
.completion {
  min-width: 215px;
  display: grid;
  gap: 6px;
  border-radius: 15px;
  background: #ffffff12;
  border: 1px solid #ffffff3d;
  padding: 18px;
}
.completion strong {
  font-size: 1.55rem;
}
.completion span {
  font-size: 0.87rem;
}
.meter {
  height: 6px;
  border-radius: 6px;
  background: #ffffff30;
  overflow: hidden;
  margin-block: 6px;
}
.meter i {
  display: block;
  background: var(--gold);
  height: 100%;
}
.completion b,
.lesson-card strong,
.advice h2 {
  display: flex;
  align-items: center;
  gap: 7px;
}
.lessons {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 302px), 1fr));
  gap: 15px;
}
.lesson-card {
  display: flex;
  align-items: center;
  gap: 16px;
  border: 1px solid var(--rule);
  border-radius: 18px;
  background: var(--paper);
  padding: 16px;
  transition: border-color 0.16s;
}
.lesson-card:hover {
  border-color: var(--teal);
  text-decoration: none;
}
.lesson-card .diagram {
  flex-shrink: 0;
  width: clamp(80px, 8vw, 108px);
  height: auto;
}
.lesson-card h3 {
  margin-block: 5px;
  color: var(--ink);
}
.lesson-card p {
  font-size: 0.88rem;
  font-weight: 500;
}
.lesson-card strong {
  font-size: 0.85rem;
  margin-top: 10px;
}
.lesson-card strong svg {
  width: 15px;
}
.advice {
  gap: 8px;
  background: #e7f2eb;
  color: #115549;
  padding: 18px;
  border-radius: 14px;
}
.advice p {
  color: #224c44;
}
.advice .miss {
  color: #8e3017;
}
.end-lesson .play {
  gap: 10px;
}
@media (max-width: 680px) {
  .endings {
    gap: 14px;
  }
  .banner {
    display: grid;
    gap: 14px;
  }
  .completion {
    grid-template-columns: auto 1fr;
    align-items: center;
    column-gap: 13px;
    padding: 11px 15px;
  }
  .completion .meter,
  .completion b {
    grid-column: span 2;
  }
  .completion strong {
    font-size: 1.25rem;
  }
  .lesson-card {
    padding: 14px;
  }
  .tabs button,
  .end-lesson button {
    font-size: 0.86rem;
    padding-inline: 8px;
  }
  .end-lesson .panel {
    padding: 14px;
  }
  .end-lesson h2 {
    font-size: 1.15rem;
  }
}
</style>
