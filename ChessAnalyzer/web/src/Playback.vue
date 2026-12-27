<script setup>
import { onUnmounted, ref, computed, watch } from 'vue'
import { ChevronLeft, ChevronRight, Pause, Play, X } from '@lucide/vue'
const props = defineProps(['route', 'step'])
const emit = defineEmits(['step', 'exit'])
const end = computed(() => props.route.steps.length - 1)
const playing = ref(false)
let timer
function stop() {
  clearInterval(timer)
  playing.value = false
}
function seek(k) {
  stop()
  emit('step', k)
}
function toggle() {
  if (playing.value) return stop()
  if (props.step === end.value) emit('step', 0)
  playing.value = true
  timer = setInterval(() => {
    if (props.step + 1 >= end.value) stop()
    emit('step', Math.min(end.value, props.step + 1))
  }, 1700)
}
watch(() => props.route, stop)
onUnmounted(stop)
</script>
<template>
  <div class="playback">
    <div class="row spread">
      <strong>{{ $t(route.name) }} · {{ step }} / {{ end }}</strong>
      <button class="link" @click="emit('exit')"><X /> {{ $t('Stäng variant') }}</button>
    </div>
    <p aria-live="polite">
      {{ step ? route.steps[step].text : $t('Före draget ·') + ' ' + route.steps[1].text }}
    </p>
    <div class="controls">
      <button :disabled="step === 0" :aria-label="$t('Bakåt i varianten')" @click="seek(step - 1)">
        <ChevronLeft />
      </button>
      <button class="primary" @click="toggle">
        <component :is="playing ? Pause : Play" />{{ playing ? $t('Pausa') : $t('Spela upp') }}
      </button>
      <button
        :disabled="step === end"
        :aria-label="$t('Framåt i varianten')"
        @click="seek(step + 1)"
      >
        <ChevronRight />
      </button>
    </div>
  </div>
</template>
