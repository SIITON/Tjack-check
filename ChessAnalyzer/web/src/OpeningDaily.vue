<script setup>
import { computed } from 'vue'
import { ArrowRight, CalendarCheck2, Check, CircleHelp, Repeat2, Trophy, X, Zap } from '@lucide/vue'
import { tr } from './i18n.js'

const props = defineProps(['daily', 'player'])
defineEmits(['start'])
const complete = computed(() => props.daily.done === props.daily.items.length)
const title = computed(() => {
  if (complete.value) return tr('Dagens pass är klart', 'Daily challenge complete')
  if (props.daily.done) return tr('Fortsätt där du slutade', 'Pick up where you left off')
  return tr('Hitta ett bättre drag', 'Find a better move')
})
const label = computed(() => {
  if (complete.value) return tr('Repetera utmaningen', 'Review challenge')
  if (props.daily.done) return tr('Fortsätt utmaningen', 'Continue challenge')
  return tr('Starta dagens utmaning', 'Start daily challenge')
})
</script>
<template>
  <section class="daily-card">
    <div class="daily-intro">
      <div class="eyebrow">
        <CalendarCheck2 />{{ tr('Dagens utmaning', 'Daily challenge') }} · {{ player }}
      </div>
      <h2>{{ title }}</h2>
      <p v-if="complete">
        {{ daily.solved }} {{ tr('av', 'of') }} {{ daily.items.length }}
        {{
          tr(
            'lösta direkt. Repetera fritt eller kom tillbaka i morgon för nya poäng.',
            'solved on the first try. Review them now or come back tomorrow for fresh XP.',
          )
        }}
      </p>
      <p v-else>
        {{
          tr(
            'Gör om missar från dina partier. Första försöket ger 10 XP för rätt svar, 2 för ett annat drag och 0 om du visar lösningen.',
            'Replay your opening mistakes. On your first try, earn 10 XP for the engine move, 2 for another move or 0 for a reveal.',
          )
        }}
      </p>
      <button class="gold" @click="$emit('start')">
        <Repeat2 v-if="complete" />{{ label }}<ArrowRight v-if="!complete" />
      </button>
    </div>
    <div class="daily-score">
      <div class="row spread">
        <strong><Trophy /> {{ daily.done }} / {{ daily.items.length }}</strong>
        <span><Zap /> {{ daily.xp }} XP</span>
      </div>
      <div class="stages">
        <div
          v-for="(item, i) in daily.items"
          :key="i"
          :class="item.status"
          :title="
            item.status === 'pass'
              ? tr('Rätt', 'Correct')
              : item.status === 'hint'
                ? tr('Visad', 'Revealed')
                : item.status === 'fail'
                  ? tr('Öva igen', 'Try again')
                  : tr('Kvar', 'Pending')
          "
        >
          <Check v-if="item.status === 'pass'" />
          <X v-else-if="item.status === 'fail'" />
          <CircleHelp v-else-if="item.status === 'hint'" />
          <span v-else>{{ i + 1 }}</span>
        </div>
      </div>
      <small>{{
        tr(
          'Alla färger och tempon · Nytt pass vid midnatt i Stockholm',
          'All colours and speeds · Resets at midnight in Stockholm',
        )
      }}</small>
    </div>
  </section>
</template>
<style scoped>
.daily-card {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(210px, 1fr);
  align-items: center;
  gap: clamp(20px, 4vw, 48px);
  padding: clamp(22px, 3vw, 34px);
  background: radial-gradient(ellipse at 86% 28%, #2c7264, transparent 58%), #133b3e;
  color: #fffefa;
  border-radius: 20px;
}
.daily-intro {
  display: grid;
  justify-items: start;
  gap: 12px;
  overflow-wrap: anywhere;
}
.eyebrow,
.daily-score .row span {
  color: #ffda92;
  margin: 0;
}
h2 {
  font-size: clamp(1.55rem, 2.7vw, 2rem);
}
.daily-intro p,
.daily-score small {
  color: #e0efea;
  line-height: 1.55;
}
.daily-intro button {
  margin-top: 5px;
}
.daily-score {
  display: grid;
  gap: 15px;
  min-width: 0;
  background: #0e363bb3;
  border: 1px solid #e0efea42;
  padding: 20px;
  border-radius: 16px;
}
.daily-score strong,
.daily-score .row span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 800;
  font-size: 1.08rem;
}
.daily-score .row span svg {
  fill: currentColor;
  width: 16px;
}
.stages {
  display: flex;
  gap: 8px;
}
.stages > div {
  display: grid;
  place-items: center;
  flex: 1;
  background: #ffffff18;
  color: #fff;
  height: 44px;
  border-radius: 10px;
  font-weight: 800;
}
.stages .pass {
  background: #96e0bb;
  color: #0f4538;
}
.stages .fail {
  background: #ffc3aa;
  color: #6b2613;
}
.stages .hint {
  background: #ebdcc3;
  color: #4f402a;
}
.stages svg {
  stroke-width: 2.5;
}
@media (max-width: 740px) {
  .daily-card {
    grid-template-columns: 1fr;
    gap: 16px;
    padding: 20px;
  }
  .daily-score {
    background: transparent;
    border: 0;
    border-top: 1px solid #ffffff36;
    border-radius: 0;
    padding: 14px 0 0;
    gap: 12px;
  }
  .daily-intro button {
    width: 100%;
    margin: 0;
    padding: 12px;
  }
  .stages > div {
    height: 30px;
  }
  .daily-score small {
    font-size: 0.77rem;
  }
}
</style>
