import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {fleetFits} from './faction-fleet.mjs';
import {bearingOf,laneMetres,metresPerMilli,unit} from './hyperspace-lane.mjs';

// Loot sites (owner 2026-12-04, replacing the Mayday; reworked 2026-12-05). Every leg of a trip seeds a few sites 3 to 15 km off the beam:
// wrecks of ships that were caught in the dark. The sites are a pure function of the instance seed, the leg and the campaign year, so a
// wing sees the same ones and a test can replay them. The further a site is from the beam, the better the find (disabled champions and
// capitals, better captains and so better loot odds) and the likelier raiders guard it: three tiers, near, mid and far, set in
// content/systems/hyperspace.json (sites.tiers). A rare site is not a wreck at all: a Shadow vessel coming through its own jump point
// (run), or a Psi Corps black operation (a wing of psi-starfury, hostile).
// Two more rare sites are calls for help (hyperspace-calls.mjs): a ship with people aboard ('stranded') and a raiders' decoy that sounds the same
// ('trap'). A trip of capitalTrip.minLegs legs or more always holds a capital wreck, and now and then a lost survey ship ('explorer').
// This module is pure data and bearings; hyperspace-site-ships.mjs puts the ships of a site into the lane world.
export const siteRules=content.sites;
const between=(range,key)=>range[0]+(range[1]-range[0])*unit(key);
const pick=(list,key)=>list[Math.floor(unit(key)*list.length)%list.length];

// TEST ONLY (and the temporary test host): force every site to one kind, 'loot', 'shadow' or 'psi'. Null in every real world.
const siteKinds=['loot','shadow','psi','stranded','trap','explorer'];
let forcedKind=null;
export function forceSites(kind) {
  if(kind!==null && !siteKinds.includes(kind))throw new Error('Unknown forced site kind '+kind+'.');
  forcedKind=kind;
}
export function forcedSitesFromEnv(env) {
  const kind=env.B5_TEST_FORCE_SITE || null;
  if(kind===null)return null;
  if(env.B5_DEV_SAVE!==undefined || env.B5_PILOT_DATABASE_URL!==undefined)throw new Error('B5_TEST_FORCE_SITE is only for a temporary host.');
  if(!siteKinds.includes(kind))throw new Error('B5_TEST_FORCE_SITE must be one of '+siteKinds.join(', ')+'.');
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

const tierRank=['green','standard','veteran','elite','champion'];
// A capital ship had a good crew: never less than a veteran captain.
const capitalCaptain=captain=>tierRank.indexOf(captain)<tierRank.indexOf('veteran')?'veteran':captain;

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
      else {
        let from=siteRules.rare.shadow;
        for(const other of ['psi','stranded','trap']){if(draw>=from && draw<from+siteRules.rare[other])kind=other;from+=siteRules.rare[other];}
      }
      if(forcedKind && forcedKind!=='explorer')kind=forcedKind;
      const tier=kind==='loot'?tierOf(seed,id,bandOf(offsetM)):'none',guarded=kind==='loot' && unit('site-guard|'+seed+'|'+id)<siteRules.tiers[bandOf(offsetM)].guard;
      // Guarded capitals (owner 2026-12-05): the guards are either at the wreck when the pilot arrives ('waiting') or jump in once the boarding
      // starts ('ambush'), never both. Every other guarded site keeps its sleeping guards.
      const guardMode=guarded?(tier==='capital' && unit('site-gmode|'+seed+'|'+id)<siteRules.capitalAmbush?'ambush':'waiting'):'none';
      sites.push({id,leg:index,x:Math.round(dx/norm*offsetM),y:Math.round(dy/norm*offsetM),z:Math.round((instance.nodes[index]+leg.lengthMilli*along)*metresPerMilli),
        offsetM,depth:Math.round(depth*1000)/1000,kind,band:bandOf(offsetM),tier,captain:tier==='capital'?capitalCaptain(captainOf(seed,id,bandOf(offsetM))):captainOf(seed,id,bandOf(offsetM)),
        guarded,guardMode,guardRoll:unit('site-gn|'+seed+'|'+id),
        name:pick(siteRules.names,'site-name|'+seed+'|'+id)});
    }
  });
  if(!forcedKind || forcedKind==='explorer')tripSites(instance,sites);
  cache.set(instance,{key,legs:instance.legs,sites});
  return sites;
}

// What a longer trip always or sometimes holds: a capital wreck within reach, and a survey ship that has lost the beacon. Both replace an ordinary
// site of the leg (never its first, near one) or are added as one more.
function tripSites(instance,sites) {
  const legs=instance.legs.length,seed=instance.seed;
  const place=(name,rule,index,row)=>{
    const at=sites.findIndex(site=>site.leg===index && site.kind==='loot' && site.tier!=='capital' && !site.id.endsWith('.0')),leg=instance.legs[index];
    const offsetM=Math.round(between(rule.offsetM,name+'-off|'+seed)),angle=unit(name+'-ang|'+seed)*Math.PI*2,dx=Math.cos(angle),dy=Math.sin(angle)*.4,norm=Math.hypot(dx,dy);
    const id=at>=0?sites[at].id:'s'+index+'.'+sites.filter(site=>site.leg===index).length;
    const site={id,leg:index,x:Math.round(dx/norm*offsetM),y:Math.round(dy/norm*offsetM),z:Math.round((instance.nodes[index]+leg.lengthMilli*between(siteRules.alongFraction,name+'-at|'+seed))*metresPerMilli),
      offsetM,depth:Math.round(depthOf(offsetM)*1000)/1000,band:bandOf(offsetM),guardRoll:unit('site-gn|'+seed+'|'+id),name:pick(siteRules.names,'site-name|'+seed+'|'+id),...row(id,offsetM)};
    if(at>=0)sites[at]=site;else sites.splice(sites.findLastIndex(other=>other.leg===index)+1,0,site);
  };
  const capital=siteRules.capitalTrip,explorer=siteRules.explorer;
  if(legs>=capital.minLegs && !forcedKind && !sites.some(site=>site.tier==='capital'))place('trip-cap',capital,Math.floor(unit('trip-cap|'+seed)*legs),(id,offsetM)=>{
    const guarded=unit('site-guard|'+seed+'|'+id)<capital.guard;
    return {kind:'loot',tier:'capital',captain:capitalCaptain(captainOf(seed,id,bandOf(offsetM))),guarded,
      guardMode:guarded?(unit('site-gmode|'+seed+'|'+id)<siteRules.capitalAmbush?'ambush':'waiting'):'none'};
  });
  if(legs>=explorer.minLegs && (forcedKind==='explorer' || unit('trip-exp|'+seed)<explorer.chance))
    place('trip-exp',explorer,Math.floor(unit('trip-exp-leg|'+seed)*(legs-1)),()=>({kind:'explorer',tier:'none',captain:'standard',guarded:false,guardMode:'none'}));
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

// The signals a pilot's sensors hold, nearest first: every site that is not finished, inside the sensor reach of the pilot's zone (a large ship is
// heard from further off). The HUD marks one of them with the one green objective marker, and the pilot chooses which. Far out a signal is a rough
// area with the size of what sends it ("Large ship", the position moved by a seeded jitter); within distressM it is the exact ship. A Shadow or Psi
// site never becomes exact, and a trap sounds like any other call for help. Positions are lane metres.
const maxSignals=8;
const largeSite=site=>site.tier==='capital' || site.kind==='explorer';
const callSite=site=>['stranded','trap','explorer'].includes(site.kind);
const roughLabel=site=>site.kind==='explorer'?'Distress call · large ship':callSite(site)?'Distress call':site.kind==='loot'?(largeSite(site)?'Large ship':'Small ship'):'Unidentified transmission';
const exactLabel=(instance,site)=>callSite(site)?roughLabel(site):'Automated distress signal · '+(fleetFits[hullOfSite(instance,site)]?.name ?? 'ship');
// Where a site's ship is now: a survey ship on its way home has left its place.
const placeOf=(instance,site)=>instance.sitePlace?.[site.id] ?? site;
export function signalsOf(instance,member) {
  if(instance.siteYear===undefined)return [];
  const factor=content.zones.radarRange[member.zone ?? 'clear'] ?? 1,at={x:member.u,y:member.v,z:laneMetres(member)};
  const heard=[];
  for(const site of sitesOf(instance)) {
    if(siteStateOf(instance,site.id)==='done')continue;
    const place=placeOf(instance,site),distanceM=Math.hypot(place.x-at.x,place.y-at.y,place.z-at.z);
    if(distanceM<=(largeSite(site)?siteRules.sensorLargeM:siteRules.sensorM)*factor)heard.push({site,place,distanceM});
  }
  return heard.sort((a,b)=>a.distanceM-b.distanceM).slice(0,maxSignals).map(({site,place,distanceM:real})=>{
    const exact=(site.kind==='loot' || callSite(site)) && real<=siteRules.distressM && siteStateOf(instance,site.id)==='live';
    let point={x:Math.round(place.x),y:Math.round(place.y),z:Math.round(place.z)};
    if(!exact) {
      const angle=unit('site-ja|'+instance.seed+'|'+site.id)*Math.PI*2,reachM=siteRules.jitterM*(.4+.6*unit('site-jr|'+instance.seed+'|'+site.id));
      point={x:Math.round(place.x+Math.cos(angle)*reachM),y:Math.round(place.y+Math.sin(angle)*reachM*.4),z:Math.round(place.z+Math.sin(angle)*reachM)};
    }
    const distanceM=Math.round(Math.hypot(point.x-at.x,point.y-at.y,point.z-at.z)/100)*100;
    return {id:site.id,...point,stage:exact?'distress':'transmission',distanceM,label:exact?exactLabel(instance,site):roughLabel(site),...bearingOf(member.ship ?? {yaw:0,pitch:0},at,point)};
  });
}
/** The nearest signal: what the marker shows until the pilot chooses another one. */
export const transmissionOf=(instance,member)=>signalsOf(instance,member)[0] ?? null;
