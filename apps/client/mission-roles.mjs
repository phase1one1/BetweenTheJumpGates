// Mission role markers. The server derives a role for every mission-spawned ship from its spawn effect and the objective that
// references it (packages/sim/mission-detection.mjs): protect, avoid or target. The client only presents it.
export const roleColors=Object.freeze({protect:'#6ee79a',avoid:'#ffb21e',target:'#ff4f4f'});
export const roleVerbs=Object.freeze({protect:'Protect',avoid:'Avoid',target:'Target'});
export function roleOf(entity){
  if(!entity||!Object.hasOwn(roleColors,entity.missionRole))return;
  // Retain explicit mission actions such as boarding after a surrender.
  if(entity.stoodDown&&entity.missionRole==='target'&&!['Board','Scan'].includes(entity.missionAction))return;
  // A disabled ship that no objective wants anything more from is done with.
  if(entity.disabled&&entity.missionRole==='target'&&!['Destroy','Disable','Board','Scan'].includes(entity.missionAction))return;
  if(entity.missionAction==='Board'&&entity.boardingState==='plundered')return;// the team has been aboard
  return entity.missionRole;
}

// The word before a ship's name on its in-space tag. A target ship an objective acts on says what to do ("Objective: Disable") and, once
// the objective's work is done on it, says so ("Disabled ✓"); every other role keeps its plain verb. `missionAction` comes from the server.
const actionVerbs=Object.freeze(['Destroy','Disable','Board','Scan']);
export function roleTag(entity,role=roleOf(entity)){
  if(!role)return '';
  if(entity?.missionAction==='Recover'&&entity.disabled)return 'Recover shipment';// whoever it was before, now it holds what the pilot needs
  const action=role==='target'&&entity&&actionVerbs.includes(entity.missionAction)?entity.missionAction:undefined;
  if(!action)return roleVerbs[role];
  return action==='Disable'&&entity.disabled?'Disabled ✓':'Objective: '+action;
}

// Escort ward state (snapshot field wardState from packages/sim): the target card line and the short tag on the target label.
const wardTexts=Object.freeze({waiting:['Waiting for an escort','Waiting'],near:['Under way, escort near','Escorted'],alone:['Under way alone, half speed','Half speed'],
  holding:['Holding: no escort in system','Holding'],arrived:['Arrived · fly within 2.5 km','Arrived'],gate:['At the gate · jump and it goes with you','At gate'],
  gathering:['At the gate · waiting for the others','Waiting'],stopped:['Stopped · stay close until it goes on','Stopped'],
  disabled:['Disabled','Disabled'],adrift:['Drive dead · fly close to tow it','Needs a tow'],towed:['On your tow line · stay close','In tow']});
export const wardStateText=entity=>entity&&Object.hasOwn(wardTexts,entity.wardState)?wardTexts[entity.wardState][0]:'';
export const wardStateTag=entity=>entity&&Object.hasOwn(wardTexts,entity.wardState)?' · '+wardTexts[entity.wardState][1]:'';

const meters=value=>Math.abs(value)<1000?Math.round(value)+' m':(value/1000).toFixed(1)+' km';

// The one thing to do next to get or stay under cover.
// Under cover only the place counts: how far it is to the way out. Her speed is told as a help, or as an order where drifting is seen too (`maxDrift`).
function coverAdvice({name,reason,distance,within,below,speed,mine,sweep,edge,maxDrift}){
  const place=(below?'beneath the ':'beside the ')+name;
  if(!reason&&sweep&&!Number.isFinite(edge))return 'SEARCH LIGHTS '+sweep.left+' s · stay '+place+' at '+speed+' m/s (you: '+mine+')';
  if(!reason&&Number.isFinite(edge)){
    const room=(sweep?'SEARCH LIGHTS '+sweep.left+' s · ':'')+meters(edge)+' to the edge of '+(below?'her shadow':'cover');
    return maxDrift===undefined?room+' · the '+name+' flies at '+speed+' m/s':room+' · keep to '+speed+' m/s (you: '+mine+')';
  }
  if(!reason)return 'keep to '+speed+' m/s '+place+' (you: '+mine+')';
  if(reason==='drift')return mine>speed?'too fast, slow to '+speed+' m/s':mine<speed?'too slow, speed up to '+speed+' m/s':'fly the same way as the '+name;
  if(reason==='above')return 'drop below the '+name;
  return 'get '+place+', within '+within+' m (now '+meters(distance)+')';
}

// What the scan readout says. `detection` is missionSystem.active.detection from the server (ranges already include the
// system's strictness multiplier). Returns null when no scan is watching the player.
// `atGate`: the autopilot has the ship for a jump, so the advice is to wait for it.
export function scanReadout(detection,{atGate=false}={}){
  if(!detection)return null;
  const name=detection.name||'Scanner';
  // A run with cover (detection.cover, packages/sim/mission-cover.mjs) says first whether the pilot is hidden, then what is missing.
  if(detection.cover){
    const {covered}=detection.cover,percent=Math.min(100,Math.floor(100*detection.progress));
    if(covered)return {state:'hidden',text:'HIDDEN · '+coverAdvice(detection.cover),progress:0};
    if(detection.inside)return {state:'scanning',text:'SEEN · scan '+percent+'% · '+coverAdvice(detection.cover),progress:detection.progress};
    return {state:detection.pursuing?'pursuing':'warning',text:'IN THE OPEN · '+name+' '+meters(detection.distance)+' · '+coverAdvice(detection.cover),progress:0};
  }
  // Somebody who listens instead of scanning (mission-step-rules.mjs `listening`): the mission names the meter.
  if(detection.meter){
    const percent=Math.min(100,Math.floor(100*detection.progress));
    if(detection.inside)return {state:'scanning',text:detection.meter.toUpperCase()+' · '+percent+'% · get out of the ring',progress:detection.progress};
    if(detection.pursuing)return {state:'pursuing',text:name+' · COMING CLOSER · '+meters(detection.edge)+' to hearing range · keep away',progress:0};
    const near=detection.distance<=detection.warnRange;
    return {state:near?'warning':'clear',text:name+' · '+meters(detection.edge)+' to hearing range',progress:0};
  }
  if(detection.inside){
    const percent=Math.min(100,Math.floor(100*detection.progress));
    return {state:'scanning',text:name+' · SCANNING '+percent+'% · '+(atGate?'hold for the jump':'leave the ring to cancel'),progress:detection.progress};
  }
  // A cutter that has turned to chase says so: keep moving and keep clear of its ring.
  if(detection.pursuing)return {state:'pursuing',text:name+' · PURSUING YOU · scan edge '+meters(detection.edge)+' · '+(atGate?'hold for the jump':'keep moving'),progress:0};
  const state=detection.distance<=detection.warnRange?'warning':'clear';
  return {state,text:name+' · scan edge '+meters(detection.edge)+(state==='warning'?' · closing':''),progress:0};
}

// True once each time the player moves from outside to inside 1.5 times the scan range.
export function createScanWarning(){
  let was=false;
  return detection=>{
    const inside=!!detection&&detection.distance<=detection.warnRange,fire=inside&&!was;
    was=inside;
    return fire;
  };
}
