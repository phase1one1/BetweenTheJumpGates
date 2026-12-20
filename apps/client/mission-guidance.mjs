import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {sceneSpeaker} from '../../packages/sim/departure-catch.mjs';

export const sceneWaitingText=row=>{
  const scene=row?.scene;
  if(row?.objectiveType!=='choice'||scene?.kind!=='landing')return '';
  const berth=portById.get(scene.portId)?.name||systemNames[scene.systemId]||scene.systemId;
  return (sceneSpeaker(row)?.name||'Someone')+' is waiting for your answer at '+berth+'.';
};

export function missionGuidance(row,pilot){
  if(!row)return '';
  if(row.joined!==false&&sceneWaitingText(row))return sceneWaitingText(row);
  if(row.policyVersion===2){
    if(!row.joined)return 'Join this mission to get its objectives and hails. Eligible connected pilots share the declared rewards either way.';
    if(row.objectiveType==='choice')return 'Any helping pilot can answer the scene when it opens.';
    if(['deliver','smuggle'].includes(row.objectiveType)&&pilot?.account?.missionCargo?.runId===row.runId)return 'You carry the shipment. Deliver it to the named berth.';
    if(row.objectiveType==='supply')return 'One present helping pilot must deliver the full commodity order from their own hold; delivery consumes it.';
    if(['deliver','smuggle','all','any'].includes(row.objectiveType))return 'Helpers can work on the active objectives. The shipment carrier must deliver their own cargo.';
    return 'Any helping pilot can advance this objective.';
  }
  if(!row.joined)return 'Join the operation to contribute and earn its rewards.';
  if(row.objectiveType==='choice')return 'Any enrolled pilot can answer the scene when it opens.';
  if(['all','any'].includes(row.objectiveType)){
    if(pilot?.account?.missionCargo?.runId===row.runId)return 'You carry the shipment. Deliver it to the named berth; enrolled wingmates can help with the other objectives.';
    return 'Enrolled pilots can work on different objectives. If another pilot carries the shipment, you can provide cover or intercept attackers.';
  }
  if(row.objectiveType==='supply')return 'One enrolled pilot must bring the full commodity quantity in their own hold to the named berth; delivery consumes it.';
  if(['deliver','smuggle'].includes(row.objectiveType)){
    if(pilot?.account?.missionCargo?.runId===row.runId)return 'You carry the shipment. Deliver it to the named berth.';
    return 'If another pilot carries the shipment, you can fly cover.';
  }
  return 'Any enrolled pilot can advance the shared objective.';
}
