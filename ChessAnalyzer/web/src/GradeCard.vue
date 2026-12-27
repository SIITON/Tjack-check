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
          >{{ good }} <small>{{ $t('av') }} {{ covered - counts.other }}</small></strong
        ><span>{{ $t('Bra eller bättre inkl. bokdrag') }}</span>
      </div>
      <div v-if="longest != null">
        <strong>{{ longest }}</strong><span>{{ $t('Längsta svit') }}</span>
      </div>
      <div v-else>
        <strong>{{ counts.mistake + counts.blunder }}</strong><span>{{
          $t('Misstag & blundrar')
        }}</span>
      </div>
    </div>
    <div class="grade-bar" aria-hidden="true">
      <template v-for="(_, key) in grades" :key="key">
        <i v-if="counts[key]" :class="'g-' + key" :style="{ flex: counts[key] }"></i>
      </template>
    </div>
    <div class="row spread grade-heading">
      <strong>{{ $t('Dragbetyg') }}</strong><small
        >{{ covered }} / {{ total }} {{ $t('bedömda') }}</small
      >
    </div>
    <div class="grade-grid">
      <button
        v-for="([name, mark], key) in grades"
        :key="key"
        :class="['g-' + key, 'grade-choice']"
        :disabled="!counts[key]"
        :aria-label="$t(name) + ' · ' + counts[key]"
        @click="$emit('pick', key)"
      >
        <span class="grade-mark" aria-hidden="true"
          ><BookOpen v-if="key === 'book'" /><template v-else>{{ mark }}</template></span
        >
        {{ $t(name) }} <b>{{ counts[key] }}</b><ChevronRight v-if="counts[key]" />
      </button>
    </div>
    <small>{{
      archive
        ? $t('Välj ett betyg för att öppna det senaste exemplet.')
        : $t('Välj ett betyg för att se dragen på brädet.')
    }}</small>
    <details class="grade-guide">
      <summary><CircleHelp /> {{ $t('Så bedöms dragen') }}</summary>
      <p v-for="([name, , why], key) in grades" :key="key">
        <strong>{{ $t(name) }}</strong> · {{ $t(why) }}
      </p>
      <p>
        {{
          $t(
            'Efterdrags egna uppskattningar. En djupkontroll kan ändra betyget. Bokdrag räknas en gång. Övrigt ingår inte i andelen bra drag.',
          )
        }}
      </p>
    </details>
  </div>
</template>
