// What a step asks of the player, read from the mission definition: its verb, its mechanic (objective type plus what modifies it) and what ends it.
const leavesOf=item=>item?.objectives?item.objectives.flatMap(leavesOf):item?[item]:[];
export {leavesOf};
export const isFlown=node=>!!node&&node.objective?.type!=='choice';
const walk=(test,visit)=>{if(!test||typeof test!=='object')return;visit(test);for(const key of ['all','any'])for(const child of test[key]??[])walk(child,visit);walk(test.not,visit);};
const parts=test=>{const found=[];walk(test,row=>{for(const key of Object.keys(row))if(!['all','any','not'].includes(key))found.push([key,row[key]]);});return found;};

/** What makes an event of this step happen: 'clock' (time, or a ship that keeps to its own course), 'hold' (a scan or a place held), 'pilot'. */
function eventPace(node,id,seen=new Set()){
  if(seen.has(id))return 'pilot';seen.add(id);
  const event=(node.events??[]).find(row=>row.id===id);if(!event)return 'pilot';
  if(event.following)return eventPace(node,event.following,seen);
  const {kind,since,of}=event.trigger??{};
  if(kind==='elapsed')return since==='hold'?'hold':'clock';
  if(kind==='scanHeld')return 'hold';
  // A ship that nears the gate, arrives or leaves does so on its own.
  return ['range','gateArrival','departed'].includes(kind)&&(kind!=='range'||of==='gate')?'clock':'pilot';
}
function untilPace(node,test){
  const paces=parts(test).map(([key,value])=>key==='eventFired'?eventPace(node,value):['groupExited','groupDeparted'].includes(key)?'others':'pilot');
  return paces.length&&paces.every(pace=>pace!=='pilot')?paces.includes('hold')?'hold':paces.includes('clock')?'clock':'others':'pilot';
}
const HOLDS=60; // m/s: a scan with a lower limit than this asks for a ship that is nearly still
/** What ends the step: 'clock', 'hold' (staying still or staying put), or 'pilot' (it is over when the pilot has done something). */
export function paceOf(node){
  const leaves=leavesOf(node?.objective),pace=item=>{
    if(item.type==='scan')return (item.duration??0)>0&&(item.maxSpeed??(item.view?Infinity:25))<=HOLDS?'hold':'pilot';
    if(item.type==='wait'){
      if(node.lure||node.standoff)return 'pilot';
      if(item.until){const by=untilPace(node,item.until);return by==='others'?'clock':by;}
      return item.position&&item.radius&&!item.noHold?'hold':'clock';
    }
    if(item.until&&item.cover)return untilPace(node,item.until)==='pilot'?'pilot':'clock'; // hidden until the clock says go
    return 'pilot';
  };
  const paces=leaves.map(pace);
  return !paces.length||paces.includes('pilot')?'pilot':paces.includes('hold')?'hold':'clock';
}

const LEAF={destroy:'destroy',down:'destroy',disable:'stop a ship alive',board:'board',escort:'escort',defend:'hold off attackers',recover:'recover',supply:'buy and bring',travel:'fly to',dock:'land',deliver:'land'};
/** The mechanics of a step, as a set of plain words. */
export function mechanicsOf(node){
  const tags=new Set(),pace=paceOf(node);
  for(const item of leavesOf(node.objective)){
    if(item.type==='smuggle')tags.add(item.cover?'hide against a ship':item.listening?'keep out of hearing':item.detectorGroup?'slip past a scanner':'fly to');
    else if(item.type==='scan')tags.add((item.maxSpeed??(item.view?Infinity:25))<=HOLDS&&(item.duration??0)>0?'hold still for a scan':'scan');
    else if(item.type==='wait'){if(leavesOf(node.objective).length===1)tags.add(node.lure||node.standoff?'':pace==='hold'?'hold a place':pace==='clock'?'wait for a clock':'watch until it is over');}
    else tags.add(LEAF[item.type]??item.type);
  }
  if(node.lure)tags.add('be the bait');
  if(node.standoff)tags.add('stand between two sides');
  if(node.designation)tags.add('mark targets for the fleet');
  if(node.fallingFire)tags.add('dodge falling fire');
  tags.delete('');
  return [...tags];
}
/** What every mission is made of, and waiting, which has its own limit: these may stand next to each other without a reason. */
export const COMMON=new Set(['fly to','land','destroy','buy and bring','recover','escort','scan','wait for a clock','watch until it is over']);
export const signatureOf=node=>mechanicsOf(node).filter(tag=>!COMMON.has(tag)).sort().join(' + ');

/** The nodes a step can go on to: {done:[…], failed:[…]}. A node that is in both counts as done. A ward that is crippled (`onDisabled`) did not get through. */
export function exitsOf(node){
  const next=rows=>(rows??[]).map(row=>row.next).filter(Boolean),done=[node.onSuccess,...next(node.branches),...next(node.choices)].filter(Boolean);
  return {done,failed:[node.onFailure,node.onDisabled,...next(node.failureBranches)].filter(to=>to&&!done.includes(to))};
}
/** Did the step end by its own way on ('done') or by a way for when it went wrong ('failed')? 'other': by neither. */
export function exitOf(definition,id,later){
  const {done,failed}=exitsOf(definition.nodes[id]),next=later.find(Boolean);
  return done.includes(next)?'done':failed.includes(next)?'failed':'other';
}
/** The nodes that can be reached at all, and which of them only after something has failed. */
export function reachOf(definition){
  const go=(withFailure)=>{const seen=new Set(),queue=[definition.start];while(queue.length){const id=queue.shift(),node=definition.nodes[id];if(!node||seen.has(id))continue;seen.add(id);
    const {done,failed}=exitsOf(node);queue.push(...done,...(withFailure?failed:[]));}return seen;};
  const clean=go(false),all=go(true);
  return {all:[...all],afterFailure:[...all].filter(id=>!clean.has(id))};
}
/** What the player does here, and what follows from it, in one line each. */
export function lineOf(definition,id){
  const node=definition.nodes[id],{done,failed}=exitsOf(node),name=to=>to==='success'?'the mission is won':to==='failure'?'the mission is lost':'“'+(definition.nodes[to]?.title??to)+'”';
  const tell=list=>[...new Set(list.map(name))].join(' or ');
  return {verb:mechanicsOf(node).join(', ')||'nothing',consequence:(done.length?'then '+tell(done):'')+(failed.length?'; if it goes wrong, '+tell(failed):node.objective.type==='choice'?'':'; cannot go wrong')};
}
