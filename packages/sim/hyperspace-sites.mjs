import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {fleetFits} from './faction-fleet.mjs';
import {bearingOf,laneMetres,metresPerMilli,unit} from './hyperspace-lane.mjs';

// Loot sites (owner 2026-12-04, replacing the Mayday; reworked 2026-12-05). Every leg of a trip seeds a few sites 3 to 15 km off the beam:
// wrecks of ships that were caught in the dark. The sites are a pure function of the instance seed, the leg and the campaign year, so a
// wing sees the same ones and a test can replay them. The further a site is from the beam, the better the find (disabled champions and
// capitals, better captains and so better loot odds) and the likelier raiders guard it: three tiers, near, mid and far, set in
// content/systems/hyperspace.json (sites.tiers). A rare site is not a wreck at all: a Shadow vessel coming through its own jump point
// (run), or a Psi Corps black operation (a wing of psi-starfury, hostile).
// This module is pure data and bearings; hyperspace-site-ships.mjs puts the ships of a site into the lane world.
export const siteRules=content.sites;
const between=(range,key)=>range[0]+(range[1]-range[0])*unit(key);
const pick=(list,key)=>list[Math.floor(unit(key)*list.length)%list.length];

// TEST ONLY (and the temporary test host): force every site to one kind, 'loot', 'shadow' or 'psi'. Null in every real world.
const siteKinds=['loot','shadow','psi'];
let forcedKind=null;
export function forceSites(kind) {
  if(kind!==null && !siteKinds.includes(kind))throw new Error('Unknown forced site kind '+kind+'.');
  forcedKind=kind;
}
export function forcedSitesFromEnv(env) {
  const kind=env.B5_TEST_FORCE_SITE || null;
  if(kind===null)return null;
  if(env.B5_DEV_SAVE!==undefined || env.B5_PILOT_DATABASE_URL!==undefined)throw new Error('B5_TEST_FORCE_SITE is only for a temporary host.');
  if(!siteKinds.includes(kind))throw new Error('B5_TEST_FORCE_SITE must be loot, shadow or psi.');
  return kind;
}

// The depth of a site: 0 at the nearest offset, 1 at the furthest.
export const depthOf=offsetM=>Math.min(1,Math.max(0,(offsetM-siteRules.offsetM[0])/(siteRules.offsetM[1]-siteRules.offsetM[0])));

// The tier of a site by its distance from the beam: 'near', 'mid' or 'far' (sites.tiers).
export const bandOf=offsetM=>offsetM<siteRules.tiers.near.maxOffsetM?'near':offsetM<siteRules.tiers.mid.maxOffsetM?'mid':'far';

// What a loot site holds: 'ordinary', 'champion' or 'capital'. Champions and capitals get likelier with the tier.
export function tierOf(seed,id,band) {
  const rule=siteRules.tiers[band];
  if(unit('site-cap|'+seed+'|'+id)<rule.capital)return 'capital';
  if(unit('site-chp|'+seed+'|'+id)<rule.champion)return 'champion';
  return 'ordinary';
}
// The captain tier of the wreck, by the tier's weights. Better captains roll better loot (loot-sources.mjs rewardOdds).
export function captainOf(seed,id,band) {
  const weights=Object.entries(siteRules.tiers[band].captains),total=weights.reduce((sum,[,w])=>sum+w,0);
  let draw=unit('site-cpt|'+seed+'|'+id)*total;
  for(const [tier,weight] of weights){draw-=weight;if(draw<0)return tier;}
  return weights.at(-1)[0];
}

const cache=new WeakMap();
// The sites of an instance, in route order: [{id,leg,x,y,z,offsetM,depth,band,kind,tier,captain,guarded,guardRoll,name}] (lane metres). `year` is the campaign year
// (the Shadow only comes in its years); an unknown year never rolls a Shadow site.
export function sitesOf(instance) {
  const year=instance.siteYear,key=instance.seed+'|'+(year ?? '')+'|'+(forcedKind ?? '');
  const cached=cache.get(instance);
  if(cached?.key===key && cached.legs===instance.legs)return cached.sites;
  const sites=[];
  instance.legs.forEach((leg,index)=>{
    const count=siteRules.perLeg[0]+Math.floor(unit('site-n|'+instance.seed+'|'+index)*(siteRules.perLeg[1]-siteRules.perLeg[0]+1));
    for(let k=0;k<count;k++) {
      const id='s'+index+'.'+k,seed=instance.seed;
      // The first site of every leg is always a near one (a few km off the beam), so no leg is empty of loot within reach.
      const offsetM=Math.round(between(k===0?siteRules.nearOffsetM:siteRules.offsetM,'site-off|'+seed+'|'+id)),depth=depthOf(offsetM);
      const angle=unit('site-ang|'+seed+'|'+id)*Math.PI*2;
      // Sites sit mostly beside the beam; a flatter spread above and below it.
      const dx=Math.cos(angle),dy=Math.sin(angle)*.4,norm=Math.hypot(dx,dy);
      const along=between(siteRules.alongFraction,'site-at|'+seed+'|'+id);
      const draw=unit('site-rare|'+seed+'|'+id);
      let kind='loot';
      if(draw<siteRules.rare.shadow && Number.isFinite(year) && siteRules.shadowYears.includes(year))kind='shadow';
      else if(draw>=siteRules.rare.shadow && draw<siteRules.rare.shadow+siteRules.rare.psi)kind='psi';
      if(forcedKind)kind=forcedKind;
      const tier=kind==='loot'?tierOf(seed,id,bandOf(offsetM)):'none',guarded=kind==='loot' && unit('site-guard|'+seed+'|'+id)<siteRules.tiers[bandOf(offsetM)].guard;
      // Guarded capitals (owner 2026-12-05): the guards are either at the wreck when the pilot arrives ('waiting') or jump in once the boarding
      // starts ('ambush'), never both. Every other guarded site keeps its sleeping guards.
      const guardMode=guarded?(tier==='capital' && unit('site-gmode|'+seed+'|'+id)<siteRules.capitalAmbush?'ambush':'waiting'):'none';
      sites.push({id,leg:index,x:Math.round(dx/norm*offsetM),y:Math.round(dy/norm*offsetM),z:Math.round((instance.nodes[index]+leg.lengthMilli*along)*metresPerMilli),
        offsetM,depth:Math.round(depth*1000)/1000,kind,band:bandOf(offsetM),tier,captain:captainOf(seed,id,bandOf(offsetM)),
        guarded,guardMode,guardRoll:unit('site-gn|'+seed+'|'+id),
        name:pick(siteRules.names,'site-name|'+seed+'|'+id)});
    }
  });
  cache.set(instance,{key,legs:instance.legs,sites});
  return sites;
}

export const siteStateOf=(instance,id)=>instance.siteState?.[id] ?? 'new';
export const markSite=(instance,id,state)=>{(instance.siteState ??= {})[id]=state;};
export const siteDistance=(site,member)=>Math.hypot(site.x-member.u,site.y-member.v,site.z-laneMetres(member));

export const hullOfSite=(instance,site)=>{
  const hulls=site.tier==='capital'?siteRules.capitals:site.tier==='champion'?siteRules.champions:siteRules.ordinary;
  return hulls[Math.floor(unit('site-hull|'+instance.seed+'|'+site.id)*hulls.length)%hulls.length];
};
// How many guards a guarded site has: the tier's range, plus one per extra wing member, up to the cap.
export function guardCountOf(site,wing=1) {
  const [low,high]=siteRules.tiers[site.band].guards;
  const base=low+Math.floor(site.guardRoll*(high-low+1));
  return Math.min(siteRules.guardsMax,base+siteRules.guardsPerExtraMember*Math.max(0,wing-1));
}

// The one green objective marker (plan 3(6)): the nearest live site inside the sensor reach of the pilot's zone. Far out it is a rough area
// ("Unidentified transmission", the site's position moved by a seeded jitter); within distressM it is the exact ship ("Automated distress
// signal", with the hull). Only loot sites ever become exact: a Shadow or Psi site stays a transmission. Positions are lane metres.
export function transmissionOf(instance,member) {
  const reach=siteRules.sensorM*(content.zones.radarRange[member.zone ?? 'clear'] ?? 1),at={x:member.u,y:member.v,z:laneMetres(member)};
  let best=null;
  for(const site of sitesOf(instance)) {
    if(siteStateOf(instance,site.id)!=='live')continue;
    const distanceM=siteDistance(site,member);
    if(distanceM<=reach && (!best || distanceM<best.distanceM))best={site,distanceM};
  }
  if(!best)return null;
  const {site}=best,exact=site.kind==='loot' && best.distanceM<=siteRules.distressM;
  let point={x:site.x,y:site.y,z:site.z};
  if(!exact) {
    const angle=unit('site-ja|'+instance.seed+'|'+site.id)*Math.PI*2,reachM=siteRules.jitterM*(.4+.6*unit('site-jr|'+instance.seed+'|'+site.id));
    point={x:Math.round(site.x+Math.cos(angle)*reachM),y:Math.round(site.y+Math.sin(angle)*reachM*.4),z:Math.round(site.z+Math.sin(angle)*reachM)};
  }
  const distanceM=Math.round(Math.hypot(point.x-at.x,point.y-at.y,point.z-at.z)/100)*100;
  return {id:site.id,...point,stage:exact?'distress':'transmission',distanceM,
    label:exact?'Automated distress signal · '+(fleetFits[hullOfSite(instance,site)]?.name ?? 'ship'):'Unidentified transmission',...bearingOf(member.ship ?? {yaw:0,pitch:0},at,point)};
}
