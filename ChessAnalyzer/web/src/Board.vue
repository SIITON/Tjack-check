<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { Chess } from 'chess.js'
import sprite from 'cm-chessboard/assets/pieces/standard.svg?url'
import { arrowGeometry, grades } from '../../shared/decisions.js'
import { travel, animateBoard } from './boardMotion.js'
const props = defineProps({
  fen: String,
  side: String,
  last: String,
  interactive: Boolean,
  arrow: String,
  tone: String,
  grade: String,
  targets: Array,
})
const arrowPath = computed(() => {
  if (!props.arrow || props.interactive) return
  const { x, y, distance, angle } = arrowGeometry(props.arrow, props.side)
  const tip = distance - 12,
    neck = tip - 33
  return {
    transform: `translate(${x} ${y}) rotate(${angle})`,
    d: `M17 -9 H${neck} V-25 L${tip} 0 L${neck} 25 V9 H17 Z`,
  }
})
const emit = defineEmits(['move'])
const surface = ref(),
  hover = ref('')
let pointer,
  dropped,
  suppress = false
function begin(e, s) {
  suppress = false
  if (
    !props.interactive ||
    choices.value.length ||
    !e.isPrimary ||
    e.button !== 0 ||
    s.p?.color !== board.value.turn()
  )
    return
  const cell = e.currentTarget
  cell.setPointerCapture(e.pointerId)
  pointer = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    src: s.name,
    cell,
    piece: cell.querySelector('svg'),
  }
}
function drag(e) {
  if (pointer?.id !== e.pointerId) return
  const dx = e.clientX - pointer.x,
    dy = e.clientY - pointer.y
  if (!pointer.active && Math.hypot(dx, dy) < 6) return
  selected.value = pointer.src
  pointer.active = true
  pointer.cell.classList.add('lifting')
  pointer.piece.style.transform = `translate(${dx}px,${dy}px) scale(1.14)`
  const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-square]')
  hover.value = surface.value.contains(cell) ? cell.dataset.square : ''
}
function cancel() {
  if (pointer) {
    pointer.cell.classList.remove('lifting')
    pointer.piece.style.transform = ''
    if (pointer.active) selected.value = ''
  }
  pointer = null
  hover.value = ''
}
function end(e) {
  if (pointer?.id !== e.pointerId) return
  if (!pointer.active) return cancel()
  const dst = hover.value,
    src = pointer.src
  const legalDrop = legal.value.some((m) => m.to === dst)
  cancel()
  suppress = true
  if (legalDrop) {
    selected.value = src
    dropped = dst
    tap(squares.value.find((s) => s.name === dst))
    nextTick(() => {
      dropped = null
    })
  }
}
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
  (after, before) => {
    cancel()
    selected.value = ''
    choices.value = []
    if (!surface.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const route = travel(before, after)
    if (!route) return
    const captured =
      route.capture &&
      surface.value.querySelector('[data-square="' + route.capture + '"] svg')?.cloneNode(true)
    const drop = dropped
    nextTick(() => {
      if (surface.value && props.fen === after) animateBoard(surface.value, route, drop, captured)
    })
  },
)
watch(
  () => [props.interactive, props.side],
  () => {
    cancel()
    selected.value = ''
    choices.value = []
  },
)
function click(e, s) {
  if (!suppress || !e.detail) tap(s)
  suppress = false
}
function promote(m) {
  choices.value = []
  selected.value = ''
  emit('move', m.lan)
}
function tap(s) {
  if (!props.interactive || choices.value.length) return
  const to = legal.value.filter((m) => m.to === s.name)
  if (to.length > 1) choices.value = to
  else if (to.length === 1) {
    emit('move', to[0].lan)
    selected.value = ''
  } else
    selected.value = selected.value !== s.name && s.p?.color === board.value.turn() ? s.name : ''
}
</script>
<template>
  <div
    ref="surface"
    class="board"
    role="group"
    :aria-label="$t('Schackbräde')"
    @pointermove="drag"
    @pointerup="end"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
  >
    <component
      :is="interactive ? 'button' : 'div'"
      v-for="(s, i) in squares"
      :key="s.name"
      class="square"
      :data-square="s.name"
      @pointerdown="begin($event, s)"
      :role="interactive ? undefined : 'img'"
      :aria-label="
        s.name +
        ' ' +
        (s.p
          ? (s.p.color === 'w' ? $t('vit') + ' ' : $t('svart') + ' ') + $t(names[s.p.type])
          : $t('tom'))
      "
      :class="{
        dark: s.dark,
        checked: s.p?.type === 'k' && s.p.color === board.turn() && board.isCheck(),
        lit: last?.includes(s.name) || selected === s.name,
        legal: legal.some((m) => m.to === s.name),
        target: targets?.includes(s.name),
        movable: interactive && s.p?.color === board.turn(),
        held: selected === s.name,
        over: hover === s.name,
        occupied: !!s.p,
      }"
      @click="click($event, s)"
    >
      <small
        v-if="i % 8 === 0"
        aria-hidden="true"
        class="rank"
        :data-coordinate="s.name[1]"
      ></small>
      <svg v-if="s.p" viewBox="0 0 40 40" aria-hidden="true">
        <use :href="sprite + '#' + s.p.color + s.p.type" />
      </svg>
      <small v-if="i >= 56" aria-hidden="true" class="file" :data-coordinate="s.name[0]"></small>
      <span
        v-if="grade && !interactive && last?.slice(2, 4) === s.name"
        :class="['grade-mark', 'on-square', 'g-' + grade]"
        aria-hidden="true"
        >{{ grades[grade][1] }}</span
      >
    </component>
    <svg v-if="arrowPath" viewBox="0 0 800 800" aria-hidden="true" :class="['board-arrow', tone]">
      <g :transform="arrowPath.transform">
        <circle r="13" />
        <path :d="arrowPath.d" />
      </g>
    </svg>
    <div class="promotion" v-if="choices.length">
      {{ $t('Promovera till') }}
      <button v-for="m in choices" :key="m.promotion" @click="promote(m)">
        {{ $t(names[m.promotion]) }}
      </button>
      <button @click="choices = []">{{ $t('Avbryt') }}</button>
    </div>
  </div>
</template>
<style scoped>
.board {
  isolation: isolate;
  -webkit-tap-highlight-color: transparent;
}
.board .square {
  background: var(--light-tile, #f1ebd9);
}
.board .square.dark {
  background: var(--dark-tile, #607889);
}
.board .square.lit {
  background: #fee299;
}
.board .square.lit.dark {
  background: #d6ad58;
}
.board .square.checked {
  background: radial-gradient(circle, #ffe5a4 10%, #ee856c 54%, #b22e18);
}
.square.movable {
  touch-action: none;
  cursor: grab;
}
.square.lifting {
  cursor: grabbing;
}
.square.lifting svg {
  z-index: 6;
  filter: drop-shadow(0 5px 5px #142f3a77);
}
.square svg,
.square small {
  pointer-events: none;
}
.square.held {
  box-shadow: inset 0 0 0 3px #ffffff90;
}
.square.legal.occupied:not(.target):after {
  inset: 5%;
  background: none;
  border: max(3px, 0.85cqw) solid #d45d32;
  box-shadow: 0 0 0 2px #ffffffaa;
}
.square.over.legal {
  box-shadow: inset 0 0 0 4px #ffb32f;
}
.promotion {
  z-index: 8;
  box-shadow: 0 8px 26px #142f3a55;
}
.board-arrow {
  z-index: 2;
}
.grade-mark.on-square {
  z-index: 3;
}
@media (prefers-reduced-motion: no-preference) {
  .square.legal:not(.target):after {
    animation: appear 0.14s ease-out;
  }
  .board-arrow {
    animation: appear 0.18s ease-out;
  }
  .square {
    transition: background-color 0.19s ease-out;
  }
  .on-square {
    animation: appear 0.25s ease-out;
  }
}
@keyframes appear {
  from {
    opacity: 0;
    transform: scale(0.88);
  }
}
</style>
