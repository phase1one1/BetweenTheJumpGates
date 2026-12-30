// What an escort ward says and shows about itself: its state, its hails, its line on the objective, and the stop on its way (moved out of
// mission-scenarios.mjs, which moves the ship). One rule for every ward of every mission. Nothing here moves a ship.
import {findMissionEntities} from './mission-entities.mjs';
import {announceMissionHail} from './mission-hail-post.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {towWord} from './ward-tow.mjs';

export const ESCORT_RANGE=2500;
const ONCE=['outbound','stopped','resumed','gate'];
const GATHER_WORD=3;// seconds the first ones wait at the gate before one says so; ships in formation arrive within a moment
const ESCORT_HAIL_GAP=20,GATE_HOLD_RANGE=900;

// A stop on the way (route.stop: {position, seconds, name, hail, threat}), for any ward of any mission: it flies there first, waits until every ship of its
// group that can still fly has arrived, stays `seconds` longer, then flies on to the route's destination. With 0 seconds it is a waypoint it flies through. Progress is kept on the ship
// (missionStop: {arrived, left, done}); a ship without a stop, or from a save made before stops existed, has neither field.
export const pendingStop=ship=>ship.missionRoute?.stop&&!ship.missionStop?.done?ship.missionRoute.stop:null;
// With a `threat` (a hostile group, or a list of them) the wait is over as soon as all of them have come and none of their ships can fight any more.
const fights=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.withdrawal;
const beaten=(region,run,group,contacts)=>!!run.groups[group]&&!run.waves?.some(wave=>wave.group===group&&wave.node===run.node)&&!findMissionEntities(region,run,group,contacts).some(fights);
export function stepWardStop(region,run,ship,mates,dt,contacts){
  if(!pendingStop(ship)||!ship.missionStop?.arrived||mates.some(mate=>pendingStop(mate)&&!mate.missionStop?.arrived))return;
  const {threat}=ship.missionRoute.stop,clear=threat&&[threat].flat().every(group=>beaten(region,run,group,contacts));
  ship.missionStop.left=clear?0:Math.max(0,ship.missionStop.left-dt);
  if(ship.missionStop.left<=0)ship.missionStop.done=true;
}

// The groups sent against a ward's group are not beaten yet: a ship of theirs can still fight, or their second wave is still to come.
const pressed=(region,run,ship,contacts)=>Object.entries(run.groups).some(([group,{config,systemId}])=>systemId===run.groups[ship.missionGroup]?.systemId&&
  (config?.attackGroup===ship.missionGroup||config?.otherTargets?.includes(ship.missionGroup))&&!beaten(region,run,group,contacts));

// A stop at the route's own end is a wait for a berth: it flies there as to any destination, and has arrived when the wait is over.
const endsAt=ship=>!!ship.missionRoute?.stop&&ship.missionRoute.stop.position.every((v,i)=>v===ship.missionRoute.destination[i]);
const gone=ship=>!!(ship.missionGateRun||ship.missionGateDone);
export const wardStateOf=ship=>gone(ship)?'jumping':!ship.missionJoined?'waiting':ship.missionArrived?(ship.missionAtGate?'gate':ship.missionPressed?'pressed':ship.missionHalfway?'halfway':'arrived')
  :pendingStop(ship)?(ship.missionStop?.arrived?'stopped':endsAt(ship)?'underway':'outbound'):ship.missionStop?.done?(endsAt(ship)?'arrived':'resumed'):'underway';
// The ships of a ward's group that can still fly. They are the ones a gate hop waits for (mission-system.mjs): a lost or disabled ship holds nobody up.
export function wardMates(region,run,ship,contacts){
  const mates=findMissionEntities(region,run,ship.missionGroup,contacts).filter(mate=>!mate.destroyed&&!mate.disabled&&mate.hull>0);
  return mates.includes(ship)?mates:[ship];
}
// One state for the whole group, so it speaks once. It is at the gate ('gate', the word to jump) only when every ship holds there.
export function wardGroupState(mates){
  if(mates.length===1)return wardStateOf(mates[0]);
  if(mates.some(gone))return mates.every(gone)?'jumping':'following';
  const states=mates.map(wardStateOf);
  if(states.includes('gate'))return states.every(state=>state==='gate')?'gate':'gathering';
  return ['stopped','pressed','halfway','arrived','outbound','resumed','underway','waiting'].find(state=>states.includes(state));
}

const me=many=>many?'us':'me';
const wardHailText={
  waiting:()=>'Escort, I am holding until you are close. Come within '+(ESCORT_RANGE/1000)+' km and I will get under way.',
  underway:many=>'Under way. Stay with '+me(many)+'.',
  outbound:(many,stop,hop)=>stop.seconds===0?'We fly out to '+stop.name+' first, then '+(hop?'in to the gate':'on')+'. Stay with '+me(many)+'.':'First we stop at '+stop.name+'. Then we fly '+(hop?'back to the gate':'on')+'. Stay with '+me(many)+'.',
  stopped:(many,stop)=>stop.hail,
  resumed:(many,stop,hop)=>stop?.passed?stop.passed:stop?.seconds===0?'We are past '+stop.name+'. '+(hop?'Straight in to the gate now.':'Straight on from here.')+' Stay with '+me(many)+'.':'That is done. '+(hop?'Back to the gate now.':'Under way again.')+' Stay with '+me(many)+'.',
  gathering:()=>'I am at the gate. The others are still on their way. Please wait for them before you jump.',
  gate:many=>many?'We are all at the gate. Jump when you are ready and we will go through with you.':'At the gate. Jump when you are ready and I will go through with you.',
  following:()=>'The others have gone through. I will follow them when I reach the gate.',
  jumping:()=>'Going through with you.',
  pressed:(many,stop,hop,{near})=>'I am in, but they are still after '+me(many)+'. '+(near?'Get them off '+me(many)+'.':'Please come back.'),
  arrived:(many,stop,hop,{all,near})=>!near?'We have arrived, but you are a long way off. Come within '+(ESCORT_RANGE/1000)+' km and the job is done.'
    :all?'We have arrived. Thank you for the cover.':'I am in, and safe here. The others are still on their way.'
};
const km=meters=>(meters/1000).toFixed(1)+' km';
const nearest=(ship,pilots)=>Math.min(...pilots.map(pilot=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)),Infinity);
// The escort objective's progress line for the ward the pilot should look after: its name, its state and a distance. Engine-generated for every mission.
export function escortWardLine(ship,item,pilots){
  const state=wardStateOf(ship),flying=pilots.filter(pilot=>!pilot.docked),gap=flying.length?nearest(ship,flying):null,stop=pendingStop(ship);
  if(towWord(ship)&&state!=='jumping')return towWord(ship)+(gap===null?'':' · '+km(gap));
  if(state==='waiting')return ship.name+' is waiting for you'+(gap===null?'':' · '+km(gap));
  if(state==='jumping')return ship.name+' is going through the gate with you';
  if(state==='gate')return ship.name+(item.awaitJump?' is holding at the gate, jump and it goes with you':' is holding at the gate, follow it through')+(gap===null?'':' · '+km(gap));
  if(state==='halfway')return ship.name+' is waiting to go on';
  if(state==='arrived')return ship.name+' has arrived'+(gap!==null&&gap>ESCORT_RANGE?' · fly within '+km(ESCORT_RANGE):'');
  if(state==='pressed')return ship.name+' has arrived, still under attack'+(gap===null?'':' · '+km(gap));
  if(state==='stopped')return ship.name+' is at '+ship.missionRoute.stop.name+(endsAt(ship)?' · berth free in ':' · leaves in ')+Math.ceil(ship.missionStop.left)+' s'+(ship.missionRoute.stop.threat?', sooner if you beat the raiders':'');
  const goal=stop?.position??item.destination;
  return ship.name+(stop&&!endsAt(ship)?' is flying to '+stop.name:' underway')+' · '+km(Math.hypot(ship.x-goal[0],ship.y-goal[1],ship.z-goal[2]))+' to go';
}
// The progress line of a gate hop (the escort leg before a transit). A group counts its ships at the gate, so a pilot never jumps on the first one's word.
export function gateHopProgress(survivors,item,pilots){
  const through=survivors.filter(ship=>ship.missionGateDone),waiting=survivors.filter(ship=>!ship.missionGateDone),flyers=pilots.filter(pilot=>!pilot.docked);
  const closest=ships=>[...ships].sort((a,b)=>nearest(a,flyers)-nearest(b,flyers))[0],line=ship=>ship?' · '+escortWardLine(ship,item,flyers):'';
  if(survivors.length<2)return through.length+' / '+Math.max(item.minSurvivors,survivors.length)+' arrived'+line(closest(waiting));
  const count=' / '+survivors.length;
  if(survivors.some(gone)){
    if(waiting.some(ship=>!gone(ship))&&!flyers.length)return through.length+count+' through the gate · the rest wait for you in '+(systemNames[item.systemId]??item.systemId);
    return through.length+count+' through the gate'+line(closest(waiting.filter(ship=>!gone(ship))));
  }
  const held=survivors.filter(ship=>ship.missionAtGate);
  return held.length+count+' at the gate'+(held.length===survivors.length?' · jump and they go with you':line(closest(survivors.filter(ship=>!ship.missionAtGate))));
}
// Records the ward's state and, on a change, sends one hail for its whole group to the wing flying in its system (at least ESCORT_HAIL_GAP seconds apart;
// what it says once on a leg, at its stop and at the gate, never waits: a fast freighter is at the gate before the gap is over). `hop`: the route ends at a gate that the pilot's jump takes it through.
export function reportWard(region,run,world,ship,mates,wing,hop,dt,contacts){
  const contested=pressed(region,run,ship,contacts);
  for(const mate of new Set([ship,...mates]))if(contested&&!mate.missionSheltered)mate.missionPressed=true;else delete mate.missionPressed;
  // For the whole group first: one that has only just arrived would otherwise read as arrived somewhere else than the gate.
  // Only a gate hop holds for the pilot's jump. A route that merely ends beside a gate has arrived, and nobody is asked to jump.
  for(const mate of new Set([ship,...mates]))mate.missionAtGate=hop&&!!mate.missionArrived&&Math.hypot(mate.x-world.gate.x,mate.y-world.gate.y,mate.z-world.gate.z)<GATE_HOLD_RANGE;
  const state=wardGroupState(mates),ready=ONCE.includes(state);
  ship.missionWardClock=(ship.missionWardClock??0)+dt;
  if(state==='gathering')ship.missionGathering=(ship.missionGathering??0)+dt;else delete ship.missionGathering;
  if(ship.missionGathering<GATHER_WORD)return;
  if(ship.missionRoute?.silent||state==='halfway')return;// the scene speaks for it, and a ship that a later step sends on has not arrived
  if(!wing.length||state===ship.missionWardAnnounced||!ready&&ship.missionWardClock-(ship.missionWardHailAt??-Infinity)<ESCORT_HAIL_GAP)return;
  for(const mate of mates){mate.missionWardHailAt=mate.missionWardClock??0;mate.missionWardAnnounced=state;}
  ship.missionWardHails=(ship.missionWardHails??0)+1;
  const speaker=state==='gathering'?mates.find(mate=>wardStateOf(mate)==='gate'):state==='following'?ship:['arrived','pressed'].includes(state)?mates.find(mate=>wardStateOf(mate)===state):mates[0];
  const landed={all:mates.every(mate=>wardStateOf(mate)==='arrived'),near:nearest(speaker,wing)<=ESCORT_RANGE};
  announceMissionHail(run,'ward:'+ship.id+':'+ship.missionWardHails,speaker.name,wardHailText[state](mates.length>1,ship.missionRoute?.stop,hop,landed),world.systemId,wing,undefined,undefined,{automatic:true,ships:[speaker]});
}
