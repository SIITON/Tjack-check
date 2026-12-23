<script setup>
import { computed, ref, watch } from 'vue'
import { Chess } from 'chess.js'
import sprite from 'cm-chessboard/assets/pieces/standard.svg?url'
const props = defineProps({ fen: String, side: String, last: String, interactive: Boolean })
const emit = defineEmits(['move'])
const selected = ref(''),
  choices = ref([])
const board = computed(() => new Chess(props.fen))
const squares = computed(() => {
  const all = board.value
    .board()
    .flat()
    .map((p, i) => ({
      name: 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)),
      p,
      dark: ((i % 8) + Math.floor(i / 8)) % 2 === 1,
    }))
  return props.side === 'b' ? all.reverse() : all
})
const names = { k: 'kung', q: 'dam', r: 'torn', b: 'löpare', n: 'springare', p: 'bonde' }
const legal = computed(() =>
  selected.value ? board.value.moves({ square: selected.value, verbose: true }) : [],
)
watch(
  () => props.fen,
  () => {
    selected.value = ''
    choices.value = []
  },
)
function tap(s) {
  if (!props.interactive) return
  const to = legal.value.filter((m) => m.to === s.name)
  if (to.length > 1) choices.value = to
  else if (to.length === 1) {
    emit('move', to[0].lan)
    selected.value = ''
  } else selected.value = selected.value !== s.name && s.p?.color === board.value.turn() ? s.name : ''
}
</script>
<template>
  <div class="board" role="group" aria-label="Schackbräde">
    <component
      :is="interactive ? 'button' : 'div'"
      v-for="(s, i) in squares"
      :key="s.name"
      class="square"
      :role="interactive ? undefined : 'img'"
      :aria-label="
        s.name + ' ' + (s.p ? (s.p.color === 'w' ? 'vit ' : 'svart ') + names[s.p.type] : 'tom')
      "
      :class="{
        dark: s.dark,
        lit: last?.includes(s.name) || selected === s.name,
        legal: legal.some((m) => m.to === s.name),
      }"
      @click="tap(s)"
    >
      <small v-if="i % 8 === 0" aria-hidden="true" class="rank" :data-coordinate="s.name[1]"></small>
      <svg v-if="s.p" viewBox="0 0 40 40" aria-hidden="true">
        <use :href="sprite + '#' + s.p.color + s.p.type" />
      </svg>
      <small v-if="i >= 56" aria-hidden="true" class="file" :data-coordinate="s.name[0]"></small>
    </component>
    <div class="promotion" v-if="choices.length">
      Promovera till
      <button
        v-for="m in choices"
        :key="m.promotion"
        @click="
          emit('move', m.lan);
          choices = []
        "
      >
        {{ names[m.promotion] }}
      </button>
      <button @click="choices = []">Avbryt</button>
    </div>
  </div>
</template>
