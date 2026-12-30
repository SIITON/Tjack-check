<script setup>
import { computed } from 'vue'
import { Chess } from 'chess.js'
import sprite from 'cm-chessboard/assets/pieces/standard.svg?url'

const props = defineProps(['line', 'fen', 'side'])
const pieces = computed(() => {
  const b = new Chess(props.fen)
  let last
  for (const san of props.line?.split(' ') || []) last = b.move(san, { strict: true })
  return b
    .board()
    .flat()
    .filter(Boolean)
    .map((p) => ({
      x: (props.side === 'b' ? 104 - p.square.charCodeAt(0) : p.square.charCodeAt(0) - 97) * 40,
      y: (props.side === 'b' ? Number(p.square[1]) - 1 : 8 - Number(p.square[1])) * 40,
      last: p.square === last?.to,
      icon: sprite + '#' + p.color + p.type,
    }))
})
</script>
<template>
  <svg class="diagram" viewBox="0 0 320 320" aria-hidden="true">
    <g v-for="p in pieces" :key="p.x + '-' + p.y" :transform="'translate(' + p.x + ',' + p.y + ')'">
      <rect v-if="p.last" width="40" height="40" fill="#ffce6d" />
      <use :href="p.icon" />
    </g>
  </svg>
</template>
<style scoped>
.diagram {
  width: 100px;
  height: 100px;
  border-radius: 6px;
  background: conic-gradient(#819a9e 25%, #f6f0dc 0 50%, #819a9e 0 75%, #f6f0dc 0) 0 0/25% 25%;
  box-shadow: 0 0 0 1px #19343618;
}
</style>
