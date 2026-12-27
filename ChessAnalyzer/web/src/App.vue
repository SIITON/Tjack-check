<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  LibraryBig,
  ChartNoAxesCombined,
  Layers,
  Settings2,
  ListChecks,
  UsersRound,
  Inbox,
  Plus,
  X,
  ChevronDown,
  Activity,
} from '@lucide/vue'
import { settings, refresh, error, notice, filters, flushAll } from './api.js'
import Archive from './Archive.vue'
import Importer from './Importer.vue'
import Review from './Review.vue'
import Practice from './Practice.vue'
import Stats from './Stats.vue'
import Manage from './Manage.vue'
const routes = {
  games: ['Partier', LibraryBig],
  review: ['Att granska', Inbox],
  practice: ['Träna', Layers],
  stats: ['Statistik', ChartNoAxesCombined],
  players: ['Spelare', UsersRound],
  queue: ['Kö', ListChecks],
  settings: ['Inställningar', Settings2],
  game: ['Analys'],
  import: ['Importera'],
}
const route = ref([])
const page = computed(() => route.value[0])
const version = ref(0)
async function navigate() {
  const parts = location.hash.slice(2).split('/')
  if (!Object.hasOwn(routes, parts[0])) parts[0] = 'games'
  route.value = parts
  document.title = routes[parts[0]][0] + ' · Efterdrag'
  window.scrollTo(0, 0)
  await flushAll()
  await refresh()
}
onMounted(() => {
  window.addEventListener('hashchange', navigate)
  navigate()
  setInterval(() => {
    if (!document.hidden && !settings.engine.ready && !settings.engine.problem) refresh()
  }, 2000)
})
</script>
<template>
  <aside>
    <a class="brand" href="#/games"><img src="/mark.svg" alt="" />Efterdrag</a>
    <nav aria-label="Huvudmeny">
      <template v-for="([label, icon], name) in routes" :key="name">
        <a
          v-if="icon"
          :href="'#/' + name"
          :class="[
            'nav-' + name,
            { active: page === name || (name === 'games' && ['game', 'import'].includes(page)) },
          ]"
          :aria-current="page === name ? 'page' : null"
        >
          <component :is="icon" />{{ label
          }}<b v-if="name === 'practice' && settings.duePositions">{{ settings.duePositions }}</b
          ><b v-if="name === 'review' && settings.unreviewedGames">{{
            settings.unreviewedGames
          }}</b>
        </a></template
      >
    </nav>
    <div class="engine">
      <Activity />{{
        settings.engine.ready
          ? settings.engine.id
          : settings.engine.problem
            ? 'Motor frånkopplad'
            : 'Startar motorn'
      }}<small>Lokalt på din server</small>
    </div>
  </aside>
  <main v-if="page" :class="'page-' + page">
    <header>
      <div>
        <div class="eyebrow">
          {{
            page === 'game'
              ? 'Partigenomgång'
              : page === 'practice'
                ? 'Försök igen'
                : 'Efterdrag / Schack'
          }}
        </div>
        <h1>{{ routes[page][0] }}</h1>
      </div>
      <div class="row actions">
        <label class="profile" v-if="['games', 'stats'].includes(page)"
          ><UsersRound /><select
            v-model="filters.player"
            aria-label="Spelarperspektiv"
            @change="
              filters.side = '';
              version++
            "
          >
            <option value="">Alla spelare</option>
            <option v-for="p in settings.players" :key="p.id">{{ p.name }}</option></select
          ><ChevronDown
        /></label>
        <a v-if="['games', 'review'].includes(page)" class="button primary" href="#/import"
          ><Plus />Importera</a
        >
        <a v-if="page === 'import' || page === 'game'" class="button" href="#/games"
          >Till arkivet</a
        >
      </div>
    </header>
    <p v-if="settings.engine.problem" class="warn">
      {{ settings.engine.problem }} Arkiv och uppspelning fungerar fortfarande.
    </p>
    <div v-if="error" class="toast warn" role="alert">
      {{ error
      }}<button
        aria-label="Stäng meddelande"
        @click="
          error = '';
          flushAll()
        "
      >
        <X />
      </button>
    </div>
    <div v-else-if="notice" class="toast" role="status">{{ notice }}</div>
    <Archive
      v-if="page === 'games' || page === 'review'"
      :key="page + version"
      :inbox="page === 'review'"
    />
    <Importer v-if="page === 'import'" :initial="route[1]" />
    <Review
      v-if="page === 'game'"
      :key="route.join('/')"
      :id="Number(route[1])"
      :index="Number(route[2]) || 0"
      :perspective="route[3]"
    />
    <Practice v-if="page === 'practice'" :key="route.join('/')" :id="route[1]" />
    <Stats v-if="page === 'stats'" :key="version" />
    <Manage v-if="['players', 'queue', 'settings'].includes(page)" :key="page" :page="page" />
  </main>
</template>
