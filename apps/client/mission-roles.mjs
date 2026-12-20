// Mission role markers. The server derives a role for every mission-spawned ship from its spawn effect and the objective that
// references it (packages/sim/mission-detection.mjs): protect, avoid or target. The client only presents it.
export const roleColors=Object.freeze({protect:'#6ee79a',avoid:'#ffb21e',target:'#ff4f4f'});
export const roleVerbs=Object.freeze({protect:'Protect',avoid:'Avoid',target:'Target'});
export function roleOf(entity){
  if(!entity||!Object.hasOwn(roleColors,entity.missionRole))return;
  // Retain explicit mission actions such as boarding after a surrender.
  if(entity.stoodDown&&entity.missionRole==='target'&&!['Board','Scan'].includes(entity.missionAction))return;
  return entity.missionRole;
}

// The word before a ship's name on its in-space tag. A target ship an objective acts on says what to do ("Objective: Disable") and, once
// the objective's work is done on it, says so ("Disabled ✓"); every other role keeps its plain verb. `missionAction` comes from the server.
const actionVerbs=Object.freeze(['Destroy','Disable','Board','Scan']);
export function roleTag(entity,role=roleOf(entity)){
  if(!role)return '';
  const action=role==='target'&&entity&&actionVerbs.includes(entity.missionAction)?entity.missionAction:undefined;
  if(!action)return roleVerbs[role];
  return action==='Disable'&&entity.disabled?'Disabled ✓':'Objective: '+action;
}

// Escort ward state (snapshot field wardState from packages/sim): the target card line and the short tag on the target label.
const wardTexts=Object.freeze({waiting:['Waiting for an escort','Waiting'],near:['Under way, escort near','Escorted'],alone:['Under way alone, half speed','Half speed'],
  holding:['Holding: no escort in system','Holding'],arrived:['Arrived · fly within 2.5 km','Arrived'],gate:['At the gate · jump and it goes with you','At gate'],
  gathering:['At the gate · waiting for the others','Waiting'],stopped:['Stopped · stay close until it goes on','Stopped']});
export const wardStateText=entity=>entity&&Object.hasOwn(wardTexts,entity.wardState)?wardTexts[entity.wardState][0]:'';
export const wardStateTag=entity=>entity&&Object.hasOwn(wardTexts,entity.wardState)?' · '+wardTexts[entity.wardState][1]:'';

const meters=value=>Math.abs(value)<1000?Math.round(value)+' m':(value/1000).toFixed(1)+' km';

// What the scan readout says. `detection` is missionSystem.active.detection from the server (ranges already include the
// system's strictness multiplier). Returns null when no scan is watching the player.
export function scanReadout(detection){
  if(!detection)return null;
  const name=detection.name||'Scanner';
  if(detection.inside){
    const percent=Math.min(100,Math.floor(100*detection.progress));
    return {state:'scanning',text:name+' · SCANNING '+percent+'% · leave the ring to cancel',progress:detection.progress};
  }
  // A cutter that has turned to chase says so: keep moving and keep clear of its ring.
  if(detection.pursuing)return {state:'pursuing',text:name+' · PURSUING YOU · scan edge '+meters(detection.edge)+' · keep moving',progress:0};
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
