<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { Chess } from 'chess.js'
import {
  ArrowLeftRight,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  ArrowRight,
  Play,
} from '@lucide/vue'
import { swing, view } from '../../shared/calc.js'
import { api, filters, settings, edit, flush, score, color, flash, refresh, date } from './api.js'
import Board from './Board.vue'
import EvalGraph from './EvalGraph.vue'
import Line from './Line.vue'
const props = defineProps(['id', 'index'])
const g = ref(),
  analysis = ref({ positions: [], cards: [] }),
  index = ref(0),
  side = ref('w'),
  me = ref('w'),
  tab = ref('Drag')
const preset = ref('quick'),
  variation = ref(null),
  variantDepth = ref(0),
  job = ref(null),
  runId = ref(''),
  moves = ref()
const fen = computed(() => (index.value ? g.value.plies[index.value - 1].fen : g.value.start))
const display = computed(() => {
  if (!variation.value) return fen.value
  const b = new Chess(fen.value)
  variation.value.san.slice(0, variantDepth.value).forEach((s) => b.move(s))
  return b.fen()
})
const pass = computed(() => analysis.value.positions)
const current = computed(() => pass.value[index.value])
const card = computed(() => analysis.value.cards.find((c) => c.ply === index.value))
const played = computed(() => g.value.plies[index.value])
const critical = computed(() =>
  g.value.plies
    .map((p, i) => ({ i, mover: p.mover, ...swing(pass.value[i], pass.value[i + 1], p.mover) }))
    .filter(
      (c) => c.mover === me.value && (c.weight >= 80 || analysis.value.cards.some((v) => v.ply === c.i)),
    )
    .sort((a, b) => b.weight - a.weight),
)
const note = computed(() => {
  let entry = g.value.notes.find((n) => n.ply === index.value)
  if (!entry) {
    g.value.notes.push({ ply: index.value, note: '', tags: '', bookmark: 0 })
    entry = g.value.notes.at(-1)
  }
  return entry
})
let timer
const path = 'games/' + props.id
let disposed = false
async function load() {
  const data = await api(path + '/analysis' + (runId.value ? '?run=' + runId.value : ''))
  analysis.value = data
  if (data.run && data.run.rev !== g.value.rev) {
    g.value = await api(path + '?rev=' + data.run.rev)
    go(0)
  }
}
async function check() {
  if (disposed) return
  const jobs = await api('jobs')
  job.value = jobs.find(
    (j) =>
      j.kind === 'analysis' &&
      j.payload.game === props.id &&
      ['running', 'queued', 'paused'].includes(j.state),
  )
  if (job.value) runId.value = job.value.run
  await load()
  clearTimeout(timer)
  if (disposed) return
  if (
    job.value ||
    jobs.some(
      (j) =>
        j.kind === 'bookmark' &&
        j.run === analysis.value.run?.id &&
        ['running', 'queued'].includes(j.state),
    )
  )
    timer = setTimeout(check, 1500)
  else refresh()
}
onMounted(async () => {
  g.value = await api(path)
  me.value = side.value = view(g.value, filters.player || settings.players[0]?.name || 'fabrikanten').side
  go(props.index)
  await check()
  if (!disposed) window.addEventListener('keydown', keys)
})
onUnmounted(() => {
  disposed = true
  clearTimeout(timer)
  window.removeEventListener('keydown', keys)
})
function go(n) {
  variation.value = null
  index.value = Math.max(0, Math.min(n, g.value.plies.length))
  nextTick(() => {
    const el = moves.value?.querySelector('.selected')
    if (el) moves.value.scrollTop = el.offsetTop - moves.value.offsetTop - moves.value.clientHeight / 2
  })
}
function keys(e) {
  if (e.target.matches('input,textarea,select')) return
  const positions = {
    ArrowLeft: index.value - 1,
    ArrowRight: index.value + 1,
    Home: 0,
    End: g.value.plies.length,
  }
  if (Object.hasOwn(positions, e.key)) {
    e.preventDefault()
    go(positions[e.key])
  }
}
function nextCritical() {
  const order = critical.value.map((c) => c.i).sort((a, b) => a - b)
  go(order.find((i) => i > index.value) ?? order[0])
}
async function start() {
  await api(path + '/analysis', { preset: preset.value, side: me.value })
  await check()
}
async function reviewed() {
  const result = await api(path + '/review', { reviewed: !g.value.reviewed }, 'PATCH')
  g.value.reviewed = result.reviewed
  await refresh()
}
function save() {
  const key = path + '/' + index.value
  edit(path + '/notes', { ...note.value, rev: g.value.rev }, key)
  return key
}
async function mark() {
  note.value.bookmark = +!note.value.bookmark
  await flush(save())
  flash(note.value.bookmark ? 'Bokmärke tillagt' : 'Bokmärke borttaget')
  await check()
}
function line(v, k) {
  variation.value = v
  variantDepth.value = k
}
</script>
<template>
  <template v-if="g">
    <div class="review">
      <div class="play">
        <div class="row spread player" v-for="c in [side === 'w' ? 'b' : 'w']" :key="c">
          <strong
            ><i :class="['side', c]"></i>{{ c === 'w' ? g.white : g.black }}
            <small>{{ c === 'w' ? g.whiteRating : g.blackRating }}</small></strong
          ><small>{{ g.result }} · {{ g.control || g.speed || date(g.ended) }}</small>
        </div>
        <Board
          :fen="display"
          :side="side"
          :last="variation ? variation.pv[variantDepth - 1] : g.plies[index - 1]?.uci"
        />
        <div class="row spread player">
          <strong
            ><i :class="['side', side]"></i>{{ side === 'w' ? g.white : g.black }}
            <small>{{ side === 'w' ? g.whiteRating : g.blackRating }}</small></strong
          ><button
            class="icon"
            title="Vänd brädet"
            aria-label="Vänd brädet"
            @click="side = side === 'w' ? 'b' : 'w'"
          >
            <ArrowLeftRight />
          </button>
        </div>
        <div class="navboard" v-if="!variation">
          <button @click="go(0)" :disabled="!index" aria-label="Första"><ChevronFirst /></button>
          <button @click="go(index - 1)" :disabled="!index" aria-label="Föregående">
            <ChevronLeft />
          </button>
          <span>{{ index }} / {{ g.plies.length }}</span>
          <button @click="go(index + 1)" :disabled="index === g.plies.length" aria-label="Nästa">
            <ChevronRight />
          </button>
          <button @click="go(g.plies.length)" :disabled="index === g.plies.length" aria-label="Sista">
            <ChevronLast />
          </button>
        </div>
        <button v-else class="primary wide" @click="go(index)">Tillbaka till partiet</button>
      </div>
      <section class="panel stack">
        <div class="row spread">
          <strong
            >{{ index ? 'Efter ' + g.plies[index - 1].san : 'Startställning' }}
            {{ played ? '· före ' + played.san : '· slut' }}</strong
          ><button
            :class="['icon', { chosen: note.bookmark }]"
            @click="mark"
            aria-label="Bokmärke"
            :disabled="g.rev !== g.revision"
            :aria-pressed="!!note.bookmark"
          >
            <Bookmark />
          </button>
        </div>
        <div class="row">
          <label
            >Min färg<select v-model="me" @change="side = me">
              <option value="w">Vit</option>
              <option value="b">Svart</option>
            </select></label
          >
          <label
            >Sökdjup i noder<select v-model="preset">
              <option value="quick">50 000</option>
              <option value="deep">500 000</option>
            </select></label
          >
          <button
            class="primary"
            @click="start"
            :disabled="!!job || !settings.engine.ready || g.rev !== g.revision"
          >
            <Play />{{
              job ? job.progress + ' / ' + job.total : pass.length ? 'Analysera igen' : 'Analysera'
            }}
          </button>
        </div>
        <div v-if="job">
          <progress :value="job.progress" :max="job.total"></progress><a href="#/queue">Visa i kön</a>
        </div>
        <div class="tabs">
          <button
            v-for="name in ['Drag', 'Lägen', 'Noteringar']"
            :key="name"
            :class="{ chosen: tab === name }"
            @click="tab = name"
          >
            {{ name }}
          </button>
        </div>
        <div v-if="tab === 'Drag'" class="moves" ref="moves">
          <div v-if="g.plies[0].mover === 'b'"></div>
          <button
            v-for="p in g.plies"
            :key="p.ply"
            :class="{ selected: index === p.ply }"
            @click="go(p.ply)"
          >
            <span>{{ p.number }}{{ p.mover === 'w' ? '.' : '…' }}</span> {{ p.san }}
            <small v-if="p.clock != null">{{ Math.round(p.clock) }} s</small
            ><Bookmark v-if="g.notes.some((n) => n.ply === p.ply && n.bookmark)" />
          </button>
        </div>
        <div v-if="tab === 'Lägen'" class="stack scroll">
          <p v-if="!critical.length">
            Inga stora svängningar hittades för {{ color(me).toLowerCase() }}.
          </p>
          <button v-for="c in critical" :key="c.i" @click="go(c.i)">
            Före {{ g.plies[c.i].san }} · {{ c.mate || c.cp + ' cp' }}
            <span>{{ analysis.cards.some((a) => a.ply === c.i) ? 'Kontrollerat' : 'Preliminärt' }}</span>
          </button>
        </div>
        <div v-if="tab === 'Noteringar'" class="stack">
          <label
            >Anteckning<textarea
              rows="3"
              v-model="note.note"
              @input="save"
              maxlength="4000"
              :disabled="g.rev !== g.revision"
            ></textarea>
          </label>
          <label
            >Taggar<input
              v-model="note.tags"
              placeholder="Tidsnöd, Missad gaffel"
              @input="save"
              maxlength="200"
              :disabled="g.rev !== g.revision"
          /></label>
          <div class="row">
            <button
              v-for="n in g.notes.filter((n) => n.bookmark || n.note || n.tags)"
              :key="n.ply"
              @click="go(n.ply)"
            >
              #{{ n.ply }} {{ n.tags }}
            </button>
          </div>
        </div>
        <div v-if="current" class="stack eval">
          <div class="row spread">
            <strong>{{ score(current) }}</strong
            ><small v-if="current.depth"
              >Djup {{ current.depth }} · {{ current.nodes.toLocaleString('sv-SE') }} noder</small
            >
          </div>
          <Line
            :line="current"
            title="Motorns förslag"
            :active="variation ? variantDepth : 0"
            @select="line"
          />
        </div>
        <div class="row">
          <button v-if="critical.length" @click="nextCritical">Nästa kritiska läge <ArrowRight /></button
          ><a v-if="card" class="button primary" :href="'#/practice/' + card.card">Försök igen</a>
        </div>
      </section>
    </div>
    <section class="panel stack" v-if="pass.length">
      <div class="row spread">
        <h3>Utvärdering för vit</h3>
        <small>Över mitten gynnar vit · Orange punkt visar matt</small>
      </div>
      <EvalGraph :scores="pass" :index="index" :count="g.plies.length" @select="go" />
    </section>
    <div class="row spread section-title">
      <a :href="'/api/' + path + '/pgn?rev=' + g.rev">Ladda ned PGN</a>
      <select
        aria-label="Analysversion"
        :value="analysis.run?.id"
        @change="
          runId = $event.target.value;
          load()
        "
        v-if="analysis.runs?.length"
      >
        <option v-for="r in analysis.runs" :key="r.id" :value="r.id">
          #{{ r.id }} · v{{ r.rev }} · {{ r.config.engine }} · {{ r.config.budget }} ·
          {{ color(r.config.side) }} {{ r.state === 'done' ? '' : '(delvis)' }}
        </option>
      </select>
      <button v-if="analysis.run?.state === 'done' && g.rev === g.revision" @click="reviewed">
        <Check />{{ g.reviewed ? 'Markera som ogranskat' : 'Markera som granskat' }}
      </button>
    </div>
  </template>
</template>
