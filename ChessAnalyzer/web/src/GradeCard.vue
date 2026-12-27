<script setup>
import { computed } from 'vue'
import { grades, positive } from '../../shared/decisions.js'
import { BookOpen, ChevronRight, CircleHelp } from '@lucide/vue'
const props = defineProps(['counts', 'covered', 'total', 'longest', 'archive'])
defineEmits(['pick'])
const good = computed(() => positive.reduce((n, k) => n + props.counts[k], 0))
</script>
<template>
  <div class="grade-card">
    <div class="grade-summary">
      <div>
        <strong
          >{{ good }} <small>av {{ covered - counts.other }}</small></strong
        ><span>Bra eller bättre inkl. bokdrag</span>
      </div>
      <div v-if="longest != null">
        <strong>{{ longest }}</strong
        ><span>Längsta svit</span>
      </div>
      <div v-else>
        <strong>{{ counts.mistake + counts.blunder }}</strong
        ><span>Misstag &amp; blundrar</span>
      </div>
    </div>
    <div class="grade-bar" aria-hidden="true">
      <template v-for="(_, key) in grades" :key="key">
        <i v-if="counts[key]" :class="'g-' + key" :style="{ flex: counts[key] }"></i>
      </template>
    </div>
    <div class="row spread grade-heading">
      <strong>Dragbetyg</strong><small>{{ covered }} / {{ total }} bedömda</small>
    </div>
    <div class="grade-grid">
      <button
        v-for="([name, mark], key) in grades"
        :key="key"
        :class="['g-' + key, 'grade-choice']"
        :disabled="!counts[key]"
        :aria-label="name + ' · ' + counts[key]"
        @click="$emit('pick', key)"
      >
        <span class="grade-mark" aria-hidden="true"
          ><BookOpen v-if="key === 'book'" /><template v-else>{{ mark }}</template></span
        >
        {{ name }} <b>{{ counts[key] }}</b><ChevronRight v-if="counts[key]" />
      </button>
    </div>
    <small>{{
      archive
        ? 'Välj ett betyg för att öppna det senaste exemplet.'
        : 'Välj ett betyg för att se dragen på brädet.'
    }}</small>
    <details class="grade-guide">
      <summary><CircleHelp /> Så bedöms dragen</summary>
      <p v-for="([name, , why], key) in grades" :key="key">
        <strong>{{ name }}</strong> · {{ why }}
      </p>
      <p>
        Efterdrags egna uppskattningar. En djupkontroll kan ändra betyget. Bokdrag räknas en gång.
        Övrigt ingår inte i andelen bra drag.
      </p>
    </details>
  </div>
</template>
