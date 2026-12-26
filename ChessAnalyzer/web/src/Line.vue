<script setup>
defineProps(['line', 'title', 'active'])
defineEmits(['select'])
</script>
<template>
  <div v-if="line?.san" class="variation">
    <strong>{{ title }}</strong>
    <div>
      <button
        v-for="(san, i) in line.san"
        :class="{ chosen: active === i + 1 }"
        :key="i"
        @click="$emit('select', line, i + 1)"
      >
        {{ san }}
      </button>
    </div>
  </div>
</template>
