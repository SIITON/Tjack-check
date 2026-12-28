<script setup>
import { onMounted, ref, watch } from 'vue'
import { Flame, Check, ArrowRight, Target, Sparkles } from '@lucide/vue'
import { api, settings } from './api.js'
const props = defineProps(['attempt', 'archive'])
const progress = ref(null),
  earned = ref(0)
const weekdays = ['Sö', 'Må', 'Ti', 'On', 'To', 'Fr', 'Lö']
async function update() {
  const p = await api('practice/progress')
  earned.value = props.attempt && progress.value ? Math.max(0, p.xp - progress.value.xp) : 0
  progress.value = p
}
onMounted(update)
watch(() => props.attempt, update)
</script>
<template>
  <section class="pulse" v-if="progress && (!archive || progress.xp || settings.duePositions)">
    <div class="pulse-level">
      <div class="xp-ring" :style="{ '--earned': (progress.xp % 50) * 2 + '%' }">
        <span>{{ progress.level }}</span>
      </div>
      <div>
        <small>{{ $t('Träningsnivå') }} {{ progress.level }}</small>
        <strong>{{ progress.xp }} XP</strong>
        <small>{{ 50 - (progress.xp % 50) }} {{ $t('till nästa nivå') }}</small>
      </div>
    </div>
    <div class="habit">
      <strong
        ><Flame />{{ progress.streak }} {{ progress.streak === 1 ? $t('dag') : $t('dagar') }}
        {{ $t('i rad') }}</strong
      >
      <div class="week" :aria-label="$t('Senaste sju dagarna')">
        <span
          v-for="d in progress.week"
          :key="d.date"
          :class="{ active: d.tried, today: d.date === progress.today }"
          :aria-label="d.date + ' · ' + d.tried + ' ' + $t('försök')"
          role="img"
          :title="d.date + ' · ' + d.tried + ' ' + $t('försök')"
        >
          <Check v-if="d.tried" /><template v-else>{{
            $t(weekdays[new Date(d.date).getUTCDay()])
          }}</template>
        </span>
      </div>
    </div>
    <div class="mission">
      <strong
        ><Target />{{ progress.daily.tried ? $t('Dagsmålet klart') : $t('Dagens mål') }}</strong
      >
      <small>{{
        progress.daily.tried
          ? progress.daily.solved +
            ' ' +
            $t('rätt av') +
            ' ' +
            progress.daily.tried +
            ' · +' +
            progress.daily.xp +
            ' XP'
          : $t('Prova ett läge utan facit')
      }}</small>
      <div class="gain" v-if="earned" role="status"><Sparkles />+{{ earned }} XP</div>
    </div>
    <a v-if="archive" class="button gold" href="#/practice"
      >{{ $t('Träna') }}{{ settings.duePositions ? ' · ' + settings.duePositions : '' }}
      <ArrowRight
    /></a>
    <details v-else class="pulse-rules">
      <summary>{{ $t('Så fungerar XP') }}</summary>
      <p>
        {{
          $t(
            'Alla övningar i arkivet räknas tillsammans. Första försöket per läge och dag ger 10 XP för rätt svar eller 2 XP för ett annat drag. Visat svar ger inga poäng för läget den dagen. Osäkra svar räknas inte. Dagen byts vid midnatt i Stockholm. Varje nivå kräver 50 XP.',
          )
        }}
      </p>
      <p>
        {{
          $tr(
            'Öppningsguiden ger 3 XP med stöd eller upp till 12 XP ur minnet per variant, färg och dag. Träningspartier ger 1 eller 3 XP per eget drag utan ledtråd, högst 60 XP per dag.',
            'A guided line earns 3 XP. Perfect recall brings it to 12 XP per line, side and day. Coach games earn 1 or 3 XP per unassisted turn, up to 60 XP a day.',
          )
        }}
      </p>
    </details>
  </section>
</template>
