<script setup>
import { computed } from 'vue'
import { series } from '../../shared/calc.js'
const props = defineProps(['scores', 'index', 'count'])
const emit = defineEmits(['select'])
const points = computed(() => series(props.scores))
function scrub(e) {
  if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
  else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
  const rect = e.currentTarget.getBoundingClientRect()
  emit(
    'select',
    Math.max(
      0,
      Math.min(props.count, Math.round(((e.clientX - rect.left) * props.count) / rect.width)),
    ),
  )
}
const x = (i) => (i * 1000) / props.count
</script>
<template>
  <div class="graph">
    <svg
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      @pointerdown="scrub"
      @pointermove="scrub"
      aria-hidden="true"
    >
      <rect width="1000" height="50" fill="#f3efe3" />
      <rect y="50" width="1000" height="50" fill="#ced9df" />
      <path
        :d="
          points.map((p, i) => (p ? (points[i - 1] ? 'L' : 'M') + x(i) + ' ' + p.y : '')).join(' ')
        "
        fill="none"
        stroke="#226059"
        stroke-width="3"
        vector-effect="non-scaling-stroke"
      />
      <template v-for="(s, i) in scores" :key="i">
        <circle
          v-if="s?.kind === 'mate'"
          :cx="x(i)"
          :cy="s.white > 0 ? 7 : 93"
          r="6"
          fill="#b14e28"
        />
      </template>
      <path
        :d="'M' + x(index) + ' 0v100'"
        stroke="#c65531"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <input
      type="range"
      min="0"
      :max="count"
      :value="index"
      :aria-label="$t('Välj halvdrag i grafen')"
      @input="emit('select', +$event.target.value)"
    />
  </div>
</template>
