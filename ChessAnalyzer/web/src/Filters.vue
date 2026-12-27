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
        :placeholder="$t('Sök spelare, öppning eller tävling')"
        type="search"
        :aria-label="$t('Sök partier')"
        v-model="f.search"
    /></label>
    <select v-if="f.player" v-model="f.side" :aria-label="$t('Färg')">
      <option value="">{{ $t('Båda färger') }}</option>
      <option value="w">{{ $t('Som vit') }}</option>
      <option value="b">{{ $t('Som svart') }}</option>
    </select>
    <select v-model="f.speed" :aria-label="$t('Tempo')">
      <option value="">{{ $t('Alla tempon') }}</option>
      <option value="bullet">Bullet</option>
      <option value="blitz">Blitz</option>
      <option value="rapid">Rapid</option>
      <option value="daily">{{ $t('Dagligt') }}</option>
    </select>
    <select v-model="f.days" aria-label="Period" @change="f.from = f.to = ''">
      <option value="">{{ $t('All tid') }}</option>
      <option value="30">{{ $t('30 dagar') }}</option>
      <option value="90">{{ $t('90 dagar') }}</option>
      <option value="365">{{ $t('Ett år') }}</option>
    </select>
    <button @click="more = !more" :aria-expanded="more">
      <SlidersHorizontal />{{ $t('Filter') }}
    </button>
  </div>
  <div class="row advanced" v-if="more">
    <label>{{ $t('Från') }}<input type="date" v-model="f.from" @input="f.days = ''" /></label
    ><label>{{ $t('Till') }}<input type="date" v-model="f.to" @input="f.days = ''" /></label>
    <label>Min rating<input v-model="f.min" type="number" min="0" /></label
    ><label>Max rating<input v-model="f.max" type="number" min="0" /></label>
    <label>{{ $t('Öppning') }}<input v-model="f.opening" /></label
    ><label>{{ $t('Tävling') }}<input v-model="f.event" /></label>
    <button @click="reset">{{ $t('Rensa allt') }}</button>
  </div>
</template>
