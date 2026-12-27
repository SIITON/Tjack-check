import { t, tr } from './i18n.js'
import { course } from '../../shared/coach.js'

export const coaches = [
  {elo:600,name:'Pip',fur:'#8ac672',light:'#e6f4a8',bg:'#cce9d0',style:['Nyfiken','Curious']},
  {elo:1000,name:'Ember',fur:'#ee8841',light:'#ffe5c4',bg:'#ffdfa7',style:['Lekfull','Playful']},
  {elo:1400,name:'Milo',fur:'#ac7660',light:'#ffe1bb',bg:'#f6d5bd',style:['Vaksam','Watchful']},
  {elo:1800,name:'Iris',fur:'#8276cc',light:'#eee2ff',bg:'#ddd8fa',style:['Orädd','Fearless']},
  {elo:2200,name:'Nox',fur:'#506a85',light:'#c3e3ed',bg:'#bddee7',style:['Skarpsynt','Sharp']},
  {elo:2600,name:'Vega',fur:'#287b79',light:'#d7f0dd',bg:'#a3ddcd',style:['Obeveklig','Relentless']},
]
export const coachFor=elo=>coaches.find(c=>c.elo===elo)
export function courseName(id){
  const c=course(id)
  return c?.title?tr(...c.title):t(c?.name)
}
export const phaseName=key=>({
  opening:tr('Öppning','Opening'),middle:tr('Mittspel','Middlegame'),
  end:tr('Slutspel','Endgame'),practice:tr('Övningar','Practice')
})[key]
export function outcome(g){
  if(!g.result)return tr('Pågår','In play')
  if(g.result==='1/2-1/2')return tr('Remi','Draw')
  return won(g)?tr('Vinst','Win'):tr('Förlust','Loss')
}
export const won=g=>g.result===(g.side==='w'?'1-0':'0-1')
