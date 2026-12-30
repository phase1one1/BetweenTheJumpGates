// Light shape and cross-reference checks for runtime JSON content that no other validator covers (code review ENG-8).
// Content already validated elsewhere (consequences envelope, contacts and access, mission definitions, canon speakers,
// galaxy registry) is not repeated here; validateAllContent() calls the mission validator so one call covers the lot.
//
// validateAllContent() returns [{file, path, message, severity}]. 'error' = a broken reference or a missing or mistyped
// required key (the server refuses to start on these); 'warn' = a value outside its obvious range or a duplicate.
// Each check takes its data (and the reference sets it resolves against) as arguments so a test can seed a mistake.
import outfitCatalog from './outfit-catalog.json' with {type:'json'};
import npcCaptains from '../../content/systems/npc-captains.json' with {type:'json'};
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import npcTraffic from '../../content/systems/npc-traffic.json' with {type:'json'};
import npcLoadouts from '../../content/systems/npc-loadouts.json' with {type:'json'};
import npcHullPerformance from '../../content/systems/npc-hull-performance.json' with {type:'json'};
import psi from '../../content/consequences/psi.json' with {type:'json'};
import road from '../../content/consequences/road.json' with {type:'json'};
import patronCamps from '../../content/consequences/patron-camps.json' with {type:'json'};
import {outcomeTerminals} from './mission-art.mjs';
import missionArtManifest from '../../content/missions/mission-art.json' with {type:'json'};
import contactsRegistry from '../../content/consequences/contacts.json' with {type:'json'};
import belligerents from '../../content/systems/belligerents.json' with {type:'json'};
import lootSources from '../../content/systems/loot-sources.json' with {type:'json'};
import bondedStorage from '../../content/systems/bonded-storage.json' with {type:'json'};
import portBulletins from '../../content/systems/port-bulletins.json' with {type:'json'};
import epsilonPorts from '../../content/systems/epsilon-ports.json' with {type:'json'};
import regionalPorts from '../../content/systems/regional-ports.json' with {type:'json'};
import contractVariety from '../../content/missions/contract-variety.json' with {type:'json'};
import {checkContractVariety} from './contract-variety-check.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import lootAffixes from '../../content/loot/affixes.json' with {type:'json'};
import eliteUniques from '../../content/loot/elite-uniques.json' with {type:'json'};
import chapterUniques from '../../content/loot/chapter-uniques.json' with {type:'json'};
import {chapterUniqueProblems} from './chapter-uniques.mjs';
import {checkEliteUniques} from './elite-content-check.mjs';
import signatureFx from '../../content/loot/signature-fx.json' with {type:'json'};
import hyperspace from '../../content/systems/hyperspace.json' with {type:'json'};
import hyperspaceCompany from '../../content/systems/hyperspace-company.json' with {type:'json'};
import shadowPassers from '../../content/systems/shadow-passers.json' with {type:'json'};
import hyperspaceVoices from '../../content/systems/hyperspace-voices.json' with {type:'json'};
import {checkHyperspaceCompany,checkHyperspaceTrip,checkHyperspaceVoices,checkShadowPassers} from './hyperspace-content-check.mjs';
import launch40 from '../../content/systems/launch40.json' with {type:'json'};
import bodyStrikes from '../../content/systems/body-strikes.json' with {type:'json'};
import {groundLooks,GROUND_LOOKS} from './ground-look.mjs';
import {groundSites} from './ground-districts.mjs';
import stationLights from '../../content/systems/station-lights.json' with {type:'json'};
import {checkStationLights} from './station-lights.mjs';
import systemBodies from '../../content/systems/system-bodies.json' with {type:'json'};
import {LEGACY_PLANET} from './system-bodies.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

// Where bodies sit (owner 2026-12-05): a moon stays near the primary; any other planet lies far out toward the system edge.
// A gate sits on a radius from the system centre with its axis pointing outward along it (system-bodies.json `gate`). No body may sit in the way of a
// traveller leaving through it: the axis must clear its centre by gateAxisCentreDegrees and its near edge by gateAxisEdgeDegrees. A system with no gate
// entry has the legacy +z gate (gate.z 2.2 to 3.4 km, x and y within 150 m): the worst case over those positions is checked.
export const BODY_RULE=Object.freeze({moonMaxFromPrimary:12000,planetMinFromOrigin:21000,planetMinFromPrimary:22500,gateAxisCentreDegrees:45,gateAxisEdgeDegrees:30});
/** Angles in degrees from a gate's outward axis to a body's centre and near edge. `gate` is {x,y,z,yaw}; none means the legacy +z gate (worst case). */
export function gateAxisAngles(body,gate) {
  if(gate) {
    const yaw=gate.yaw??0,dx=body.x-gate.x,dy=body.y-gate.y,dz=body.z-gate.z,d=Math.hypot(dx,dy,dz);
    const c=Math.acos(Math.max(-1,Math.min(1,(dx*Math.sin(yaw)+dz*Math.cos(yaw))/d)))*180/Math.PI;
    return {centre:c,edge:c-Math.asin(Math.min(1,body.radius/d))*180/Math.PI};
  }
  let centre=180,edge=180;
  for(const z of [2200,3400])for(const x of [-150,150])for(const y of [-32,32]) {
    const dx=body.x-x,dy=body.y-y,dz=body.z-z,d=Math.hypot(dx,dy,dz),c=Math.acos(dz/d)*180/Math.PI;
    centre=Math.min(centre,c);edge=Math.min(edge,c-Math.asin(Math.min(1,body.radius/d))*180/Math.PI);
  }
  return {centre,edge};
}
import public2258 from '../../content/systems/public-2258.json' with {type:'json'};
import flightEquipment from './flight-equipment.json' with {type:'json'};
import {missionDefinitions,legacyMissionDefinitions} from '../../content/missions/index.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {weapons} from './flight-content.mjs';
import {galaxyPorts,systemNames} from './galaxy-sortie.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';
import {defaultWordCatalogue} from './venue-word-core.mjs';
import {venueRumours} from '../../content/systems/venue-rumours.mjs';

const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const isNumber=value=>typeof value==='number'&&Number.isFinite(value);
const isString=value=>typeof value==='string'&&value.length>0;

class Report{
  constructor(file){this.file=file;this.problems=[];}
  add(severity,path,message){this.problems.push({file:this.file,path,message,severity});}
  error(path,message){this.add('error',path,message);}
  warn(path,message){this.add('warn',path,message);}
  // value must be an object; returns it or an empty object so later checks keep going.
  object(value,path){if(isObject(value))return value;this.error(path,'must be an object');return {};}
  array(value,path,{min=0}={}){if(Array.isArray(value)&&value.length>=min)return value;this.error(path,min?`must be an array of at least ${min}`:'must be an array');return [];}
  string(value,path){if(!isString(value))this.error(path,'must be a non-empty string');return value;}
  // Finite number, non-negative unless `negative` is allowed; `max` is a warning-level range check.
  number(value,path,{negative=false,max=Infinity,positive=false}={}){
    if(!isNumber(value)){this.error(path,'must be a finite number');return;}
    if(!negative&&value<0)this.error(path,'must not be negative');
    else if(positive&&value<=0)this.error(path,'must be above zero');
    else if(value>max)this.warn(path,`is above ${max}`);
  }
  // Every number anywhere under value must be finite (and non-negative unless allowed): a cheap guard on tuning tables.
  numbers(value,path,{negative=false}={}){
    if(Array.isArray(value))value.forEach((item,index)=>this.numbers(item,`${path}[${index}]`,{negative}));
    else if(isObject(value))for(const [key,item] of Object.entries(value))this.numbers(item,`${path}.${key}`,{negative});
    else if(typeof value==='number')this.number(value,path,{negative});
  }
  // Percent weight tables: finite, non-negative, at least one above zero.
  // An entry is a number, or (gated tables, e.g. navy hulls) {weight, fromYear}: the entry joins the roll from that campaign year.
  weights(value,path,{gated=false}={}){
    const table=this.object(value,path);
    const plain={};
    for(const [key,entry] of Object.entries(table)){
      if(gated&&isObject(entry)){
        this.number(entry.weight,`${path}.${key}.weight`);
        if(!isNumber(entry.fromYear)||entry.fromYear<2000||entry.fromYear>3000)this.error(`${path}.${key}.fromYear`,'needs a campaign year');
        plain[key]=entry.weight;
      }else plain[key]=entry;
    }
    this.numbers(plain,path);
    if(Object.keys(plain).length&&!Object.values(plain).some(weight=>isNumber(weight)&&weight>0))this.error(path,'needs at least one weight above zero');
    if(gated&&isObject(Object.values(table)[0]))this.error(path,'the first hull is the fallback and cannot be year-gated');
  }
  ref(id,known,path,what){if(!known.has(id))this.error(path,`${what} '${id}' does not exist`);}
  unique(ids,path,what){const seen=new Set();for(const id of ids){if(seen.has(id))this.error(path,`duplicate ${what} '${id}'`);seen.add(id);}}
}

// ---------- reference sets (built once from the live registries; tests can pass their own) ----------
export function contentReferences(){
  return {
    weaponIds:new Set([...Object.keys(weapons),...Object.keys(fleetWeapons)]),
    hullIds:new Set(Object.keys(fleetFits)),
    systemIds:new Set(Object.keys(systemNames)),
    canonFlags:new Set(JSON.stringify(missionDefinitions).match(/canon\.[A-Za-z0-9]+/g)),
    portIds:new Set(galaxyPorts.map(port=>port.id)),
    outfitIds:new Set(Object.keys(outfitCatalog)),
    // Every id a loadout, affix or signature may name: the shop catalog plus the outfits defined in flight-equipment.json.
    gearIds:new Set([...Object.keys(outfitCatalog),...Object.keys(flightEquipment.outfits??{})]),
    signatureIds:new Set(Object.keys(lootAffixes.signatures??{})),
    launchSystemIds:new Set((launch40.systems??[]).map(system=>system.id)),
    missionIds:new Set([...missionDefinitions,...legacyMissionDefinitions].map(item=>item.id)),
    factionIds:new Set(['earth','narn','centauri','minbari','rangers','shadow','vorlon','civilian','independent','epsilon']),
  };
}

// ---------- checks ----------
export function checkOutfitCatalog(catalog,refs){
  const r=new Report('packages/sim/outfit-catalog.json');
  const items=r.object(catalog,'$');
  for(const [id,item] of Object.entries(items)){
    const path=id;
    if(!isObject(item)){r.error(path,'must be an object');continue;}
    r.string(item.name,path+'.name');r.string(item.category,path+'.category');r.string(item.description,path+'.description');
    for(const key of ['price','massKg','volumeM3','size','shield','recharge','magazine','holdUnits'])
      if(item[key]!==undefined)r.number(item[key],`${path}.${key}`);
    if(item.weapon!==undefined){
      r.ref(item.weapon,refs.weaponIds,path+'.weapon','weapon');
      if(!isObject(item.weaponProfile))r.error(path+'.weaponProfile','a weapon outfit needs a weaponProfile');
    }
    if(isObject(item.weaponProfile)){
      for(const key of ['damage','cooldown','range'])r.number(item.weaponProfile[key],`${path}.weaponProfile.${key}`);
      if(item.weaponProfile.energyCost!==undefined)r.number(item.weaponProfile.energyCost,path+'.weaponProfile.energyCost');
    }
    if(item.quality!==undefined&&!isObject(item.quality))r.error(path+'.quality','must be an object');
  }
  return r.problems;
}

export function checkNpcCaptains(data,refs){
  const r=new Report('content/systems/npc-captains.json');
  const tierOrder=r.array(data.tierOrder,'tierOrder',{min:1}),tiers=r.object(data.tiers,'tiers');
  r.unique(tierOrder,'tierOrder','tier');
  for(const id of tierOrder)r.ref(id,new Set(Object.keys(tiers)),'tierOrder','tier');
  for(const [id,tier] of Object.entries(tiers)){
    r.string(tier?.label,`tiers.${id}.label`);
    for(const key of ['throttle','turn','cooldown','structure','shield','weaponDamage'])r.number(tier?.[key],`tiers.${id}.${key}`,{positive:true});
    if(tier?.weave!==undefined){r.number(tier.weave,`tiers.${id}.weave`,{positive:true});if(!(tier.weave<=1))r.error(`tiers.${id}.weave`,'must be at most 1 (1 = the full sideways weave of the hull profile)');}
    for(const key of ['creditBonus','rarePercent'])r.number(tier?.[key],`tiers.${id}.${key}`,{max:100});
    if(tier?.uniquePercent!==undefined)r.number(tier.uniquePercent,`tiers.${id}.uniquePercent`,{max:100});
  }
  for(const [role,row] of Object.entries(r.object(data.weights,'weights'))){
    r.weights(row,`weights.${role}`);
    for(const tier of Object.keys(row))r.ref(tier,new Set(Object.keys(tiers)),`weights.${role}`,'tier');
  }
  r.numbers(data.trafficChampionMultiplier,'trafficChampionMultiplier');
  return r.problems;
}

// Flight styles (npc-maneuver.mjs): every number the mover divides by or waits on, and every style a faction names.
function checkFlightStyles(r,data){
  const fraction=(value,path)=>{r.number(value,path);if(isNumber(value)&&value>1)r.error(path,'must be at most 1');};
  const evasion=r.object(data.evasion,'evasion');
  for(const key of ['slipSeconds','aimSeconds','aimRange'])r.number(evasion[key],'evasion.'+key,{positive:true});
  fraction(evasion.aimCosine,'evasion.aimCosine');
  const tiers=r.object(evasion.tiers,'evasion.tiers');
  for(const tier of npcCaptains.tierOrder){
    const row=r.object(tiers[tier],'evasion.tiers.'+tier);
    fraction(row.chance,`evasion.tiers.${tier}.chance`);
    for(const key of ['reaction','rest'])r.number(row[key],`evasion.tiers.${tier}.${key}`,{positive:true});
  }
  if(evasion.missile!==undefined){
    const missile=r.object(evasion.missile,'evasion.missile');
    for(const key of ['breakSeconds','best','watch'])r.number(missile[key],'evasion.missile.'+key,{positive:true});
    const rows=r.object(missile.tiers,'evasion.missile.tiers');
    for(const tier of npcCaptains.tierOrder){
      const row=r.object(rows[tier],'evasion.missile.tiers.'+tier);
      fraction(row.chance,`evasion.missile.tiers.${tier}.chance`);r.number(row.spread,`evasion.missile.tiers.${tier}.spread`);
    }
  }
  if(data.pairs!==undefined){
    const pairs=r.object(data.pairs,'pairs');
    for(const key of ['range','chaseRange','astern','extend'])r.number(pairs[key],'pairs.'+key,{positive:true});
    fraction(pairs.chaseCosine,'pairs.chaseCosine');
    const rows=r.object(pairs.tiers,'pairs.tiers');
    for(const tier of npcCaptains.tierOrder){
      const row=r.object(rows[tier],'pairs.tiers.'+tier);
      fraction(row.chance,`pairs.tiers.${tier}.chance`);r.number(row.notice,`pairs.tiers.${tier}.notice`);
    }
  }
  const HABIT_NUMBERS={fallBack:['shield','quiet','limit','restart','restore'],dash:['inside','seconds','rest'],feint:['every','short']};
  for(const [id,row] of Object.entries(data.habits===undefined?{}:r.object(data.habits,'habits'))){
    const path='habits.'+id;
    if(!Object.hasOwn(HABIT_NUMBERS,row.kind)){r.error(path+'.kind',`'${row.kind}' is not a habit the mover knows`);continue;}
    for(const key of HABIT_NUMBERS[row.kind])r.number(row[key],`${path}.${key}`,{positive:true});
    if(!Array.isArray(row.tiers)||!row.tiers.length)r.error(path+'.tiers','needs at least one crew tier');
    else for(const tier of row.tiers)r.ref(tier,new Set(npcCaptains.tierOrder),path+'.tiers','tier');
    for(const hull of row.hulls??[])if(!Object.hasOwn(data.hulls??{},hull))r.error(path+'.hulls',`hull '${hull}' has no tactical profile`);
  }
  const styles=r.object(data.styles,'styles');
  if(!('steady' in styles))r.error('styles','needs the default style steady');
  for(const [id,style] of Object.entries(styles)){
    const path='styles.'+id;
    r.numbers(style,path);
    for(const key of ['breakRange','spread','throttle'])r.number(style[key],`${path}.${key}`,{positive:true});
    r.number(style.evade,path+'.evade');
    if(style.flee!==undefined){fraction(style.flee,path+'.flee');}
    if(style.headOn){r.number(style.headOn.breakRange,path+'.headOn.breakRange',{positive:true});fraction(style.headOn.cosine,path+'.headOn.cosine');}
    if(style.drag){fraction(style.drag.chance,path+'.drag.chance');for(const key of ['minimum','maximum','past'])r.number(style.drag[key],`${path}.drag.${key}`,{positive:true});}
    if(style.pack)for(const key of ['range','together','alone'])r.number(style.pack[key],`${path}.pack.${key}`,{positive:true});
  }
  const factions=r.object(data.factionStyles,'factionStyles');
  if(!('outlaw' in factions))r.error('factionStyles','needs outlaw, the style of an unmarked pirate');
  for(const [faction,style] of Object.entries(factions))if(!Object.hasOwn(styles,style))r.error('factionStyles.'+faction,`style '${style}' does not exist`);
}

export function checkNpcTactics(data,refs){
  const r=new Report('content/systems/npc-tactics.json');
  r.number(data.disengageSeconds,'disengageSeconds');r.number(data.defendingWingPursuitRange,'defendingWingPursuitRange');
  r.numbers(data.throttle,'throttle');
  checkFlightStyles(r,data);
  const profiles=r.object(data.profiles,'profiles');
  for(const [id,profile] of Object.entries(profiles)){
    r.numbers(Object.fromEntries(Object.entries(profile).filter(([,value])=>typeof value!=='boolean')),'profiles.'+id);
    if(isNumber(profile.minimum)&&isNumber(profile.maximum)&&profile.minimum>profile.maximum)r.error(`profiles.${id}`,'minimum is above maximum');
  }
  for(const [hull,profile] of Object.entries(r.object(data.hulls,'hulls'))){
    r.ref(hull,refs.hullIds,'hulls','hull');
    if(!(profile in profiles))r.error('hulls.'+hull,`profile '${profile}' does not exist`);
  }
  for(const hull of r.array(data.strafingHulls,'strafingHulls'))r.ref(hull,refs.hullIds,'strafingHulls','hull');
  return r.problems;
}

const rollTable=(r,table,path,known,what,gated=false)=>{
  r.weights(table,path,{gated});
  if(known)for(const key of Object.keys(isObject(table)?table:{}))r.ref(key,known,path,what);
};

export function checkNpcTraffic(data,refs){
  const r=new Report('content/systems/npc-traffic.json');
  r.string(data.seed,'seed');r.number(data.visitSeconds,'visitSeconds',{positive:true});r.number(data.refreshAfterLegs,'refreshAfterLegs');
  r.numbers(data.warBudget,'warBudget');
  // Chance that a ship brought down by NPC fire alone is disabled (a wreck to loot) instead of destroyed.
  if(data.npcDisableChance!==undefined){r.number(data.npcDisableChance,'npcDisableChance');if(!(data.npcDisableChance>=0&&data.npcDisableChance<=1))r.error('npcDisableChance','must be between 0 and 1');}
  // Each wave stays a seeded random time between lo and hi times visitSeconds (optional; absent means no extra stay).
  if(data.stayFactor!==undefined){
    r.numbers(data.stayFactor,'stayFactor');
    const [lo,hi]=Array.isArray(data.stayFactor)?data.stayFactor:[];
    if(!(Array.isArray(data.stayFactor)&&data.stayFactor.length===2&&lo>=1&&hi>=lo&&hi<=6))r.add('error','stayFactor','must be [lo,hi] with 1 <= lo <= hi <= 6');
  }
  const roles=new Set(['fighter','frigate','cruiser','capital','freighter','corsair']);
  const profiles=r.object(data.profiles,'profiles');
  for(const [id,profile] of Object.entries(profiles)){
    const path='profiles.'+id;
    r.string(profile.label,path+'.label');
    for(const key of ['lanes','shipBudget','services'])r.number(profile[key],`${path}.${key}`);
    for(const key of ['bulkChance','reinforce'])r.number(profile[key],`${path}.${key}`,{max:1});
    r.number(profile.patrol?.waves,path+'.patrol.waves');r.numbers(profile.patrol?.escorts,path+'.patrol.escorts');
    r.weights(profile.contracts,path+'.contracts');
  }
  const contractKinds=new Set(Object.keys(r.object(data.contracts,'contracts')));
  for(const [id,profile] of Object.entries(profiles))for(const kind of Object.keys(profile.contracts??{}))r.ref(kind,contractKinds,`profiles.${id}.contracts`,'contract kind');
  for(const [kind,row] of Object.entries(data.contracts??{})){
    const path='contracts.'+kind;
    r.string(row.motivation,path+'.motivation');
    for(const key of ['leaders','guards','warLeaders'])if(row[key]!==undefined)rollTable(r,row[key],`${path}.${key}`,roles,'ship role');
    for(const key of ['escorts','warEscorts'])if(row[key]!==undefined)r.numbers(row[key],`${path}.${key}`);
  }
  const security=r.object(data.patrols?.security,'patrols.security'),navies=r.object(data.navies,'navies');
  for(const [portId,row] of Object.entries(security)){
    r.ref(portId,refs.systemIds,'patrols.security','system');
    r.ref(row.navy,new Set(Object.keys(navies)),`patrols.security.${portId}.navy`,'navy');
    if(row.visitor)r.ref(row.visitor.hullId,refs.hullIds,`patrols.security.${portId}.visitor.hullId`,'hull');
  }
  for(const culture of r.array(data.patrols?.factionCultures,'patrols.factionCultures'))r.ref(culture,new Set(Object.keys(navies)),'patrols.factionCultures','navy');
  for(const [navy,row] of Object.entries(navies))for(const [role,entry] of Object.entries(row)){
    const path=`navies.${navy}.${role}`;
    if(typeof entry==='string')r.ref(entry,refs.hullIds,path,'hull');else rollTable(r,entry,path,refs.hullIds,'hull',true);
  }
  const clashes=r.object(data.clashes,'clashes');
  r.numbers(clashes.intervalSeconds,'clashes.intervalSeconds');r.numbers(clashes.durationSeconds,'clashes.durationSeconds');
  for(const key of ['leaders'])for(const [level,table] of Object.entries(r.object(clashes[key],'clashes.'+key)))rollTable(r,table,`clashes.${key}.${level}`,roles,'ship role');
  for(const [level,row] of Object.entries(r.object(clashes.guards,'clashes.guards'))){r.numbers(row.count,`clashes.guards.${level}.count`);rollTable(r,row.roles,`clashes.guards.${level}.roles`,roles,'ship role');}
  return r.problems;
}

export function checkNpcLoadouts(data,refs){
  const r=new Report('content/systems/npc-loadouts.json');
  for(const [hull,groups] of Object.entries(r.object(data,'$'))){
    if(hull==='_about')continue;
    r.ref(hull,refs.hullIds,'$','hull');
    const ids=[];
    r.array(groups,hull,{min:1}).forEach((group,index)=>{
      const path=`${hull}[${index}]`;
      r.string(group.id,path+'.id');ids.push(group.id);
      r.ref(group.weapon,refs.weaponIds,path+'.weapon','weapon');
      if(!['forward','turret','pd'].includes(group.arc))r.error(path+'.arc',`unknown arc '${group.arc}'`);
      r.number(group.range,path+'.range',{positive:true});r.number(group.cooldown,path+'.cooldown',{positive:true});
      if(group.damage!==undefined)r.number(group.damage,path+'.damage',{positive:true}); // overrides the weapon's own damage
      if(group.ammo!==undefined)r.number(group.ammo,path+'.ammo',{positive:true});
      const mounts=r.array(group.mounts,path+'.mounts',{min:1});
      mounts.forEach((mount,at)=>{if(!Array.isArray(mount)||mount.length!==3||!mount.every(isNumber))r.error(`${path}.mounts[${at}]`,'must be [x, y, z] of finite numbers');});
    });
    r.unique(ids,hull,'weapon group');
  }
  return r.problems;
}

export function checkNpcHullPerformance(data,refs){
  const r=new Report('content/systems/npc-hull-performance.json');
  for(const [hull,row] of Object.entries(r.object(data.hulls,'hulls'))){
    r.ref(hull,refs.hullIds,'hulls','hull');
    r.string(row.class,`hulls.${hull}.class`);
    for(const key of ['driveSupportedSpeedMps','driveRatedThrustN','loadedMassKg','turnScale','rollScale'])r.number(row[key],`hulls.${hull}.${key}`,{positive:true});
  }
  for(const [alias,target] of Object.entries(r.object(data.like,'like'))){r.ref(alias,refs.hullIds,'like','hull');r.string(target,'like.'+alias);}
  return r.problems;
}

export function checkPsi(data,refs){
  const r=new Report('content/consequences/psi.json');
  for(const id of r.array(data.flaggedMissionIds,'flaggedMissionIds'))r.ref(id,refs.missionIds,'flaggedMissionIds','mission');
  return r.problems;
}

export function checkRoad(data,refs){
  const r=new Report('content/consequences/road.json');
  for(const [mission,choices] of Object.entries(r.object(data.choices,'choices'))){
    r.ref(mission,refs.missionIds,'choices','mission');
    for(const [choice,side] of Object.entries(r.object(choices,'choices.'+mission)))if(side!==1&&side!==-1)r.error('choices.'+mission+'.'+choice,'must be 1 or -1');
  }
  const people=r.array(data.people,'people',{min:1});
  r.unique(people.map(row=>row.name),'people','person');
  for(const [index,row] of people.entries()){r.string(row.name,'people['+index+'].name');r.string(row.closed,'people['+index+'].closed');}
  return r.problems;
}

export function checkBelligerents(data,refs){
  const r=new Report('content/systems/belligerents.json');
  for(const id of r.array(data.neutral,'neutral'))r.ref(id,refs.systemIds,'neutral','system');
  for(const id of r.array(data.capitals,'capitals'))if(!refs.factionIds.has(id)&&!refs.systemIds.has(id))r.error('capitals',`'${id}' is neither a faction nor a system`);
  r.numbers(data.border?.factors,'border.factors');
  const rows=r.array(data.rows,'rows',{min:1});
  r.unique(rows.map(row=>row.id),'rows','row');
  rows.forEach((row,index)=>{
    const path=`rows[${index}]`;
    r.string(row.id,path+'.id');r.ref(row.a,refs.factionIds,path+'.a','faction');
    for(const side of [].concat(row.b))r.ref(side,refs.factionIds,path+'.b','faction'); // b is one faction or a list
    r.string(row.kind,path+'.kind');if(row.intervalScale!==undefined)r.number(row.intervalScale,path+'.intervalScale',{positive:true});
    for(const system of row.theaters===undefined?[]:r.array(row.theaters,path+'.theaters'))r.ref(system,refs.systemIds,path+'.theaters','system');
    for(const [at,window] of r.array(row.windows,path+'.windows').entries()){
      if(!isNumber(window.from)||!isNumber(window.to))r.error(`${path}.windows[${at}]`,'needs numeric from and to');
      else if(window.from>window.to)r.error(`${path}.windows[${at}]`,'from is after to');
    }
  });
  return r.problems;
}

export function checkLootSources(data,refs){
  const r=new Report('content/systems/loot-sources.json');
  const total=(table,path)=>{r.weights(table,path);const sum=Object.values(table??{}).reduce((a,b)=>a+(isNumber(b)?b:0),0);if(Math.abs(sum-100)>1e-6)r.error(path,`odds add to ${sum}, not 100`);};
  total(data.mission,'mission');total(data.namedChampion,'namedChampion');
  for(const [role,ids] of Object.entries(r.object(data.boardingPools,'boardingPools')))for(const id of r.array(ids,'boardingPools.'+role,{min:1}))r.ref(id,refs.outfitIds,'boardingPools.'+role,'outfit');
  const containers=r.array(data.containers,'containers',{min:1});
  r.unique(containers.map(row=>row.id),'containers','container');
  containers.forEach((row,index)=>{r.string(row.id,`containers[${index}].id`);r.number(row.price,`containers[${index}].price`);total(row.odds,`containers[${index}].odds`);});
  return r.problems;
}

// The planets a `bodyStrike` shatter leaves as a debris field: one row per system, the campaign flag that shows it (see body-strike.mjs).
export function checkBodyStrikes(data,refs){
  const r=new Report('content/systems/body-strikes.json');
  const rows=r.array(data,'$');
  r.unique(rows.map(row=>row.systemId),'$','system');
  rows.forEach((row,index)=>{r.ref(row.systemId,refs.systemIds,`[${index}].systemId`,'system');r.string(row.flag,`[${index}].flag`);if(row.name!==undefined)r.string(row.name,`[${index}].name`);
    if(row.wound!==undefined&&!(Array.isArray(row.wound)&&row.wound.length===3&&row.wound.every(Number.isFinite)&&Math.abs(Math.hypot(...row.wound)-1)<.01))r.error(`[${index}].wound`,'must be a unit direction');});
  return r.problems;
}

// How a planet landing site looks once a campaign flag holds (see ground-look.mjs).
export function checkGroundLooks(data,refs){
  const r=new Report('content/systems/ground-looks.json');
  r.array(data,'$').forEach((row,index)=>{
    r.ref(row.systemId,refs.systemIds,`[${index}].systemId`,'system');
    if(row.flag===undefined&&row.minYear===undefined)r.error(`[${index}]`,'needs a flag, a minYear or both');
    if(row.flag!==undefined){r.string(row.flag,`[${index}].flag`);if(typeof row.equals!=='string'&&typeof row.equals!=='boolean')r.error(`[${index}].equals`,'must be a string or a boolean');}
    if(row.minYear!==undefined)r.number(row.minYear,`[${index}].minYear`,{positive:true});
    if(!regionalPorts.ports.some(port=>port.id===row.portId&&port.systemId===row.systemId&&port.kind==='planet'))r.error(`[${index}].portId`,`'${row.portId}' is not a landing site of ${row.systemId}`);
    if(!GROUND_LOOKS.includes(row.look))r.error(`[${index}].look`,`unknown look '${row.look}'`);
    if(row.arrivalReport!==undefined)r.string(row.arrivalReport,`[${index}].arrivalReport`);
  });
  return r.problems;
}

// The districts of a landing site and what each needs to be rebuilt (see ground-districts.mjs).
export function checkGroundDistricts(data,refs){
  const r=new Report('content/systems/ground-districts.json');
  for(const [portId,site] of Object.entries(r.object(data,'$'))){
    r.ref(site.systemId,refs.systemIds,portId+'.systemId','system');
    if(!regionalPorts.ports.some(port=>port.id===portId&&port.systemId===site.systemId&&port.kind==='planet'))r.error(portId,'is not a landing site of '+site.systemId);
    for(const key of ['title','intro','faction','standingName'])r.string(site[key],portId+'.'+key);
    r.number(site.standing,portId+'.standing');r.numbers(r.object(site.pay,portId+'.pay'),portId+'.pay');
    const ids=new Set(),rows=r.array(site.districts,portId+'.districts');
    if(site.arrivals!==undefined&&site.arrivals.length!==rows.length+1)r.error(portId+'.arrivals','needs one line for each number of mended districts');
    rows.forEach((row,index)=>{
      const at=`${portId}.districts[${index}]`;
      if(ids.has(row.id))r.error(at+'.id','is used twice');ids.add(row.id);
      for(const key of ['id','name','opens','done'])r.string(row[key],at+'.'+key);
      for(const key of ['x','z'])r.number(row[key],at+'.'+key,{negative:true});r.number(row.radius,at+'.radius',{positive:true});
      if(row.service!==undefined&&!['market','bar','missions'].includes(row.service))r.error(at+'.service',`unknown service '${row.service}'`);
      const goods=Object.entries(r.object(row.goods,at+'.goods'));if(!goods.length)r.error(at+'.goods','needs at least one good');
      for(const [id,count] of goods){
        if(!Object.hasOwn(commodities.goods,id))r.error(at+'.goods',`unknown good '${id}'`);
        if(!Number.isSafeInteger(count)||count<1)r.error(at+'.goods.'+id,'must be a whole number above 0');
        if(!(site.pay?.[id]>0))r.error(portId+'.pay',`has no price for '${id}'`);
      }
    });
  }
  return r.problems;
}

export function checkBondedStorage(data,refs){
  const r=new Report('content/systems/bonded-storage.json');
  r.number(data.custodyFeeCr,'custodyFeeCr');r.number(data.maxItems,'maxItems',{positive:true});r.number(data.resaleFraction,'resaleFraction',{max:1});
  r.numbers(data.classCapacityKg,'classCapacityKg');r.numbers(data.hullCapacityKg,'hullCapacityKg');
  return r.problems;
}

export function checkPortBulletins(data,refs){
  const r=new Report('content/systems/port-bulletins.json');
  for(const [id,row] of Object.entries(r.object(data.wire,'wire'))){r.string(row.headline,`wire.${id}.headline`);r.string(row.body,`wire.${id}.body`);}
  for(const [id,row] of Object.entries(r.object(data.local,'local'))){
    if(!refs.portIds.has(id)&&!refs.systemIds.has(id))r.error('local',`'${id}' is neither a port nor a system`);
    for(const key of ['source','headline','body'])r.string(row[key],`local.${id}.${key}`);
  }
  return r.problems;
}

// Optional armed-station batteries (station-combat.mjs): weapon is a fleet weapon id, offset is metres from the berth site.
export function checkBatteries(r,batteries,at){
  if(batteries===undefined)return;
  const rows=r.array(batteries,at,{min:1});
  if(rows.length>16)r.error(at,'at most 16 batteries');
  r.unique(rows.map(row=>row.id),at,'battery');
  rows.forEach((row,i)=>{
    r.string(row.id,`${at}[${i}].id`);
    if(!Object.hasOwn(fleetWeapons,row.weapon))r.error(`${at}[${i}].weapon`,`unknown fleet weapon ${row.weapon}`);
    if(!Array.isArray(row.offset)||row.offset.length!==3||row.offset.some(v=>!Number.isFinite(v)))r.error(`${at}[${i}].offset`,'expected three finite numbers');
    for(const key of ['range','fullRange','damageScale','cooldown'])if(row[key]!==undefined&&!(Number.isFinite(row[key])&&row[key]>0))r.error(`${at}[${i}].${key}`,'expected a positive number');
  });
}

export function checkEpsilonPorts(data,refs){
  const r=new Report('content/systems/epsilon-ports.json');
  r.ref(data.systemId,refs.systemIds,'systemId','system');
  const ports=r.array(data.ports,'ports',{min:1});
  r.unique(ports.map(port=>port.id),'ports','port');
  ports.forEach((port,index)=>{for(const key of ['id','name','kind','berth'])r.string(port[key],`ports[${index}].${key}`);r.object(port.services,`ports[${index}].services`);checkBatteries(r,port.batteries,`ports[${index}].batteries`);});
  return r.problems;
}

export function checkRegionalPorts(data,refs){
  const r=new Report('content/systems/regional-ports.json');
  const ports=r.array(data.ports,'ports',{min:1});
  r.unique(ports.map(port=>port.id),'ports','port');
  ports.forEach((port,index)=>{
    r.ref(port.systemId,refs.systemIds,`ports[${index}].systemId`,'system');
    for(const key of ['id','name','kind','berth'])r.string(port[key],`ports[${index}].${key}`);r.object(port.services,`ports[${index}].services`);
  });
  return r.problems;
}

export function checkCommodities(data,refs){
  const r=new Report('content/systems/commodities.json');
  const goods=r.object(data.goods,'goods');
  for(const [id,good] of Object.entries(goods)){
    r.string(good.name,`goods.${id}.name`);
    if(good.properName!==undefined&&good.properName!==true)r.error(`goods.${id}.properName`,'must be true or left out');
    for(const key of ['massKg','volumeM3'])r.number(good[key],`goods.${id}.${key}`,{positive:true});
    r.number(good.warSensitivity,`goods.${id}.warSensitivity`,{negative:true});
  }
  const known=new Set(Object.keys(goods));
  for(const [profile,row] of Object.entries(r.object(data.profiles,'profiles')))for(const id of Object.keys(row))r.ref(id,known,'profiles.'+profile,'commodity');
  for(const [port,row] of Object.entries(r.object(data.localQuotes,'localQuotes')))for(const id of Object.keys(row))r.ref(id,known,'localQuotes.'+port,'commodity');
  return r.problems;
}

// ---------- loot, hyperspace, system graphs and flight equipment (ENG-8 follow-up) ----------
const isRange=value=>Array.isArray(value)&&value.length===2&&value.every(isNumber)&&value[0]<=value[1];
const colour=value=>typeof value==='string'&&/^#[0-9a-f]{3,8}$/i.test(value);

export function checkLootAffixes(data,refs){
  const r=new Report('content/loot/affixes.json');
  r.number(data.rareExtraChancePercent,'rareExtraChancePercent',{max:100});r.number(data.maxRareBoosts,'maxRareBoosts',{positive:true});
  r.number(data.valueStep,'valueStep',{positive:true});r.number(data.uniqueMainBandPercent,'uniqueMainBandPercent',{max:100});
  r.number(data.marginMaxRareOverMinUnique,'marginMaxRareOverMinUnique',{positive:true});
  const budget=r.object(data.budgetPoints,'budgetPoints');
  for(const key of ['rare','unique'])if(!isRange(budget[key]))r.error('budgetPoints.'+key,'must be [low, high] with low not above high');
  r.number(budget.uniqueSecondaryTotalCap,'budgetPoints.uniqueSecondaryTotalCap');
  r.numbers(r.object(data.price,'price').rareMultiplierByBoosts,'price.rareMultiplierByBoosts');
  r.number(data.price?.buybackPerExtraBoost,'price.buybackPerExtraBoost',{max:1});
  const attributes=r.object(data.attributes,'attributes'),codes=[];
  for(const [id,row] of Object.entries(attributes)){
    const path='attributes.'+id;
    r.string(row.code,path+'.code');codes.push(row.code);r.string(row.label,path+'.label');r.string(row.prefix,path+'.prefix');r.string(row.suffix,path+'.suffix');
    if(typeof row.unit!=='string')r.error(path+'.unit','must be a string');
    if(!['+','-'].includes(row.sign))r.error(path+'.sign',`must be '+' or '-', not '${row.sign}'`);
  }
  r.unique(codes,'attributes','attribute code');
  const known=new Set(Object.keys(attributes)),pools=r.object(data.pools,'pools');
  for(const [pool,rows] of Object.entries(pools)){
    const keys=[];
    r.array(rows,'pools.'+pool).forEach((row,index)=>{
      const path=`pools.${pool}[${index}]`;
      r.ref(row.key,known,path+'.key','attribute');keys.push(row.key);
      r.number(row.weight,path+'.weight',{positive:true});
      for(const band of ['rare','unique'])if(!isRange(row[band]))r.error(`${path}.${band}`,'must be [low, high] with low not above high');
    });
    r.unique(keys,'pools.'+pool,'attribute');
  }
  const poolIds=new Set(Object.keys(pools));
  for(const [item,pool] of Object.entries(r.object(data.items,'items'))){
    r.ref(item,refs.gearIds,'items','outfit');r.ref(pool,poolIds,'items.'+item,'pool');
  }
  for(const [id,row] of Object.entries(r.object(data.signatures,'signatures'))){r.string(row.name,`signatures.${id}.name`);r.string(row.text,`signatures.${id}.text`);}
  return r.problems;
}

export function checkSignatureFx(data,refs){
  const r=new Report('content/loot/signature-fx.json');
  r.number(data.version,'version');
  for(const [id,row] of Object.entries(data)){
    if(id==='version'||id==='note')continue;
    r.ref(id,refs.gearIds,'$','outfit');
    if(refs.signatureIds)r.ref(id,refs.signatureIds,'$','signature in affixes.json');
    if(!isObject(row)){r.error(id,'must be an object');continue;}
    r.string(row.trait,id+'.trait');
    const fx=r.object(row.fx,id+'.fx');
    if(!colour(fx.color))r.error(id+'.fx.color','must be a #hex colour');
    if(fx.coreColor!==undefined&&!colour(fx.coreColor))r.error(id+'.fx.coreColor','must be a #hex colour');
    if(fx.sound!==undefined&&!isNumber(fx.sound?.pitch))r.error(id+'.fx.sound.pitch','must be a finite number');
    if(fx.impact!==undefined){r.object(fx.impact,id+'.fx.impact');if(!colour(fx.impact.color))r.error(id+'.fx.impact.color','must be a #hex colour');}
    if(fx.trail!==undefined)for(const key of ['life','width0','width1','alpha','spacing'])if(fx.trail[key]!==undefined)r.number(fx.trail[key],`${id}.fx.trail.${key}`);
  }
  return r.problems;
}

export function checkHyperspace(data,refs){
  const r=new Report('content/systems/hyperspace.json');
  r.string(data.id,'id');
  for(const key of ['secondsPerLane','floorSeconds','exitLeadSeconds','holdSeconds','windowLu','noDriveRating'])r.number(data[key],key,{positive:true});
  const limits=r.object(data.limits,'limits');
  for(const key of ['minLu','maxLu','coreMaxLu','frontierMinLu'])r.number(limits[key],'limits.'+key,{positive:true});
  if(isNumber(limits.minLu)&&isNumber(limits.maxLu)&&limits.minLu>limits.maxLu)r.error('limits','minLu is above maxLu');
  r.number(r.object(data.defaults,'defaults').lengthLu,'defaults.lengthLu',{positive:true});r.string(data.defaults?.hazard,'defaults.hazard');
  for(const id of r.array(data.frontierSystems,'frontierSystems',{min:1}))r.ref(id,refs.launchSystemIds,'frontierSystems','launch40 system');
  for(const [edge,row] of Object.entries(r.object(data.edges,'edges'))){
    const ends=edge.split(':');
    if(ends.length!==2||ends[0]===ends[1])r.error('edges',`'${edge}' must be 'systemA:systemB'`);
    else for(const id of ends)r.ref(id,refs.launchSystemIds,'edges.'+edge,'launch40 system');
    r.number(row?.lengthLu,`edges.${edge}.lengthLu`,{positive:true});
    if(isNumber(row?.lengthLu)&&isNumber(limits.minLu)&&isNumber(limits.maxLu)&&(row.lengthLu<limits.minLu||row.lengthLu>limits.maxLu))r.warn(`edges.${edge}.lengthLu`,`${row.lengthLu} is outside ${limits.minLu}-${limits.maxLu}`);
  }
  const lane=r.object(data.lane,'lane');
  r.number(lane.metresPerLu,'lane.metresPerLu',{positive:true});r.number(lane.joinWindowSeconds,'lane.joinWindowSeconds',{max:300});r.numbers(lane.helm,'lane.helm',{negative:true});
  r.numbers(r.object(lane.lock,'lane.lock').ranges,'lane.lock.ranges');r.number(lane.storms?.chance,'lane.storms.chance',{max:1});
  r.numbers(r.object(lane.pull,'lane.pull'),'lane.pull');
  // Zones (owner 2026-12-04): distance bands from the beam, rising, with a radar and haze factor per band.
  const zones=r.object(data.zones,'zones');
  const bounds=['clearM','fadingM','lostM','edgeM'];
  for(const key of bounds)r.number(zones[key],'zones.'+key,{positive:true});
  bounds.forEach((key,index)=>{if(index>0&&isNumber(zones[key])&&isNumber(zones[bounds[index-1]])&&zones[key]<=zones[bounds[index-1]])r.error('zones.'+key,'must be larger than zones.'+bounds[index-1]);});
  r.number(zones.staleSeconds,'zones.staleSeconds',{positive:true});
  for(const id of ['clear','fading','lost','edge']){r.number(zones.radarRange?.[id],'zones.radarRange.'+id,{positive:true,max:1});r.number(zones.haze?.[id],'zones.haze.'+id,{positive:true});}
  const ambush=r.object(data.ambush,'ambush');
  r.number(ambush.cap,'ambush.cap',{max:1});r.number(ambush.cargoMin,'ambush.cargoMin');r.number(ambush.cargoMax,'ambush.cargoMax');
  if(!isRange(ambush.atFraction)||ambush.atFraction[0]<0||ambush.atFraction[1]>1)r.error('ambush.atFraction','must be [low, high] within 0 and 1');
  r.ref(ambush.heavyCentauriHull,refs.hullIds,'ambush.heavyCentauriHull','hull');
  for(const key of ['centauriYears','shadowYears','earthYears','unmarkedYears'])r.numbers(r.array(ambush[key],'ambush.'+key),'ambush.'+key);
  checkHyperspaceTrip(r,data.sites ?? {},refs);
  // Loot sites (owner 2026-12-04): where they sit, how deep they pay, who guards them; and the nav beacon rules.
  const sites=r.object(data.sites,'sites');
  for(const key of ['perLeg','offsetM','nearOffsetM','alongFraction'])if(!isRange(sites[key]))r.error('sites.'+key,'must be [low, high]');
  for(const key of ['wakeM','distressM','psiWing','disabledHullFraction','maxSites','maxShips','guardsMax','guardsPerExtraMember'])r.number(sites[key],'sites.'+key,{positive:true});
  // Guarded capitals: the share whose guards jump in once the boarding starts (the rest wait at the wreck), and how far out they arrive.
  r.number(sites.capitalAmbush,'sites.capitalAmbush',{max:1});
  if(!isNumber(sites.capitalAmbush)||sites.capitalAmbush<0)r.error('sites.capitalAmbush','must be 0 to 1');
  if(!isRange(sites.ambushArrivalM)||sites.ambushArrivalM[0]<=0)r.error('sites.ambushArrivalM','must be [low, high] metres, above 0');
  r.number(zones.lockM,'zones.lockM',{positive:true});
  // Three tiers by distance from the beam (near, mid, far): further out is guarded more often and holds more champions and capitals.
  const tiers=r.object(sites.tiers,'sites.tiers');let before=null;
  for(const name of ['near','mid','far']) {
    const tier=r.object(tiers?.[name],'sites.tiers.'+name);
    if(!tier)continue;
    r.number(tier.maxOffsetM,`sites.tiers.${name}.maxOffsetM`,{positive:true});
    for(const key of ['guard','champion','capital'])r.number(tier[key],`sites.tiers.${name}.${key}`,{max:1});
    if(!isRange(tier.guards))r.error(`sites.tiers.${name}.guards`,'must be [low, high]');
    const weights=Object.entries(r.object(tier.captains,`sites.tiers.${name}.captains`) ?? {});
    if(!weights.length)r.error(`sites.tiers.${name}.captains`,'needs at least one captain tier');
    for(const [captain,weight] of weights){r.number(weight,`sites.tiers.${name}.captains.${captain}`,{positive:true});if(!Object.keys(npcCaptains.tiers ?? {}).includes(captain))r.error(`sites.tiers.${name}.captains`,'unknown captain tier '+captain);}
    if(before){
      if(isNumber(tier.maxOffsetM)&&isNumber(before.maxOffsetM)&&tier.maxOffsetM<=before.maxOffsetM)r.error(`sites.tiers.${name}.maxOffsetM`,'must grow from near to far');
      for(const key of ['guard','champion','capital'])if(isNumber(tier[key])&&isNumber(before[key])&&tier[key]<before[key])r.error(`sites.tiers.${name}.${key}`,'must not fall from near to far');
    }
    before=tier;
  }
  if(isNumber(tiers?.far?.maxOffsetM)&&Array.isArray(sites.offsetM)&&tiers.far.maxOffsetM<sites.offsetM[1])r.error('sites.tiers.far.maxOffsetM','must reach sites.offsetM[1]');
  if(Array.isArray(sites.nearOffsetM)&&isNumber(tiers?.near?.maxOffsetM)&&sites.nearOffsetM[1]>tiers.near.maxOffsetM)r.error('sites.nearOffsetM','the first site of a leg must stay in the near tier');
  // Disabled ships never sit near the beam (owner 2026-12-05): every site stays clear of the widest drive's pull (4x the base).
  if(isRange(sites.offsetM)&&isRange(sites.nearOffsetM)&&isNumber(lane.pull?.radiusM)&&Math.min(sites.offsetM[0],sites.nearOffsetM[0])<lane.pull.radiusM*4)
    r.error('sites.nearOffsetM','a site must stay clear of the beam pull');
  r.number(sites.rare?.shadow,'sites.rare.shadow',{max:1});r.number(sites.rare?.psi,'sites.rare.psi',{max:1});
  r.numbers(r.array(sites.shadowYears,'sites.shadowYears'),'sites.shadowYears');
  for(const key of ['ordinary','champions','capitals'])for(const hull of r.array(sites[key],'sites.'+key,{min:1}))r.ref(hull,refs.hullIds,'sites.'+key,'hull');
  for(const name of r.array(sites.names,'sites.names',{min:1}))r.string(name,'sites.names');
  const beacons=r.object(data.beacons,'beacons');
  r.number(beacons.rangeM,'beacons.rangeM',{positive:true});r.number(beacons.max,'beacons.max',{positive:true});r.number(beacons.cooldownSeconds,'beacons.cooldownSeconds',{positive:true});
  r.number(r.object(ambush.sighting,'ambush.sighting').chance,'ambush.sighting.chance',{max:1});r.number(ambush.sighting?.clearSeconds,'ambush.sighting.clearSeconds',{positive:true});
  const wing=r.object(data.wing,'wing');
  for(const key of ['maxMps','gainPerS','easePerS','turnPerS','besideM','holdM','settleMps','graceSeconds','pressedM','joinFightM','fightM'])r.number(wing[key],'wing.'+key,{positive:true});
  return r.problems;
}

// A system graph file (launch40 or public-2258): numbered systems, edges between those numbers.
function checkSystemGraph(file,data,refs,{launch=false}={}){
  const r=new Report(file);
  const systems=r.array(data.systems,'systems',{min:1});
  const keys=systems.map(system=>system.key),ids=systems.map(system=>system.id);
  r.unique(keys,'systems','key');r.unique(ids,'systems','system id');
  systems.forEach((system,index)=>{
    const path=`systems[${index}]`;
    if(!Number.isInteger(system.key)||system.key<1)r.error(path+'.key','must be a whole number from 1');
    r.string(system.id,path+'.id');r.string(system.name,path+'.name');// launch40 is the system registry; the public list must be a subset of it
    if(!launch)r.ref(system.id,refs.launchSystemIds,path+'.id','launch40 system');
  });
  const known=new Set(keys),seen=new Set();
  r.array(data.edges,'edges').forEach((edge,index)=>{
    const path=`edges[${index}]`;
    if(!Array.isArray(edge)||edge.length!==2){r.error(path,'must be [keyA, keyB]');return;}
    for(const key of edge)if(!known.has(key))r.error(path,`system key ${key} does not exist`);
    if(edge[0]===edge[1])r.error(path,'joins a system to itself');
    const pair=[...edge].sort((a,b)=>a-b).join('-');
    if(seen.has(pair))r.error(path,`duplicate edge ${pair}`);seen.add(pair);
  });
  if(launch)for(const [key,flag] of Object.entries(r.object(data.entryRequirements,'entryRequirements'))){
    if(!known.has(Number(key)))r.error('entryRequirements',`system key ${key} does not exist`);r.string(flag,'entryRequirements.'+key);
  }
  return r.problems;
}
export const checkLaunch40=(data,refs)=>checkSystemGraph('content/systems/launch40.json',data,refs,{launch:true});
export const checkPublic2258=(data,refs)=>checkSystemGraph('content/systems/public-2258.json',data,refs);

// Every launch40 system has one configured star and its bodies; exactly one body is primary and keeps the legacy planet geometry.
export function checkSystemBodies(data,refs){
  const r=new Report('content/systems/system-bodies.json');
  const systems=r.array(data.systems,'systems',{min:1});
  r.unique(systems.map(system=>system.id),'systems','system id');
  const seen=new Set();
  systems.forEach((system,index)=>{
    const path=`systems[${index}]`;
    r.ref(system.id,refs.launchSystemIds,path+'.id','launch40 system');seen.add(system.id);
    // Optional gate pose: yaw (radians the gate faces, 0 = +z) and position [x,y,z]. Missing means today's gate (gate-frame.mjs).
    if(system.gate!==undefined){
      const gate=r.object(system.gate,path+'.gate');
      if(gate.yaw!==undefined)r.number(gate.yaw,path+'.gate.yaw',{negative:true});
      if(gate.position!==undefined){const at=r.array(gate.position,path+'.gate.position');if(at.length!==3||!at.every(isNumber))r.error(path+'.gate.position','must be [x,y,z] in metres');}
    }
    const star=r.object(system.star,path+'.star');
    for(const key of ['name','spectralClass','basis'])r.string(star[key],path+'.star.'+key);
    for(const key of ['temperatureK','radiusSolar','distanceAu'])r.number(star[key],path+'.star.'+key,{positive:true});
    if(isNumber(star.temperatureK)&&(star.temperatureK<1500||star.temperatureK>60000))r.error(path+'.star.temperatureK','must be between 1500 and 60000 K');
    const direction=r.array(star.direction,path+'.star.direction');
    if(direction.length!==3||!direction.every(isNumber)||Math.abs(Math.hypot(...direction)-1)>.01)r.error(path+'.star.direction','must be a unit vector [x,y,z]');
    else if(direction[2]>=0)r.error(path+'.star.direction','must face the gate side of the planet (z below zero)');
    const bodies=r.array(system.bodies,path+'.bodies',{min:1});
    const primaries=bodies.filter(body=>body.primary===true);
    if(primaries.length!==1)r.error(path+'.bodies','must have exactly one primary body (has '+primaries.length+')');
    r.unique(bodies.map(body=>body.id),path+'.bodies','body id');
    bodies.forEach((body,at)=>{
      const where=`${path}.bodies[${at}]`;
      r.string(body.id,where+'.id');r.string(body.name,where+'.name');r.string(body.look,where+'.look');
      if(!['planet','moon'].includes(body.kind))r.error(where+'.kind','must be planet or moon');
      for(const key of ['x','y','z'])r.number(body[key],where+'.'+key,{negative:true});
      if(body.turn!==undefined&&!(body.primary===true&&Array.isArray(body.turn)&&body.turn.length===3&&body.turn.every(isNumber)))r.error(where+'.turn','must be [pitch, yaw, roll] in radians, on the primary body');
      r.number(body.radius,where+'.radius',{positive:true});r.number(body.clearance,where+'.clearance',{positive:true});
      if(body.primary===true)for(const key of Object.keys(LEGACY_PLANET))if(body[key]!==LEGACY_PLANET[key])
        r.error(where+'.'+key,'the primary body must keep the legacy planet geometry ('+LEGACY_PLANET[key]+')');
    });
    // Moons stay close to the primary. Every extra body's orbital shell must be reachable.
    const primary=bodies.find(body=>body.primary===true);
    if(primary&&[primary.x,primary.y,primary.z].every(isNumber))bodies.forEach((body,at)=>{
      if(body===primary||![body.x,body.y,body.z,body.radius,body.clearance].every(isNumber))return;
      const where=`${path}.bodies[${at}]`,fromPrimary=Math.hypot(body.x-primary.x,body.y-primary.y,body.z-primary.z),fromOrigin=Math.hypot(body.x,body.y,body.z);
      if(body.kind==='moon'&&fromPrimary>BODY_RULE.moonMaxFromPrimary)r.error(where,`a moon must lie within ${BODY_RULE.moonMaxFromPrimary} m of the primary (is ${Math.round(fromPrimary)})`);
      if(body.kind==='planet'){
        if(fromOrigin<BODY_RULE.planetMinFromOrigin)r.error(where,`a planet besides the primary must lie at least ${BODY_RULE.planetMinFromOrigin} m from the system origin (is ${Math.round(fromOrigin)})`);
        if(fromPrimary<BODY_RULE.planetMinFromPrimary)r.error(where,`a planet besides the primary must lie at least ${BODY_RULE.planetMinFromPrimary} m from the primary (is ${Math.round(fromPrimary)})`);
      }
      const shellReach=fromOrigin+body.radius+body.clearance;
      if(shellReach>SYSTEM_RADIUS)r.error(where,`the orbital shell must lie inside the ${SYSTEM_RADIUS} m system boundary (reaches ${Math.round(shellReach)})`);
    });
    // The gate axis clears every body, the primary included (one rule for all of them).
    const gateAt=system.gate&&Array.isArray(system.gate.position)&&system.gate.position.length===3?{x:system.gate.position[0],y:system.gate.position[1],z:system.gate.position[2],yaw:system.gate.yaw??0}:undefined;
    bodies.forEach((body,at)=>{
      if(![body.x,body.y,body.z,body.radius].every(isNumber))return;
      const angles=gateAxisAngles(body,gateAt);
      if(angles.centre<BODY_RULE.gateAxisCentreDegrees||angles.edge<BODY_RULE.gateAxisEdgeDegrees)
        r.error(`${path}.bodies[${at}]`,`a gate's axis must point away from the body: ${Math.round(angles.centre)} degrees to its centre and ${Math.round(angles.edge)} to its near edge, at least ${BODY_RULE.gateAxisCentreDegrees} and ${BODY_RULE.gateAxisEdgeDegrees} needed`);
    });
    // Bodies must not overlap each other's shells.
    for(let a=0;a<bodies.length;a++)for(let b=a+1;b<bodies.length;b++){
      const p=bodies[a],q=bodies[b];
      if([p.x,p.y,p.z,q.x,q.y,q.z].every(isNumber)&&Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<p.radius+p.clearance+q.radius+q.clearance)
        r.error(path+'.bodies',p.id+' and '+q.id+' overlap');
    }
  });
  for(const id of refs.launchSystemIds)if(!seen.has(id))r.error('systems','launch40 system '+id+' has no star or bodies');
  return r.problems;
}

export function checkFlightEquipment(data,refs){
  const r=new Report('packages/sim/flight-equipment.json');
  const types=r.object(data.damageTypes,'damageTypes'),weaponsTable=r.object(data.weapons,'weapons');
  for(const [id,row] of Object.entries(types))for(const layer of ['shield','armor','hull'])r.number(row?.[layer],`damageTypes.${id}.${layer}`,{positive:true});
  for(const [id,row] of Object.entries(weaponsTable)){
    const path='weapons.'+id;
    r.string(row.name,path+'.name');r.string(row.primitive,path+'.primitive');r.ref(row.damageType,new Set(Object.keys(types)),path+'.damageType','damage type');
    for(const key of ['damage','cooldown','range'])r.number(row[key],`${path}.${key}`,{positive:true});
    for(const key of ['energyCost','fullRange','speed','radius','endDamage'])if(row[key]!==undefined)r.number(row[key],`${path}.${key}`);
    if(isNumber(row.fullRange)&&isNumber(row.range)&&row.fullRange>row.range)r.warn(path+'.fullRange','is longer than range');
  }
  for(const [id,row] of Object.entries(r.object(data.heritage,'heritage'))){r.string(row.faction,`heritage.${id}.faction`);r.string(row.notes,`heritage.${id}.notes`);}
  const outfits=r.object(data.outfits,'outfits'),hulls=r.object(data.hulls,'hulls');
  for(const [id,row] of Object.entries(outfits)){
    const path='outfits.'+id;
    r.string(row.name,path+'.name');r.string(row.socket,path+'.socket');r.number(row.size,path+'.size');
    for(const key of ['massKg','volumeM3'])r.number(row[key],`${path}.${key}`);
    if(row.weapon!==undefined)r.ref(row.weapon,new Set(Object.keys(weaponsTable)),path+'.weapon','weapon');
  }
  const mountsOf={};
  for(const [id,row] of Object.entries(hulls)){
    const path='hulls.'+id;
    r.string(row.name,path+'.name');for(const key of ['armor','hull','cargoCrates','dryMassKg'])r.number(row[key],`${path}.${key}`);
    const mounts=r.array(row.mounts,path+'.mounts',{min:1});
    r.unique(mounts.map(mount=>mount.id),path+'.mounts','mount');mountsOf[id]=new Set(mounts.map(mount=>mount.id));
    mounts.forEach((mount,index)=>{
      r.string(mount.id,`${path}.mounts[${index}].id`);r.string(mount.socket,`${path}.mounts[${index}].socket`);
      if(mount.offset!==undefined&&(!Array.isArray(mount.offset)||mount.offset.length!==3||!mount.offset.every(isNumber)))r.error(`${path}.mounts[${index}].offset`,'must be [x, y, z] of finite numbers');
    });
  }
  const loadouts=r.array(data.loadouts,'loadouts',{min:1});
  r.unique(loadouts.map(row=>row.id),'loadouts','loadout');
  loadouts.forEach((row,index)=>{
    const path=`loadouts[${index}]`;
    r.string(row.id,path+'.id');r.string(row.name,path+'.name');r.ref(row.hullId,new Set(Object.keys(hulls)),path+'.hullId','hull');
    r.array(row.fit,path+'.fit').forEach((fit,at)=>{
      r.ref(fit.outfit,refs.gearIds,`${path}.fit[${at}].outfit`,'outfit');
      if(mountsOf[row.hullId]&&!mountsOf[row.hullId].has(fit.mount))r.error(`${path}.fit[${at}].mount`,`hull '${row.hullId}' has no mount '${fit.mount}'`);
    });
  });
  const loadoutIds=new Set(loadouts.map(row=>row.id));
  r.array(data.shipSales,'shipSales').forEach((sale,index)=>{
    const path=`shipSales[${index}]`;
    r.ref(sale.hullId,new Set(Object.keys(hulls)),path+'.hullId','hull');r.ref(sale.loadoutId,loadoutIds,path+'.loadoutId','loadout');r.number(sale.price,path+'.price');
  });
  return r.problems;
}

// Patron camps (AGENTS.md principle 3): every actor has a camp, years and existing contacts; every fork row names an actor and a camp
// consistent with it, and keys a real authored choice that has a pull. Which pull a camp needs is checked by patron-camps-content.test.mjs.
const campNames=['shadow','vorlon'];
export function checkPatronCamps(data,refs){
  const r=new Report('patron-camps');
  const contactIds=new Set((contactsRegistry.contacts??[]).map(row=>row.id));
  const actors=r.object(data.camps?.actors,'camps.actors'),owner=new Map();
  for(const [id,actor] of Object.entries(actors)){
    const path='camps.actors.'+id;
    if(!campNames.includes(actor?.camp))r.error(path+'.camp',"must be 'shadow' or 'vorlon'");
    r.string(actor?.name,path+'.name');
    if(!Array.isArray(actor?.years)||actor.years.length!==2||!actor.years.every(Number.isInteger)||actor.years[0]>actor.years[1])r.error(path+'.years','must be [fromYear,toYear]');
    r.array(actor?.contacts,path+'.contacts').forEach((contactId,at)=>{
      r.ref(contactId,contactIds,path+'.contacts['+at+']','contact');
      const other=owner.get(contactId);
      if(other&&other.camp!==actor.camp)r.error(path+'.contacts['+at+']',"contact '"+contactId+"' is in both camps ('"+other.id+"' and '"+id+"')");
      owner.set(contactId,{id,camp:actor.camp});
    });
  }
  const pulls=new Map();
  for(const mission of refs?.missions??missionDefinitions)for(const [nodeId,node] of Object.entries(mission.graph?.nodes??mission.nodes??{}))
    for(const choice of node.choices??[])if(choice.pull)pulls.set(mission.id+'/'+nodeId+'/'+choice.id,choice.pull);
  const forks=r.object(data.forks,'forks');
  for(const [key,fork] of Object.entries(forks)){
    const path='forks.'+key;
    if(!pulls.has(key))r.error(path,'no authored choice with a pull has this key');
    if(!['shadow','vorlon','none'].includes(fork?.camp))r.error(path+'.camp',"must be 'shadow', 'vorlon' or 'none'");
    if(fork?.serves==='none'){if(fork.camp!=='none')r.error(path,"serves 'none' needs camp 'none'");}
    else if(!actors[fork?.serves])r.error(path+'.serves',"actor '"+fork?.serves+"' does not exist in camps.actors");
    else if(actors[fork.serves].camp!==fork.camp)r.error(path,"camp '"+fork.camp+"' differs from actor '"+fork.serves+"' ("+actors[fork.serves].camp+')');
  }
  for(const key of pulls.keys())if(!forks[key])r.error('forks.'+key,'authored choice with a pull is not classified');
  return r.problems;
}

// Social areas: every venue has exactly one regular, contact names are unique (heard topics are keyed by name), and rumours are well formed.
export {checkVenueWord};
export function checkSocialVenues(data){
  const r=new Report('social-venues'),seen=new Set();
  for(const [id,venue] of Object.entries(data.venues??{})){
    const regulars=(venue.contacts??[]).filter(contact=>contact.regular===true);
    if(regulars.length!==1)r.error('venues.'+id,'must have exactly one regular contact (has '+regulars.length+')');
    for(const contact of venue.contacts??[]){
      if(seen.has(contact.name))r.error('venues.'+id,"contact name '"+contact.name+"' is used twice");
      seen.add(contact.name);
      if(!Array.isArray(contact.topics)||!contact.topics.length)r.error('venues.'+id+'.'+contact.name,'needs at least one topic');
      for(const [at,version] of (contact.versions??[]).entries()){
        const path='venues.'+id+'.'+contact.name+'.versions['+at+']';
        if(!version.when||!Object.keys(version.when).length||Object.keys(version.when).some(key=>!['year','minYear','maxYear','requires','unless'].includes(key)))r.error(path+'.when','needs a story condition');
        r.string(version.role,path+'.role');r.string(version.greeting,path+'.greeting');
        if(version.topics?.length!==contact.topics?.length)r.error(path+'.topics','needs as many topics as the contact: heard topics are kept by number');
      }
    }
  }
  const ids=new Set();
  for(const [at,rumour] of (data.rumours??[]).entries()){
    const path='rumours['+at+']';
    r.string(rumour?.id,path+'.id');r.string(rumour?.ask,path+'.ask');r.string(rumour?.text,path+'.text');
    if(ids.has(rumour?.id))r.error(path+'.id','is used twice');
    ids.add(rumour?.id);
    if(!rumour?.years&&!rumour?.flag&&!rumour?.last)r.error(path,'needs years, flag or last');
    if(rumour?.years&&!(Array.isArray(rumour.years)&&rumour.years.length===2&&rumour.years.every(Number.isInteger)&&rumour.years[0]<=rumour.years[1]))r.error(path+'.years','must be [fromYear,toYear]');
  }
  return r.problems;
}

// Mission art manifest (docs/plans/mission-art-plan.md section 6). File existence is checked by apps/client/mission-art.test.mjs.
// Every live authored mission has a briefing plate (or alias), an outcome plate for each success ending and a failure kind for each failure ending.
// The contract templates that get a plate (recovery has weight 0 today and none).
const CONTRACT_TEMPLATES_WITH_ART=['intercept','strike','favour','convoy','delivery','supply','observation','operation'];
export const ART_REQUIRED=true;
const artPath=/^[a-z0-9_-]+(\/[a-z0-9_-]+)*\/[a-z0-9_-]+\.webp$/;
export function checkMissionArt(data,refs){
  const r=new Report('mission-art');
  const missions=new Map((refs?.missions??missionDefinitions).map(mission=>[mission.id,mission]));
  const plate=(value,path)=>{if(typeof value!=='string'||!artPath.test(value))r.error(path,'must be a lowercase .webp path under mission-art/ (got '+JSON.stringify(value)+')');};
  if(!Number.isInteger(data.version))r.error('version','must be an integer');
  const plates=r.object(data.failurePlates,'failurePlates');
  for(const [chapter,kinds] of Object.entries(plates)){
    if(!/^[1-9]\d*$/.test(chapter))r.error('failurePlates.'+chapter,'chapter key must be a positive integer');
    for(const [kind,file] of Object.entries(r.object(kinds,'failurePlates.'+chapter)))plate(file,'failurePlates.'+chapter+'.'+kind);
  }
  const contracts=r.object(data.contracts,'contracts');
  for(const [template,row] of Object.entries(contracts)){
    if(isObject(row)){if(!isString(contracts[row.alias])||isObject(contracts[row.alias]))r.error('contracts.'+template+'.alias',"'"+row.alias+"' must name a contract template that has its own plate");}
    else plate(row,'contracts.'+template);
  }
  if(ART_REQUIRED)for(const template of CONTRACT_TEMPLATES_WITH_ART)if(!contracts[template])r.error('contracts.'+template,"the '"+template+"' contract template has no plate: add contracts."+template+' (a path, or {"alias": "intercept"})');
  const entries=r.object(data.missions,'missions');
  const nodesOf=mission=>mission.graph?.nodes??mission.nodes??{};
  if(data.scenes!==undefined)for(const [id,nodes] of Object.entries(r.object(data.scenes,'scenes'))){
    const mission=missions.get(id);
    if(!mission){r.error('scenes.'+id,'is not an authored mission');continue;}
    for(const [nodeId,file] of Object.entries(r.object(nodes,'scenes.'+id))){
      if(nodesOf(mission)[nodeId]?.objective?.type!=='choice')r.error('scenes.'+id+'.'+nodeId,'is not a scene of '+id+' (a node with a choice objective)');
      plate(file,'scenes.'+id+'.'+nodeId);
    }
  }
  // A pair '<nodeId>/<choiceId>' must be a real choice in the mission's graph; an ending pair must lead to success or failure.
  const choiceAt=(mission,pair)=>{const [nodeId,choiceId]=String(pair).split('/');return nodesOf(mission)[nodeId]?.choices?.find(choice=>choice.id===choiceId);};
  const endingsOf=(mission,next)=>Object.entries(nodesOf(mission)).flatMap(([nodeId,node])=>(node.choices??[]).filter(choice=>choice.next===next).map(choice=>nodeId+'/'+choice.id));
  for(const [id,entry] of Object.entries(entries)){
    const path='missions.'+id,mission=missions.get(id);
    if(!mission){r.error(path,'is not an authored mission');continue;}
    if(!isObject(entry)){r.error(path,'must be an object');continue;}
    for(const key of ['alias','briefAlias'])if(entry[key]!==undefined&&!isObject(entries[entry[key]]))r.error(path+'.'+key,"points at '"+entry[key]+"', which has no entry");
    if(entry.alias!==undefined){if(entries[entry.alias]?.alias!==undefined)r.error(path+'.alias','must point at a full entry, not another alias');continue;}
    // Null explicitly leaves an offer without a picture of its own: the room it is made in shows instead.
    if(entry.brief!=null)plate(entry.brief,path+'.brief');
    const kinds=plates[entry.chapter]??null;
    if((entry.failures&&Object.keys(entry.failures).length)&&!kinds)r.error(path+'.chapter','needs a chapter that has failurePlates');
    const seen=new Set(),covered=new Map();
    for(const [at,outcome] of (Array.isArray(entry.outcomes)?entry.outcomes:[]).entries()){
      const where=path+'.outcomes['+at+']';
      if(!isString(outcome?.id)||!/^[a-z0-9-]+$/.test(outcome.id))r.error(where+'.id','must be a lowercase id');
      else if(seen.has(outcome.id))r.error(where+'.id','is used twice');
      seen.add(outcome?.id);
      // Null explicitly leaves an ending without a picture until it has one that shows it.
      if(outcome?.file!==null)plate(outcome?.file,where+'.file');
      const terminals=outcomeTerminals(outcome);
      if(!terminals.length)r.error(where+'.terminal','is missing');
      for(const terminal of terminals){
        const ending=choiceAt(mission,terminal);
        if(!ending)r.error(where+'.terminal',"'"+terminal+"' is not a node/choice of "+id);
        else if(ending.next!=='success')r.error(where+'.terminal',"'"+terminal+"' must end the mission in success");
        else if(!outcome.chose?.length&&!outcome.choseAny?.length)covered.set(terminal,true);
        else if(!covered.has(terminal))covered.set(terminal,false);
      }
      for(const key of ['chose','choseAny'])for(const pair of outcome?.[key]??[])if(!choiceAt(mission,pair))r.error(where+'.'+key,"'"+pair+"' is not a node/choice of "+id);
    }
    for(const [pair,kind] of Object.entries(isObject(entry.failures)?entry.failures:{})){
      const ending=choiceAt(mission,pair);
      if(!ending)r.error(path+'.failures.'+pair,'is not a node/choice of '+id);
      else if(ending.next!=='failure')r.error(path+'.failures.'+pair,'must end the mission in failure');
      // Null explicitly leaves a report without a plate until it has suitable art.
      if(kind!==null&&kinds&&!Object.hasOwn(kinds,kind))r.error(path+'.failures.'+pair,"failure kind '"+kind+"' has no plate for chapter "+entry.chapter);
    }
    if(entry.failureEvents!==undefined)for(const [pair,match] of Object.entries(r.object(entry.failureEvents,path+'.failureEvents'))){
      const where=path+'.failureEvents.'+pair;
      if(!Object.hasOwn(entry.failures??{},pair))r.error(where,'needs a matching failure terminal');
      if(!isObject(match)||!nodesOf(mission)[match.node]?.events?.some(event=>event.id===match.event))
        r.error(where,'must reference an event on the named node');
      if(!isString(match?.kind)||!Object.hasOwn(kinds??{},match.kind))r.error(where,'needs a valid chapter failure plate');
    }
    if(ART_REQUIRED&&!mission.retired&&!isObject(entries[entry.briefAlias])&&!entry.brief&&entry.brief!==null)r.error(path,"mission '"+id+"' has no briefing plate: add a 'brief' or a 'briefAlias'");
    if(ART_REQUIRED&&!mission.retired){
      for(const terminal of endingsOf(mission,'success'))if(!covered.has(terminal))r.error(path+'.outcomes',"success ending '"+terminal+"' of '"+id+"' has no outcome plate: add an outcome with that terminal");
      for(const terminal of endingsOf(mission,'failure'))if(!entry.failures||!Object.hasOwn(entry.failures,terminal))r.error(path+'.failures',"failure ending '"+terminal+"' of '"+id+"' maps to no failure kind: add failures['"+terminal+"']");
    }
  }
  if(ART_REQUIRED)for(const [id,mission] of missions)if(!mission.retired&&!mission.apart&&!entries[id])r.error('missions.'+id,"live mission '"+id+"' has no entry in mission-art.json: add a brief, its outcomes and its failure kinds (or an alias)");
  return r.problems;
}

export function checkChapterUniques(data){
  const r=new Report('chapter-uniques');
  for(const problem of chapterUniqueProblems(data))r.error('$.chapters',problem);
  return r.problems;
}
export const contentChecks=[
  ['shadow-passers',()=>shadowPassers,(data,refs)=>checkShadowPassers(new Report('content/systems/shadow-passers.json'),data,refs)],
  ['hyperspace-company',()=>hyperspaceCompany,(data,refs)=>checkHyperspaceCompany(new Report('content/systems/hyperspace-company.json'),data,refs)],
  ['hyperspace-voices',()=>hyperspaceVoices,(data,refs)=>checkHyperspaceVoices(new Report('content/systems/hyperspace-voices.json'),data,refs)],
  ['outfit-catalog',()=>outfitCatalog,checkOutfitCatalog],['npc-captains',()=>npcCaptains,checkNpcCaptains],
  ['npc-tactics',()=>npcTactics,checkNpcTactics],['npc-traffic',()=>npcTraffic,checkNpcTraffic],
  ['npc-loadouts',()=>npcLoadouts,checkNpcLoadouts],['npc-hull-performance',()=>npcHullPerformance,checkNpcHullPerformance],
  ['psi',()=>psi,checkPsi],['road',()=>road,checkRoad],['belligerents',()=>belligerents,checkBelligerents],['loot-sources',()=>lootSources,checkLootSources],
  ['bonded-storage',()=>bondedStorage,checkBondedStorage],['port-bulletins',()=>portBulletins,checkPortBulletins],
  ['epsilon-ports',()=>epsilonPorts,checkEpsilonPorts],['regional-ports',()=>regionalPorts,checkRegionalPorts],['commodities',()=>commodities,checkCommodities],
  ['loot-affixes',()=>lootAffixes,checkLootAffixes],['elite-uniques',()=>eliteUniques,checkEliteUniques],['chapter-uniques',()=>chapterUniques,checkChapterUniques],['signature-fx',()=>signatureFx,checkSignatureFx],['hyperspace',()=>hyperspace,checkHyperspace],
  ['launch40',()=>launch40,checkLaunch40],['public-2258',()=>public2258,checkPublic2258],['flight-equipment',()=>flightEquipment,checkFlightEquipment],['patron-camps',()=>patronCamps,checkPatronCamps],['mission-art',()=>missionArtManifest,checkMissionArt],['social-venues',()=>({venues:socialVenues,rumours:venueRumours}),checkSocialVenues],['venue-word',()=>defaultWordCatalogue,(cat,refs)=>checkVenueWord(cat,{missions:refs?.missions??missionDefinitions})],['body-strikes',()=>bodyStrikes,checkBodyStrikes],['ground-looks',()=>groundLooks,checkGroundLooks],['ground-districts',()=>groundSites,checkGroundDistricts],['station-lights',()=>stationLights,(data,refs)=>checkStationLights(data,refs,new Report('content/systems/station-lights.json'))],['system-bodies',()=>systemBodies,checkSystemBodies],['contract-variety',()=>contractVariety,checkContractVariety],
];

export function validateAllContent(refs=contentReferences()){
  const problems=[];
  for(const [name,load,check] of contentChecks){
    try{problems.push(...check(load(),refs));}
    catch(error){problems.push({file:name,path:'$',message:'validator threw: '+(error?.message??error),severity:'error'});}
  }
  // Already-validated content: call the existing validators instead of repeating them.
  try{validateMissionDefinitions([...missionDefinitions]);}
  catch(error){problems.push({file:'content/missions',path:'$',message:error?.message??String(error),severity:'error'});}
  return problems;
}

export const formatProblem=problem=>`${problem.severity.toUpperCase()} ${problem.file} ${problem.path}: ${problem.message}`;

// Boot gate: logs every problem and throws when any is a hard error (broken reference or mistyped required key).
export function assertContentValid(log=console){
  const problems=validateAllContent(),errors=problems.filter(problem=>problem.severity==='error');
  for(const problem of problems)(problem.severity==='error'?log.error:log.warn)('[content] '+formatProblem(problem));
  if(errors.length)throw new Error(`Content validation failed with ${errors.length} error${errors.length===1?'':'s'}; first: ${formatProblem(errors[0])}`);
  return problems;
}
