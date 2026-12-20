// Deterministic staged evaluation through the production mission system. Movement, damage and time are
// supplied by the caller: this checks mission behaviour, not flight, combat, or browser presentation.
import {addPilot} from './flight.mjs';
import {missionOrder, missionSystemView, advanceMissionSystem} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {pilotSystemId} from './regional.mjs';
import {definitions as defaultDefinitions, newRegion, prepare, place} from './mission-autoplay-support.mjs';

export function evaluateMission({missionId, choices={}, onObjective, onStep, maxSteps=200, pilots:pilotSpecs=[{}], definitions=defaultDefinitions}={}){
  const definition=definitions.find(d=>d.id===missionId);
  if(!definition)throw Error('Unknown mission: '+missionId);
  const region=newRegion(), pilots=pilotSpecs.map((spec,i)=>{
    const world=region.get(spec.systemId??definition.contact.systemId),id=spec.id??'eval-'+i;
    addPilot(world,id,spec.name??'Pilot '+i);
    const pilot=world.pilots.get(id);pilot.legalId=spec.legalId??'seat-'+i;
    pilot.account.credits=spec.credits??1000;
    place(region,pilot,spec.systemId??definition.contact.systemId,{portId:spec.portId??definition.contact.portId});
    return pilot;
  });
  const pilot=pilots[0];prepare(region,definition,pilot);
  const graph=()=>region.missionGraph, run=()=>graph().runs.at(-1),trace=[];
  const context={region,pilots,pilot,definition,graph,run,place,definitions};
  const fail=message=>{const error=Error(message);error.trace=structuredClone(trace);throw error;};
  const record=(kind,extra={})=>{
    const active=run(),view=missionSystemView(region,pilot,definitions);
    const event={index:trace.length,kind,clock:graph().clock,node:active?.node,stage:active?.stage,
      actor:{id:pilot.id,systemId:pilotSystemId(region,pilot),docked:!!pilot.docked,portId:pilot.portId??null,position:[pilot.x,pilot.y,pilot.z]},
      scene:structuredClone(view.active?.scene??null),text:view.active?.text??null,voices:structuredClone(view.active?.voices??[]),
      actions:structuredClone(view.active?.actions??[]),objective:structuredClone(view.active?.objectives??null),
      navigation:view.active?{systemId:view.active.systemId??null,siteId:view.active.siteId??null,targetId:view.active.targetId??null,position:structuredClone(view.active.position??null)}:null,
      hails:structuredClone(missionHailsFor(region,pilot)),notice:graph().notice??null,...extra};
    trace.push(event);onStep?.(context,event);return event;
  };
  context.order=(fields,actor=pilot)=>{
    const active=run(),ok=missionOrder(region,actor,{runId:active.id,runRevision:active.revision,...fields},definitions);
    record('order',{action:fields.action,by:actor.id,choiceId:fields.choiceId??null,ok:Boolean(ok)});return ok;
  };
  context.advance=(seconds=.5)=>{advanceMissionSystem(region,seconds,definitions);record('advance',{seconds});};
  const row=missionSystemView(region,pilot,definitions).offers.find(o=>o.id===missionId);
  if(!row?.here||!row.eligible)throw Error('Offer unavailable: '+missionId+' '+JSON.stringify(row));
  if(!missionOrder(region,pilot,{action:'accept',missionId,offerRevision:row.offerRevision??graph().worldRevision},definitions))throw Error('Accept refused: '+graph().notice);
  record('accept');
  for(let i=0;i<maxSteps&&run().stage==='active';i++){
    const node=run().definitionSnapshot.nodes[run().node],before=trace.length;
    if(node.objective.type==='choice'){
      if(node.at)place(region,pilot,node.at.systemId,{portId:node.at.portId});
      record('scene');
      const selected=typeof choices==='function'?choices(context,node):choices[run().node];
      if(!selected)fail('No choice supplied at '+run().node);
      if(!context.order({action:'choose',choiceId:selected}))fail('Choice refused at '+run().node+': '+graph().notice);
    }else{
      if(!onObjective)fail('No objective handler at '+run().node);
      onObjective(context,node.objective);
      if(trace.length===before)fail('Objective handler made no recorded progress at '+run().node);
    }
  }
  if(run().stage==='active')fail('Mission stuck at '+run().node+' after '+maxSteps+' steps');
  const claims=run().rewardV2?.frozen?.claims;
  // Explicit allowlist: never serialize sealed reward material or arbitrary nested claim data.
  const rewards=claims?Object.fromEntries(Object.entries(claims).map(([key,claim])=>[key,{
    credits:claim.credits,cashPaid:claim.cashPaid,itemStatus:claim.itemStatus,worker:claim.worker,
    absent:claim.absent??null,finish:claim.finish?{kind:claim.finish.kind,systemId:claim.finish.systemId??null,portId:claim.finish.portId??null}:null
  }])):null;
  record('terminal',{rewards,history:run().history.map(({node,choice})=>({node,choice}))});
  return {...context,trace};
}

// The trace deliberately excludes the private sealed reward seed and item IDs.
export const serializeMissionTrace=result=>JSON.stringify({missionId:result.definition.id,trace:result.trace},null,2);
