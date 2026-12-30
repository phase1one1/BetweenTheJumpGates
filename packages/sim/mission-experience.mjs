// Mission player-experience tracker (pure sim, no I/O). Feed it the region once per tick; it watches each active run for what a player
// would call broken or boring: an escort ward that sits still while the wing is flying, an objective with no marker, and long stretches
// where nothing happens. The playtest log reuses it from the server, so the API below is fixed:
//   createExperienceTracker({stallSeconds=20,deadAirSeconds=30,definitions=[]}) -> {sample(region,dt), report()}
//   close(runId,run) once the run is no longer active: report() then adds the run outcome and each node's outcome and distanceToObjective.
//   report() -> [{runId,missionId,version,outcome,nodes:[{nodeId,seconds,stalledSeconds,worstStall,deadAirSeconds,firstContactSeconds,unmarked}],warnings:[string]}]
// stalled: a non-hostile routed ward, not arrived, that has joined the wing (moving is its job) but is at about 0 m/s while a wing pilot
//   is flying in its system. A ward still waiting to be approached is not stalled: it says so on the HUD and in a hail.
// deadAirSeconds (per node): longest stretch without objective progress, a completed boarding attempt, a hostile within CONTACT_RANGE
//   or a new hail. firstContactSeconds: node time of the first hostile within CONTACT_RANGE of a pilot (null when none came).
// unmarked: the active objective had no navigation target (the same missionNavigationObjective the HUD and journal use); choice and
//   passive waits need none. A positional hold always needs a marker.
// Unfired beats (close() computes them; report() rows carry `failures:[string]` and `unfiredBeats:[{node,id,kind,trigger,group,severity,rule,text}]`).
//   Judged: a node event or hail on a node the run left by success (or ended the mission on) whose `when` gate held at some tick and that
//   never fired (receipts in run.receipts / run.hailReceipts, which outlive node changes). An unfired beat is a failure only by one rule:
//   1. engine consistency: an event with an outcome trigger (OUTCOME_TRIGGERS) whose own condition (the engine's predicate) held for the
//      last two samples of the node, yet never fired.
//   2. limbo: an unfired 'destroyed' event whose group ended with a ship disabled but not destroyed, and whose authored spawn made it
//      unboardable (invulnerable or killableBy) while no objective of the mission boards or disables that group. Judged from the authored
//      spawn and objectives, never from runtime flags (prize conversion sets boardable at runtime).
//   3. explicit: the beat carries expect:'success' in content.
//   Every other unfired beat (hull and damaged beats a good pilot never triggers, alternative pairs, elapsed, proximity, presence, hails)
//   is a warning. Exemptions: a beat whose trigger group never existed in the node (its spawn was gated off), and an event whose
//   effects are only 'secret.*' flags (exploration rewards the marker-following bot does not pursue).
import {missionPilots,findMissionEntities,isEscortWard} from './mission-scenarios.mjs';
import {leaving} from './jump-fx.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {missionSystemView,eventEffectsApplicable} from './mission-system.mjs';
import {pilotSystemId} from './regional.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {eventClock,extraTriggerMet,EXTRA_TRIGGERS} from './event-triggers.mjs';

export const CONTACT_RANGE=3000;
export const OUTCOME_TRIGGERS=Object.freeze(['destroyed','disabled','departed','damaged','hull','range','formationReady','fleetClear','pressure','partOut']);
const STILL_SPEED=1;// m/s: a ward slower than this is not moving
// Use the authored hold to decide if a marker is required. A missing position
// in the HUD projection would otherwise make it look like a passive wait.
export function missingMissionMarker(active,objective){
  if(objective?.type==='wait'&&objective.position)return !missionNavigationObjective(active);
  return !!active&&!['choice','wait'].includes(active.objectiveType)&&!missionNavigationObjective(active);
}
const safePredicate=(test,state,run)=>{try{return testMissionPredicate(test,state,run);}catch{return false;}};
const isSecretBeat=beat=>kindOfEffects(beat).length>0&&kindOfEffects(beat).every(effect=>effect.type==='flag'&&String(effect.key).startsWith('secret.'));
const kindOfEffects=beat=>beat.effects??[];
const PREDICATE={damaged:'groupDamaged',disabled:'groupDisabled',destroyed:'groupDestroyed',departed:'groupDeparted'};
// The engine's own eligibility test for an outcome event (mission-system.mjs, node events loop).
function engineCondition(region,run,event){
  try{
    const trigger=event.trigger,state=region.missionGraph;
    if(event.unless&&run.receipts.includes(run.id+':'+run.node+':event:'+event.unless))return false;
    const clock=eventClock(run,event);
    if(clock===undefined||clock<event.after)return false;
    if(event.when&&!testMissionPredicate(event.when,state,run))return false;
    const met=EXTRA_TRIGGERS.includes(trigger.kind)?extraTriggerMet(region,run,trigger):testMissionPredicate({[PREDICATE[trigger.kind]]:trigger.group},state,run);
    if(!met)return false;
    if(event.hail&&event.hail.systemId!==run.groups[trigger.group]?.systemId)return false;
    // A hand-off whose groups are gone (looters all killed) has nothing to do: the engine skips it, so it is not an unfired beat.
    if(!eventEffectsApplicable(region,run,event))return false;
    return true;
  }catch{return false;}
}
const spawnSpecs=(definition,group)=>Object.values(definition?.nodes??{}).flatMap(node=>[...(node.enter??[]),...(node.events??[]).flatMap(event=>event.effects??[])]).filter(effect=>effect.type==='spawn'&&effect.group===group).flatMap(effect=>effect.ships??[]);
const leaves=objective=>objective?.objectives?objective.objectives.flatMap(leaves):[objective].filter(Boolean);
const takesGroup=(definition,group)=>Object.values(definition?.nodes??{}).some(node=>[node.objective,node.optional?.objective].some(objective=>leaves(objective).some(leaf=>['board','disable'].includes(leaf.type)&&leaf.group===group)));
export {leaving};
const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;

export function createExperienceTracker({stallSeconds=20,deadAirSeconds=30,definitions=[]}={}){
  const runs=new Map();
  function sample(region,dt){
    const runList=region.missionGraph?.runs??[];
    for(const run of runList){
      if(run.stage!=='active'||run.paused)continue;
      let entry=runs.get(run.id);
      if(!entry){entry={runId:run.id,missionId:run.definitionId,version:run.definitionVersion??null,nodes:new Map(),warnings:[],flagged:new Set(),closed:null};runs.set(run.id,entry);}
      let node=entry.nodes.get(run.node);
      if(!node){node={nodeId:run.node,timeout:run.definitionSnapshot?.nodes?.[run.node]?.timeout??null,elapsed:0,distance:null,seconds:0,stalledSeconds:0,worstStall:0,deadAirSeconds:0,firstContactSeconds:null,joinSeconds:null,unmarked:false,stall:0,quiet:0,progress:null,hails:0,unmarkedSeconds:0,groupsSeen:new Set(),held:new Set(),snapshot:null,streak:new Map(),disabledGroups:new Set()};entry.nodes.set(run.node,node);}
      node.seconds+=dt;
      // Unfired-beat bookkeeping: which groups existed and which beats' `when` gates held at some tick of this node.
      const authored=run.definitionSnapshot?.nodes?.[run.node];
      if(authored){
        node.snapshot=authored;
        for(const group of Object.keys(run.groups??{}))node.groupsSeen.add(group);
        for(const [kind,beats] of [['event',authored.events],['hail',authored.hails]])for(const beat of beats??[]){
          const key=kind+':'+beat.id;
          if(node.held.has(key)||beat.when&&region.missionGraph&&!safePredicate(beat.when,region.missionGraph,run))continue;
          node.held.add(key);
        }
        // Rule 1/2 samples: how many samples in a row each outcome event's own condition held, and which groups hold a disabled ship.
        for(const event of authored.events??[]){
          const on=OUTCOME_TRIGGERS.includes(event.trigger?.kind)&&engineCondition(region,run,event);
          node.streak.set(event.id,on?(node.streak.get(event.id)??0)+1:0);
        }
        node.disabledGroups=new Set(Object.keys(run.groups??{}).filter(group=>findMissionEntities(region,run,group).some(ship=>ship.disabled&&!ship.destroyed&&ship.hull>0)));

      }
      const members=missionPilots(region,run),wing=members.filter(flying);
      const ships=Object.keys(run.groups).flatMap(group=>findMissionEntities(region,run,group)).filter(ship=>!ship.destroyed&&ship.hull>0);
      // stall (a ward at the stop its route names is not stalled)
      const here=ship=>wing.some(pilot=>pilotSystemId(region,pilot)===run.groups[ship.missionGroup]?.systemId);
      // nor is one holding short until a named hostile dies, while that hostile is still there (the ward's card says so)
      const heldShort=ship=>ship.status==='Holding for hostile destruction'&&findMissionEntities(region,run,ship.missionRoute?.gateWaitForDestroyed).some(target=>!target.destroyed&&target.hull>0);
      const stalled=ships.some(ship=>isEscortWard(ship)&&ship.missionJoined&&!ship.missionArrived&&!ship.missionDeparted&&!ship.missionGateDone&&ship.missionWardState!=='stopped'&&!ship.disabled&&ship.speed<STILL_SPEED&&!heldShort(ship)&&here(ship));
      if(stalled){node.stall+=dt;node.stalledSeconds+=dt;node.worstStall=Math.max(node.worstStall,node.stall);}else node.stall=0;
      // contact
      // A disabled hostile (a spared deserter left dead in the water) is no threat, and neither is one that is leaving (opening its own jump
      // point, or withdrawing: it has stopped firing), so neither is contact. A shrouded hull still masked shows only as an unresolved smear (mission-shroud.mjs): it is no contact either.
      const contact=ships.some(ship=>ship.missionHostile&&!ship.disabled&&!leaving(ship)&&!shroudMasked(ship)&&wing.some(pilot=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=CONTACT_RANGE&&pilotSystemId(region,pilot)===run.groups[ship.missionGroup]?.systemId));
      if(contact&&node.firstContactSeconds===null)node.firstContactSeconds=node.seconds;
      // joinSeconds: node time (sampling starts at undock) when the first ward joined the wing; null while none has.
      if(node.joinSeconds===null&&ships.some(ship=>isEscortWard(ship)&&ship.missionJoined))node.joinSeconds=node.seconds;
      // objective marker and progress text, read through the same projection the HUD uses
      let active=null;
      const lead=wing[0]??members[0];
      if(lead){try{active=missionSystemView(region,lead,definitions,{run,raw:true}).active;}catch{active=null;}}
      node.elapsed=run.elapsed??node.elapsed;
      node.distance=lead&&active?.position&&Number.isFinite(active.position.x)&&pilotSystemId(region,lead)===active.systemId?Math.round(Math.hypot(lead.x-active.position.x,lead.y-active.position.y,(lead.z??0)-(active.position.z??0))):null;
      if(lead&&missingMissionMarker(active,authored?.objective)){node.unmarked=true;node.unmarkedSeconds+=dt;}
      const progress=active?JSON.stringify(active.objectives?.map(row=>row.progress)??null):null;
      // The eight-message queue replaces expired hails on insertion. A new transmission
      // can leave the length unchanged, and merely expiring one is not player feedback.
      const hails=run.hailEvents?.at(-1)?.id??node.hails,receipts=run.hailReceipts?.length??0;
      // A repelled team produces a real cockpit notice but the board count stays at zero.
      // Count only resolved attempts against the objective, never a cancelled channel.
      const prizes=node.prizes??=new Set(leaves(authored?.objective).filter(o=>o.type==='board').map(o=>o.group));
      const attempts=prizes.size?ships.reduce((n,s)=>n+(prizes.has(s.missionGroup)?s.boardingAttempts??0:0),0):0;
      const changed=progress!==node.progress||hails!==node.hails||receipts>node.receipts||attempts>node.attempts;
      node.progress=progress;node.hails=hails;node.receipts=receipts;node.attempts=attempts;
      if(changed||contact)node.quiet=0;else node.quiet+=dt;
      node.deadAirSeconds=Math.max(node.deadAirSeconds,node.quiet);
    }
  }
  // close(runId,run): call once the run is no longer active (run may be undefined when it was removed). Records the run outcome
  // ('success', 'failure' or 'abandoned') and each node's outcome ('success', 'failure', 'timeout' or 'abandoned' for the node
  // that was active when the run ended without completing). Returns true the first time, false when already closed or unknown.
  function close(runId,run){
    const entry=runs.get(runId);
    if(!entry||entry.closed)return false;
    const stage=run?.stage;
    entry.closed={outcome:stage==='success'||stage==='failure'?stage:'abandoned'};
    const visited=[...entry.nodes.values()];
    for(const node of visited){
      const done=run?.history?.findLast?.(event=>event.node===node.nodeId)?.completed?.outcome;
      if(done==='failure')node.outcome=node.timeout&&node.elapsed>=node.timeout-2?'timeout':'failure';
      else node.outcome=done??'abandoned';
    }
    // A run that ended in success ended on its last visited node, whatever the history says.
    if(stage==='success'&&visited.length&&visited.at(-1).outcome==='abandoned')visited.at(-1).outcome='success';
    entry.unfired=run?unfiredBeats(entry,run):[];
    return true;
  }
  function unfiredBeats(entry,run){
    const rows=[],receipts=new Set(run.receipts??[]),hailReceipts=new Set(run.hailReceipts??[]),definition=run.definitionSnapshot;
    for(const node of entry.nodes.values()){
      if(node.outcome!=='success'||!node.snapshot)continue;
      const check=(beat,kind,fired)=>{
        if(fired||!node.held.has(kind+':'+beat.id))return;
        const trigger=beat.trigger??{},group=trigger.group??null,where=node.nodeId+'/'+beat.id;
        if(isSecretBeat(beat))return;
        if(group&&!node.groupsSeen.has(group))return;// exemption: the group never spawned, so the beat could not happen
        let rule=null,text=null;
        if(kind==='event'&&OUTCOME_TRIGGERS.includes(trigger.kind)&&(node.streak.get(beat.id)??0)>=2){rule=1;text='outcome beat '+where+' condition held but never fired';}
        else if(kind==='event'&&trigger.kind==='destroyed'&&node.disabledGroups.has(group)&&!takesGroup(definition,group)){
          const specs=spawnSpecs(definition,group);
          if(specs.length&&specs.every(spec=>spec.invulnerable||spec.killableBy)){rule=2;text='group '+group+' ended disabled, never destroyed; '+where+' waits on it';}
        }
        if(!rule&&beat.expect==='success'){rule=3;text='beat '+where+' expected on success never fired';}
        rows.push({node:node.nodeId,id:beat.id,kind,trigger:trigger.kind??null,group,severity:rule?'failure':'warning',rule,text:text??'unfired '+kind+' '+where+(trigger.kind?' ('+trigger.kind+(group?' '+group:'')+')':'')});
      };
      for(const event of node.snapshot.events??[])check(event,'event',receipts.has(run.id+':'+node.nodeId+':event:'+event.id));
      for(const hail of node.snapshot.hails??[]){
        const base=run.id+':'+node.nodeId+':';
        check(hail,'hail',hailReceipts.has(base+hail.id)||hail.slot!==undefined&&hailReceipts.has(base+'slot:'+hail.slot));
      }
    }
    return rows;
  }
  function report(){
    return [...runs.values()].map(entry=>{
      const warnings=[],nodes=[...entry.nodes.values()].map(node=>{
        const round=value=>value===null?null:Math.round(value*10)/10;
        if(node.worstStall>stallSeconds)warnings.push(node.nodeId+': a ward stood still for '+round(node.worstStall)+' s while the wing flew');
        if(node.unmarked)warnings.push(node.nodeId+': the active objective has no navigation target');
        if(node.deadAirSeconds>=deadAirSeconds)warnings.push(node.nodeId+': '+round(node.deadAirSeconds)+' s of dead air (no progress change, contact or hail)');
        return {nodeId:node.nodeId,seconds:round(node.seconds),stalledSeconds:round(node.stalledSeconds),worstStall:round(node.worstStall),deadAirSeconds:round(node.deadAirSeconds),firstContactSeconds:round(node.firstContactSeconds),joinSeconds:round(node.joinSeconds),unmarked:node.unmarked,outcome:node.outcome??null,distanceToObjective:node.outcome&&node.outcome!=='success'?node.distance:null};
      });
      const unfiredBeats=entry.unfired??[],failures=[];
      for(const beat of unfiredBeats){
        if(beat.severity==='failure')failures.push(beat.text);
        else warnings.push(beat.node+': '+beat.text);
      }
      return {runId:entry.runId,missionId:entry.missionId,version:entry.version,outcome:entry.closed?.outcome??null,nodes,warnings,failures,unfiredBeats};
    });
  }
  const forget=runId=>runs.delete(runId);// long-running hosts drop a run once it is logged
  return {sample,report,close,forget};
}
