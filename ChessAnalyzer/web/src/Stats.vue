<script setup>
import { ref, onMounted, watch, computed } from 'vue'
import { api, filters, percent } from './api.js'
import Standings from './Standings.vue'
import Filters from './Filters.vue'
import GradeCard from './GradeCard.vue'
import { Crosshair, ArrowRight } from '@lucide/vue'
const tournament = ref(false)
const data = ref(null),
  group = ref('segments')
const options = {
  segments: 'Tempo och färg',
  openings: 'Öppningar',
  ratings: 'Rating',
  opponents: 'Motståndare',
  events: 'Tävlingar',
}
const totals = computed(() => data.value.overall)
const focus = computed(
  () =>
    data.value.quality.phases
      .filter((p) => p.errors)
      .sort((a, b) => b.errors - a.errors || b.errors / b.n - a.errors / a.n)[0],
)
function jump(s) {
  location.hash = '/game/' + s.game + '/' + s.ply + '/' + s.side
}
let timer,
  seq = 0
async function get() {
  const req = ++seq
  const result = await api('stats?' + new URLSearchParams(filters))
  if (req === seq) data.value = result
}
onMounted(get)
watch(filters, () => {
  clearTimeout(timer)
  timer = setTimeout(get, 250)
})
function explore(r) {
  if (group.value === 'events') filters.event = r.label
  else if (group.value === 'opponents') filters.search = r.label
  location.hash = '/games'
}
</script>
<template>
  <div class="tabs">
    <button :class="{ chosen: !tournament }" @click="tournament = false">Mina trender</button
    ><button :class="{ chosen: tournament }" @click="tournament = true">Turneringstabell</button>
  </div>
  <Standings v-if="tournament" />
  <template v-else>
    <Filters />
    <template v-if="data">
      <div class="metrics">
        <div
          v-for="[k, v] in [
            ['Partier', totals.n],
            ['Poäng', percent(totals.score)],
            ['Vinstfrekvens', percent(totals.winRate)],
            ['Analyserade', (totals.covered || 0) + ' / ' + totals.n],
          ]"
          :key="k"
        >
          <small>{{ k }}</small><b>{{ v }}</b>
        </div>
      </div>
      <div v-if="data.quality.covered" class="columns training-report">
        <section class="panel stack">
          <div class="row spread">
            <h2>Dragprofil</h2>
            <small>{{ filters.player || 'Vits perspektiv' }}</small>
          </div>
          <GradeCard
            :counts="data.quality.counts"
            :covered="data.quality.covered"
            :total="data.quality.moves"
            :archive="true"
            @pick="jump(data.quality.samples[$event])"
          />
        </section>
        <section class="panel stack">
          <div class="eyebrow"><Crosshair /> Träningsfokus</div>
          <h2>
            {{
              focus
                ? 'Börja med ' +
                  { Öppning: 'öppningen', Mittspel: 'mittspelet', Slutspel: 'slutspelet' }[
                    focus.label
                  ]
                : 'Inga stora tapp i urvalet'
            }}
          </h2>
          <p v-if="focus">
            Här finns flest misstag och blundrar i urvalet.
            {{
              {
                Öppning: 'Kontrollera vilka pjäser som är oskyddade innan du flyttar en bonde.',
                Mittspel: 'Titta efter motståndarens schackar, slag och hot före varje drag.',
                Slutspel: 'Räkna hur snabbt kungarna kan nå en fribonde.',
              }[focus.label]
            }}
          </p>
          <div v-for="p in data.quality.phases" :key="p.label" class="phase">
            <div class="row spread">
              <strong>{{ p.label }}</strong
              ><small>{{
                p.n ? p.errors + ' av ' + p.n + ' · ' + percent(p.errors / p.n) : 'Inga drag'
              }}</small>
            </div>
            <div class="bar">
              <i :style="{ width: (p.n ? (100 * p.errors) / p.n : 0) + '%' }"></i>
            </div>
          </div>
          <small
            >Misstag och blundrar per bedömt drag, utan övrigt. Öppning till och med drag 10.
            Slutspel vid högst 14 pjäs­poäng totalt utan bönder och kungar. Små urval är
            osäkra.</small
          >
          <button v-if="focus" class="primary" @click="jump(focus.sample)">
            Studera drag {{ focus.sample.number }} mot {{ focus.sample.opponent }} <ArrowRight />
          </button>
        </section>
      </div>
      <section v-else class="panel stack">
        <h2>Dragprofil</h2>
        <p>Analysera ett parti i urvalet för att följa dragbetyg och hitta lägen att träna på.</p>
        <a href="#/games">Välj parti →</a>
      </section>
      <section class="panel stack">
        <div class="row spread">
          <h2>Resultat</h2>
          <select aria-label="Gruppera statistik" v-model="group">
            <option v-for="(label, k) in options" :key="k" :value="k">{{ label }}</option>
          </select>
        </div>
        <p>
          {{
            filters.player
              ? 'Ur ' + filters.player + 's perspektiv.'
              : 'Vits perspektiv. Välj spelare för att följa en person.'
          }}
          Remi ger en halv poäng. Små urval ger osäkra jämförelser.
        </p>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Resultat per grupp">
          <table>
            <thead>
              <tr>
                <th>{{ options[group] }}</th>
                <th>Antal</th>
                <th>V / R / F</th>
                <th>Poäng</th>
                <th>Analys</th>
                <th>Snittförlust</th>
                <th>Första tapp</th>
                <th v-if="group === 'openings'">Nästa drag</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in data[group]" :key="r.label">
                <td>
                  <button
                    class="link"
                    v-if="['events', 'opponents'].includes(group)"
                    @click="explore(r)"
                  >
                    {{ r.label }}</button><span v-else>{{ r.label }}</span>
                </td>
                <td>{{ r.n }}</td>
                <td>{{ r.wins }} / {{ r.draws }} / {{ r.losses }}</td>
                <td>
                  {{ percent(r.score) }}
                  <div class="bar"><i :style="{ width: 100 * r.score + '%' }"></i></div>
                </td>
                <td>{{ r.covered }} / {{ r.n }}</td>
                <td>{{ r.cp ?? '–' }} cp ({{ r.count }})</td>
                <td>{{ r.first ? 'Drag ' + r.first : '–' }}</td>
                <td v-if="group === 'openings'">
                  {{ r.replies.map(([s, n]) => s + ' × ' + n).join(', ') || '–' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <small
          >Snittet använder drag med två exakta bondevärden (100 cp = 1 bonde). Första tapp är
          mediandraget vid en större svängning i den första analysen.</small
        >
      </section>
      <div class="columns">
        <section class="panel stack">
          <h3>Svängningar per drag</h3>
          <div class="histogram" tabindex="0" role="region" aria-label="Antal per drag">
            <div
              v-for="r in data.numbers"
              :key="r.label"
              :title="'Drag ' + r.label + ' · ' + r.swings + ' / ' + r.n"
            >
              <b>{{ r.swings }}</b><i
                :style="{ height: Math.max(3, (80 * r.swings) / r.n) + 'px' }"
              ></i
              ><small>{{ r.label }}</small>
            </div>
          </div>
          <small>Antal ovanför stapeln, dragnummer nedanför. Höjden visar andelen.</small>
        </section>
        <section class="panel stack">
          <h3>Klockan vid turens början</h3>
          <div v-for="r in data.clocks" :key="r.label" class="row spread">
            <span>{{ r.label }}</span><strong
              >{{ r.swings }} / {{ r.n }} · {{ percent(r.swings / r.n) }}</strong
            >
          </div>
          <small
            >Uppskattning från samma spelares föregående klocka vid enkel tidskontroll. Övriga visas
            som okänd tid.</small
          >
        </section>
      </div>
      <section class="panel">
        <h3>Träning · hela arkivet</h3>
        <p>
          {{ data.practice.passed }} rätt på första försöket av {{ data.practice.first }} övningar ·
          {{ data.practice.hints }} visade svar
        </p>
      </section>
    </template>
  </template>
</template>
