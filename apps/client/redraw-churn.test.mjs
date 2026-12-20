// Redraw-churn test. Every screen that rebuilds its DOM when a change key moves gets ONE ROW in SCREENS below: {name, key(state,pilot)}.
// The test runs a real world (real region, ports, ships, mission catalog) and builds the client state the way the server does
// (regionalState + missionSystemView), then checks that two consecutive ticks in which nothing the screen shows has changed give equal
// keys. States: docked at a real port, in flight, and just after a fight (contract side, mission side, attacked factions and grudge
// are all counting down every tick, tickPilotSides in npc-engagement.mjs). A key that moves every tick redraws the screen 15 times a
// second (the 2026-11-28 port desk bug that swallowed clicks). A new screen: add a row, and call noteRedraw(name) from redraw-watch.js
// when it rebuilds. Known gaps are listed at the bottom.
import test from 'node:test';
import assert from 'node:assert/strict';
import {joinRegion,tickRegion,regionalState} from '../../packages/sim/regional.mjs';
import {missionSystemView,advanceMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions as storyMissions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {newRegion} from '../../packages/sim/mission-autoplay-support.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {crewShip,exchangeConsignment} from '../../packages/sim/npc-pilots.mjs';
import {portDeskParts,bondedStorageParts,missionUiParts,lootTileSignature} from './port-key.mjs';
import {stateKey} from './state-key.js';
import {replayUiKey} from './campaign-replay-ui.mjs';
import {pilotTrainingUiKey} from './pilot-training-ui.mjs';
import {hiredRadioKey} from './hired-radio.js';
import {flightRadioKey} from './flight-radio-hud.js';

const DT=1/15;
// The story missions plus a year of generated contracts, as the server serves them.
const definitions=[...storyMissions,...generateMissionContracts('churn',2258,0)];
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const sample=[hardwareInstance(grade('courierScreen'),'churn-a'),hardwareInstance(grade('courierDrive_u'),'churn-b')];
const desk=selected=>(state,pilot)=>stateKey(portDeskParts({visibleReceipt:pilot.account.receipt,p:pilot,m:{choice:undefined},state,psi:undefined,zoneIds:undefined,selected}));
// {name, key(state,pilot)}: one row per screen.
import {transferKey} from './transfer-panel.js';
import {nextStep,sceneArt,sceneParts} from './dock-scene-view.mjs';
export const SCREENS=[
  {name:'transfer routes',key:(_,pilot)=>transferKey(pilot.docked?null:pilot.account.encounterTransit)},
  {name:'port desk (hangar)',key:desk('hangar')},
  {name:'port desk (market tab)',key:desk('market')},
  {name:'Outfitter (rebuilds on the port desk key)',key:desk('outfitter')},
  {name:'Bonded Storage',key:(state,pilot)=>stateKey(bondedStorageParts({ready:!!pilot.docked,modelVersion:1,pilot,search:'',pending:false,refusalText:undefined}))},
  {name:'boarding loot tiles',key:(state,pilot)=>[...sample,...(pilot.account.items??[])].map(item=>lootTileSignature(item,pilot)).join('|')},
  {name:'mission system UI',key:(state,pilot)=>stateKey(missionUiParts({model:state.missionSystem,state,pilot,rangerReady:false}))},
  {name:'docked scene',key:(state,pilot)=>stateKey((state.missionSystem?.activeRuns??[]).map(row=>sceneParts({row,art:sceneArt(row,{year:state.missionSystem.year,portraits:new Set()}),next:nextStep(row)},pilot.portId)))},
  {name:'flight-radio',key:state=>[
    ...(state.missionHails??[]).map(flightRadioKey),
    ...(state.missionBeats??[]).map(beat=>flightRadioKey({id:beat.id,...beat.line})),
    ...[state.distress,state.frontierContact].filter(Boolean).map(call=>flightRadioKey({id:call.id,speaker:call.callsign??call.name,text:call.acknowledgement??call.line,title:call.title})),
  ].join('|')},
  {name:'campaign replay UI',key:(state,pilot)=>replayUiKey({active:!!state.campaignReplay?.active,requested:false,library:null,reason:'',preview:null,docked:!!pilot.docked})},
  {name:'word journal and venue word',key:state=>JSON.stringify([state.missionSystem?.word,state.missionSystem?.venue?.word])},
  {name:'pilot training',key:(state,pilot)=>pilotTrainingUiKey(pilot)},
  {name:'hired radio',key:(state,pilot)=>hiredRadioKey(pilot)},
];

function world(){
  const region=newRegion();
  joinRegion(region,'churn-pilot','Churn');
  const pilot=region.get('epsilon').pilots.get('churn-pilot');
  advanceMissionSystem(region,0,definitions);// builds the real mission graph, as the room does
  return {region,pilot};
}
// What the client gets: the world snapshot plus the mission view the server adds.
function clientState(region,pilot){
  const state=regionalState(region,pilot.id);
  state.missionSystem=missionSystemView(region,pilot,definitions);
  return {state,own:state.pilots.find(p=>p.id===pilot.id)};
}
function run(prepare,ticks=45){
  const {region,pilot}=world();prepare(region,pilot);
  const keys=SCREENS.map(()=>[]);
  for(let n=0;n<ticks;n++){
    tickRegion(region,DT);
    const {state,own}=clientState(region,pilot);
    SCREENS.forEach((screen,i)=>keys[i].push(screen.key(state,own)));
  }
  return keys;
}
const dock=pilot=>Object.assign(pilot,{docked:true,portId:'station'});
function fight(pilot){
  Object.assign(pilot.account,{contractSide:{faction:'earth',seconds:90},missionSide:{faction:'narn',seconds:90},attackedFactions:{narn:30},grudge:{earth:.5}});
}
const stages={
  'docked at a real port':(region,pilot)=>{dock(pilot);},
  'in flight':(region,pilot)=>{pilot.docked=false;pilot.portId=null;},
  'just after a fight, side countdowns ticking':(region,pilot)=>{fight(pilot);},
  'in flight just after a fight':(region,pilot)=>{pilot.docked=false;pilot.portId=null;fight(pilot);},
};
for(const [stage,prepare] of Object.entries(stages)){
  test('no screen key moves between ticks while '+stage,()=>{
    const keys=run(prepare);
    SCREENS.forEach((screen,i)=>{
      const moves=keys[i].filter((key,n)=>n&&key!==keys[i][n-1]).length;
      assert.equal(moves,0,screen.name+' key changed on '+moves+' of '+(keys[i].length-1)+' consecutive ticks '+stage);
    });
  });
}
// Owner 2026-12-20: the contract pictures flashed while a timed contract ran, because its countdown rebuilt the port page every second.
// The two stages above never see it: they hold no timed run, and a per-second counter moves on only one tick in fifteen.
test('a timed contract running while docked never redraws the port, tracked or not',()=>{
  const {region,pilot}=world();dock(pilot);
  const view=()=>missionSystemView(region,pilot,definitions);
  const intercept=view().contracts.find(row=>row.contract.variant==='intercept'||definitions.find(entry=>entry.id===row.id).contract.variant==='intercept');
  assert.ok(intercept,'Babylon 5 posts an intercept contract');
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:intercept.id,offerRevision:intercept.offerRevision},definitions),region.missionGraph.notice);
  for(const tracked of [true,false]){
    const run=view().activeRuns[0];
    if(!tracked)region.missionGraph.tracked[Object.keys(region.missionGraph.tracked)[0]]=null;
    const keys=SCREENS.map(()=>new Set()),clock=new Set();
    for(let n=0;n<45;n++){
      tickRegion(region,DT);advanceMissionSystem(region,DT,definitions);
      const {state,own}=clientState(region,pilot);
      clock.add(state.missionSystem.activeRuns.find(entry=>entry.runId===run.runId).timeLeft);
      SCREENS.forEach((screen,i)=>keys[i].add(screen.key(state,own)));
    }
    assert.ok(clock.size>=3,'the clock really counted down: '+[...clock]);
    SCREENS.forEach((screen,i)=>assert.equal(keys[i].size,1,screen.name+' redrew '+(keys[i].size-1)+' times in 3 s'+(tracked?'':' untracked')));
  }
});
test('the keys still move when something a screen shows really changes',()=>{
  const {region,pilot}=world();
  const read=()=>{const {state,own}=clientState(region,pilot);return Object.fromEntries(SCREENS.map(screen=>[screen.name,screen.key(state,own)]));};
  const before=read();pilot.account.credits+=1;pilot.account.items=[...(pilot.account.items??[]),sample[0]];const after=read();
  for(const name of ['port desk (hangar)','Bonded Storage'])assert.notEqual(after[name],before[name],name);
});
test('a freighter consignment redraws the Trading post without rebuilding the Outfitter',()=>{
  const {region,pilot}=world();
  const berth=region.get('epsilon');
  Object.assign(pilot,{docked:true,portId:'station'});
  const read=()=>{
    const {state,own}=clientState(region,pilot);
    state.marketStock=structuredClone(berth.marketStock?.[pilot.portId]??{});
    return {market:desk('market')(state,own),outfitter:desk('outfitter')(state,own)};
  };
  const before=read();
  const freighter={id:'churn-courier',kind:'freighter',hullId:'bulk-freighter'};
  crewShip(freighter,'civilian');
  exchangeConsignment(berth,freighter,1,'new_harbor');
  const after=read();
  assert.notEqual(after.market,before.market,'Trading post reflects the new stock');
  assert.equal(after.outfitter,before.outfitter,'Outfitter keeps its existing ship diagram');
  pilot.account.credits+=1;
  assert.notEqual(read().outfitter,after.outfitter,'Outfitter reflects a real balance change');
});
// Gaps: the Outfitter has no key of its own (it redraws through the port desk key, row above). Journal, Star chart, comms log, duel hail,
// death report and the hyper overlay compare inline JSON.stringify signatures inside their render functions, with no pure key to call.
