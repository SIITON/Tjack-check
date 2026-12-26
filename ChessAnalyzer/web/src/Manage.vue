<script setup>
import { ref, onMounted, onUnmounted, reactive } from 'vue'
import { Pause, Play, ArrowUp, Trash2, UserRoundPlus } from '@lucide/vue'
import { api, edit, refresh, settings, filters, instant, labels, flash, error, flushAll } from './api.js'
const props = defineProps(['page'])
const name = ref(''),
  jobs = ref([]),
  players = ref([]),
  confirm = ref(''),
  backup = ref(null),
  prefs = reactive({})
let timer
async function load() {
  await refresh()
  Object.assign(prefs, settings.preferences)
  if (props.page === 'players') players.value = (await api('sync/status')).players
  if (props.page === 'queue') jobs.value = await api('jobs')
}
onMounted(async () => {
  await load()
  if (props.page === 'queue') timer = setInterval(load, 2500)
})
onUnmounted(() => clearInterval(timer))
async function add() {
  await api('players', { name: name.value })
  name.value = ''
  await load()
}
async function change(path, data) {
  await api(path, data, 'PATCH')
  await load()
}
async function batch(night) {
  const r = await api('batch', { night, player: filters.player })
  flash(r.jobs.length + ' partier i kön')
  await load()
}
async function restore() {
  await flushAll()
  try {
    await api('import', { backup: JSON.parse(await backup.value.text()), confirm: confirm.value })
  } catch (e) {
    if (!error.value) error.value = 'Ogiltig säkerhetskopia'
    return
  }
  location.reload()
}
function perspective(name, page) {
  filters.player = name
  filters.side = ''
  location.hash = '/' + page
}
function update(k) {
  edit('settings', { [k]: prefs[k] })
}
</script>
<template>
  <template v-if="page === 'players'">
    <section class="panel stack">
      <h2>Du och dina vänner</h2>
      <form class="row" @submit.prevent="add">
        <label
          >Offentligt användarnamn<input
            placeholder="Namn på Chess.com"
            required
            v-model.trim="name" /></label
        ><button class="primary"><UserRoundPlus /> Lägg till vän</button>
      </form>
      <p>Att lägga till en spelare hämtar inga partier. Du väljer själv när historiken ska synkas.</p>
    </section>
    <section class="panel stack" v-for="p in players" :key="p.id">
      <div class="row spread">
        <h2>
          {{ p.name }} <small>{{ p.id === 1 ? 'Min profil' : 'Vän' }}</small>
        </h2>
        <button
          v-if="p.id !== 1"
          @click="change('players/' + p.id, { remove: true })"
          :aria-label="'Sluta följa ' + p.name"
        >
          <Trash2 /> Sluta följa
        </button>
      </div>
      <small>Senast synkad {{ instant(p.lastSync) }} · Nyaste parti {{ instant(p.newest) }}</small>
      <div class="row">
        <button @click="perspective(p.name, 'games')">Partier</button
        ><button @click="perspective(p.name, 'stats')">Statistik</button
        ><button @click="perspective(p.name, 'import/sync')">Synka</button>
        <label class="check"
          ><input
            type="checkbox"
            :checked="!!p.daily"
            @change="change('players/' + p.id, { daily: $event.target.checked })"
          />
          Dagligen efter kl. 04</label
        >
      </div>
    </section>
  </template>
  <template v-if="page === 'queue'">
    <section class="panel stack">
      <div class="row spread">
        <h2>Arbetskö</h2>
        <button @click="change('settings', { paused: !prefs.paused })">
          <component :is="prefs.paused ? Play : Pause" />{{
            prefs.paused ? 'Återuppta kön' : 'Pausa kön'
          }}
        </button>
      </div>
      <p>
        För {{ filters.player || 'alla spelare' }} · Bara partier utan färdig analys. Nattkön tar upp
        till 100 partier, högst {{ prefs.limit }} per natt. <a href="#/settings">Ändra tider</a>
      </p>
      <div class="row">
        <button @click="batch(false)">Analysera senaste 10</button
        ><button @click="batch(true)">Lägg i nattkö</button>
      </div>
    </section>
    <section v-if="!jobs.length" class="panel empty">
      <h2>Kön är tom</h2>
      <a href="#/games">Välj ett parti att analysera</a>
    </section>
    <section v-for="j in jobs" :key="j.id" class="panel stack">
      <div class="row spread">
        <strong
          >{{ labels[j.kind] }} · {{ j.payload.name || j.white + ' – ' + j.black }}
          {{ j.night ? ' · Natt' : '' }}</strong
        ><span class="pill">{{ labels[j.state] }} · {{ j.progress }} / {{ j.total }}</span>
      </div>
      <progress :value="j.progress" :max="j.total"></progress>
      <p class="warn" v-if="j.error">{{ j.error }}</p>
      <div v-if="j.kind === 'sync'" class="scroll">
        <p v-for="m in j.payload.outcomes" :key="m.month">
          {{ m.month }} · {{ m.status }} · {{ m.added ?? 0 }} nya · {{ m.duplicate ?? 0 }} befintliga ·
          {{ m.error ?? 0 }} överhoppade
        </p>
      </div>
      <div class="row">
        <a v-if="j.payload.game" :href="'#/game/' + j.payload.game">Öppna parti</a>
        <button
          v-if="['queued', 'running'].includes(j.state)"
          @click="change('jobs/' + j.id, { action: 'pause' })"
        >
          Pausa
        </button>
        <button v-if="j.state === 'paused'" @click="change('jobs/' + j.id, { action: 'resume' })">
          Fortsätt
        </button>
        <template v-if="['queued', 'running', 'paused'].includes(j.state)"
          ><button @click="change('jobs/' + j.id, { action: 'first' })"><ArrowUp /> Prioritera</button
          ><button @click="change('jobs/' + j.id, { action: 'cancel' })">Avbryt</button></template
        >
        <button
          v-if="['cancelled', 'failed'].includes(j.state)"
          @click="change('jobs/' + j.id, { action: 'retry' })"
        >
          Försök igen
        </button>
      </div>
    </section>
  </template>
  <template v-if="page === 'settings'">
    <section class="panel stack">
      <h2>Nattanalys och träning</h2>
      <p>Stockholmstid. Du startar nattanalys i kön. Vanliga analyser kan köras när som helst.</p>
      <div class="row">
        <label
          v-for="[k, title, min, max] in [
            ['start', 'Starttimme', 0, 23],
            ['end', 'Sluttimme', 0, 23],
            ['limit', 'Partier per natt', 1, 30],
            ['tolerance', 'Tolerans i cp', 0, 150],
          ]"
          :key="k"
          >{{ title
          }}<input type="number" :min="min" :max="max" v-model.number="prefs[k]" @input="update(k)"
        /></label>
      </div>
    </section>
    <section class="panel stack">
      <h2>Säkerhetskopia</h2>
      <a href="/api/export">Hämta hela arkivet som JSON</a>
      <details>
        <summary>Återställ från fil</summary>
        <form class="stack" @submit.prevent="restore">
          <p>
            Detta ersätter hela arkivet, inklusive anteckningar och övningar. Pausa kön först. En kopia
            sparas på servern.
          </p>
          <label
            >Välj export<input
              type="file"
              accept=".json"
              required
              @change="backup = $event.target.files[0]"
          /></label>
          <label>Skriv ÅTERSTÄLL<input v-model="confirm" /></label
          ><button :disabled="confirm !== 'ÅTERSTÄLL'">Ersätt arkivet</button>
        </form>
      </details>
    </section>
    <section class="panel stack">
      <h2>Om Efterdrag · 1.0</h2>
      <p>Efterdrag är ett fristående projekt utan koppling till Chess.com.</p>
      <p>
        Endast för avslutade partier. Stockfish ger lokala uppskattningar. En positiv siffra betyder
        fördel för vit, även när du vänder brädet.
      </p>
      <p>
        Stockfish 19 · GPLv3. Pjäser av Cburnett och Rfc1394, anpassade av shaack ·
        <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. Manrope · OFL. Lucide
        · ISC. <a href="/licenses.txt">Licenser och upphovspersoner</a>
      </p>
    </section>
  </template>
</template>
