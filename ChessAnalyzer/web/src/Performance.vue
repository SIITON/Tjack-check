<script setup>
import { computed, ref, onMounted } from 'vue'
import { ChartNoAxesCombined } from '@lucide/vue'
import { color, api } from './api.js'
import { tr } from './i18n.js'
const props = defineProps(['game', 'run', 'side'])
const result = ref()
const current = computed(() => result.value?.[props.side])
onMounted(async () => {
  result.value = await api(
    'games/' + props.game.id + '/performance?rev=' + props.game.rev + '&run=' + props.run,
  )
})
</script>
<template>
  <details v-if="result" class="estimate">
    <summary>
      <ChartNoAxesCombined /> {{ color(side) }} · {{ tr('Spelnivå', 'Playing level') }}
      <strong v-if="current?.rating">{{
        tr(
          'Spelade som en spelare med cirka ' + current.rating + ' i rating',
          'Played like someone rated ' + current.rating,
        )
      }}</strong>
      <small v-else>{{ tr('För lite data', 'More data needed') }}</small>
    </summary>
    <p v-if="!current">
      {{
        tr(
          'Kräver vanlig startställning och känt tempo.',
          'Requires the standard starting position and a known time format.',
        )
      }}
    </p>
    <template v-else>
      <p v-if="current.rating">
        {{ tr('Mittenhälften av jämförelsespelarna', 'Middle half of peer ratings') }} ·
        {{ current.low }}–{{ current.high }}
      </p>
      <p>
        {{ tr('Drag utanför teorin', 'Eligible non-book moves') }} · {{ current.moves }}
        {{ tr('(minst 8)', '(minimum 8)') }}<br />{{ tr('Liknande spelare', 'Similar players') }} ·
        {{ current.peers }} {{ tr('(minst 8)', '(minimum 8)') }}
      </p>
      <p>
        {{
          tr(
            'Vi jämför tapp och andel större missar mot analyserade partier med samma tempo, källa och motorbudget i arkivet. Medianen av spelarnas rating avrundas till närmaste 50.',
            'We compare move losses and the share of major errors with analysed games of the same speed, source and engine budget in your archive. The median player rating is rounded to the nearest 50.',
          )
        }}
      </p>
      <p>
        {{
          tr(
            'Grov lokal uppskattning för ett parti. Ingen officiell Elo eller prognos.',
            'A rough local estimate for one game. No official Elo or prediction.',
          )
        }}
      </p>
    </template>
  </details>
</template>
<style scoped>
.estimate {
  padding: 10px 14px;
  background: #edf2eb;
  border-radius: 12px;
}
summary {
  font-size: 0.92rem;
  color: var(--teal);
}
summary svg {
  display: inline;
  vertical-align: middle;
  margin-right: 4px;
}
summary strong,
summary small {
  display: block;
  margin: 4px 0 0 20px;
}
summary strong {
  font-size: 1.13rem;
}
p {
  font-size: 0.89rem;
  margin-top: 8px;
}
</style>
