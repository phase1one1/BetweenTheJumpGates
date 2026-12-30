// Player path (owner bug 2026-11-28: escort wards sat still instead of flying to their destination). Every node with an escort objective, in
// every authored mission and in the generated contract templates, is played as a player would reach it: the pilot starts docked at the berth
// where the node is reached, undocks, and steers only toward the objective marker (the navigation target the HUD and journal use), firing on
// hostiles that come within 2.5 km. The experience tracker (mission-experience.mjs) must report no ward stalled for over 20 s, no unmarked
// objective, and the ward must arrive while it lives. Dead air and first contact are printed as warnings only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {playFlown,combatLeaves} from './mission-combat-flight.mjs';
import {definitions} from './mission-autoplay-support.mjs';
import {createExperienceTracker} from './mission-experience.mjs';
import {findMissionEntities,ESCORT_RANGE} from './mission-scenarios.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';

const STALL_LIMIT=20,DEAD_AIR=30,PACE=40,JOIN_SLACK=30;
// `mission/node`: one line saying why a node cannot be checked yet (a measured reason; the check stays).
const todo={};
const escortNodes=definition=>Object.entries(definition.nodes).filter(([,node])=>combatLeaves(node).some(item=>item.type==='escort')).map(([id])=>id);
// The sweep's catalog (every authored mission and one contract per template) plus more generated contracts across years and epochs, so
// every escort template is played more than once.
const extra=[];
for(const seed of ['path-a','path-b'])for(const year of [2258,2260,2262])for(let epoch=0;epoch<3;epoch++)for(const contract of generateMissionContracts(seed,year,epoch)){
  if(escortNodes(contract).length&&extra.filter(entry=>entry.contract.variant===contract.contract.variant).length<2&&!definitions.some(entry=>entry.id===contract.id))extra.push(contract);
}
// A retired mission is never offered, but stored runs still finish on it: it is flown here as such a run is, so it is accepted like any other.
const catalog=[...definitions,...extra].map(definition=>definition.retired?{...definition,retired:false}:definition);
// A ward on an `independent` route that does not leave by the gate sails by itself and waits at the other end: there is nothing to join.
const sailsItself=(definition,group)=>{
  const spawns=Object.values(definition.nodes).flatMap(node=>[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])]).filter(effect=>effect.type==='spawn'&&effect.group===group);
  return spawns.length>0&&spawns.every(effect=>effect.route?.independent&&!effect.route.gateDeparture);
};
const targets=catalog.filter(definition=>escortNodes(definition).length);
const rows=[];

for(const definition of targets){
  // Known gap (2026-11-29, ward gate crossings): the flown bot does not yet start the gate jump that takes a holding convoy ward
  // through, so generated convoy contracts are todo here; ward-gate-crossing.test.mjs covers the crossing itself.
  const convoyGap=/^contract-convoy/.test(definition.id)?{todo:'flown bot does not start the ward gate jump yet'}:{};
  test('player path: '+definition.id,{timeout:240000,...convoyGap},()=>{
    const seen=new Set(),problems=[];
    for(const nodeId of escortNodes(definition)){
      if(seen.has(nodeId))continue;
      // A node behind a flag branch or a gated choice is found by rotating which choice is tried first (ranks 0 to 3).
      // A node behind a branch on what the pilot did in earlier missions is found by taking the mission as a pilot who did that.
      const gates=Object.values(definition.nodes).flatMap(from=>(from.branches??[]).filter(branch=>branch.next===nodeId&&branch.when).map(branch=>({when:branch.when})));
      let tracker,result,report,node;
      for(const variant of [{rank:0},{rank:1},{rank:2},{rank:3},{compact:'vorlon'},{compact:'shadow'},{compact:'shadow',rank:1},...gates]){
        if(node)break;
        tracker=createExperienceTracker({stallSeconds:STALL_LIMIT,deadAirSeconds:DEAD_AIR,definitions:catalog});
        const {when,...choices}=variant;
        const taken=when?{...definition,requirements:{...definition.requirements,when:{all:[definition.requirements?.when,when].filter(Boolean)}}}:definition;
        result=playFlown(taken,{definitions:catalog.map(entry=>entry===definition?taken:entry),path:{tracker,via:nodeId,...choices}});
        report=tracker.report().at(-1);node=report?.nodes.find(entry=>entry.nodeId===nodeId);
      }
      for(const entry of report?.nodes??[])seen.add(entry.nodeId);
      const label=definition.id+'/'+nodeId,flight=result.flights.find(entry=>entry.nodeId===nodeId);
      if(!node){
        const line='not reached on any played path'+(result.error?' ('+result.error+')':'');
        if(todo[label])continue;
        problems.push(label+' '+line);continue;
      }
      const wardsAlive=Object.entries(result.run().groups).some(([group])=>combatLeaves(definition.nodes[nodeId]).some(item=>item.type==='escort'&&item.group===group)&&findMissionEntities(result.region,result.run(),group).some(ship=>!ship.destroyed&&ship.hull>0));
      const stuck=/still active/.test(result.error??'')&&wardsAlive&&!flight?.lost;
      const verdict=flight?.lost?'pilot lost':!flight?.won&&!stuck?'fight lost':stuck?'WARD NEVER ARRIVED':'ok';
      // Join time: the ward joins when the pilot is within ESCORT_RANGE, so it must join within the time to fly the rest of the straight gap at
      // PACE (40 m/s: the measured launch-to-cruise average of the slowest berth, the surface convoy at 29 m/s) plus 30 s; a gate crossing adds 60 s.
      const allowed=Math.max(0,(flight?.wardGap??0)-ESCORT_RANGE)/PACE+JOIN_SLACK+((flight?.jumps??0)>0?60:0);
      rows.push({join:node.joinSeconds,allowed:Math.round(allowed),node:label,verdict,flightSeconds:flight?Math.round(flight.seconds):null,stall:node.worstStall,unmarked:node.unmarked,deadAir:node.deadAirSeconds,firstContact:node.firstContactSeconds,jumps:flight?.jumps??0});
      if(todo[label])continue;
      if(node.worstStall>STALL_LIMIT)problems.push(label+' ward stalled '+node.worstStall+' s');
      const joins=combatLeaves(definition.nodes[nodeId]).some(item=>item.type==='escort'&&!sailsItself(definition,item.group));
      if(joins&&!flight?.lost&&(node.joinSeconds===null||node.joinSeconds>allowed))problems.push(label+' ward joined after '+node.joinSeconds+' s, allowed '+Math.round(allowed)+' s');
      if(node.unmarked)problems.push(label+' objective has no navigation target');
      if(stuck)problems.push(label+' ward never arrived ('+result.error+')');
    }
    assert.deepEqual(problems,[]);
  });
}

test.after(()=>{
  console.log('\nplayer path: node | verdict | join s (allowed) | flight s | worst stall s | unmarked | dead air s | first contact s | gate jumps');
  const joins=rows.map(row=>row.join).filter(value=>value!==null);
  console.log('worst join time '+(joins.length?Math.max(...joins):'n/a')+' s');
  for(const row of rows)console.log([row.node,row.verdict,row.join+' ('+row.allowed+')',row.flightSeconds,row.stall,row.unmarked,row.deadAir,row.firstContact??'none',row.jumps].join(' | ')+(row.deadAir>=DEAD_AIR?'   <- dead air warning':''));
  const contact=rows.map(row=>row.firstContact).filter(value=>value!==null),air=rows.map(row=>row.deadAir);
  console.log('nodes '+rows.length+'; first contact '+(contact.length?Math.min(...contact)+'..'+Math.max(...contact):'none')+' s; dead air max '+(air.length?Math.max(...air):0)+' s');
});
