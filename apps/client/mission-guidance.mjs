import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {sceneSpeaker} from '../../packages/sim/departure-catch.mjs';

export const sceneWaitingText=row=>{
  const scene=row?.scene;
  if(row?.objectiveType!=='choice'||scene?.kind!=='landing')return '';
  const berth=portById.get(scene.portId)?.name||systemNames[scene.systemId]||scene.systemId;
  const {name,channel}=sceneSpeaker(row)??{};
  if(channel==='message')return 'A message from '+name+' is waiting at '+berth+'.';// they are somewhere else
  if(channel==='aboard')return name+' is aboard.';// they ride with the pilot, and talk once the ship has landed
  if(scene.debrief)return 'Report to '+(name?name+' at ':'')+berth+'.';// the work is done, so nobody waits for a decision
  return (name||'Someone')+' is waiting for your answer at '+berth+'.';
};

const supplyRule='One pilot must dock there with all of the goods in their own hold. The goods are handed over on docking.';

// A run that ends at a point in space has no berth to name: the marker leads.
const carrying=row=>'You carry the shipment. '+(row.siteId?'Deliver it to the named berth.':'Follow the marker.');

export function missionGuidance(row,pilot){
  if(!row)return '';
  if(row.joined!==false&&sceneWaitingText(row))return sceneWaitingText(row);
  if(row.policyVersion===2){
    if(!row.joined)return 'Join this mission to get its objectives and hails. Eligible connected pilots share the declared rewards either way.';
    if(row.objectiveType==='choice')return 'Any helping pilot can answer the scene when it opens.';
    if(['deliver','smuggle'].includes(row.objectiveType)&&pilot?.account?.missionCargo?.runId===row.runId)return carrying(row);
    if(row.objectiveType==='supply')return supplyRule;
    if(['deliver','smuggle','all','any'].includes(row.objectiveType))return 'Helpers can work on the active objectives. The shipment carrier must deliver their own cargo.';
    return 'Any helping pilot can advance this objective.';
  }
  if(!row.joined)return 'Join the operation to contribute and earn its rewards.';
  if(row.objectiveType==='choice')return 'Any pilot on this mission can answer the scene when it opens.';
  if(['all','any'].includes(row.objectiveType)){
    if(pilot?.account?.missionCargo?.runId===row.runId)return carrying(row).replace(/\.$/,'; wingmates on this mission can help with the other objectives.');
    return 'Pilots on this mission can work on different objectives. If another pilot carries the shipment, you can provide cover or intercept attackers.';
  }
  if(row.objectiveType==='supply')return supplyRule;
  if(['deliver','smuggle'].includes(row.objectiveType)){
    if(pilot?.account?.missionCargo?.runId===row.runId)return carrying(row);
    return 'If another pilot carries the shipment, you can fly cover.';
  }
  return 'Any pilot on this mission can advance the shared objective.';
}
