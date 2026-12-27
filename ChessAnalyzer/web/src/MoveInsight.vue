<script setup>
import { computed } from 'vue'
import { ArrowRight, ScanSearch, BookOpen, Lightbulb } from '@lucide/vue'
import sprite from 'cm-chessboard/assets/pieces/standard.svg?url'
import { advantage, grades } from '../../shared/decisions.js'
import { routes } from './guide.js'
const props = defineProps(['decision', 'move', 'fen', 'own', 'busy', 'allow', 'active'])
defineEmits(['preview', 'deepen'])
const options = computed(() => routes(props.fen, props.move, props.decision, props.own))
const selected = computed(
  () => options.value.find((c) => c.name === props.active) ?? options.value[0],
)
const reply = computed(() => selected.value.steps[2])
const lesson = computed(() => selected.value.steps.findIndex((s) => s.tactic))
const turningPoint = computed(() =>
  selected.value.steps.findIndex((s, i) => i > 2 && i <= 8 && s.event),
)
</script>
<template>
  <div class="insight" :class="[decision.tone, 'g-' + decision.grade]">
    <div class="verdict" aria-live="polite">
      <div class="grade-mark stamp" aria-hidden="true">
        <BookOpen v-if="decision.grade === 'book'" /><template v-else>{{
          grades[decision.grade][1]
        }}</template>
      </div>
      <div>
        <small
          >{{ own ? 'Ditt drag' : 'Motståndarens drag' }} {{ move.number }} ·
          {{ move.mover === 'w' ? 'Vit' : 'Svart' }}</small
        >
        <h2>{{ grades[decision.grade][0] }}</h2>
      </div>
      <small class="confidence">{{
        decision.deep
          ? 'Djupkontroll'
          : decision.played.kind === 'terminal'
            ? 'Slutläge'
            : 'Första analys'
      }}</small>
    </div>
    <p>
      <strong>{{ decision.label }} · </strong>{{ decision.reason }}
    </p>
    <div class="choices">
      <button
        v-for="(option, k) in options"
        :key="option.name"
        :class="['route', option.tone]"
        :aria-pressed="active === option.name"
        @click="$emit('preview', option)"
      >
        <span>{{ option.name }}</span>
        <strong>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <use :href="sprite + '#' + option.steps[1].icon" />
          </svg>
          <span class="piece-word">{{ option.steps[1].name }}</span>
          {{ option.steps[1].from }} <ArrowRight /> {{ option.steps[1].to }}
        </strong>
        <span v-if="option.steps[1].promotion"
          >Förvandling till {{ option.steps[1].promotion }}</span
        >
        <small>{{ advantage(k ? decision.best : decision.played) }}</small>
      </button>
    </div>
    <p class="reply" v-if="reply">
      <b>Svar på {{ selected.name.toLowerCase() }}</b> {{ reply.text }}
    </p>
    <button v-if="lesson > 0" class="turning-point" @click="$emit('preview', selected, lesson)">
      <Lightbulb />
      <span
        ><small>{{ selected.steps[lesson].tactic.title }} · Visa på brädet</small
        >{{ selected.steps[lesson].tactic.text }}</span
      >
      <ArrowRight />
    </button>
    <button
      v-else-if="turningPoint > 0"
      class="turning-point"
      @click="$emit('preview', selected, turningPoint)"
    >
      <span
        ><small>Senare i varianten · steg {{ turningPoint }}</small
        >{{ selected.steps[turningPoint].text }}</span
      ><ArrowRight />
    </button>
    <div class="row spread">
      <small>Välj ett drag för att se följden.</small>
      <button
        v-if="allow && !decision.deep && decision.played.kind !== 'terminal'"
        class="link"
        :disabled="busy"
        @click="$emit('deepen')"
      >
        <ScanSearch />{{ busy ? 'Kontrollerar…' : 'Fördjupa draget' }}
      </button>
    </div>
  </div>
</template>
