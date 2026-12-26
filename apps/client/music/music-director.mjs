// Music director (pure; runs in Node tests): maps what the client snapshot already shows to the cue and intensity the
// score should play. It never touches Web Audio; music-player.js feeds its decisions to the score engine.
//
// Rules (docs/plans/music-score-plan.md section 3.2):
// - no seat in flight: no music; in a hyperspace lane: 'hyperspace'; docked: 'station';
// - a threat engaging the pilot (combat-warning.mjs personalThreatCount) or a missile lock: 'battle', entered on the next
//   bar (align 'bar'); intensity 1 for one threat, 2 for two or three or a lock, 3 for four or more or a lock with two;
//   intensity rises at once and falls only after `dropSeconds` at the lower level;
// - battle calms `calmSeconds` (8 s) after the last threat, on a phrase boundary (align 'phrase');
// - tension: no threat engaging yet, but an armed hostile within sensor range (`sensorMeters`), or a mission scanner
//   watching the pilot's cargo (inside its warning range or scanning). Entered on the next bar; intensity 2 for a scan
//   in progress or two or more hostiles, else 1. It calms `tensionCalmSeconds` after the last cause, on a phrase;
// - otherwise quiet space in the system owner's colour (cues/index.mjs quietCueFor);
// - the mission node tag (`state.missionSystem.active.music`, one of musicTags; read only while the pilot is joined,
//   the run is active and the pilot is in the node's system) overrides: 'battle' forces battle at 2+; 'tension' holds
//   tension while there is no fight; 'calm' holds quiet space unless a threat engages (contacts and scans stay quiet);
//   'critical' plays 'critical' in every flying state (intensity 1; in a fight 2, or 3 at battle intensity 2+, with
//   battle's hold and calm timing),
//   or 'critical.countdown' while the node's clock runs (intensity 1 above 90 s left, 2 above 30 s, 3 in the last 30 s);
// - a node may instead name one scored cue (`music:{cue, peak?}`, packages/sim/node-presentation.mjs): the bed falls silent and the player
//   starts the cue against the node's own clock. Nothing else plays until the pilot docks, jumps or is attacked, also after the mission ends;
// - a port nobody works in (`state.emptyPort`) has no music;
// - stingers: a newly settled mission plays 'victory', 'chapter' on chapter completion or 'failed'; a battle of `victorySeconds` or
//   more that calms with the pilot still flying plays 'victory'. At most one stinger per `stingerGap` seconds.
// The same decision twice is not a change: the engine never restarts the cue already playing.
import {personalThreatCount} from '../combat-warning.mjs';
import {activeShatter} from '../strike-presentation.mjs';
import {lockedMissiles} from '../missile-lock-warning.mjs';
import {cues,quietCueFor,stingerIds} from './cues/index.mjs';

export const musicTags=Object.freeze(['critical','tension','battle','calm','silent']);

// A rescue can still play out after its objective was lost. The next playable
// objective (including a retry) is independent of the previous loss.
function objectiveLost(row){
  if(!row||row.joined===false)return false;
  if(row.status!=='active')return row.status==='failure';
  if(row.lossPending||row.objectives?.some(item=>item.grid?.percent===0))return true;
  return !!row.failureReason&&(row.objectiveType==='choice'||row.objectiveType==='wait'&&!row.position);
}

// Beat ids start with run.id + ':' (mission-beats.mjs). The pilot can be
// tracking another operation while a joined run's camera is playing.
function lostTriumph(beat,missions,result){
  if(beat?.cue!=='triumph'||typeof beat.id!=='string')return false;
  const ownsBeat=run=>run?.runId&&beat.id.startsWith(run.runId+':');
  if(result?.outcome==='failure'&&ownsBeat(result))return true;
  const owner=ownsBeat(missions?.active)?missions.active:missions?.activeRuns?.find(ownsBeat);
  return objectiveLost(owner);
}

// The director's view of a snapshot for one seat. Reads only fields the client already receives.
export function musicView(state,localId,presentation,encounters){
  const pilot=state?.pilots?.find(p=>p.id===localId);
  const encounter=encounters?.observe(state,pilot);
  if(!pilot)return {present:false};
  const result=pilot.account?.missionResult;
  const active=state?.missionSystem?.active;
  const here=!!active&&active.joined!==false&&active.status==='active'&&(!active.systemId||!state.systemId||active.systemId===state.systemId);
  const tag=active?.music,strike=!!activeShatter(state);
  const beat=presentation===undefined?liveBeatCue(state):presentedBeat(presentation);
  const defeat=objectiveLost(active);
  return {
    present:true,pilotId:localId,systemId:state?.systemId,docked:!!pilot.docked,jumping:!!pilot.jump,hyper:pilot.jump?.phase==='hyperspace' || state?.hyper?.transit?.phase==='hyperspace',
    portId:pilot.portId,recovering:!!pilot.trainingRecoverySeconds || !!pilot.disabled || pilot.hull===0,
    culture:state?.systemProfile?.culture,threats:personalThreatCount(state,pilot),missileLock:lockedMissiles(state,pilot)>0,
    contacts:hostilesInSensorRange(state,pilot),scanned:scanWatching(active?.detection),
    missionMusic:strike?'critical':here&&musicTags.includes(tag)?tag:undefined,strike,
    scored:here&&typeof tag==='object'?tag:undefined,scoredNext:active?.musicNext,emptyPort:!!state?.emptyPort,
    countdown:!strike&&here&&tag==='critical'&&Number.isFinite(active.timeLeft)&&!active.timerHeld?active.timeLeft:undefined,
    beat,encounter,failedBeat:lostTriumph(beat,state.missionSystem,result),
    runHere:here?active.runId:undefined,lossHere:here&&defeat,lostRun:defeat?active.runId:undefined,
    onMission:active?.joined!==false && active?.status==='active',
    escort:here && (active.objectiveType==='escort' || active.objectives?.some(row=>
      row.objectiveType==='escort' && row.status==='active' && (!row.systemId || row.systemId===state.systemId))),
    beatEnd:presentation?.scoreEnd,
    result:result?.runId?{runId:result.runId,outcome:result.outcome,chapterEnd:result.chapterEnd,missionId:result.missionId}:undefined,
  };
}

function presentedBeat(view){
  if(view?.live && view.cue)return {id:view.id,cue:view.cue,camera:view.camera};
  // Only a gate arrival keeps an encounter score after the pilot skips its camera.
  if(view?.score)return {...view.score,camera:'gate-arrival'};
}

// A chapter-finale beat's music cue (state.missionBeats, apps/client/mission-beat-queue.mjs): the newest unexpired beat that has one.
export function liveBeatCue(state,wallNow=Date.now()){
  const rows=Array.isArray(state?.missionBeats)?state.missionBeats:[];
  for(let i=rows.length-1;i>=0;i--){const row=rows[i];if((row?.cue==='critical'||row?.cue==='triumph')&&typeof row.id==='string'&&row.expiresAt>wallNow)return {id:row.id,cue:row.cue,camera:row.camera};}
  return undefined;
}

// Armed hostiles within sensor range that are not (yet) engaging: mission hostiles and raiders (kind 'raider'), navies
// hostile to the pilot, escort raiders. The sim's NPC sensors reach 3.6-4 km (packages/sim/npc-engagement.mjs).
export const sensorMeters=4000;
export function hostilesInSensorRange(state,pilot){
  if(!pilot || pilot.docked || pilot.jump)return 0;
  let count=0;
  for(const list of [state?.traffic,state?.targets])for(const ship of list ?? []){
    if(!(ship.kind==='raider' || ship.hostileNavy || ship.escortRaider) || ship.armed===false || ship.disabled || ship.destroyed || ship.withdrawal || ship.hull===0)continue;
    if(Math.hypot((ship.x??0)-(pilot.x??0),(ship.y??0)-(pilot.y??0),(ship.z??0)-(pilot.z??0))<=sensorMeters)count++;
  }
  return count;
}
// A mission scanner watching the pilot's cargo (mission view `detection`): 2 while it scans, 1 inside its warning range.
export function scanWatching(detection){
  if(!detection)return 0;
  if(detection.scanning)return 2;
  return detection.inside || (detection.distance<=detection.warnRange)?1:0;
}

export function threatIntensity({threats=0,missileLock=false}={}){
  if(threats>=4 || (missileLock && threats>=2))return 3;
  if(threats>=2 || missileLock)return 2;
  return threats>=1?1:0;
}

export function createMusicDirector({tensionCalmSeconds=6,calmSeconds=8,dropSeconds=4,victorySeconds=20,stingerGap=10,available=Object.keys(cues)}={}){
  const has=id=>available.includes(id);
  let battleSince,lastThreat=-Infinity,lastTension=-Infinity,inTension=false,held=0,heldSeenAt=-Infinity,seenResult,lastStinger=-Infinity,lastCue=null,seenBeat,seenBeatReady=false;
  let lastSystem,lastPilot,lastCriticalBeat,handledBeatEnd,gateTailUntil=-Infinity;
  let battleRun,battleLost=false;
  let previousCrossing,lastAccent=-Infinity,scoredRun;
  const lastSignature={berth:-Infinity,launch:-Infinity};

  // Only two consecutive, safe observations of the same local seat can
  // describe a crossing. Disconnects deliver an absent view, as does logout.
  function stationCrossing(view,decision,now){
    const previous=previousCrossing;
    const clear=view?.present && view.pilotId && view.systemId==='epsilon' &&
      !view.recovering && !view.hyper && !view.jumping && !view.beat && !view.lossHere &&
      (!view.missionMusic || view.missionMusic==='calm') &&
      (view.docked?view.portId==='station' && decision.cue==='station':decision.cue?.startsWith('quiet.'));
    previousCrossing=clear?view:undefined;
    if(!clear || previous?.pilotId!==view.pilotId || previous.docked===view.docked ||
      decision.stinger || now-lastStinger<stingerGap ||
      (view.result && view.result.runId!==previous.result?.runId))return;
    // A quick departure may answer the arrival. Cycling the dock control
    // cannot stack calls or spend the mission result cooldown.
    const key=view.docked?'berth':'launch';
    if(has(stingerIds[key]) && now-lastSignature[key]>=8){
      lastSignature[key]=now;
      decision.stinger=key;
    }
  }

  function decide(view,now){
    let stinger,reveal=false;
    if(!view.present||view.docked||view.hyper||(lastSystem!==undefined&&view.systemId!==lastSystem)||(lastPilot!==undefined&&view.pilotId!==lastPilot)){
      gateTailUntil=-Infinity;lastCriticalBeat=handledBeatEnd=undefined;
    }
    // Only results already present on the seat's first snapshot are history.
    // An empty account still establishes a baseline for the first live award.
    if(!view.present || (lastPilot!==undefined && view.pilotId!==lastPilot))seenResult=undefined;
    if(view.present && seenResult===undefined)seenResult=view.result?.runId??null;
    lastSystem=view.present?view.systemId:undefined;
    lastPilot=view.present?view.pilotId:undefined;
    if(view.beatEnd?.reason==='invalid'){gateTailUntil=-Infinity;lastCriticalBeat=handledBeatEnd=undefined;}
    if(view.beat?.cue==='critical'){lastCriticalBeat=view.beat.id;gateTailUntil=-Infinity;}
    else if(view.beatEnd&&view.beatEnd.id===lastCriticalBeat&&view.beatEnd.id!==handledBeatEnd){
      handledBeatEnd=view.beatEnd.id;
      // A gate arrival's fighter handoff may take a few seconds to enter sensor range.
      // Bridge that gap once after the encounter window ends.
      gateTailUntil=view.beatEnd.reason==='natural'?now+Math.max(0,8-(view.beatEnd.elapsed??0)):-Infinity;
    }
    if(view.present && view.result && view.result.runId!==seenResult){
      const {runId,outcome,chapterEnd,missionId}=view.result;
      seenResult=runId;
      if(outcome!=='success')stinger='failed';
      // The final two campaigns don't turn the calendar on settlement.
      else if((chapterEnd===4 || missionId==='ch4-endgame') && has(stingerIds.homecoming))stinger='homecoming';
      else if((chapterEnd===5 || missionId==='ch5-fall') && has(stingerIds.coda))stinger='coda';
      else stinger=Number.isInteger(chapterEnd) && chapterEnd>0 && has(stingerIds.chapter)?'chapter':'victory';
    }
    // A beat's cue: 'triumph' is one victory stinger per beat id (a beat already live when the director first looks is history); 'critical' holds the critical cue while the beat lasts.
    if(view.beat){
      if(seenBeat===undefined)seenBeat=new Set();
      if(!seenBeat.has(view.beat.id)){
        if(seenBeat.size>=64)seenBeat.delete(seenBeat.values().next().value);
        seenBeat.add(view.beat.id);
        reveal=view.beat.cue==='critical' && /:beat:(hybrid-reveal|unmasked|sheridan-pivot)$/.test(view.beat.id);
        if(seenBeatReady && view.beat.cue==='triumph' && !view.failedBeat && !stinger)stinger='victory';
      }
    }
    seenBeatReady=true;
    if(!view.present)scoredRun=undefined;
    if(view.scored)scoredRun=view.runHere;
    // The scored scene has its own ending: the settled mission adds no call of its own.
    if(scoredRun!==undefined && view.result?.runId===scoredRun)stinger=undefined;
    if(!view.present){battleSince=undefined;held=0;return {cue:null,intensity:0,align:'phrase',stinger};}
    const raw=view.hyper||view.docked?0:threatIntensity(view);
    if(raw>0)lastThreat=now;
    const wasBattle=battleSince!==undefined;
    let battle=raw>0 || (wasBattle && !view.hyper && !view.docked && now-lastThreat<calmSeconds);
    if(view.missionMusic==='battle' && !view.hyper && !view.docked)battle=true;
    // Remember a loss through the post-combat hold even if the failed row
    // has closed. A new engagement or a fresh objective starts clean.
    if(!wasBattle || (view.runHere && (raw>0||view.missionMusic==='battle'))){
      battleRun=view.runHere;battleLost=false;
    }
    if(view.lossHere || view.failedBeat || battleRun && (battleRun===view.lostRun ||
       view.result?.runId===battleRun && view.result.outcome==='failure'))battleLost=true;
    if(battle){
      if(!wasBattle){battleSince=now;held=0;}
      const want=Math.max(1,raw,view.missionMusic==='battle'?2:0);
      if(want>=held){held=want;heldSeenAt=now;}
      else if(now-heldSeenAt>=dropSeconds){held=want;heldSeenAt=now;}
    }else if(wasBattle){
      if(!battleLost && !stinger && now-battleSince>=victorySeconds && !view.hyper && !view.docked && view.beat?.cue!=='critical' && view.missionMusic!=='critical' && now>=gateTailUntil)stinger='victory';
      battleSince=undefined;held=0;
    }
    const flying=!view.hyper && !view.docked;
    // Tension: contacts or a scan with no fight (a 'calm' tag silences them; a 'tension' tag holds it).
    const tensionRaw=!flying || view.missionMusic==='calm'?0:Math.max(view.scanned??0,(view.contacts??0)>=2?2:(view.contacts??0)>0?1:0,view.missionMusic==='tension'?1:0);
    if(battle||tensionRaw>0||view.beat||view.missionMusic||view.strike)gateTailUntil=-Infinity;
    if(tensionRaw>0)lastTension=now;
    const wasTension=inTension;
    inTension=flying && !battle && has('tension') && (tensionRaw>0 || (wasTension && now-lastTension<tensionCalmSeconds));
    let cue,intensity=1,align='phrase';
    if(view.hyper)cue='hyperspace';
    else if(view.docked)cue=has('station')?'station':null;
    else if(battle){cue='battle';intensity=held;align=wasBattle?'phrase':'bar';}
    else if(inTension){cue='tension';intensity=Math.max(1,tensionRaw);align=wasTension?'phrase':'bar';}
    else cue=quietCueFor(view.culture,has);
    if(flying && view.missionMusic==='critical'){
      const countdown=Number.isFinite(view.countdown) && has('critical.countdown');
      if(countdown){cue='critical.countdown';intensity=view.countdown>90?1:view.countdown>30?2:3;align='bar';}
      else if(has('critical')){cue='critical';intensity=battle?Math.min(3,1+held):1;}
      else {cue='battle';intensity=3;}
    }
    if(flying && view.beat?.cue==='critical' && has('critical') && cue!=='critical.countdown'){
      cue='critical';intensity=battle?Math.min(3,1+held):1;
      align=view.beat.camera==='gate-arrival'?'arrival':'bar';
    }
    if(flying && now<gateTailUntil && has('critical')){cue='critical';intensity=1;align='bar';}
    if(flying && view.strike && has('critical')){cue='critical';intensity=3;align='bar';}
    if(cue && !has(cue))cue=null;
    if(view.emptyPort && view.docked)return {cue:null,intensity:0,align:'phrase',stinger:undefined};
    // A scene that asks for silence gets it at once: no bed, no accent.
    if(flying && view.missionMusic==='silent')return {cue:null,intensity:0,align:'bar',stinger:undefined};
    if(scoredRun!==undefined && (!flying || battle || view.runHere && view.runHere!==scoredRun))scoredRun=undefined;
    if(scoredRun!==undefined)return {cue:null,intensity:0,align:'bar',stinger,scored:view.scored};
    if(stinger && now-lastStinger<stingerGap)stinger=undefined;
    if(stinger)lastStinger=now;
    // Incidental accents never spend the result cooldown. A result or a
    // fresh gate shot can cut them short. Repeated hits cannot stack them.
    if(flying && !view.jumping && !view.recovering && !view.strike && align!=='arrival' && !view.failedBeat &&
      !stinger && now-lastStinger>=stingerGap && now-lastAccent>=stingerGap){
      const accent=reveal?'reveal':view.encounter;
      if(accent && has(stingerIds[accent])){stinger=accent;lastAccent=now;}
    }
    return {cue,intensity:cue?intensity:0,align,stinger};
  }
  return {
    // The encounter mix can come and go while the same critical cue continues playing.
    update(view,now){
      const decision=decide(view??{present:false},now);
      stationCrossing(view,decision,now);
      decision.changed=decision.cue!==lastCue?.cue || decision.intensity!==lastCue?.intensity ||
        (decision.align==='arrival')!==(lastCue?.align==='arrival');
      lastCue=decision;
      return decision;
    },
    get state(){return {battleSince,lastThreat,held};},
  };
}
