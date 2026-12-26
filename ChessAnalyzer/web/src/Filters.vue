<script setup>
import { ref } from 'vue'
import { Search, SlidersHorizontal } from '@lucide/vue'
import { filters as f } from './api.js'
const more = ref(!!(f.from || f.to || f.min || f.max || f.event || f.opening))
function reset() {
  for (const k in f) f[k] = ''
  more.value = false
}
</script>
<template>
  <div class="filters">
    <label class="search"
      ><Search /><input
        placeholder="Sök spelare, öppning eller tävling"
        type="search"
        aria-label="Sök partier"
        v-model="f.search"
    /></label>
    <select v-if="f.player" v-model="f.side" aria-label="Färg">
      <option value="">Båda färger</option>
      <option value="w">Som vit</option>
      <option value="b">Som svart</option>
    </select>
    <select v-model="f.speed" aria-label="Tempo">
      <option value="">Alla tempon</option>
      <option value="bullet">Bullet</option>
      <option value="blitz">Blitz</option>
      <option value="rapid">Rapid</option>
      <option value="daily">Dagligt</option>
    </select>
    <select v-model="f.days" aria-label="Period" @change="f.from = f.to = ''">
      <option value="">All tid</option>
      <option value="30">30 dagar</option>
      <option value="90">90 dagar</option>
      <option value="365">Ett år</option>
    </select>
    <button @click="more = !more" :aria-expanded="more"><SlidersHorizontal />Filter</button>
  </div>
  <div class="row advanced" v-if="more">
    <label>Från<input type="date" v-model="f.from" @input="f.days = ''" /></label
    ><label>Till<input type="date" v-model="f.to" @input="f.days = ''" /></label>
    <label>Min rating<input v-model="f.min" type="number" min="0" /></label
    ><label>Max rating<input v-model="f.max" type="number" min="0" /></label>
    <label>Öppning<input v-model="f.opening" /></label><label>Tävling<input v-model="f.event" /></label>
    <button @click="reset">Rensa allt</button>
  </div>
</template>
