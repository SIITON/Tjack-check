<script setup>
import { ref, computed, onMounted, watchEffect, defineAsyncComponent } from 'vue'
import { language, switchLanguage, t } from './i18n.js'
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
  BookOpen,
  Swords,
  Ellipsis,
  Languages,
} from '@lucide/vue'
import { settings, refresh, error, notice, filters, flushAll } from './api.js'
import Archive from './Archive.vue'
import Importer from './Importer.vue'
import Review from './Review.vue'
import Practice from './Practice.vue'
import Stats from './Stats.vue'
import Manage from './Manage.vue'
const Openings = defineAsyncComponent(() => import('./Openings.vue'))
const Coach = defineAsyncComponent(() => import('./Coach.vue'))
const more=ref()
const routes = {
  games: ['Partier', LibraryBig],
  review: ['Att granska', Inbox],
  practice: ['Träna', Layers],
  openings: ['Öppningar', BookOpen],
  coach: ['Coach', Swords],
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
watchEffect(() => {
  document.documentElement.lang = language.value
  if (page.value) document.title = t(routes[page.value][0]) + ' · Efterdrag'
})
async function navigate() {
  more.value?.close()
  const parts = location.hash.slice(2).split('/')
  if (!Object.hasOwn(routes, parts[0])) parts[0] = 'games'
  route.value = parts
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
    <nav :aria-label="$t('Huvudmeny')">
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
          <component :is="icon" />{{ $t(label)
          }}<b v-if="name === 'practice' && settings.duePositions">{{ settings.duePositions }}</b
          ><b v-if="name === 'review' && settings.unreviewedGames">{{
            settings.unreviewedGames
          }}</b>
        </a></template
      >
      <button class="nav-more" :class="{active:['queue','players','settings','review'].includes(page)}" @click="more.showModal()">
        <Ellipsis/>{{ $tr('Mer','More') }}
      </button>
    </nav>
    <dialog ref="more" class="more-menu" :aria-label="$tr('Fler sidor','More pages')" @click.self="more.close()">
      <div>
        <div class="row spread"><h2>{{ $tr('Mer','More') }}</h2><button class="icon" :aria-label="$tr('Stäng','Close')" @click="more.close()"><X/></button></div>
        <a v-for="name in ['review','players','queue','settings','import']" :key="name" :href="'#/'+name" @click="more.close()">
          <component :is="routes[name][1]||Plus"/>{{ $t(routes[name][0]) }}
        </a>
      </div>
    </dialog>
    <div class="engine">
      <Activity />{{
        settings.engine.ready
          ? settings.engine.id
          : settings.engine.problem
            ? $t('Motor frånkopplad')
            : $t('Startar motorn')
      }}<small>{{ $t('Lokalt på din server') }}</small>
    </div>
  </aside>
  <main v-if="page" :class="'page-' + page">
    <header>
      <div>
        <div class="eyebrow">
          {{
            page === 'game'
              ? $t('Partigenomgång')
              : page === 'practice'
                ? $t('Försök igen')
                : $t('Efterdrag / Schack')
          }}
        </div>
        <h1>{{ $t(routes[page][0]) }}</h1>
      </div>
      <div class="row actions">
        <button
          class="language-switch"
          @click="switchLanguage"
          :aria-label="$tr('EN · Switch to English', 'SV · Byt till svenska')"
          :title="$tr('Switch to English', 'Byt till svenska')"
        >
          <Languages />{{ $tr('EN', 'SV') }}
        </button>
        <label class="profile" v-if="['games', 'stats'].includes(page)"
          ><UsersRound /><select
            v-model="filters.player"
            :aria-label="$t('Spelarperspektiv')"
            @change="
              filters.side = '';
              version++
            "
          >
            <option value="">{{ $t('Alla spelare') }}</option>
            <option v-for="p in settings.players" :key="p.id">{{ p.name }}</option></select
          ><ChevronDown
        /></label>
        <a v-if="['games', 'review'].includes(page)" class="button primary" href="#/import"
          ><Plus />{{ $t('Importera') }}</a
        >
        <a v-if="page === 'import' || page === 'game'" class="button" href="#/games">{{
          $t('Till arkivet')
        }}</a>
      </div>
    </header>
    <p v-if="settings.engine.problem" class="warn">
      {{ $t(settings.engine.problem) }} {{ $t('Arkiv och uppspelning fungerar fortfarande.') }}
    </p>
    <div v-if="error" class="toast warn" role="alert">
      {{ $t(error)
      }}<button
        :aria-label="$t('Stäng meddelande')"
        @click="
          error = '';
          flushAll()
        "
      >
        <X />
      </button>
    </div>
    <div v-else-if="notice" class="toast" role="status">{{ $t(notice) }}</div>
    <Coach v-if="page === 'coach'" :key="route.join('/')" :route="route" />
    <Openings v-if="page === 'openings'" :key="route.join('/')" :initial="route[1]" />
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
      :initial-run="Number(route[4])"
      :initial-rev="Number(route[5])"
    />
    <Practice v-if="page === 'practice'" :key="route.join('/')" :id="route[1]" />
    <Stats v-if="page === 'stats'" :key="version" />
    <Manage v-if="['players', 'queue', 'settings'].includes(page)" :key="page" :page="page" />
  </main>
</template>
