// Word of mouth, tips: "Anything worth my time out there?" The regular names something that exists now, one to three jumps away, in a
// system the pilot may travel to: a supply shortage, a prize ship adrift, or fighting on a lane. Built only from live state, deterministic
// (simRandom), at most one per dock visit (account.word.tipAsked, cleared once the pilot undocks), dropped when its subject is gone.
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {activeLocalEffects} from './local-effects.mjs';
import {supplyDispatch} from './supply-dispatch.mjs';
import {distances} from './fleet-transport.mjs';
import {simRandom} from './sim-random.mjs';
import {tipSetFor} from './venue-word-core.mjs';

export const TIP_MIN_HOPS=1,TIP_MAX_HOPS=3;
export const TIP_PLACEHOLDERS=Object.freeze(['system','port','goods','ship']);
export const TIP_KINDS=Object.freeze(['shortage','prize','fighting','quiet']);
const QUIET='Nothing I would cross a gate for. Ask me again after the next ship in.';

const portOf=systemId=>[...portById.values()].find(port=>port.systemId===systemId);
const liveClash=world=>{const clash=world?.clash;return clash&&clash.phase==='live'&&!clash.authored&&clash.endedAt==null?clash:undefined;};
const prizeIn=(world,name)=>world?.targets?.find(target=>target.boardable&&!target.plundered&&target.hull>0&&target.boardingState!=="scuttled"&&(name===undefined||target.name===name));
const shortageIn=(region,systemId,name)=>activeLocalEffects(region.missionGraph).find(effect=>effect.systemId===systemId&&effect.incident&&supplyDispatch(effect)?.status==='shortage'&&(name===undefined||supplyDispatch(effect).name===name));

// Is the thing a stored tip describes still there?
export function tipHolds(region,tip){
  if(!tip||tip.kind==='quiet')return false;
  const world=region.get(tip.systemId);if(!world)return false;
  if(tip.kind==='shortage')return !!shortageIn(region,tip.systemId,tip.goods);
  if(tip.kind==='prize')return !!prizeIn(world,tip.ship);
  if(tip.kind==='fighting')return !!liveClash(world);
  return false;
}
const fill=(line,values)=>line.replace(/\{(\w+)\}/g,(whole,key)=>values[key]??whole);
function candidates(region,world,pilot){
  const found=[];
  for(const [systemId,hops] of distances(region,pilot.account,world.systemId)){
    if(hops<TIP_MIN_HOPS||hops>TIP_MAX_HOPS)continue;
    const target=region.get(systemId),port=portOf(systemId);
    if(!target||!port)continue;
    const base={systemId,portId:port.id,port:port.name,system:systemNames[systemId]??systemId};
    const shortage=activeLocalEffects(region.missionGraph).find(effect=>effect.systemId===systemId&&effect.incident&&supplyDispatch(effect)?.status==='shortage');
    if(shortage)found.push({...base,kind:'shortage',goods:supplyDispatch(shortage).name});
    const prize=prizeIn(target);
    if(prize)found.push({...base,kind:'prize',ship:prize.name});
    if(liveClash(target))found.push({...base,kind:'fighting'});
  }
  return found.sort((a,b)=>a.systemId.localeCompare(b.systemId)||a.kind.localeCompare(b.kind));
}
// The regular's tip for this visit: {kind,systemId,portId?,goods?,ship?,line,at}; kind 'quiet' when nothing is happening nearby.
export function makeTip(region,world,pilot,state,cat,regular){
  const people=tipSetFor(cat,regular);
  const found=candidates(region,world,pilot),random=simRandom(world);
  const pick=found.length?found[Math.floor(random()*found.length)]:undefined;
  const lines=pick&&(people[pick.kind]?.length?people[pick.kind]:cat.tipLines?.human?.[pick.kind]);
  if(!pick||!lines?.length){
    const quiet=people.quiet?.length?people.quiet:cat.tipLines?.human?.quiet;
    return {kind:'quiet',systemId:world.systemId,line:quiet?.length?quiet[Math.floor(random()*quiet.length)]:QUIET,at:state.year};
  }
  const line=fill(lines[Math.floor(random()*lines.length)],pick);
  return {kind:pick.kind,systemId:pick.systemId,portId:pick.portId,...(pick.goods&&{goods:pick.goods}),...(pick.ship&&{ship:pick.ship}),line,at:state.year};
}
