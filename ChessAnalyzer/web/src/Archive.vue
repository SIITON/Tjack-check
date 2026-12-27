<script setup>
import { onMounted, ref, watch, onUnmounted } from 'vue'
import {
  ArrowUpRight,
  ArrowRight,
  ClipboardPaste,
  CloudDownload,
  ChevronRight,
  Clock3,
  FolderOpen,
  Layers,
  Inbox,
} from '@lucide/vue'
import { api, filters, settings, labels, date, instant, color } from './api.js'
import Board from './Board.vue'
import Filters from './Filters.vue'
import TrainingPulse from './TrainingPulse.vue'
import { grades } from '../../shared/decisions.js'
const props = defineProps(['inbox'])
const results = ref(null),
  page = ref(1),
  busy = ref(false)
let timer,
  interval,
  seq = 0
async function get() {
  const req = ++seq
  const data = await api(
    'games?' +
      new URLSearchParams({
        ...(props.inbox ? { inbox: 1 } : { ...filters, quality: 1 }),
        page: page.value,
      }),
  )
  if (req === seq) results.value = data
}
watch(filters, () => {
  clearTimeout(timer)
  page.value = 1
  timer = setTimeout(get, 250)
})
onMounted(() => {
  get()
  interval = setInterval(() => {
    if (results.value?.rows.some((g) => ['running', 'queued'].includes(g.jobState))) get()
  }, 3000)
})
onUnmounted(() => {
  clearTimeout(timer)
  clearInterval(interval)
})
async function demo() {
  busy.value = true
  try {
    const pgn =
      '[Event "Provparti"]\n[White "Exempel Vit"]\n[Black "Exempel Svart"]\n[Date "2026.01.01"]\n[TimeControl "600"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
    const { rows } = await api('imports/pgn', { pgn, confirm: true })
    if (settings.engine.ready)
      await api('games/' + rows[0].id + '/analysis', { preset: 'quick', side: 'w' })
    location.hash = '/game/' + rows[0].id + '/3'
  } finally {
    busy.value = false
  }
}
const status = (g) =>
  g.run ? (g.reviewed ? 'Granskat' : 'Analyserat') : labels[g.jobState] || 'Ej analyserat'
</script>
<template>
  <template v-if="results">
    <div v-if="!inbox" class="row mobile-links">
      <a href="#/review"><Inbox />{{ $t('Att granska ·') }} {{ settings.unreviewedGames }}</a
      ><a href="#/players">{{ $t('Spelare') }} <ArrowUpRight /></a>
    </div>
    <template v-if="!inbox && !results.total && !Object.values(filters).some(Boolean)">
      <section class="welcome">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ $t('Ditt första parti') }}</div>
          <h2>{{ $t('Hitta draget som') }}<br />{{ $t('vände partiet.') }}</h2>
          <p>
            {{
              $t(
                'Spela upp ett avslutat parti, hitta de avgörande lägena och prova ett nytt drag innan du ser motorns förslag.',
              )
            }}
          </p>
          <a class="button gold" href="#/import"><ClipboardPaste />{{ $t('Klistra in PGN') }}</a>
          <button class="subtle" @click="demo" :disabled="busy">
            {{ $t('Spara och öppna provparti') }} <ArrowRight />
          </button>
        </div>
        <div class="sample">
          <Board fen="rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2" last="g2g4" />
          <div><span class="side b"></span>{{ $t('Svart vid draget') }} <span>2. g4</span></div>
        </div>
      </section>
      <div class="shortcuts">
        <a href="#/import/file"
          ><FolderOpen />
          <div>
            <h3>{{ $t('Öppna fil') }}</h3>
            <span>{{ $t('Ett eller flera partier i PGN') }}</span>
          </div>
          <ChevronRight
        /></a>
        <a href="#/import/sync"
          ><CloudDownload />
          <div>
            <h3>{{ $t('Hämta från Chess.com') }}</h3>
            <span>{{ $t('Välj spelare och månader') }}</span>
          </div>
          <ChevronRight
        /></a>
      </div>
    </template>
    <template v-else>
      <TrainingPulse v-if="!inbox && !filters.player" :archive="true" />
      <Filters v-if="!inbox" />
      <div class="row spread section-title">
        <h2>{{ results.total }} {{ results.total === 1 ? $t('parti') : $t('partier') }}</h2>
        <a href="#/import/sync" v-if="!inbox"
          >{{ $t('Senaste synkning ·') }}
          {{
            instant(
              settings.players.find((p) => p.name === (filters.player || 'fabrikanten'))?.lastSync,
            )
          }}</a
        >
      </div>
      <section class="panel empty" v-if="!results.total">
        <Layers />
        <h2>{{ inbox ? $t('Du är i kapp') : $t('Inga träffar') }}</h2>
        <p>
          {{
            inbox
              ? $t('Färdiga analyser visas här tills du markerar dem som granskade.')
              : $t('Prova ett bredare filter.')
          }}
        </p>
        <a href="#/games" v-if="inbox">{{ $t('Till alla partier') }}</a>
      </section>
      <section class="panel list" v-else>
        <a class="game-row" v-for="g in results.rows" :key="g.id" :href="'#/game/' + g.id">
          <span :class="['result', g.result]">{{ { W: '1', L: '0', D: '½' }[g.result] }}</span>
          <div>
            <strong
              >{{ g.white }} <small>{{ g.whiteRating }}</small> – {{ g.black }}
              <small>{{ g.blackRating }}</small></strong
            ><span
              >{{ date(g.ended) }} · {{ color(g.side) }} ·
              {{ g.result === 'D' ? $t('Remi') : g.result === 'W' ? $t('Vinst') : $t('Förlust') }}
              {{ g.ambiguous ? $t('· Kontrollera dubblett') : '' }}</span
            >
          </div>
          <div>
            <strong>{{ g.opening || g.event || '–' }}</strong><span
              ><Clock3 /> {{ g.speed || $t('Okänt tempo') }} {{ g.control }}</span
            >
          </div>
          <div class="game-state">
            <b :class="['pill', { green: g.run }]">{{ $t(status(g)) }}</b>
            <div class="grade-preview" v-if="g.grades">
              <template v-for="k in ['brilliant', 'best', 'book', 'mistake', 'blunder']" :key="k">
                <b
                  v-if="g.grades[k]"
                  :class="'g-' + k"
                  :title="$t(grades[k][0])"
                  :aria-label="$t(grades[k][0]) + ' ' + g.grades[k]"
                  role="img"
                >
                  {{ grades[k][1] }} {{ g.grades[k] }}
                </b>
              </template>
            </div>
          </div>
          <ChevronRight />
        </a>
      </section>
      <div class="spread row section-title">
        <small
          >{{ $t('Resultat ur') }}
          {{ filters.player && !inbox ? filters.player + $tr('s', '’s') : $t('vits') }}
          {{ $t('perspektiv') }}</small
        >
        <div class="row" v-if="results.total > 30">
          <button
            :disabled="page === 1"
            @click="
              page--;
              get()
            "
          >
            {{ $t('Föregående') }}</button>{{ page
          }}<button
            :disabled="page * 30 >= results.total"
            @click="
              page++;
              get()
            "
          >
            {{ $t('Nästa') }}
          </button>
        </div>
      </div>
    </template>
  </template>
</template>
