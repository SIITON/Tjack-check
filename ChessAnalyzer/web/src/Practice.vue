<script setup>
import { onMounted, ref, computed } from 'vue'
import Playback from './Playback.vue'
import TrainingPulse from './TrainingPulse.vue'
import { frames } from './guide.js'
import { ArrowRight, Layers } from '@lucide/vue'
import { api, color, refresh, score, error } from './api.js'
import Board from './Board.vue'
import Line from './Line.vue'
const props = defineProps(['id'])
const cards = ref([]),
  card = computed(() => cards.value[0]),
  answer = ref(),
  move = ref(''),
  waiting = ref(false),
  variation = ref(null)
const board = computed(() => variation.value?.steps[variation.value.k].fen ?? card.value.fen)
const rows = computed(() => [
  ['Ditt drag', answer.value.played],
  ['Ditt nya förslag', answer.value.answer],
  ['Motorns förslag', answer.value.best],
])
async function load(id) {
  answer.value = null
  variation.value = null
  move.value = ''
  cards.value = await api('practice/due' + (id ? '?id=' + id : ''))
}
function locationHash() {
  location.hash = '/practice'
}
onMounted(() => load(props.id))
async function submit(code, hint = false) {
  if (waiting.value) return
  waiting.value = true
  try {
    let data = await api('practice/' + card.value.id + '/attempts', { move: code, hint })
    if (data.job) {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 800))
        const job = (await api('jobs')).find((j) => j.id === data.job)
        if (!job || ['cancelled', 'failed', 'paused'].includes(job.state)) {
          error.value = 'Kontrollera jobbet i kön'
          return
        }
        if (job.state === 'done') {
          data = await api('attempts/' + job.payload.attempt)
          break
        }
      }
    }
    answer.value = data
    await refresh()
  } finally {
    waiting.value = false
  }
}
function select(line, k, title) {
  variation.value = { line, k, name: title, steps: frames(card.value.fen, line.pv) }
  if (window.innerWidth <= 950) document.querySelector('.play')?.scrollIntoView({ block: 'start' })
}
</script>
<template>
  <TrainingPulse :attempt="answer?.id" />
  <div class="review" v-if="card">
    <div class="play">
      <Board
        :fen="board"
        :side="card.side"
        :arrow="variation && variation.steps[Math.max(1, variation.k)].code"
        :tone="variation?.line === answer?.best ? 'best' : 'neutral'"
        :interactive="!answer && !waiting"
        @move="
          (code) => {
            move = code
            submit(code)
          }
        "
      />
      <Playback
        v-if="variation"
        :route="variation"
        :step="variation.k"
        @step="variation.k = $event"
        @exit="variation = null"
      />
    </div>
    <section class="panel stack">
      <div class="eyebrow">
        {{ $t('Övning') }} {{ card.id }} · {{ color(card.side) }} {{ $t('vid draget') }}
      </div>
      <template v-if="!answer">
        <h2>{{ $t('Vad spelar du här?') }}</h2>
        <p>{{ $t('Tryck på en pjäs och välj ruta, eller skriv draget i schacknotation.') }}</p>
        <form class="row" @submit.prevent="submit(move.trim())">
          <label
            >{{ $t('Ditt förslag')
            }}<input
              v-model="move"
              autocomplete="off"
              :placeholder="$t('Nf3 eller g1f3')"
              required
              :disabled="waiting"
          /></label>
          <button class="primary" :disabled="waiting">
            {{ waiting ? $t('Kontrollerar…') : $t('Prova drag') }}
          </button>
        </form>
        <button @click="submit(null, true)" :disabled="waiting">{{ $t('Visa svaret') }}</button>
        <small>{{ $t('Visat svar räknas separat. Övningen återkommer nästa dag.') }}</small>
      </template>
      <template v-else>
        <h2>
          {{
            {
              pass: $t('Bra drag!'),
              fail: $t('Prova en annan väg'),
              hint: $t('Motorns svar'),
              verify: $t('Behöver kontrolleras'),
            }[answer.status]
          }}
        </h2>
        <p v-if="answer.played.kind === 'mate' && answer.played.raw < 0">
          {{ $t('Efter') }} {{ answer.played.san[0] }} {{ $t('kan motståndaren sätta matt i') }}
          {{ Math.abs(answer.played.raw) }} {{ $t('drag. Spela upp varianten för att se hur.') }}
        </p>
        <p
          v-else-if="
            answer.best.kind === 'cp' &&
            answer.played.kind === 'cp' &&
            answer.best.raw > answer.played.raw
          "
        >
          {{ $t('Motorns förslag ger') }} {{ answer.best.raw - answer.played.raw }}
          {{ $t('cp bättre värde för') }} {{ color(card.side).toLowerCase() }}
          {{ $t('vid samma sökbudget.') }}
        </p>
        <p>
          {{ $t(answer.reason) }} ·
          {{
            answer.status === 'verify'
              ? $t('Skillnaden behöver en ny analys. Ditt intervall är oförändrat.')
              : $t('Välj ett drag i en variant för att spela upp den.')
          }}
        </p>
        <div class="practice-routes">
          <template v-for="[title, line] in rows" :key="title">
            <button
              v-if="line"
              @click="select(line, 0, title)"
              :aria-pressed="variation?.line === line"
            >
              {{ $t(title) }} · {{ score(line) }} <ArrowRight />
            </button>
          </template>
        </div>
        <details>
          <summary>{{ $t('Visa schacknotation') }}</summary>
          <Line
            v-for="[title, line] in rows"
            :key="title"
            :line="line"
            :title="$t(title) + ' · ' + score(line)"
            :active="variation?.line === line ? variation.k : 0"
            @select="(v, k) => select(v, k, title)"
          />
        </details>
        <a v-for="s in answer.sources" :key="s.game" :href="'#/game/' + s.game + '/' + s.ply"
          >{{ $t('Tillbaka till parti #') }}{{ s.game }}</a
        >
        <button class="primary" @click="id ? locationHash() : load()">
          {{ $t('Nästa övning') }} <ArrowRight />
        </button>
      </template>
    </section>
  </div>
  <section v-else class="panel empty">
    <Layers />
    <h2>{{ $t('Inga övningar väntar') }}</h2>
    <p>{{ $t('Analysera ett parti eller sätt ett bokmärke i en ställning du vill träna på.') }}</p>
    <a class="button primary" href="#/games">{{ $t('Välj parti') }}</a>
  </section>
  <div class="row practice-more">
    <a class="button" href="#/openings">{{ $tr('Dagens öppningar', 'Daily openings') }} →</a>
    <a class="button" href="#/openings/mastery">{{ $tr('Mina nivåer', 'My mastery') }} →</a>
    <a class="button" href="#/coach">{{ $tr('Spela mot coachen', 'Play the coach') }} →</a>
    <a class="button" href="#/coach/endgames">{{ $tr('Träna slutspel', 'Train endgames') }} →</a>
  </div>
</template>
