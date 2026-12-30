<script setup>
import { computed } from 'vue'
import { TrendingUp } from '@lucide/vue'
import { tr } from './i18n.js'
import { percent } from './api.js'
import { coachFor, phaseName } from './coaches.js'
import GradeCard from './GradeCard.vue'
const props = defineProps(['game', 'odds', 'index'])
const emit = defineEmits(['show', 'seek'])
const side = defineModel('side')
const own = computed(() =>
  props.game.turns.map((m, i) => ({ ...m, i })).filter((m) => m.mover === side.value),
)
const total = computed(() => props.game.report[side.value])
const phases = computed(() =>
  ['opening', 'middle', 'end']
    .map((key) => {
      const moves = own.value.filter((m) => m.phase === key)
      return {
        key,
        n: moves.length,
        misses: moves.filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.grade)),
      }
    })
    .filter((group) => group.n),
)
function pick(grade) {
  const moves = own.value.filter((m) => m.grade === grade)
  const target = moves.find((m) => m.i + 1 > props.index) || moves[0]
  if (target) emit('show', target.i + 1)
}
const weights = computed(() =>
  [props.game.initial, ...props.game.turns.map((m) => m.wdl)].map(
    ([w, d, b]) => ((side.value === 'w' ? w : b) + d / 2) / 10,
  ),
)
const points = computed(() =>
  weights.value.map((p, i) => (i * 400) / props.game.ply + ',' + (100 - p)).join(' '),
)
function seek(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  emit('seek', Math.round((props.game.ply * (e.clientX - rect.left)) / rect.width))
}
</script>
<template>
  <section class="panel stack coach-report">
    <h3>{{ tr('Partirapport', 'Game report') }}</h3>
    <div class="players">
      <button
        v-for="s in [game.side, game.side === 'w' ? 'b' : 'w']"
        :key="s"
        :aria-pressed="side === s"
        @click="side = s"
      >
        <i :class="['side', s]" />{{ s === game.side ? tr('Du', 'You') : coachFor(game.elo).name }}
      </button>
    </div>
    <template v-if="odds && game.ply">
      <div class="row spread">
        <small class="row"><TrendingUp />{{ tr('Förväntad poäng', 'Expected score') }}</small
        ><b>{{ percent(weights[index] / 100) }}</b>
      </div>
      <svg viewBox="0 -6 400 112" class="scoreline" @click="seek" aria-hidden="true">
        <polygon :points="'0,100 ' + points + ' 400,100'" fill="#b9ddcf" />
        <path d="M0 50H400" stroke="#698984" stroke-dasharray="4 5" />
        <polyline :points="points" fill="none" stroke="#0c6a5a" stroke-width="3" />
        <path :d="'M' + (index * 400) / game.ply + ' 0v100'" stroke="#a65613" stroke-width="4" />
        <circle
          :cx="Math.max(5, Math.min(395, (index * 400) / game.ply))"
          :cy="100 - weights[index]"
          r="5"
          fill="#b14b16"
          stroke="white"
          stroke-width="2"
        />
      </svg>
      <input
        type="range"
        min="0"
        :max="game.ply"
        :value="index"
        @input="emit('seek', Number($event.target.value))"
        :aria-label="tr('Gå till drag', 'Go to move')"
      />
      <small>{{
        tr('Vinstchans plus halva remichansen.', 'Win chance plus half the draw chance.')
      }}</small>
    </template>
    <GradeCard v-if="total.total" v-bind="total" @pick="pick" />
    <p v-else>{{ tr('Inga spelade drag för vald färg.', 'No moves played by this side.') }}</p>
    <small v-if="total.counts.blunder">{{
      tr(
        'I träningspartier räknas även remi i stället för en tvingande matt som en blunder.',
        'In training, giving up a forced mate for an immediate draw also counts as a blunder.',
      )
    }}</small>
    <div class="phase" v-for="p in phases" :key="p.key">
      <b>{{ phaseName(p.key) }}</b>
      <span>{{ p.n }} {{ tr('drag', p.n === 1 ? 'move' : 'moves') }}</span>
      <button class="link" v-if="p.misses.length" @click="emit('show', p.misses[0].i + 1)">
        {{ p.misses.length }} {{ tr('att granska', 'to review') }} →
      </button>
    </div>
  </section>
</template>
<style scoped>
.coach-report {
  container-type: inline-size;
}
.players {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.players [aria-pressed='true'] {
  background: #e2f1e9;
  color: #0b5b51;
  border-color: var(--teal);
}
.scoreline {
  border-radius: 8px;
  background: #f3f2eb;
  width: 100%;
  cursor: crosshair;
  height: auto;
}
input[type='range'] {
  width: 100%;
  min-height: 20px;
  padding: 0;
  accent-color: var(--teal);
  margin-top: -9px;
}
.phase {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.86rem;
  border-top: 1px solid var(--rule);
  flex-wrap: wrap;
}
.phase button {
  margin-left: auto;
}
@container (max-width:335px) {
  :deep(.grade-choice) {
    font-size: 0.77rem;
    gap: 4px;
    padding-inline: 5px;
  }
  :deep(.grade-choice > svg) {
    display: none;
  }
}
</style>
