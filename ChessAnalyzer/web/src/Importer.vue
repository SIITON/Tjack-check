<script setup>
import { ref, onMounted, watch } from 'vue'
import { ClipboardPaste, FolderOpen, CloudDownload } from '@lucide/vue'
import { api, labels, filters, settings, refresh, error, instant } from './api.js'
const props = defineProps(['initial'])
const samples = {
  Damoffret:
    '[Event "Damoffret"]\n[White "Vitspelare"]\n[Black "Svartspelare"]\n[Result "1-0"]\n[SetUp "1"]\n[FEN "5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1"]\n\n1. Qg8+ Rxg8 2. Nf7# 1-0',
  Öppningsfällan:
    '[Event "Öppningsfällan"]\n[White "Vitspelare"]\n[Black "Svartspelare"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0',
}
const tab = ref(props.initial || 'paste'),
  pgn = ref(''),
  preview = ref(null),
  busy = ref(false),
  confirmed = ref(false)
const name = ref(filters.player || 'fabrikanten'),
  mode = ref('recent'),
  from = ref(''),
  to = ref(''),
  rescan = ref(false)
const history = ref(null),
  issues = ref([])
onMounted(async () => {
  history.value = await api('sync/status')
  issues.value = await api('imports/issues')
})
watch(pgn, () => {
  preview.value = null
  confirmed.value = false
})
async function submit(confirm) {
  busy.value = true
  try {
    preview.value = await api('imports/pgn', { pgn: pgn.value, confirm })
    confirmed.value = confirm
    if (confirm) {
      Object.keys(filters).forEach((k) => (filters[k] = ''))
      await refresh()
    }
  } finally {
    busy.value = false
  }
}
async function file(e) {
  const f = e.target.files[0]
  if (!f) return
  if (f.size > 4194304) {
    error.value = 'Filen är större än 4 MiB'
    return
  }
  pgn.value = await f.text()
  await submit(false)
}
async function sync() {
  await api('sync', {
    name: name.value,
    mode: mode.value,
    from: from.value,
    to: to.value,
    rescan: rescan.value,
  })
  location.hash = '/queue'
}
</script>
<template>
  <section class="panel stack">
    <div class="tabs">
      <button
        v-for="[key, label, icon] in [
          ['paste', 'Klistra in PGN', ClipboardPaste],
          ['file', 'Öppna fil', FolderOpen],
          ['sync', 'Hämta från Chess.com', CloudDownload],
        ]"
        :key="key"
        :class="{ chosen: key === tab }"
        @click="tab = key"
      >
        <component :is="icon" />{{ $t(label) }}
      </button>
    </div>
    <template v-if="tab !== 'sync'">
      <div v-if="tab === 'paste' && !pgn && !busy" class="row">
        <small>{{ $t('Fyll i ett provparti') }}</small>
        <button v-for="(sample, title) in samples" :key="title" @click="pgn = sample">
          {{ $t(title) }}
        </button>
      </div>
      <label v-if="tab === 'paste'"
        >{{ $t('PGN för avslutade partier')
        }}<textarea
          v-model="pgn"
          :disabled="busy"
          rows="9"
          spellcheck="false"
          placeholder='[White "White"]&#10;[Black "Black"]&#10;[Result "0-1"]&#10;&#10;1. f3 e5 2. g4 Qh4# 0-1'
        ></textarea>
      </label>
      <label v-else
        >{{ $t('Välj PGN-fil') }}<input type="file" accept=".pgn,.txt" @change="file"
      /></label>
      <small>{{
        $t('Standard­schack · Högst 4 MiB och 200 partier. Endast huvudvarianten spelas upp.')
      }}</small>
      <div v-if="preview" class="stack">
        <h3>{{ preview.valid }} {{ $t('av') }} {{ preview.total }} {{ $t('godkända') }}</h3>
        <div class="scroll">
          <div class="line" v-for="(r, i) in preview.rows" :key="i">
            {{ i + 1 }}. {{ $t(r.reason) || r.white + ' – ' + r.black }}
            <span class="pill">{{ $t(labels[r.status]) }}</span><a
              v-if="r.id"
              :href="'#/game/' + r.id"
              >{{ $t('Öppna →') }}</a
            >
          </div>
        </div>
      </div>
      <div>
        <a class="button primary" href="#/games" v-if="confirmed">{{ $t('Visa partier') }}</a>
        <button
          v-else
          class="primary"
          :disabled="busy || !pgn || preview?.valid === 0"
          @click="submit(!!preview)"
        >
          {{ preview ? $t('Importera godkända') : $t('Förhandsvisa') }}
        </button>
      </div>
    </template>
    <form v-else @submit.prevent="sync" class="stack">
      <h2>{{ $t('Offentlig spelhistorik') }}</h2>
      <p>
        {{
          $t(
            'Hämtar bara avslutade partier. Nya partier kan dröja. Du kan alltid klistra in en PGN direkt.',
          )
        }}
      </p>
      <div class="row">
        <label>{{ $t('Användarnamn') }}<input list="players" v-model.trim="name" required /></label>
        <datalist id="players">
          <option v-for="p in settings.players" :key="p.id">{{ p.name }}</option>
        </datalist>
        <label
          >Period<select v-model="mode">
            <option value="recent">{{ $t('Tre senaste månaderna') }}</option>
            <option value="range">{{ $t('Eget intervall') }}</option>
            <option value="all">{{ $t('Hela historiken') }}</option>
          </select></label
        >
      </div>
      <div v-if="mode === 'range'" class="row">
        <label>{{ $t('Från') }}<input type="month" v-model="from" required /></label
        ><label>{{ $t('Till') }}<input type="month" v-model="to" required /></label>
      </div>
      <label class="check"
        ><input type="checkbox" v-model="rescan" />
        {{ $t('Kontrollera äldre månader igen när cachetiden gått ut') }}</label
      >
      <div>
        <button class="primary">{{ $t('Starta synkning') }}</button>
      </div>
      <div v-for="p in history?.players" :key="p.id">
        {{ p.name }} {{ $t('· Senast synkad') }} {{ instant(p.lastSync) }}
        {{ $t('· Nyaste parti') }}
        {{ instant(p.newest) }}
      </div>
    </form>
    <p class="muted">
      {{ $t('Efterdrag är ett fristående projekt utan koppling till Chess.com.') }}
    </p>
  </section>
  <details v-if="issues.length" class="panel">
    <summary>{{ $t('Överhoppade partier') }}</summary>
    <p v-for="r in issues" :key="r.id">{{ r.source }} · {{ $t(r.reason) }}</p>
  </details>
</template>
