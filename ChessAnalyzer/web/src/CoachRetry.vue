<script setup>
import { ref, computed } from 'vue'
import { ArrowLeft, ArrowRight, Lightbulb, RotateCcw, Target } from '@lucide/vue'
import { grades } from '../../shared/decisions.js'
import { frames, coachTip } from './guide.js'
import { tr, t } from './i18n.js'
import { color } from './api.js'
import { phaseName } from './coaches.js'
import Board from './Board.vue'

const props = defineProps(['items', 'side'])
const emit = defineEmits(['exit'])
const index = ref(0),
  choice = ref(''),
  attempt = ref(''),
  first = ref([])
const item = computed(() => props.items[index.value])
const explanations = computed(() => {
  if (!choice.value) return []
  const labels = [tr('I partiet', 'In the game'), tr('Motorns val', 'Engine choice')]
  const moves = [item.value.code, item.value.best]
  if (attempt.value && !moves.includes(attempt.value)) {
    moves.push(attempt.value)
    labels.push(tr('Ditt försök', 'Your try'))
  }
  return moves.map((code, i) => ({
    code,
    title: labels[i],
    frame: frames(item.value.before, [code])[1],
  }))
})
function guess(code = '') {
  if (choice.value) return
  attempt.value = code
  choice.value = code || item.value.best
  first.value[index.value] ??= code === item.value.best
}
function reset(next) {
  index.value = next
  choice.value = ''
  attempt.value = ''
  window.scrollTo(0, 0)
}
</script>
<template>
  <div class="stack retry-coach">
    <div class="row spread">
      <button class="link" @click="emit('exit')">
        <ArrowLeft />{{ tr('Till partiet', 'Return to game') }}
      </button>
      <strong
        ><Target /> {{ first.filter(Boolean).length }} / {{ first.length }}
        {{ tr('på första försöket', 'on first try') }}</strong
      >
    </div>
    <div class="review">
      <div class="play stack">
        <div class="row spread">
          <h2>{{ color(side) }} {{ t('vid draget') }}</h2>
          <b>{{ index + 1 }} / {{ items.length }}</b>
        </div>
        <Board
          :fen="item.before"
          :side="side"
          :interactive="!choice"
          @move="guess"
          :arrow="choice"
          :tone="choice === item.best ? 'best' : 'neutral'"
        />
        <div v-if="choice" class="row">
          <button @click="reset(index)"><RotateCcw />{{ tr('Prova igen', 'Try again') }}</button>
          <button v-if="index + 1 < items.length" class="primary" @click="reset(index + 1)">
            {{ tr('Nästa läge', 'Next position') }}<ArrowRight />
          </button>
          <button v-else class="primary" @click="emit('exit')">{{ tr('Klar', 'Finish') }}</button>
        </div>
      </div>
      <section class="panel stack">
        <div class="eyebrow">{{ phaseName(item.phase) }} · {{ t('Drag') }} {{ item.number }}</div>
        <template v-if="!choice">
          <h2>{{ tr('Hitta ett bättre drag', 'Find a better move') }}</h2>
          <p>
            {{
              tr(
                'Gör ett nytt försök från läget i ditt träningsparti. Poängen i partiet behåller du.',
                'Try the position again, then compare your move with the coach’s choice. Your game XP stays the same.',
              )
            }}
          </p>
          <button @click="guess()"><Lightbulb />{{ tr('Visa lösning', 'Reveal answer') }}</button>
        </template>
        <template v-else>
          <h2 aria-live="polite">
            {{
              !attempt
                ? tr('Motorns val', 'Engine choice')
                : attempt === item.best
                  ? tr('Rätt på nytt försök!', 'You found it!')
                  : tr('Motorn föredrog ett annat drag', 'The engine preferred a different move')
            }}
          </h2>
          <div class="row">
            <i :class="['grade-mark', 'g-' + item.grade]">{{ grades[item.grade][1] }}</i
            >{{ t(grades[item.grade][0]) }} · {{ tr('I partiet', 'In the game') }}
          </div>
          <p>{{ t(item.reason) }}</p>
          <button
            v-for="option in explanations"
            :key="option.code"
            class="example"
            :aria-pressed="choice === option.code"
            @click="choice = option.code"
          >
            <small>{{ option.title }}</small>{{ option.frame.text }}
            <small v-if="choice === option.code && choice === item.best">{{
              coachTip(option.frame)
            }}</small>
          </button>
        </template>
      </section>
    </div>
  </div>
</template>
<style scoped>
strong {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--teal);
}
.example {
  display: grid;
  justify-content: start;
  text-align: left;
  gap: 4px;
  padding-block: 12px;
}
.example[aria-pressed='true'] {
  background: #e2f1e9;
  border-color: var(--teal);
  color: #0b5b51;
}
</style>
