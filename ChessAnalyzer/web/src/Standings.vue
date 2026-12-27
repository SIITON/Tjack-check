<script setup>
import { onMounted, ref } from 'vue'
import { api } from './api.js'
const event = ref(''),
  data = ref()
async function load() {
  data.value = await api('events?event=' + encodeURIComponent(event.value))
  event.value = event.value || data.value.events[0]?.event
}
onMounted(load)
</script>
<template>
  <section class="panel stack" v-if="data">
    <div class="row spread">
      <h2>{{ $t('Turneringstabell') }}</h2>
      <select
        v-if="data.events.length"
        :aria-label="$t('Välj tävling')"
        v-model="event"
        @change="load"
      >
        <option v-for="e in data.events" :key="e.event" :value="e.event">
          {{ e.event }} ({{ e.n }})
        </option>
      </select>
    </div>
    <p>
      {{
        $t(
          'Alla avslutade partier med samma Event-tagg räknas ihop, oavsett spelarfilter. Ge varje lokal tävling ett eget namn och ange rond med Round.',
        )
      }}
    </p>
    <div
      v-if="data.rows.length"
      class="table-wrap"
      tabindex="0"
      role="region"
      :aria-label="$t('Turneringstabell')"
    >
      <table>
        <thead>
          <tr>
            <th>{{ $t('Spelare') }}</th>
            <th>{{ $t('Poäng') }}</th>
            <th>{{ $t('V / R / F') }}</th>
            <th>SB</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in data.rows" :key="r.name">
            <td>{{ r.name }}</td>
            <td>{{ r.points.toLocaleString($t('sv-SE')) }}</td>
            <td>{{ r.wins }} / {{ r.draws }} / {{ r.losses }}</td>
            <td>{{ r.sb.toLocaleString($t('sv-SE')) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <small>{{
      $t(
        'Vid lika poäng används Sonneborn–Berger (SB). Varje vinst ger motståndarens poäng och varje remi ger hälften.',
      )
    }}</small>
    <details>
      <summary>{{ $t('Ronder ·') }} {{ data.games.length }} {{ $t('partier') }}</summary>
      <a class="line" v-for="g in data.games" :key="g.id" :href="'#/game/' + g.id"
        >{{ g.round || '–' }} · {{ g.white }} – {{ g.black }} <b>{{ g.result }}</b></a
      >
    </details>
  </section>
</template>
