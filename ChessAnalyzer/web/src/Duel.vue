<script setup>
import { computed, ref, nextTick } from 'vue'
import { ArrowRight, Check, X, Swords, Trophy } from '@lucide/vue'
import { routes } from './guide.js'
import { color } from './api.js'
import Board from './Board.vue'
import Playback from './Playback.vue'
const props = defineProps(['game', 'decisions', 'moves', 'side'])
defineEmits(['exit'])
// Freeze this round even if another comparison finishes in the background.
function deal() {
  const pool = [...props.moves]
  const set = []
  while (pool.length && set.length < 5) {
    const [move] = pool.splice(Math.floor(Math.random() * pool.length), 1)
    const i = move.ply - 1
    const fen = i ? props.game.plies[i - 1].fen : props.game.start
    const decision = props.decisions[i]
    const options = routes(fen, move, decision, true)
    if (Math.random() < 0.5) options.reverse()
    set.push({ move, fen, options, decision })
  }
  return set
}
const round = ref(deal()),
  index = ref(0),
  choice = ref(0),
  step = ref(0),
  answers = ref([]),
  playback = ref(false)
const current = computed(() => round.value[index.value])
const option = computed(() => current.value.options[choice.value])
const result = computed(() => answers.value[index.value])
const score = computed(() => answers.value.filter(Boolean).length)
function reset() {
  choice.value = step.value = 0
  playback.value = false
  nextTick(() => document.querySelector('.duel')?.scrollIntoView({ block: 'start' }))
}
function commit() {
  if (result.value !== undefined) return
  answers.value.push(option.value.steps[1].code === current.value.decision.best.best)
  choice.value = current.value.options.findIndex(
    (o) => o.steps[1].code === current.value.decision.best.best,
  )
  step.value = 1
  playback.value = true
  nextTick(() => document.querySelector('.duel')?.scrollIntoView({ block: 'start' }))
}
</script>
<template>
  <div class="duel review" v-if="current">
    <div class="play">
      <div class="row spread player">
        <strong><i :class="['side', side]"></i>{{ color(side) }} {{ $t('vid draget') }}</strong>
        <button class="link" @click="$emit('exit', 0)"><X /> {{ $t('Avsluta') }}</button>
      </div>
      <Board
        :fen="option.steps[step].fen"
        :side="side"
        :arrow="option.steps[step || 1].code"
        :tone="result === undefined ? 'neutral' : option.tone"
      />
      <Playback
        v-if="playback"
        :route="option"
        :step="step"
        @step="step = $event"
        @exit="
          step = 0;
          playback = false
        "
      />
    </div>
    <section class="panel stack">
      <div class="row spread">
        <strong class="row"><Swords /> {{ $t('Dragduellen') }}</strong>
        <small
          >{{ $t('Val') }} {{ index + 1 }} {{ $t('av') }} {{ round.length }} · {{ score }}
          {{ $t('rätt') }}</small
        >
      </div>
      <div class="duel-track">
        <i
          v-for="(_, i) in round"
          :key="i"
          :class="answers[i] === undefined ? '' : answers[i] ? 'won' : 'lost'"
        ></i>
      </div>
      <template v-if="result === undefined">
        <h2>{{ $t('Vilket drag är starkast?') }}</h2>
        <p>
          {{
            $t(
              'Jämför pilarna på brädet och lås ditt val. Ett drag spelades i partiet, det andra är motorns förslag.',
            )
          }}
        </p>
      </template>
      <template v-else>
        <h2 role="status">{{ result ? $t('Rätt val!') : $t('Se hur motorn spelar') }}</h2>
        <p>
          <b>{{ $t('I partiet') }}</b> · {{ $t(current.decision.reason) }}
        </p>
      </template>
      <button
        v-for="(o, k) in current.options"
        :key="k"
        class="duel-option"
        :aria-pressed="choice === k"
        @click="
          choice = k;
          step = 0;
          playback = result !== undefined
        "
      >
        <b>{{ k ? 'B' : 'A' }}</b>
        <span
          ><small v-if="result !== undefined">{{ $t(o.name) }}</small
          >{{ o.steps[1].text }}</span
        >
        <Check v-if="choice === k" />
      </button>
      <button v-if="result === undefined" class="primary" @click="commit">
        {{ $t('Välj') }} {{ choice ? 'B' : 'A' }} <ArrowRight />
      </button>
      <template v-else>
        <p v-if="option.steps[2]">{{ $t('Svar ·') }} {{ option.steps[2].text }}</p>
        <button
          class="primary"
          @click="
            index++;
            reset()
          "
        >
          {{ index === round.length - 1 ? $t('Visa resultat') : $t('Nästa val') }} <ArrowRight />
        </button>
      </template>
      <small>{{
        $t('Fristående övning utan XP. Dina planerade repetitioner påverkas inte.')
      }}</small>
    </section>
  </div>
  <section class="panel empty duel" v-else>
    <Trophy />
    <h2>{{ score }} {{ $t('av') }} {{ round.length }} {{ $t('rätt') }}</h2>
    <p>{{ $t('Öppna ett läge för att gå igenom båda fortsättningarna.') }}</p>
    <button v-for="(item, k) in round" :key="item.move.ply" @click="$emit('exit', item.move.ply)">
      <component :is="answers[k] ? Check : X" /> {{ $t('Drag') }} {{ item.move.number }} ·
      {{ answers[k] ? $t('Rätt') : $t('Repetera') }} <ArrowRight />
    </button>
    <div class="row">
      <button @click="$emit('exit', 0)">{{ $t('Partirapport') }}</button>
      <button
        class="primary"
        @click="
          round = deal();
          answers = [];
          index = 0;
          reset()
        "
      >
        {{ $t('Spela igen') }}
      </button>
    </div>
  </section>
</template>
