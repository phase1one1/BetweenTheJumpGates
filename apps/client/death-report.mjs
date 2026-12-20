// Text for the "What hit you" panel. The host sends the last few hits newest first
// (packages/sim/damage-log.mjs); this file only turns them into short lines.
const layerOrder=['shield','armor','hull'];
// The shared NPC beam is catalogued as a range-transponder test pulse; a pilot just knows it as a raider's beam.
const weaponAlias={'Range transponder pulse':'Pulse beam'};

function amount(hit){
  const parts=layerOrder.filter(layer=>hit[layer]>0).map(layer=>[layer,Math.max(1,Math.round(hit[layer]))]);
  if(!parts.length)return '0';
  if(parts.length===1)return parts[0][1]+' '+parts[0][0];
  const total=parts.reduce((sum,[,value])=>sum+value,0);
  return total+' ('+parts.map(([layer,value])=>layer+' '+value).join(', ')+')';
}

function source(hit){
  const named=hit.attacker || '';
  const type=hit.ship && hit.ship!==named ? ' ('+hit.ship+')' : '';
  switch(hit.kind){
    case 'blast': return ['Explosion',(hit.ship || named || 'Ship')+' blast'];
    case 'collision': return ['Collision',named || 'Unknown object'];
    case 'hazard': return ['Hazard',named || hit.weapon || 'Environment'];
    case 'other': return ['Other',named || hit.weapon || 'Unknown source'];
    default: return [named ? named+type : 'Unknown attacker',weaponAlias[hit.weapon] || hit.weapon || (hit.kind==='missile'?'missile':hit.kind==='beam'?'beam':'weapon')];
  }
}

export function formatHit(hit){
  const [head,detail]=source(hit);
  let line=head+' \u00b7 '+detail+' \u00b7 '+amount(hit);
  if(hit.count>1)line+=' \u00d7'+hit.count;
  if(hit.outcome==='destroyed')line+=' \u2014 destroyed';
  else if(hit.outcome==='disabled')line+=' \u2014 disabled';
  return line;
}

export function formatSummary(report){
  const n=report.attackers;
  return 'Last '+(report.recentSeconds ?? 5)+' s: '+Math.round(report.recentTotal)+' damage from '+n+(n===1?' source':' sources');
}

export function formatAgo(hit){
  return hit.ago>0 ? '\u2212'+hit.ago.toFixed(1)+' s' : 'final';
}
