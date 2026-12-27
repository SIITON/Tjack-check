<script setup>
import { ref, onMounted, watch, computed } from 'vue'
import { api, filters, percent } from './api.js'
import Standings from './Standings.vue'
import Filters from './Filters.vue'
import { segmentLabel } from './i18n.js'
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
    <button :class="{ chosen: !tournament }" @click="tournament = false">
      {{ $t('Mina trender') }}</button><button
      :class="{ chosen: tournament }"
      @click="tournament = true"
    >
      {{ $t('Turneringstabell') }}
    </button>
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
          <small>{{ $t(k) }}</small><b>{{ v }}</b>
        </div>
      </div>
      <div v-if="data.quality.covered" class="columns training-report">
        <section class="panel stack">
          <div class="row spread">
            <h2>{{ $t('Dragprofil') }}</h2>
            <small>{{ filters.player || $t('Vits perspektiv') }}</small>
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
          <div class="eyebrow"><Crosshair /> {{ $t('Träningsfokus') }}</div>
          <h2>
            {{
              focus
                ? $t('Börja med') +
                  ' ' +
                  {
                    Öppning: $t('öppningen'),
                    Mittspel: $t('mittspelet'),
                    Slutspel: $t('slutspelet'),
                  }[focus.label]
                : $t('Inga stora tapp i urvalet')
            }}
          </h2>
          <p v-if="focus">
            {{ $t('Här finns flest misstag och blundrar i urvalet.') }}
            {{
              {
                Öppning: $t('Kontrollera vilka pjäser som är oskyddade innan du flyttar en bonde.'),
                Mittspel: $t('Titta efter motståndarens schackar, slag och hot före varje drag.'),
                Slutspel: $t('Räkna hur snabbt kungarna kan nå en fribonde.'),
              }[focus.label]
            }}
          </p>
          <div v-for="p in data.quality.phases" :key="p.label" class="phase">
            <div class="row spread">
              <strong>{{ $t(p.label) }}</strong><small>{{
                p.n
                  ? p.errors + ' ' + $t('av') + ' ' + p.n + ' · ' + percent(p.errors / p.n)
                  : $t('Inga drag')
              }}</small>
            </div>
            <div class="bar">
              <i :style="{ width: (p.n ? (100 * p.errors) / p.n : 0) + '%' }"></i>
            </div>
          </div>
          <small>{{
            $t(
              'Misstag och blundrar per bedömt drag, utan övrigt. Öppning till och med drag 10. Slutspel vid högst 14 pjäs­poäng totalt utan bönder och kungar. Små urval är osäkra.',
            )
          }}</small>
          <a href="#/openings" class="button"
            >{{ $tr('Öva på dina öppningar', 'Train your openings') }} →</a
          >
          <button v-if="focus" class="primary" @click="jump(focus.sample)">
            {{ $t('Studera drag') }} {{ focus.sample.number }} {{ $t('mot') }}
            {{ focus.sample.opponent }} <ArrowRight />
          </button>
        </section>
      </div>
      <section v-else class="panel stack">
        <h2>{{ $t('Dragprofil') }}</h2>
        <p>
          {{
            $t(
              'Analysera ett parti i urvalet för att följa dragbetyg och hitta lägen att träna på.',
            )
          }}
        </p>
        <a href="#/games">{{ $t('Välj parti →') }}</a>
      </section>
      <section class="panel stack">
        <div class="row spread">
          <h2>{{ $t('Resultat') }}</h2>
          <select :aria-label="$t('Gruppera statistik')" v-model="group">
            <option v-for="(label, k) in options" :key="k" :value="k">{{ $t(label) }}</option>
          </select>
        </div>
        <p>
          {{
            filters.player
              ? $t('Ur') + ' ' + filters.player + $t('s perspektiv.')
              : $t('Vits perspektiv. Välj spelare för att följa en person.')
          }}
          {{ $t('Remi ger en halv poäng. Små urval ger osäkra jämförelser.') }}
        </p>
        <div class="table-wrap" tabindex="0" role="region" :aria-label="$t('Resultat per grupp')">
          <table>
            <thead>
              <tr>
                <th>{{ $t(options[group]) }}</th>
                <th>{{ $t('Antal') }}</th>
                <th>{{ $t('V / R / F') }}</th>
                <th>{{ $t('Poäng') }}</th>
                <th>{{ $t('Analys') }}</th>
                <th>{{ $t('Snittförlust') }}</th>
                <th>{{ $t('Första tapp') }}</th>
                <th v-if="group === 'openings'">{{ $t('Nästa drag') }}</th>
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
                    {{ r.label }}</button><span v-else>{{ segmentLabel(r.label) }}</span>
                </td>
                <td>{{ r.n }}</td>
                <td>{{ r.wins }} / {{ r.draws }} / {{ r.losses }}</td>
                <td>
                  {{ percent(r.score) }}
                  <div class="bar"><i :style="{ width: 100 * r.score + '%' }"></i></div>
                </td>
                <td>{{ r.covered }} / {{ r.n }}</td>
                <td>{{ r.cp ?? '–' }} cp ({{ r.count }})</td>
                <td>{{ r.first ? $t('Drag') + ' ' + r.first : '–' }}</td>
                <td v-if="group === 'openings'">
                  {{ r.replies.map(([s, n]) => s + ' × ' + n).join(', ') || '–' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <small>{{
          $t(
            'Snittet använder drag med två exakta bondevärden (100 cp = 1 bonde). Första tapp är mediandraget vid en större svängning i den första analysen.',
          )
        }}</small>
      </section>
      <div class="columns">
        <section class="panel stack">
          <h3>{{ $t('Svängningar per drag') }}</h3>
          <div class="histogram" tabindex="0" role="region" :aria-label="$t('Antal per drag')">
            <div
              v-for="r in data.numbers"
              :key="r.label"
              :title="$t('Drag') + ' ' + r.label + ' · ' + r.swings + ' / ' + r.n"
            >
              <b>{{ r.swings }}</b><i
                :style="{ height: Math.max(3, (80 * r.swings) / r.n) + 'px' }"
              ></i
              ><small>{{ r.label }}</small>
            </div>
          </div>
          <small>{{
            $t('Antal ovanför stapeln, dragnummer nedanför. Höjden visar andelen.')
          }}</small>
        </section>
        <section class="panel stack">
          <h3>{{ $t('Klockan vid turens början') }}</h3>
          <div v-for="r in data.clocks" :key="r.label" class="row spread">
            <span>{{ $t(r.label) }}</span><strong
              >{{ r.swings }} / {{ r.n }} · {{ percent(r.swings / r.n) }}</strong
            >
          </div>
          <small>{{
            $t(
              'Uppskattning från samma spelares föregående klocka vid enkel tidskontroll. Övriga visas som okänd tid.',
            )
          }}</small>
        </section>
      </div>
      <section class="panel">
        <h3>{{ $t('Träning · hela arkivet') }}</h3>
        <p>
          {{ data.practice.passed }} {{ $t('rätt på första försöket av') }}
          {{ data.practice.first }} {{ $t('övningar ·') }} {{ data.practice.hints }}
          {{ $t('visade svar') }}
        </p>
      </section>
    </template>
  </template>
</template>
