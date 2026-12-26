// An escort must need the pilot (owner 2026-12-19). On every story escort with a fight, through the real mission, its own start effects and the real
// tick: a pilot who stays beside the ward and never fires loses it, whatever the seed; with the attackers beaten, the ward arrives.
// This says nothing about how hard the fight is for a pilot who does fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {escort,escortKey as key} from './escort-idle-pilot.mjs';
import {leafObjectives} from './mission-detection.mjs';

const SEEDS=[1,2,3,4],WARNING=20;// seconds of contact a pilot gets before the ward is lost
// `completed`: missions won before. `start` is an earlier node when the ward or an attacker comes from there; `flags` and `picks` choose the road to the escort; `systemId` is where it flies.
export const ESCORTS=[
  {id:'ch1-firing-line',node:'trader',ward:['kettle'],systemId:'epsilon'},
  {id:'ch1-mind-war',node:'depart',ward:['quiet-ash'],systemId:'new_harbor'},
  // Who boarded decides who helps and who hunts: a patrol pilot joins on the list road, and Varo pays one pair off on his.
  {id:'ch2-coming-of-shadows',node:'escort',flags:{'ch2.berths':'list'},ward:['relief'],systemId:'narn'},
  {id:'ch2-coming-of-shadows',node:'escort',flags:{'ch2.berths':'varo'},ward:['relief'],systemId:'narn'},
  {id:'ch2-twilight',node:'sanctuaryBattle',ward:['narn-cruiser'],systemId:'epsilon'},
  {id:'ranger-quiet-cargo',node:'raid',start:'outbound',picks:['refuse'],ward:['quiet-transport'],systemId:'luminous_reach'},
  {id:'ch3-shadow-dancing',node:'breakout',ward:['third-mercy'],systemId:'silent_spire'},
  {id:'ch3-shadow-dancing',node:'coverSorel',start:'launchConvoy',flags:{'ch3.patronRoute':'delivered'},ward:['sorel-courier'],systemId:'gorash'},
  {id:'ch3-shadow-dancing',node:'coverCivilians',start:'launchConvoy',flags:{'ch3.patronRoute':'turned'},ward:['last-light'],systemId:'gorash'},
  {id:'ch3-shadow-dancing',node:'rescue',start:'field',picks:['rescue'],ward:['pods','last-boat'],systemId:'silent_spire'},
  // Night Scale needs a tow: the idle pilot gives none, and the one who has beaten the looters does.
  {id:'ch4-apotheosis',node:'burn',start:'gate',flags:{'ch4.colony':'silent'},tow:250,ward:['coop-long-tare','coop-second-shift','coop-night-scale'],systemId:'kar_desh_belt'},
  {id:'side-proxima',node:'rescue',ward:['rescue-cutter'],systemId:'proxima'},
  {id:'ch4-endgame',node:'chorus',ward:['chorus'],systemId:'sol'},
  // Both friends a pilot can have earned fly along; they still do not hold it alone.
  {id:'ch4-endgame',node:'chorus',flags:{'ch3.manifest':'kept','ch4.darkness':'franklin'},ward:['chorus'],systemId:'sol'},
  // With the two crane drivers of Air for Mars as well: four friends at the most.
  {id:'ch4-endgame',node:'chorus',flags:{'side.marsAir':'told'},completed:['side-mars-air'],ward:['chorus'],systemId:'sol'},
  {id:'ch4-endgame',node:'chorus',flags:{'ch3.manifest':'kept','ch4.darkness':'franklin','side.marsAir':'told'},completed:['side-mars-air'],ward:['chorus'],systemId:'sol'},
  {id:'side-mars-air',node:'crossing',ward:['long-handle','second-bell'],systemId:'sol'},
  // The lighter and the fighters come from `marks`: a pilot this near to the lighter is near enough to the moored ships for the scan.
  {id:'side-cradles',node:'home',start:'marks',beside:150,ward:['lighter'],systemId:'crestfall_estate'},
  {id:'convoy-zagros',node:'escort',start:'launch',ward:['zagros-haulers'],systemId:'zagros'},
];
// Escorts where an idle pilot need not lose the ward, each with its reason.
const EXEMPT={
  'side-tuesday/besideFriends':'a farewell flight: no attackers, an invulnerable ship; the pilot is needed for the reading (mission-calls.test.mjs)',
  'side-tuesday/besideAlone':'a farewell flight: no attackers, an invulnerable ship; the pilot is needed for the reading (mission-calls.test.mjs)',
  'ranger-quiet-cargo/outbound':'no attackers: the raid is the next leg',
  'ranger-quiet-cargo/crossing':'no attackers: the last two kilometres at Minbar',
  'ch5-fall/descent':'no attackers, and the President’s White Star is an invulnerable canon ship',
  'ch5-fall/escort':'the farewell flight: no attackers, an invulnerable canon ship',
  'ch5-objects-at-rest/escort':'the farewell flight: no attackers, an invulnerable canon ship',
};
test('every story escort is in the table, or exempt with a reason',()=>{
  const listed=new Set([...ESCORTS.map(key),...Object.keys(EXEMPT)]),missing=[];
  for(const def of missionDefinitions)for(const [node,body] of Object.entries(def.nodes))
    if(leafObjectives(body.objective).some(item=>item.type==='escort')&&!listed.has(def.id+'/'+node))missing.push(def.id+'/'+node);
  assert.deepEqual(missing,[]);
});

for(const row of ESCORTS)test(key(row)+(row.flags?' '+JSON.stringify(row.flags):'')+': an idle pilot loses the ward; with the attackers beaten it arrives',{timeout:600000},t=>{
  const idle=SEEDS.map(seed=>escort(row,{seed}));
  const line=idle.map(run=>run.allLost?'lost '+Math.round(run.lost-run.contact)+' s after contact ('+Math.round(run.contact)+'-'+Math.round(run.lost)+' s'+(run.pilotDown?', pilot down '+Math.round(run.pilotDown):'')+')':'KEPT '+(run.total-run.down)+' of '+run.total+', '+run.left.join('/')+'% left ('+run.node+' at '+Math.round(run.seconds)+' s)');
  t.diagnostic(key(row)+': '+line.join('; '));
  const safe=escort(row,{beaten:true});
  t.diagnostic(key(row)+' beaten: '+(safe.arrived?'arrived':'NOT arrived')+' at '+Math.round(safe.seconds)+' s, '+safe.node);
  assert.ok(safe.arrived&&safe.down===0,'with the attackers beaten the ward arrives: '+JSON.stringify(safe));
  assert.ok(idle.every(run=>run.allLost),'an idle pilot must lose the ward: '+line.join('; '));
  assert.ok(idle.every(run=>run.lost-run.contact>=WARNING),'the pilot gets '+WARNING+' s of contact to act: '+line.join('; '));
});
