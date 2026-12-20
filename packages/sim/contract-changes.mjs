// "What it changes" on a contract card: who the job helps and what it really does to standing, patrols and prices, in plain words. Each line is
// derived from the rule that applies it (mission-standing-effects.mjs, local-effects.mjs), so the card cannot promise something else.
import {standingLabel,contractExtraStanding} from './mission-standing-effects.mjs';
import {systemNames} from './galaxy-sortie.mjs';

const signed=amount=>(amount<0?'−':'+')+Math.abs(amount);
const capital=text=>text[0].toUpperCase()+text.slice(1);
export function contractChanges(definition,account){
  const info=definition.contract,label=standingLabel(info.issuer.standing),extra=contractExtraStanding(info,account);
  const out=[capital(label)+' standing: +1, or −1 if you fail.'];
  if(extra?.amount<0){const enemy=standingLabel(extra.faction);out.push('You destroy '+enemy+' military ships: '+signed(extra.amount)+' '+enemy+' standing.');}
  else if(extra)out.push('It also repairs your worst standing: '+signed(extra.amount)+' '+standingLabel(extra.faction)+'.');
  const effect=info.effect,where=effect&&(systemNames[effect.systemId]??effect.systemId);
  if(effect?.type==='security')out.push('Raids in '+where+': rarer for a while, or more common if you fail.');
  if(effect?.type==='price')out.push(capital(effect.commodityName)+' in '+where+': '+(effect.multiplier<1?'costs less for a while, or more if you fail.':'costs more for a while, or less if you fail.'));
  return out;
}
