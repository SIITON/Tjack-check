<script setup>
import { computed, ref } from 'vue'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Flame,
  Target,
  Trophy,
  Zap,
} from '@lucide/vue'
import { tr, t } from './i18n.js'
import { repertoire } from '../../shared/repertoire.js'

const props = defineProps(['training'])
defineEmits(['guide', 'study', 'revisit'])
const view = ref('all')
const limit = ref(9)
const focus = computed(() => props.training.mastery.filter((r) => r.weak && r.tries))
const examples = computed(() => {
  const map = new Map()
  for (const item of props.training.daily.items) {
    if ((item.status === 'fail' || item.status === 'hint') && !map.has(item.label))
      map.set(item.label, item)
  }
  return map
})
const familyLines = new Map()
for (const r of repertoire) {
  const family = r.name.split(':')[0]
  if (!familyLines.has(family)) familyLines.set(family, r.id)
}
const line = (row) => row.line ?? familyLines.get(row.label)
const rows = computed(() =>
  (view.value === 'weak' ? focus.value : props.training.mastery)
    .slice()
    .sort(
      (a, b) =>
        Number(Boolean(b.weak && b.tries)) - Number(Boolean(a.weak && a.tries)) ||
        a.percent - b.percent ||
        b.tries - a.tries ||
        a.label.localeCompare(b.label),
    ),
)
function status(r) {
  if (!r.tries) return tr('Testa ur minnet', 'Ready for recall')
  if (r.weak) return tr('Öva igen', 'Needs work')
  if (r.percent === 100) return tr('Bemästrad', 'Mastered')
  return tr('På god väg', 'Building skill')
}
function advice(r) {
  if (!r.tries)
    return tr(
      'Prova utan ledtrådar för att mäta vad du minns.',
      'Play without hints to test your recall.',
    )
  if (r.weak)
    return tr(
      'Repetera dragföljden med stöd innan du testar dig igen.',
      'Go through the guided line before your next test.',
    )
  if (r.percent === 100)
    return tr(
      'Testa en ny motståndare och se om du kan hålla nivån.',
      'Try a new opponent to put this opening to work.',
    )
  if (r.tries < 5)
    return tr(
      'Gör fler försök utan ledtrådar. Fem försök ger ett bättre underlag.',
      'Make a few more tries without hints. Aim for five tests.',
    )
  if (r.days < 3)
    return tr(
      'Öva på olika dagar för att befästa öppningen.',
      'Practise on different days to build lasting recall.',
    )
  return tr('Sikta på fler rätt på första försöket.', 'Aim for more first-try successes.')
}
function filter(key) {
  view.value = key
  limit.value = 9
}
</script>
<template>
  <div class="stack mastery">
    <section class="skill-summary">
      <div>
        <div class="eyebrow"><Trophy />{{ tr('Din träningsprofil', 'Your training profile') }}</div>
        <h2>{{ tr('Nivå', 'Level') }} {{ training.level }}</h2>
        <div class="level-track" aria-hidden="true">
          <i :style="{ width: (training.xp % 50) * 2 + '%' }"></i>
        </div>
        <div class="row spread">
          <strong>{{ training.xp }} XP</strong
          ><small
            >{{ 50 - (training.xp % 50) }} {{ tr('XP till nästa nivå', 'XP to next level') }}</small
          >
        </div>
      </div>
      <div class="summary-metrics">
        <div>
          <small>{{ tr('Öppningar', 'Openings') }}</small><strong
            ><Zap />{{ training.phases.opening }} XP</strong
          >
        </div>
        <div>
          <small>{{ tr('Dagar i rad', 'Day streak') }}</small><strong
            ><Flame />{{ training.streak }}</strong
          >
        </div>
      </div>
    </section>
    <div class="row spread">
      <h2>{{ tr('Så sitter öppningarna', 'Opening mastery') }}</h2>
      <div class="tabs" v-if="training.mastery.length">
        <button :class="{ chosen: view === 'all' }" @click="filter('all')">
          {{ tr('Alla', 'All') }} · {{ training.mastery.length }}
        </button>
        <button :class="{ chosen: view === 'weak' }" @click="filter('weak')">
          {{ tr('Öva mer', 'Needs work') }} · {{ focus.length }}
        </button>
      </div>
    </div>
    <p>
      {{
        tr(
          'Här samlas all din träning, oavsett vilket arkiv du valt. Öppningarna där du behöver mest övning visas först.',
          'This includes your training across all archive players. The openings that need the most practice come first.',
        )
      }}
    </p>
    <details>
      <summary><CircleHelp />{{ tr('Hur beräknas nivån?', 'How is mastery measured?') }}</summary>
      <p>
        {{
          tr(
            'Måttet bygger på upp till 20 av dina senaste tester per öppning. Första försöket i en ställning, drag mot coachen och rena minnesrundor är tester. En visad lösning räknas som en miss.',
            'Each opening uses up to 20 recent tests. First attempts, opening moves against the coach and clean memory runs count. Revealing an answer counts as a miss.',
          )
        }}
      </p>
      <p>
        {{
          tr(
            'Vi väger ned träffsäkerheten tills du gjort fem tester på minst tre olika dagar. Under 70 % rätt får du rådet att öva mer. Guidade övningar ger XP och förbereder dig för testerna.',
            'Accuracy is weighted down until you have five tests over at least three days. Below 70% accuracy we suggest more practice. Guided study earns XP and prepares you for tests.',
          )
        }}
      </p>
    </details>
    <section v-if="!rows.length" class="panel empty">
      <Target />
      <h3>
        {{
          view === 'weak'
            ? tr('Inget behöver extra träning just nu', 'No weak spots right now')
            : tr('Börja med en öppning', 'Start with one opening')
        }}
      </h3>
      <p>
        {{
          tr(
            'Följ en guidad variant och spela den sedan ur minnet för att se dina framsteg.',
            'Follow a guided line and then play it from memory to see your progress.',
          )
        }}
      </p>
      <button class="primary" @click="$emit('guide')">
        <BookOpen />{{ tr('Utforska guiden', 'Explore guide') }}
      </button>
    </section>
    <div class="mastery-grid">
      <article
        v-for="r in rows.slice(0, limit)"
        :key="r.label"
        class="panel stack mastery-item"
        :class="{ weak: r.weak && r.tries }"
      >
        <div class="row spread">
          <span class="rank"
            ><CheckCircle2 v-if="r.percent === 100" /><Target v-else />{{ status(r) }}</span
          >
          <strong>{{ r.xp }} XP</strong>
        </div>
        <h3>{{ t(r.label) }}</h3>
        <div class="meter">
          <span><i :style="{ width: r.percent + '%' }"></i></span>
          <strong>{{ r.tries ? r.percent + '%' : '—' }}</strong>
        </div>
        <small
          >{{ r.correct }} / {{ r.tries }} {{ tr('rätt totalt', 'correct overall') }} · {{ r.days }}
          {{ r.days === 1 ? tr('dag', 'day') : tr('dagar', 'days') }}</small
        >
        <p>{{ advice(r) }}</p>
        <div class="actions-row">
          <small
            >{{ tr('Guidat', 'Guided') }} {{ r.guided }} · {{ tr('Minne', 'Memory') }}
            {{ r.memory }} · {{ tr('Coachdrag', 'Coach moves') }} {{ r.coach }}</small
          >
          <button
            v-if="examples.has(r.label)"
            class="primary"
            @click="$emit('revisit', examples.get(r.label))"
          >
            {{ tr('Öva på dagens miss', 'Retry today’s mistake') }}<ArrowRight />
          </button>
          <button v-if="line(r) != null" @click="$emit('study', line(r), !(r.weak && r.tries))">
            {{
              r.weak && r.tries
                ? tr('Repetera med stöd', 'Relearn this line')
                : tr('Spela ur minnet', 'Play from memory')
            }}<ArrowRight />
          </button>
          <button v-else @click="$emit('guide')">
            <BookOpen />{{ tr('Välj en variant', 'Choose a line') }}
          </button>
        </div>
      </article>
    </div>
    <button v-if="rows.length > limit" @click="limit += 9">
      {{ tr('Visa fler', 'Show more') }}
    </button>
  </div>
</template>
<style scoped>
.mastery {
  gap: 16px;
}
.skill-summary {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(265px, 1fr);
  align-items: center;
  gap: clamp(20px, 4vw, 48px);
  padding: clamp(22px, 3vw, 34px);
  background: radial-gradient(ellipse at 86% 28%, #2c7264, transparent 58%), #133b3e;
  color: #fffefa;
  border-radius: 20px;
}
.eyebrow,
.skill-summary svg {
  color: #ffda92;
}
.skill-summary small {
  color: #e0efea;
}
.skill-summary h2 {
  font-size: clamp(1.7rem, 2.7vw, 2.1rem);
}
.summary-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.summary-metrics > div {
  display: grid;
  align-content: space-between;
  gap: 10px;
  padding: 14px;
  background: #0e363bb3;
  border: 1px solid #e0efea42;
  border-radius: 12px;
}
.summary-metrics strong {
  display: flex;
  align-items: center;
  font-size: 1.16rem;
  gap: 5px;
  flex-wrap: wrap;
}
.level-track,
.meter > span {
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 5px;
  background: #ffffff30;
}
.level-track {
  margin-block: 14px 10px;
}
i {
  display: block;
  height: 100%;
  border-radius: 5px;
  background: #ffda92;
}
.meter {
  display: flex;
  align-items: center;
  gap: 12px;
}
.meter > span {
  flex: 1;
  background: #e4e6df;
}
.meter i {
  background: var(--teal);
}
.weak i {
  background: #bc5b35;
}
summary,
.rank {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--teal);
  font-weight: 750;
}
details p {
  margin-block: 10px;
}
.rank {
  font-size: 0.84rem;
  background: #e3f2e9;
  border-radius: 20px;
  padding: 6px 12px;
}
.weak .rank {
  background: #ffeadc;
  color: #8b3516;
}
.rank svg {
  width: 16px;
}
.mastery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
  gap: 16px;
}
.mastery-item {
  margin: 0;
  padding: 20px;
  gap: 12px;
}
.mastery-item h3 {
  font-size: 1.15rem;
  overflow-wrap: anywhere;
}
.mastery-item p {
  font-size: 0.92rem;
}
.actions-row {
  display: grid;
  gap: 12px;
  border-top: 1px solid var(--rule);
  padding-top: 12px;
  margin-top: auto;
}
@media (max-width: 680px) {
  .skill-summary {
    grid-template-columns: 1fr;
    padding: 20px;
  }
  .summary-metrics > div {
    padding: 10px;
  }
}
</style>
