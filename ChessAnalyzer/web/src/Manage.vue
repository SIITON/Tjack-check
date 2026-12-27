<script setup>
import { ref, onMounted, onUnmounted, reactive } from 'vue'
import { Pause, Play, ArrowUp, Trash2, UserRoundPlus } from '@lucide/vue'
import {
  api,
  edit,
  refresh,
  settings,
  filters,
  instant,
  labels,
  flash,
  error,
  flushAll,
} from './api.js'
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
      <h2>{{ $t('Du och dina vänner') }}</h2>
      <form class="row" @submit.prevent="add">
        <label
          >{{ $t('Offentligt användarnamn')
          }}<input :placeholder="$t('Namn på Chess.com')" required v-model.trim="name" /></label
        ><button class="primary"><UserRoundPlus /> {{ $t('Lägg till vän') }}</button>
      </form>
      <p>
        {{
          $t(
            'Att lägga till en spelare hämtar inga partier. Du väljer själv när historiken ska synkas.',
          )
        }}
      </p>
    </section>
    <section class="panel stack" v-for="p in players" :key="p.id">
      <div class="row spread">
        <h2>
          {{ p.name }} <small>{{ p.id === 1 ? $t('Min profil') : $t('Vän') }}</small>
        </h2>
        <button
          v-if="p.id !== 1"
          @click="change('players/' + p.id, { remove: true })"
          :aria-label="$t('Sluta följa') + ' ' + p.name"
        >
          <Trash2 /> {{ $t('Sluta följa') }}
        </button>
      </div>
      <small
        >{{ $t('Senast synkad') }} {{ instant(p.lastSync) }} {{ $t('· Nyaste parti') }}
        {{ instant(p.newest) }}</small
      >
      <div class="row">
        <button @click="perspective(p.name, 'games')">{{ $t('Partier') }}</button><button
          @click="perspective(p.name, 'stats')"
        >
          {{ $t('Statistik') }}</button
        ><button @click="perspective(p.name, 'openings')">{{ $t('Öppningar') }}</button
        ><button @click="perspective(p.name, 'import/sync')">{{ $t('Synka') }}</button>
        <label class="check"
          ><input
            type="checkbox"
            :checked="!!p.daily"
            @change="change('players/' + p.id, { daily: $event.target.checked })"
          />
          {{ $t('Dagligen efter kl. 04') }}</label
        >
      </div>
    </section>
  </template>
  <template v-if="page === 'queue'">
    <section class="panel stack">
      <div class="row spread">
        <h2>{{ $t('Arbetskö') }}</h2>
        <button @click="change('settings', { paused: !prefs.paused })">
          <component :is="prefs.paused ? Play : Pause" />{{
            prefs.paused ? $t('Återuppta kön') : $t('Pausa kön')
          }}
        </button>
      </div>
      <p>
        {{ $t('För') }} {{ filters.player || $t('alla spelare') }}
        {{ $t('· Bara partier utan färdig analys. Nattkön tar upp till 100 partier, högst') }}
        {{ prefs.limit }} {{ $t('per natt.') }} <a href="#/settings">{{ $t('Ändra tider') }}</a>
      </p>
      <div class="row">
        <button @click="batch(false)">{{ $t('Analysera senaste 10') }}</button><button
          @click="batch(true)"
        >
          {{ $t('Lägg i nattkö') }}
        </button>
      </div>
    </section>
    <section v-if="!jobs.length" class="panel empty">
      <h2>{{ $t('Kön är tom') }}</h2>
      <a href="#/games">{{ $t('Välj ett parti att analysera') }}</a>
    </section>
    <section v-for="j in jobs" :key="j.id" class="panel stack">
      <div class="row spread">
        <strong
          >{{ $t(labels[j.kind]) }} · {{ j.payload.name || j.white + ' – ' + j.black }}
          {{ j.night ? ' ' + $t('· Natt') : '' }}</strong
        ><span class="pill">{{ $t(labels[j.state]) }} · {{ j.progress }} / {{ j.total }}</span>
      </div>
      <progress :value="j.progress" :max="j.total"></progress>
      <p class="warn" v-if="j.error">{{ $t(j.error) }}</p>
      <div v-if="j.kind === 'sync'" class="scroll">
        <p v-for="m in j.payload.outcomes" :key="m.month">
          {{ m.month }} · {{ m.status }} · {{ m.added ?? 0 }} {{ $t('nya ·') }}
          {{ m.duplicate ?? 0 }} {{ $t('befintliga ·') }} {{ m.error ?? 0 }} {{ $t('överhoppade') }}
        </p>
      </div>
      <div class="row">
        <a v-if="j.payload.game" :href="'#/game/' + j.payload.game">{{ $t('Öppna parti') }}</a>
        <button
          v-if="['queued', 'running'].includes(j.state)"
          @click="change('jobs/' + j.id, { action: 'pause' })"
        >
          {{ $t('Pausa') }}
        </button>
        <button v-if="j.state === 'paused'" @click="change('jobs/' + j.id, { action: 'resume' })">
          {{ $t('Fortsätt') }}
        </button>
        <template v-if="['queued', 'running', 'paused'].includes(j.state)"
          ><button @click="change('jobs/' + j.id, { action: 'first' })">
            <ArrowUp /> {{ $t('Prioritera') }}</button
          ><button @click="change('jobs/' + j.id, { action: 'cancel' })">
            {{ $t('Avbryt') }}
          </button></template
        >
        <button
          v-if="['cancelled', 'failed'].includes(j.state)"
          @click="change('jobs/' + j.id, { action: 'retry' })"
        >
          {{ $t('Försök igen') }}
        </button>
      </div>
    </section>
  </template>
  <template v-if="page === 'settings'">
    <section class="panel stack">
      <h2>{{ $t('Nattanalys och träning') }}</h2>
      <p>
        {{
          $t(
            'Stockholmstid. Du startar nattanalys i kön. Vanliga analyser kan köras när som helst.',
          )
        }}
      </p>
      <div class="row">
        <label
          v-for="[k, title, min, max] in [
            ['start', 'Starttimme', 0, 23],
            ['end', 'Sluttimme', 0, 23],
            ['limit', 'Partier per natt', 1, 30],
            ['tolerance', 'Tolerans i cp', 0, 150],
          ]"
          :key="k"
          >{{ $t(title)
          }}<input type="number" :min="min" :max="max" v-model.number="prefs[k]" @input="update(k)"
        /></label>
      </div>
    </section>
    <section class="panel stack">
      <h2>{{ $t('Säkerhetskopia') }}</h2>
      <a href="/api/export">{{ $t('Hämta hela arkivet som JSON') }}</a>
      <details>
        <summary>{{ $t('Återställ från fil') }}</summary>
        <form class="stack" @submit.prevent="restore">
          <p>
            {{
              $t(
                'Detta ersätter hela arkivet, inklusive anteckningar och övningar. Pausa kön först. En kopia sparas på servern.',
              )
            }}
          </p>
          <label
            >{{ $t('Välj export')
            }}<input type="file" accept=".json" required @change="backup = $event.target.files[0]"
          /></label>
          <label>{{ $t('Skriv ÅTERSTÄLL') }}<input v-model="confirm" /></label
          ><button :disabled="confirm !== 'ÅTERSTÄLL'">{{ $t('Ersätt arkivet') }}</button>
        </form>
      </details>
    </section>
    <section class="panel stack">
      <h2>{{ $t('Om Efterdrag · 1.2') }}</h2>
      <p>{{ $t('Efterdrag är ett fristående projekt utan koppling till Chess.com.') }}</p>
      <p>
        {{
          $t(
            'Endast för avslutade partier. Stockfish ger lokala uppskattningar. En positiv siffra betyder fördel för vit, även när du vänder brädet.',
          )
        }}
      </p>
      <p>
        {{ $t('Stockfish 19 · GPLv3. Pjäser av Cburnett och Rfc1394, anpassade av shaack ·') }}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. Manrope · OFL.
        Lucide · ISC. <a href="/licenses.txt">{{ $t('Licenser och upphovspersoner') }}</a>
      </p>
    </section>
  </template>
</template>
