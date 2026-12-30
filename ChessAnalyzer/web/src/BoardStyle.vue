<script setup>
import { ref } from 'vue'
import { Palette, Check } from '@lucide/vue'
import { tr } from './i18n.js'

const themes = [
  ['jade', '#42796e', 'Jade', 'Jade'],
  ['slate', '#607889', 'Skiffer', 'Slate'],
  ['cocoa', '#986e53', 'Valnöt', 'Walnut'],
  ['iris', '#786b98', 'Iris', 'Iris'],
]
const palette = ref()
function choose(key) {
  current.value = key
  document.documentElement.dataset.board = key
  try {
    localStorage.setItem('efterdrag-board', key)
  } catch {}
  palette.value.open = false
  palette.value.querySelector('summary').focus()
}
const current = ref(document.documentElement.dataset.board || 'jade')
</script>
<template>
  <details
    ref="palette"
    @focusout="
      (e) => {
        if (!palette.contains(e.relatedTarget)) palette.open = false
      }
    "
    @keydown.esc="palette.open = false"
  >
    <summary
      class="icon"
      :title="tr('Brädfärg', 'Board colour')"
      :aria-label="tr('Brädfärg', 'Board colour')"
    >
      <Palette />
    </summary>
    <div>
      <button
        v-for="[key, colour, sv, en] in themes"
        :key="key"
        :aria-pressed="current === key"
        @click="choose(key)"
      >
        <i :style="{ background: colour }" />{{ tr(sv, en) }}<Check v-if="current === key" />
      </button>
    </div>
  </details>
</template>
<style scoped>
details {
  position: relative;
}
summary {
  display: grid;
  place-items: center;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover,
details[open] summary {
  background: #e5ebe4;
  border-radius: 12px;
}
div {
  display: grid;
  gap: 4px;
  padding: 7px;
  position: absolute;
  top: 100%;
  right: 0;
  min-width: 165px;
  border-radius: 15px;
  z-index: 10;
  background: var(--paper);
  box-shadow: 0 12px 40px #173a3740;
  border: 1px solid var(--rule);
}
button {
  border: none;
  justify-content: flex-start;
}
button[aria-pressed='true'] {
  background: #e2eee7;
  color: var(--teal);
}
i {
  width: 24px;
  height: 24px;
  border-radius: 7px;
}
button svg {
  margin-left: auto;
}
</style>
