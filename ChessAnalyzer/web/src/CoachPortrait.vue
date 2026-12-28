<script setup>
import { computed } from 'vue'
import { coachFor } from './coaches.js'
const props = defineProps({ elo: Number })
const c = computed(() => coachFor(props.elo))
</script>
<template>
  <svg
    class="portrait"
    viewBox="0 0 96 96"
    aria-hidden="true"
    fill="#192f37"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <circle cx="48" cy="48" r="46" :fill="c.bg" />
    <path d="M17 81Q20 56 48 52Q76 56 79 81Q48 107 17 81" :fill="c.fur" />
    <path d="M28 89Q31 59 48 61Q65 59 68 89Q48 98 28 89" :fill="c.light" />
    <g v-if="elo === 600">
      <path d="M10 55Q10 19 48 26Q86 19 86 55Q86 76 48 76Q10 76 10 55" :fill="c.fur" />
      <ellipse cx="48" cy="61" rx="33" ry="15" :fill="c.light" />
      <g v-for="x in [29, 67]" :key="x">
        <circle :cx="x" cy="31" r="16" :fill="c.fur" />
        <circle :cx="x" cy="31" r="11" fill="#fffef0" />
        <circle :cx="x" cy="32" r="7" />
        <circle :cx="x - 2" cy="29" r="2" fill="white" />
        <ellipse :cx="x" cy="51" rx="6" ry="3" fill="#ec9782" />
      </g>
      <path d="M37 54Q48 65 59 54" stroke="#193436" stroke-width="3" fill="none" />
      <path d="M42 45l1 -2 M54 45l-1 -2" stroke="#45704a" stroke-width="3" />
    </g>
    <g v-else-if="elo === 1400">
      <g v-for="x in [24, 72]" :key="x">
        <circle :cx="x" cy="26" r="14" :fill="c.fur" />
        <circle :cx="x" cy="27" r="8" fill="#744b44" />
      </g>
      <rect x="13" y="21" width="70" height="57" rx="27" :fill="c.fur" />
      <ellipse cx="48" cy="61" rx="20" ry="14" :fill="c.light" />
      <circle cx="30" cy="46" r="4" />
      <circle cx="66" cy="46" r="4" />
      <path d="M39 54Q48 50 57 54Q54 64 48 64Q42 64 39 54" />
      <path d="M40 66Q48 71 56 66" fill="none" stroke="#192f37" stroke-width="2.5" />
      <path d="M24 37l10 1 M62 38l10 -1" stroke="#633e3b" stroke-width="3" />
    </g>
    <g v-else-if="elo === 1000 || elo === 2200">
      <path
        d="M14 48L12 10Q27 12 38 26Q48 23 58 26Q69 12 84 10L82 48L90 58Q67 65 48 80Q29 65 6 58Z"
        :fill="c.fur"
      />
      <path d="M19 18L32 29L21 36ZM77 18L64 29L75 36Z" fill="#6c3e42" />
      <path d="M8 57Q31 40 48 64Q65 40 88 57Q60 76 48 80Q36 76 8 57" :fill="c.light" />
      <path
        v-if="elo === 2200"
        d="M17 41L42 46L34 57L20 55ZM79 41L54 46L62 57L76 55Z"
        fill="#1e374e"
      />
      <g v-for="x in [31, 65]" :key="x">
        <ellipse :cx="x" cy="48" rx="4" ry="5" :fill="elo === 2200 ? '#ffe186' : '#192f37'" />
        <circle :cx="x - 1" cy="46" r="1.5" fill="white" />
      </g>
      <path d="M40 62Q48 59 56 62L48 70Z" />
      <path d="M29 79L48 86L67 79V92L48 86L29 92Z" fill="#235555" />
    </g>
    <g v-else>
      <path d="M14 50L8 16L32 24Q48 16 64 24L88 16L82 50Q82 76 48 80Q14 76 14 50" :fill="c.fur" />
      <path d="M48 43Q16 17 15 51Q15 72 48 77Q81 72 81 51Q80 17 48 43" :fill="c.light" />
      <g v-for="x in [32, 64]" :key="x">
        <circle :cx="x" cy="49" r="12" fill="#fffcec" />
        <circle :cx="x" cy="49" r="8.5" />
        <circle :cx="x - 2" cy="46" r="3" fill="white" />
      </g>
      <path d="M41 59L48 55L55 59L48 68Z" fill="#dd821c" />
      <path d="M13 30L42 40M83 30L54 40" :stroke="c.fur" stroke-width="6" />
      <path
        v-if="elo === 2600"
        d="M34 22L30 7L42 14L48 3L54 14L66 7L62 22Z"
        fill="#f3bf52"
        stroke="#935922"
        stroke-width="1.5"
      />
    </g>
  </svg>
</template>
<style scoped>
.portrait {
  width: var(--size, 56px);
  height: var(--size, 56px);
  display: block;
  flex-shrink: 0;
}
</style>
