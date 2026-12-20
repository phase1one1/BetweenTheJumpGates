import {standingOf,standingBand,standingTitle} from '../../packages/sim/faction-standing.mjs';
import {influenceLabels} from './influence-chart.mjs';
import {systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';

const colors={ally:'#65ffcb',trusted:'#48ce96',friendly:'#a2da72',neutral:'#8ca6c2',
  suspicious:'#ffcc67',hostile:'#ff8860',enemy:'#ff415d'};

export function standingMarker(id,row,account){
  const navy=row?.occupier??systemProfiles[id]?.culture;
  if(!Object.hasOwn(influenceLabels,navy))return null;
  const points=standingOf(account,navy),band=standingBand(points);
  const name=standingTitle(points),title=name[0].toUpperCase()+name.slice(1);
  const score=(points>0?'+':'')+points;
  return {score,color:colors[band],text:influenceLabels[navy]+' · '+title+' '+score};
}
