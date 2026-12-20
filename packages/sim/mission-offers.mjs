// E4 and E6 (mission design plan 3.4, 3.5): where a mission is offered, and where each of its choice nodes is played.
// Pure data helpers with no heavy imports, so the validator, the sim and the client can all use them.

export const offerApproaches=Object.freeze(['bar','person','broker']);

// A definition declares `offer: {systemId, portId, zone?, by, approach}`. A definition with no `offer` derives one from its
// `contact` (the same system and port, the contact's name, approach 'person'). That keeps all 46 pre-plan missions reachable
// from their issuer's venue until phase P5 replaces them with definitions that declare their own offer.
export function offerOf(definition){
  if(definition.offer)return definition.offer;
  const {systemId,portId,name}=definition.contact;
  return {systemId,portId,by:name,approach:'person'};
}

const keyOf=berth=>berth.systemId+'/'+berth.portId;
const TOP=Symbol('unresolved');
const cache=new WeakMap();

// The berth each choice node is played at, as a Map nodeId -> {systemId,portId} (a landing scene) or null (a comms scene in flight).
// A node's own `at` wins. Otherwise a choice node inherits the berth of what leads into it when every edge in agrees: a dock or
// deliver objective at one port, the offer berth for the start node, or another landing scene at that port.
export function sceneBerths(definition){
  const known=cache.get(definition);if(known)return known;
  const nodes=definition.nodes,isChoice=id=>nodes[id].objective.type==='choice';
  const preds=new Map(Object.keys(nodes).map(id=>[id,[]]));
  const edge=(from,to)=>{if(preds.has(to))preds.get(to).push(from);};
  for(const [id,node] of Object.entries(nodes)){
    edge(id,node.onSuccess);
    for(const branch of node.branches??[])edge(id,branch.next);
    for(const choice of node.choices??[])edge(id,choice.next);
  }
  const offer=offerOf(definition),offerBerth={systemId:offer.systemId,portId:offer.portId};
  const berth=new Map();
  for(const id of Object.keys(nodes))if(isChoice(id))berth.set(id,nodes[id].at??TOP);
  const from=id=>{
    const objective=nodes[id].objective;
    if(objective.type==='dock'||objective.type==='deliver')return {systemId:objective.systemId,portId:objective.portId};
    return isChoice(id)?berth.get(id):null;
  };
  for(let changed=true;changed;){
    changed=false;
    for(const id of berth.keys()){
      if(nodes[id].at)continue;
      let value=TOP;
      for(const source of [...(id===definition.start?[offerBerth]:[]),...preds.get(id).map(from)]){
        if(source===TOP)continue;
        if(source===null||value!==TOP&&(value===null||keyOf(value)!==keyOf(source))){value=null;break;}
        value=source;
      }
      const before=berth.get(id);
      if(before===value||before&&value&&before!==TOP&&value!==TOP&&keyOf(before)===keyOf(value))continue;
      berth.set(id,value);changed=true;
    }
  }
  const result=new Map([...berth].map(([id,value])=>[id,value===TOP?null:value]));
  // Debriefs (owner 2026-12-03): a comms scene whose every answer ends the mission, or leads only to scenes at the offer berth (or to
  // other debriefs), is not a flight dialog. It plays as a landing scene at the mission giver's berth.
  const debriefs=new Set();
  for(let changed=true;changed;){
    changed=false;
    for(const [id,value] of result){
      if(value||!nodes[id].choices?.length)continue;
      const leads=nodes[id].choices.every(choice=>{
        if(choice.next==='success'||choice.next==='failure'||debriefs.has(choice.next))return true;
        // Only a scene counts; a dock objective at the berth is still a flight leg, so the card before it stays in flight.
        const target=nodes[choice.next]&&isChoice(choice.next)&&result.get(choice.next);
        return Boolean(target)&&keyOf(target)===keyOf(offerBerth);
      });
      if(!leads)continue;
      debriefs.add(id);result.set(id,{...offerBerth,debrief:true});changed=true;
    }
  }
  cache.set(definition,result);
  return result;
}

// The scene a choice node plays as: a landing scene at a berth, or a comms scene in flight. Undefined for any other node.
export function sceneOf(definition,nodeId){
  if(definition.nodes[nodeId]?.objective.type!=='choice')return undefined;
  const berth=sceneBerths(definition).get(nodeId);
  if(!berth)return {kind:'comms'};
  return berth.debrief?{kind:'landing',systemId:berth.systemId,portId:berth.portId,debrief:true}:{kind:'landing',systemId:berth.systemId,portId:berth.portId};
}

// The hold and the automatic hail must agree even on the tick a pilot enters a new node.
export function flightScene(run,definition=run.definitionSnapshot){
  const node=definition?.nodes?.[run.node];
  if(node?.objective?.type!=='choice'||sceneOf(definition,run.node)?.kind!=='comms')return;
  const choices=node.choices??[];
  if(node.departureChoice||node.requirePresence||run.beatFailedAt===run.node||choices.length!==1||choices[0].when||
    node.branches?.length||['success','failure'].includes(choices[0].next))return 'choice';
  // A launch gate lets the pilot pick the moment to start a fight.
  return definition.nodes[choices[0].next]?.enter?.some(effect=>effect?.type==='spawn'&&effect.hostile)?'choice':'beat';
}

// The opening scene of a person's offer (owner 2026-12-03): a mission whose first node is one landing scene at the offer berth with a
// single unconditional answer ("I can escort Quiet Ash.") is the person speaking, so the offer card carries that scene and its one
// answer, and Accept answers it in the same step. Otherwise (a fork, a flight start, a compact conversation) the card and the first scene
// stay separate. Returns the start node and its answer, or null.
export function openingOf(definition){
  if(definition.kind==='compact')return null;
  const node=definition.nodes[definition.start];
  if(!node||node.objective.type!=='choice'||node.departureChoice||node.choices?.length!==1||node.choices[0].when)return null;
  const scene=sceneOf(definition,definition.start),offer=offerOf(definition);
  if(scene?.kind!=='landing'||scene.systemId!==offer.systemId||scene.portId!==offer.portId)return null;
  return {node,choice:node.choices[0]};
}
