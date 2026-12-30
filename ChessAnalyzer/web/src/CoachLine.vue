<script setup>
import { ChevronLeft, ChevronRight, RotateCcw, Check, ArrowLeft, Route } from '@lucide/vue'
import { grades } from '../../shared/decisions.js'
import { t, tr } from './i18n.js'
import CoachPortrait from './CoachPortrait.vue'
defineProps(['view', 'draft', 'bot', 'busy', 'disabled'])
defineEmits(['branch', 'step', 'retry', 'keep', 'close'])
</script>
<template>
  <section class="study stack" :class="['g-' + view.turn.grade]">
    <div class="row study-head">
      <CoachPortrait :elo="bot.elo" />
      <div>
        <div class="eyebrow">
          {{ bot.name }} ·
          {{ draft ? tr('Partiet pausat', 'Game paused') : tr('Draganalys', 'Move review') }}
        </div>
        <h2>
          {{
            draft
              ? view.turn.warn
                ? tr('Tänk ett varv till', 'Take another look')
                : tr('Vill du spela draget?', 'Play this move?')
              : view.turn.san
          }}
        </h2>
      </div>
      <span class="grade-mark" :title="t(grades[view.turn.grade][0])">{{
        grades[view.turn.grade][1]
      }}</span>
    </div>
    <p class="reason">
      <b>{{ t(grades[view.turn.grade][0]) }} · </b>{{ t(view.turn.reason) }}
    </p>
    <div class="options">
      <button :aria-pressed="!view.better" @click="$emit('branch', 'reply')">
        {{ tr('Efter draget', 'After the move') }}
      </button>
      <button :aria-pressed="view.better" @click="$emit('branch', 'idea')">
        {{ tr('Motorns val', 'Engine choice') }}
      </button>
    </div>
    <div class="example" aria-live="polite">
      <small
        ><Route />{{
          view.index === view.length
            ? tr('Slut på exemplet', 'End of example')
            : view.better && !view.index
              ? tr('Förslag', 'Suggestion')
              : tr('Möjlig fortsättning', 'Possible continuation')
        }}</small
      >
      <strong>{{ view.text }}</strong>
      <p v-if="view.effect">{{ view.effect }}</p>
    </div>
    <div class="steps" v-if="view.length">
      <button
        :disabled="!view.index"
        :aria-label="tr('Förra steget', 'Previous step')"
        @click="$emit('step', view.index - 1)"
      >
        <ChevronLeft />
      </button>
      <span>{{ view.index }} / {{ view.length }}</span>
      <button v-if="view.index < view.length" @click="$emit('step', view.index + 1)">
        {{ tr('Visa draget', 'Show move') }}<ChevronRight />
      </button>
      <button v-else @click="$emit('step', 0)">
        <RotateCcw />{{ tr('Börja om', 'Restart line') }}
      </button>
    </div>
    <template v-if="draft">
      <div class="options decide">
        <button class="primary" :disabled="busy" @click="$emit('retry')">
          <RotateCcw />{{ tr('Prova igen', 'Try again') }}
        </button>
        <button :disabled="busy || disabled" @click="$emit('keep')">
          <Check />{{ tr('Behåll draget', 'Keep move') }}
        </button>
      </div>
      <small>{{
        tr(
          'Om du provar igen får du 0 XP för det här draget.',
          'Trying again makes this an assisted turn worth 0 XP.',
        )
      }}</small>
    </template>
    <button v-else @click="$emit('close')">
      <ArrowLeft />{{ tr('Till rapporten', 'Back to report') }}
    </button>
  </section>
</template>
<style scoped>
.study {
  background: var(--paper);
  border: 1px solid var(--rule);
  border-radius: 20px;
  overflow: hidden;
  padding: 0 20px 19px;
  gap: 14px;
  min-width: 0;
}
.study-head {
  margin: 0 -20px;
  padding: 18px 20px;
  color: #fff;
  background: radial-gradient(circle at 90% 30%, #29665d, #123839 80%);
  --size: 52px;
}
.study-head .eyebrow {
  color: #ffdc98;
  margin-bottom: 4px;
}
h2 {
  font-size: clamp(1.05rem, 2vw, 1.42rem);
}
.grade-mark {
  margin-left: auto;
  background: var(--tint);
  color: var(--tone);
}
.reason {
  color: var(--ink);
}
.reason b {
  color: var(--tone);
}
.options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
button {
  padding-inline: 7px;
}
.options button[aria-pressed='true'] {
  color: #14574c;
  border-color: var(--teal);
  background: #dff0e8;
}
.example {
  padding: 15px 16px;
  border-radius: 13px;
  background: #edf3ee;
  line-height: 1.45;
}
.example small,
.steps {
  display: flex;
  align-items: center;
  gap: 7px;
}
.example small {
  color: #175e51;
  font-weight: 750;
  margin-bottom: 5px;
}
.example p {
  margin-top: 5px;
  font-size: 0.92rem;
}
.steps {
  font-weight: 750;
  font-size: 0.9rem;
  gap: 14px;
}
.steps button:last-child {
  margin-left: auto;
}
@media (max-width: 950px) {
  .study {
    padding: 0 13px 13px;
    gap: 7px;
    font-size: 0.91rem;
  }
  .study-head {
    margin: 0 -13px;
    padding: 7px 13px;
    --size: 36px;
  }
  .study-head .eyebrow {
    font-size: 0.64rem;
    margin-bottom: 1px;
  }
  .example {
    padding: 8px 11px;
  }
  .example p {
    font-size: 0.87rem;
    margin-top: 3px;
  }
  .example small {
    font-size: 0.77rem;
    margin-bottom: 2px;
  }
  .example small svg {
    width: 15px;
    height: 15px;
  }
  .study > small {
    font-size: 0.78rem;
  }
  .options button {
    font-size: 0.84rem;
    gap: 5px;
  }
}
</style>
