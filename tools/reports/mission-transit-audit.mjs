#!/usr/bin/env node
// node tools/reports/mission-transit-audit.mjs [--missions id,id] [--include-retired] [--strict]
import {parseArgs} from 'node:util';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {pathToFileURL} from 'node:url';
import {auditTransitOrders} from '../../packages/sim/mission-transit-audit.mjs';
export {transitAudit} from '../../packages/sim/mission-transit-audit.mjs';

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values}=parseArgs({options:{missions:{type:'string'},'include-retired':{type:'boolean'},strict:{type:'boolean'}}});
  const selected=values.missions?.split(',').map(id=>id.trim());
  const definitions=missionDefinitions.filter(d=>(!d.retired||values['include-retired'])&&(!selected||selected.includes(d.id)));
  const missing=selected?.filter(id=>!definitions.some(d=>d.id===id));
  if(missing?.length){
    console.error('Unknown or excluded mission(s) '+missing.join(', ')+'. Use --include-retired to check retired definitions.');
    process.exit(2);
  }
  const findings=auditTransitOrders(definitions,{includeRetired:values['include-retired']});
  console.log('Missions scanned',definitions.length,'· Missions with findings',new Set(findings.map(r=>r.missionId)).size,'· Orders by hull and reason',findings.length);
  if(findings.length)console.log('These hulls have no independent jump point in the fleet roster. Check each order for a gate, a shared passage or an intentional exception.');
  let last;
  for(const {missionId,nodeId,path,group,hullId,reason} of findings){
    if(last!==missionId)console.log('\n'+missionId);
    console.log('  '+[nodeId,group,hullId,reason,path].join('  '));
    last=missionId;
  }
  if(values.strict&&findings.length)process.exitCode=1;
}
