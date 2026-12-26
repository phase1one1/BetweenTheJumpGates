// Signature capabilities of the NON-WEAPON Unique hardware (spec 19.1; design docs/reviews/item-affix-design-20261127.md part 3.2;
// data content/loot/affixes.json `signatures`). Authoritative sim: nothing here is client state.
//
// A pilot owns a trait when a Unique of its base item is fitted (for example courierScreen_u_m1003_rc50), a catalog outfit whose own
// tier is Unique is fitted (the compact exclusives: crystalReactor, sheathShield, phaseDrive), or the named auxiliary gear is installed. Each trait is noticeable (a one-shot `pilot.traitCue` the client shows as a HUD line, a screen flash and a
// sound; a `pilot.traitFx` strip; marks on radar contacts) and limited by a cooldown or a once-per-arrival rule. Time is the
// pilot's own `traits.clock` (seconds in flight), so tests and replays need no wall clock.
//
// Hooks into other modules are small and marked `unique-traits hook` at the call site:
//   flight-combat.applyHit        traitHitBegin / traitHitEnd   (absorb, restart, armour plate, collapse pulses, kills)
//   flight-combat.serviceScreen   traitRechargeFactor           (shield recharge multipliers)
//   flight.tick                   stepUniqueTraits, traitCapacitorFactor
//   flight.stepPilotMotion        applyTraitMods                (speed and turn multipliers)
//   boarding                      traitRescueSection, traitPrizeCrew, traitSurveyBonus, traitSurveyScan
//   hyperspace.hyperLaneOfFit     slipstreamTraits
//   flight-combat (guidance, NPC fire, champion maneuvers)   traitVeiled (Veil phase drive's phase slip, the same rule as the Veil lattice)
import catalog from './outfit-catalog.json' with {type:'json'};
import {affixContract,parseAffixedId} from './item-affixes.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {installedItem} from './loot-items.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {salvageRole} from './boarding-role.mjs';
import {auxiliaryReactorSlot} from './systems-stock.mjs';
import {pilotCapacitorMax} from './pilot-training-power.mjs';

const signatures=affixContract.signatures;
// Named auxiliary gear (namedId) -> the template id its signature is filed under.
const AUX_NAMED=Object.freeze({'dawnline-focus-sleeve':'focus','stillwater-pulse-regulator':'regulator','spur-ghostscreen-relay':'screen',
  'wayfarer-lifeline-coil':'capacitor','redshift-drive-governor':'drive-speed','latchkey-breach-guidance':'plunder-chance'});
export const NON_WEAPON_TRAITS=Object.freeze(['compactScreen','courierScreen','escortScreen','latticeShield','ablativePlating','regimePlating',
  'fusionReactor','houseReactor','courierDrive','houseDrive','gimbalJets','vernierJets','pivotJets','gateScanner','listeningArray',
  'portMarines','regimeMarines','crystalReactor','sheathShield','phaseDrive',...Object.values(AUX_NAMED)]);
const outfitTraits=new Set(NON_WEAPON_TRAITS.filter(id=>!Object.values(AUX_NAMED).includes(id)));
/** The base id whose signature a fitted outfit id carries: a rolled or legacy Unique grade, or a catalog outfit of tier Unique. */
export function uniqueBaseOf(outfitId){
  const parsed=parseAffixedId(outfitId);
  if(parsed)return parsed.rarity==='Unique'?parsed.baseId:undefined;
  return Object.hasOwn(catalog,outfitId)&&catalog[outfitId].tier==='Unique'?outfitId:undefined;
}

// Tunables (seconds unless noted). The design table in item-affix-design part 3.2 is the source of the numbers.
// Shared behaviour flags: idleArmed (the chip reads "waiting" until the pilot has held fire for idleSeconds), freeFire (no capacitor
// cost while the window is open), veil (hostiles lose the pilot and NPC guidance loses its lock while the window is open).
export const TRAIT_RULES=Object.freeze({
  compactScreen:{cooldown:60,restartFraction:.25},
  courierScreen:{idleSeconds:4,rechargeFactor:2},
  escortScreen:{cooldown:30,range:1500,shield:15},
  latticeShield:{cooldown:20},
  ablativePlating:{cooldown:20,armorScale:.25},
  regimePlating:{cooldown:90,quietSeconds:8,fraction:.25},
  fusionReactor:{cooldown:45,seconds:10},
  houseReactor:{cooldown:45,seconds:5,rechargeFactor:2},
  courierDrive:{seconds:6,speed:1.3},
  gimbalJets:{cooldown:8,seconds:2,turn:1.5},
  vernierJets:{cooldown:10,seconds:2,turn:1.4,holdSeconds:1,hardInput:.9},
  pivotJets:{cooldown:12,seconds:1.2,turn:2,minSpeed:60},
  gateScanner:{seconds:120},
  listeningArray:{seconds:10},
  portMarines:{cooldown:180},
  regimeMarines:{cooldown:180},
  crystalReactor:{cooldown:20,seconds:3,idleSeconds:6,idleArmed:true,freeFire:true},
  sheathShield:{quietSeconds:5,rechargeFactor:2},
  phaseDrive:{cooldown:45,seconds:4,veil:true},
  focus:{idleSeconds:3,scale:1.5,windowSeconds:2.5,idleArmed:true},
  regulator:{cooldown:20,seconds:3,freeFire:true},
  screen:{cooldown:90,seconds:4,fraction:.5},
  capacitor:{hullFraction:.25,refill:50},
  'drive-speed':{cooldown:12,seconds:5,speed:1.15},
  'plunder-chance':{extraPoints:6},
  dispatchBurn:{freeSeconds:2}, // Imperial Dispatch Eight's second signature: the first seconds of each overdrive cost no energy
});
const R=TRAIT_RULES;
export const houseDriveBeamSpeed=.25;

// ---- ownership ---------------------------------------------------------------------------------------------------------------------

const stateOf=pilot=>pilot.traits??={clock:0,seq:0,ready:{},until:{},data:{},owned:[],key:'#'};
function computeOwned(pilot,item){
  const out=[];
  const fit=pilot.loadoutId?resolvePilotLoadout(pilot):undefined;
  for(const part of fit?.installed??[]){
    if(part.mountId===auxiliaryReactorSlot)continue;
    const base=uniqueBaseOf(part.id);
    if(base&&outfitTraits.has(base)&&!out.includes(base))out.push(base);
  }
  if(item?.rarity==='Unique'&&AUX_NAMED[item.namedId])out.push(AUX_NAMED[item.namedId]);
  return out;
}
/** The trait ids a pilot's fitted Uniques and installed named gear give. Cached until the fit or the installed item changes. */
export function ownedTraits(pilot){
  if(!pilot?.account)return [];
  const S=stateOf(pilot),item=installedItem(pilot);
  const key=(pilot.loadoutId??'')+'|'+(item?.namedId??'')+'|'+(item?.rarity??'');
  if(S.key!==key){S.key=key;S.owned=computeOwned(pilot,item);}
  return S.owned;
}
export const hasTrait=(pilot,id)=>ownedTraits(pilot).includes(id);
/** Does the fit enable the Unique signature of this base outfit (used where there is a fit and no pilot, e.g. hyperspace)? */
export function fitHasUnique(fit,baseId){
  return (fit?.installed??[]).some(part=>part.mountId!==auxiliaryReactorSlot&&uniqueBaseOf(part.id)===baseId);
}
export const traitName=id=>signatures[id]?.name??id;

// ---- small state helpers -----------------------------------------------------------------------------------------------------------

const on=(S,id)=>S.clock<(S.until[id]??0);
const ready=(S,id)=>S.clock>=(S.ready[id]??0);
const arm=(S,id,cooldown)=>{S.ready[id]=S.clock+cooldown;};
const start=(S,id,seconds)=>{S.until[id]=S.clock+seconds;};
/** One-shot cue the client turns into a HUD line, a flash and a sound. tone: good | warn | gold | blue | amber | red | violet */
export function cue(pilot,id,text,tone='good'){
  const S=stateOf(pilot);
  pilot.traitCue={seq:++S.seq,id,text,tone};
}
const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
const shipLists=world=>[world.targets,world.traffic,world.raiders,world.ambientTraffic,world.darkContacts];
function findShip(world,id){
  for(const list of shipLists(world))for(const ship of list??[])if(ship.id===id)return ship;
}
const isChampion=ship=>Boolean(ship.championKey||ship.captainTier==='champion');
function mark(ship,pilot,by,until){(ship.traitMarks??={})[pilot.id]={by,until};}
function unmark(ship,pilotId){
  if(!ship.traitMarks)return;
  delete ship.traitMarks[pilotId];
  if(!Object.keys(ship.traitMarks).length)delete ship.traitMarks;
}
const captainOf=ship=>prizeChampions[ship.championKey]?.captain??ship.captain;

// ---- the per-tick step ---------------------------------------------------------------------------------------------------------------

/** Advance one pilot's traits by dt. Called from flight.tick before the early-outs for docked or jumping pilots. */
export function stepUniqueTraits(world,pilot,dt){
  if(!pilot.account)return;
  const owned=ownedTraits(pilot),S=stateOf(pilot);
  if(!owned.length){
    if(pilot.traitFx||pilot.traitMods||S.rechargeFactor||S.capFactor){pilot.traitFx=undefined;pilot.traitMods=undefined;S.rechargeFactor=S.capFactor=undefined;S.until={};S.data={};}
    return;
  }
  const D=S.data;
  if(pilot.docked){D.lifeline=false;D.spur=undefined;return;}
  if(!flying(pilot))return;
  S.clock+=dt;
  const has=id=>owned.includes(id);
  const input=pilot.input??{};
  const firing=Boolean(input.fire||input.kinetic);
  D.lastFire??=S.clock;
  const idleFor=S.clock-D.lastFire;
  const entered=D.sys!==world.systemId;
  const jumped=entered&&D.sys!==undefined;
  D.sys=world.systemId;

  // Arrival rules: a jump exit gives Blue Shift its burst; any system entry lets Ivanova's receiver mark champion captains.
  if(has('courierDrive')&&jumped){start(S,'courierDrive',R.courierDrive.seconds);cue(pilot,'courierDrive','Blue Shift Express: blue-shifted engines, +30 % speed for 6 s','blue');}
  if(has('gateScanner')&&entered){
    const champions=shipLists(world).flatMap(list=>list??[]).filter(ship=>isChampion(ship)&&ship.hull>0&&!ship.destroyed&&!ship.disabled&&!ship.darkContact);
    D.marked=(D.marked??[]).filter(row=>row.by!=='gateScanner');
    for(const ship of champions){mark(ship,pilot,'gateScanner',S.clock+R.gateScanner.seconds);D.marked.push({id:ship.id,by:'gateScanner',until:S.clock+R.gateScanner.seconds});}
    if(champions.length)cue(pilot,'gateScanner','Ivanova Watch Receiver: champion captain in system · '+champions.map(captainOf).filter(Boolean).join(', '),'gold');
  }
  // Choir of Nine: any unidentified dark contact is marked for 10 s the first time it appears. Never says what it is.
  if(has('listeningArray'))for(const contact of world.darkContacts??[]){
    if(contact.traitMarks?.[pilot.id]||D.choirSeen?.[contact.id])continue;
    (D.choirSeen??={})[contact.id]=true;
    mark(contact,pilot,'listeningArray',S.clock+R.listeningArray.seconds);
    (D.marked??=[]).push({id:contact.id,by:'listeningArray',until:S.clock+R.listeningArray.seconds});
    cue(pilot,'listeningArray','Choir of Nine: unidentified contact marked on radar','violet');
  }
  if(D.marked?.length){
    D.marked=D.marked.filter(row=>{
      if(S.clock<row.until)return true;
      const ship=findShip(world,row.id);if(ship)unmark(ship,pilot.id);
      return false;
    });
  }

  // Shields and reactor
  let recharge=1;
  if(has('courierScreen')){
    const shimmer=idleFor>=R.courierScreen.idleSeconds&&!firing;
    if(shimmer&&!D.shimmer)cue(pilot,'courierScreen','Last Ferry: shield shimmer, recharge doubled until you fire','blue');
    D.shimmer=shimmer;
    if(shimmer)recharge*=R.courierScreen.rechargeFactor;
  }
  if(has('houseReactor')&&on(S,'houseReactor'))recharge*=R.houseReactor.rechargeFactor;
  // Living sheath: after a quiet spell with no damage taken, the sheath mends the shield at double rate until the next hit.
  if(has('sheathShield')){
    const mending=D.lastDamage===undefined||S.clock-D.lastDamage>=R.sheathShield.quietSeconds;
    if(mending&&!D.mending&&pilot.shield<pilot.maxShield)cue(pilot,'sheathShield','Living sheath: quiet mending, shield recharge doubled until you are hit','good');
    D.mending=mending;
    if(mending)recharge*=R.sheathShield.rechargeFactor;
  }
  S.rechargeFactor=recharge>1?recharge:undefined;
  const nightBus=has('fusionReactor');
  if(nightBus&&pilot.capacitor<=.5&&ready(S,'fusionReactor')){
    start(S,'fusionReactor',R.fusionReactor.seconds);arm(S,'fusionReactor',R.fusionReactor.cooldown);
    cue(pilot,'fusionReactor','Orion Night Bus: capacitor empty, full recovery for 10 s','amber');
  }
  S.capFactor=nightBus&&on(S,'fusionReactor')?20/(5+15*Math.max(0,pilot.weaponPower??0)):undefined;
  if(has('capacitor')&&!D.lifeline&&pilot.maxHull>0&&pilot.hull<pilot.maxHull*R.capacitor.hullFraction){
    D.lifeline=true;pilot.capacitor=Math.min(pilotCapacitorMax(pilot),pilot.capacitor+R.capacitor.refill);
    cue(pilot,'capacitor','Wayfarer Lifeline: hull critical, capacitor refilled by 50 %','amber');
  }
  // Armour regrowth after a quiet spell
  if(has('regimePlating')&&pilot.maxArmor>0&&pilot.armor<pilot.maxArmor&&D.lastDamage!==undefined&&S.clock-D.lastDamage>=R.regimePlating.quietSeconds&&ready(S,'regimePlating')){
    pilot.armor=Math.min(pilot.maxArmor,pilot.armor+pilot.maxArmor*R.regimePlating.fraction);arm(S,'regimePlating',R.regimePlating.cooldown);
    cue(pilot,'regimePlating','Red Hill Carapace: plating regrown, +25 % armour','good');
  }
  // Ghostshield relay (Spur): four seconds, then half the shield; a hit interrupts it (see traitHitEnd)
  if(D.spur&&S.clock>=D.spur.until){
    pilot.shield=Math.min(pilot.maxShield,Math.max(pilot.shield,pilot.maxShield*R.screen.fraction));pilot.shieldDelay=0;
    D.spur=undefined;cue(pilot,'screen','Spur Ghostshield: relay restored the shield to 50 %','blue');
  }
  // Dawnline: the first shot after three idle seconds
  if(has('focus')&&firing&&!D.wasFiring&&idleFor>=R.focus.idleSeconds){
    D.dawnUntil=S.clock+R.focus.windowSeconds;cue(pilot,'focus','Dawnline lens stack: focused first shot, +50 % damage','gold');
  }
  // Harmonic crystal core: light held through a patient silence is released with the first shot, free of capacitor cost
  if(has('crystalReactor')&&firing&&!D.wasFiring&&idleFor>=R.crystalReactor.idleSeconds&&ready(S,'crystalReactor')){
    start(S,'crystalReactor',R.crystalReactor.seconds);arm(S,'crystalReactor',R.crystalReactor.cooldown);
    cue(pilot,'crystalReactor','Harmonic crystal core: held light released, no capacitor cost for 3 s','good');
  }
  D.wasFiring=firing;
  if(firing)D.lastFire=S.clock;
  // Stillwater and the crystal core: no capacitor cost while their window is open
  if(owned.some(id=>R[id]?.freeFire&&on(S,id)))pilot.capacitor=pilotCapacitorMax(pilot);

  // Turn and speed bursts
  if(has('vernierJets')){
    const hard=Math.max(Math.abs(input.turn??0),Math.abs(input.look??0))>=R.vernierJets.hardInput;
    D.hardTurn=hard?(D.hardTurn??0)+dt:0;
    if(D.hardTurn>=R.vernierJets.holdSeconds&&ready(S,'vernierJets')){
      start(S,'vernierJets',R.vernierJets.seconds);arm(S,'vernierJets',R.vernierJets.cooldown);D.hardTurn=0;
      cue(pilot,'vernierJets','Hummingbird Verniers: hard-turn burst, +40 % turn for 2 s','blue');
    }
  }
  if(has('pivotJets')&&input.brake&&(pilot.speed??0)>=R.pivotJets.minSpeed&&ready(S,'pivotJets')){
    start(S,'pivotJets',R.pivotJets.seconds);arm(S,'pivotJets',R.pivotJets.cooldown);
    cue(pilot,'pivotJets',"Tugmaster's Pirouette: thruster flare, quick flip assist",'amber');
  }
  // Redshift: an incoming missile that loses its lock without hurting us
  if(has('drive-speed')){
    const incoming=new Set(world.shots.filter(shot=>shot.kind==='missile'&&shot.lockId===pilot.id&&shot.ownerId!==pilot.id).map(shot=>shot.id));
    const health=pilot.shield+pilot.armor+pilot.hull;
    if(D.incoming&&health>=D.health-1e-9&&[...D.incoming].some(id=>!incoming.has(id))&&ready(S,'drive-speed')){
      start(S,'drive-speed',R['drive-speed'].seconds);arm(S,'drive-speed',R['drive-speed'].cooldown);
      cue(pilot,'drive-speed','Redshift Drive Governor: lock broken, red-shifted wake, +15 % speed for 5 s','red');
    }
    D.incoming=incoming;D.health=health;
  }
  // Veil phase drive: a new hostile missile lock makes the drive slip out of phase (the Veil lattice rule, see traitVeiled)
  if(has('phaseDrive')){
    const locks=new Set(world.shots.filter(shot=>shot.kind==='missile'&&shot.lockId===pilot.id&&!world.pilots.has(shot.ownerId)).map(shot=>shot.id));
    if([...locks].some(id=>!D.locks?.has(id))&&ready(S,'phaseDrive')){
      start(S,'phaseDrive',R.phaseDrive.seconds);arm(S,'phaseDrive',R.phaseDrive.cooldown);
      cue(pilot,'phaseDrive','Veil phase drive: phase slip, hostiles and their missiles lose you for 4 s','violet');
    }
    D.locks=locks;
  }

  const turn=(on(S,'gimbalJets')?R.gimbalJets.turn:1)*(on(S,'vernierJets')?R.vernierJets.turn:1)*(on(S,'pivotJets')?R.pivotJets.turn:1);
  const pace=(on(S,'courierDrive')?R.courierDrive.speed:1)*(on(S,'drive-speed')?R['drive-speed'].speed:1);
  pilot.traitMods=pace!==1||turn!==1?{speed:pace,turn}:undefined;
  pilot.traitFx=owned.map(id=>describe(S,D,id,idleFor,firing));
  // Dispatch Burn is the second signature of the Imperial Dispatch Eight (houseDrive); it reports beside Slipstream.
  if(has('houseDrive')){
    const burning=pilot.overdrive===true&&D.burnFree>0;
    pilot.traitFx.push({id:'dispatchBurn',name:'Dispatch Burn',state:burning?'active':'ready',seconds:burning?Math.round(D.burnFree*10)/10:0});
  }
}
function describe(S,D,id,idleFor,firing){
  const rule=R[id]??{};
  let state,seconds=0;
  if(on(S,id)){state='active';seconds=S.until[id]-S.clock;}
  else if(id==='courierScreen'&&D.shimmer)state='active';
  else if(id==='sheathShield'&&D.mending)state='active';
  else if(id==='focus'&&(D.dawnUntil>S.clock))state='active';
  else if(id==='screen'&&D.spur){state='active';seconds=D.spur.until-S.clock;}
  else if(id==='capacitor')state=D.lifeline?'spent':'ready';
  else if(rule.cooldown&&!ready(S,id)){state='cooling';seconds=S.ready[id]-S.clock;}
  else if(rule.idleArmed)state=idleFor>=rule.idleSeconds&&!firing?'ready':'waiting';
  else state='ready';
  return {id,name:traitName(id),state,seconds:Math.round(seconds*10)/10};
}

// ---- multipliers read by other modules ---------------------------------------------------------------------------------------------------

/** unique-traits hook (flight-combat.serviceScreen): multiplier on shield recharge. */
export const traitRechargeFactor=pilot=>pilot.traits?.rechargeFactor??1;
/** unique-traits hook (flight.tick): multiplier on the capacitor recovery rate. */
export const traitCapacitorFactor=pilot=>pilot.traits?.capFactor??1;
/** unique-traits hook (overdrive.stepOverdrive): a new overdrive engagement starts the Imperial Dispatch Eight's free seconds (Dispatch Burn). */
export function traitOverdriveBegin(pilot){
  if(!hasTrait(pilot,'houseDrive'))return;
  stateOf(pilot).data.burnFree=R.dispatchBurn.freeSeconds;
  cue(pilot,'dispatchBurn','Imperial Dispatch Eight: Dispatch Burn, overdrive costs no energy for 2 s','amber');
}
/** unique-traits hook (overdrive.stepOverdrive): the part of dt the overdrive is billed for, after Dispatch Burn's free seconds. */
export function traitOverdrivePaid(pilot,dt){
  const D=pilot.traits?.data;
  if(!D||!(D.burnFree>0))return dt;
  const free=Math.min(dt,D.burnFree);
  D.burnFree-=free;
  return dt-free;
}
/** unique-traits hook (flight-combat): is a trait window with the `veil` rule open? Read wherever the Veil lattice mage tool is read. */
export function traitVeiled(pilot){
  const S=pilot?.traits;
  return Boolean(S&&pilot.account&&ownedTraits(pilot).some(id=>R[id]?.veil&&on(S,id)));
}
/** unique-traits hook (flight.stepPilotMotion): scale the speed limit and turn rates. Published as pilot.traitMods so the client predicts it. */
export function applyTraitMods(pilot){
  const mods=pilot.traitMods;
  if(!mods)return;
  if(mods.speed!==1)pilot.speedLimit*=mods.speed;
  if(mods.turn!==1){pilot.yawLimit*=mods.turn;pilot.pitchLimit*=mods.turn;pilot.rollLimit*=mods.turn;}
}
/** unique-traits hook (hyperspace.hyperLaneOfFit): Imperial Dispatch Eight's Slipstream adds to the beam speed of the lane traits. */
export function slipstreamTraits(traits,fit){
  if(fitHasUnique(fit,'houseDrive'))traits.beamSpeed=Math.round((traits.beamSpeed+houseDriveBeamSpeed)*1000)/1000;
  return traits;
}

// ---- damage hooks (flight-combat.applyHit) -------------------------------------------------------------------------------------------------

/**
 * Before damage is applied. Returns undefined when neither side has a trait, else {damage,absorbed,armor()}.
 * `damage` is the unscaled hit; `armor()` returns the scale for the part of the hit that reaches armour.
 */
export function traitHitBegin(target,weapon,source,damage){
  const attacker=source?.world&&source.attackerId!==undefined?source.world.pilots.get(source.attackerId):undefined;
  const targetOwned=target.account?ownedTraits(target):[],attackerOwned=attacker?.account&&attacker!==target?ownedTraits(attacker):[];
  if(!targetOwned.length&&!attackerOwned.length)return;
  const hit={damage,absorbed:false,attacker:attackerOwned.length?attacker:undefined,shieldBefore:target.shield,hullBefore:target.hull,
    owned:targetOwned};
  if(targetOwned.length){
    const S=stateOf(target);
    if(targetOwned.includes('latticeShield')&&target.maxShield>0&&target.shield>=target.maxShield-1e-6&&ready(S,'latticeShield')){
      arm(S,'latticeShield',R.latticeShield.cooldown);hit.absorbed=true;
      cue(target,'latticeShield','Grey Council Aegis: hit absorbed, shield flare','blue');
      return hit;
    }
    if(targetOwned.includes('ablativePlating')&&weapon.primitive==='guided_projectile')hit.armor=()=>{
      if(!ready(S,'ablativePlating'))return 1;
      arm(S,'ablativePlating',R.ablativePlating.cooldown);
      cue(target,'ablativePlating','Orion Yard Whipple Belt: plate shed, missile armour damage cut 75 %','amber');
      return R.ablativePlating.armorScale;
    };
  }
  if(hit.attacker){
    const D=stateOf(hit.attacker).data;
    if(D.dawnUntil>stateOf(hit.attacker).clock){hit.damage*=R.focus.scale;D.dawnUntil=0;}
  }
  return hit;
}
/** After damage: collapse and damage reactions of the target, kill credit of the attacker. `layer` is the first layer that lost points. */
export function traitHitEnd(hit,target,source,layer){
  if(hit.absorbed)return;
  const world=source?.world;
  if(hit.owned.length){
    const S=stateOf(target),D=S.data,has=id=>hit.owned.includes(id);
    if(layer){
      D.lastDamage=S.clock;
      if(D.spur){D.spur=undefined;cue(target,'screen','Spur Ghostshield: relay interrupted by a hit','warn');}
      if(has('gimbalJets')&&ready(S,'gimbalJets')){
        start(S,'gimbalJets',R.gimbalJets.seconds);arm(S,'gimbalJets',R.gimbalJets.cooldown);
        cue(target,'gimbalJets','Mothwing Crown: wing flare, +50 % turn for 2 s','blue');
      }
    }
    const collapsed=hit.shieldBefore>0&&target.shield<=0&&target.maxShield>0;
    if(collapsed&&has('compactScreen')&&ready(S,'compactScreen')){
      arm(S,'compactScreen',R.compactScreen.cooldown);
      target.shield=target.maxShield*R.compactScreen.restartFraction;target.shieldDelay=0;
      cue(target,'compactScreen','Orion Breakwater: collapsed shield restarted at 25 %','blue');
    }else if(collapsed){
      if(has('escortScreen')&&ready(S,'escortScreen')&&world){
        arm(S,'escortScreen',R.escortScreen.cooldown);
        let helped=0;
        for(const mate of world.pilots.values()){
          if(mate===target||!flying(mate)||!(mate.maxShield>0))continue;
          if(Math.hypot(mate.x-target.x,mate.y-target.y,mate.z-target.z)>R.escortScreen.range)continue;
          mate.shield=Math.min(mate.maxShield,mate.shield+R.escortScreen.shield);helped++;
          cue(mate,'escortScreen','Convoy Lantern from '+target.name+': amber pulse, +15 shield','amber');
        }
        cue(target,'escortScreen','Convoy Lantern: amber pulse sent to '+helped+' wingmate'+(helped===1?'':'s'),'amber');
      }
      if(has('houseReactor')&&ready(S,'houseReactor')){
        arm(S,'houseReactor',R.houseReactor.cooldown);start(S,'houseReactor',R.houseReactor.seconds);
        cue(target,'houseReactor','The Two Emperors: both cores feed the shield, recharge doubled for 5 s','amber');
      }
      if(has('screen')&&ready(S,'screen')){
        arm(S,'screen',R.screen.cooldown);D.spur={until:S.clock+R.screen.seconds};
        cue(target,'screen','Spur Ghostshield: relay restarting, a hit will interrupt it','blue');
      }
    }
  }
  if(hit.attacker&&hit.hullBefore>0&&target.hull<=0&&ownedTraits(hit.attacker).includes('regulator')){
    const S=stateOf(hit.attacker);
    if(ready(S,'regulator')){
      arm(S,'regulator',R.regulator.cooldown);start(S,'regulator',R.regulator.seconds);
      cue(hit.attacker,'regulator','Stillwater: kill recorded, no capacitor cost for 3 s','gold');
    }
  }
}

// ---- boarding hooks ----------------------------------------------------------------------------------------------------------------------------

/**
 * Cunningham Rescue Section. Called when a breach fails: returns true when the team is recovered. On the first failure (`open`) the ship
 * loses nothing and arms no charges; on the second it is left as a disabled wreck instead of scuttling (boarding.mjs sets the state).
 */
export function traitRescueSection(pilot,target,open=false){
  if(!hasTrait(pilot,'portMarines'))return false;
  const S=stateOf(pilot);
  if(!ready(S,'portMarines'))return false;
  arm(S,'portMarines',R.portMarines.cooldown);
  Object.assign(target,{disabled:true,boardingEndsAt:0,vx:0,vy:0,vz:0,speed:0,aggressor:null,alertSeconds:0});
  delete target.boardingPilotId;
  pilot.account.lawNotice=pilot.account.receipt='Boarding failed. Team recovered. '+target.name+
    (open?' loses nothing: send another team.':' stays a disabled wreck; no further boarding attempt.');
  cue(pilot,'portMarines','Cunningham Rescue Section: team recovered, '+(open?target.name+' can be boarded again':target.name+' is a salvageable wreck'),'good');
  return true;
}
/** G'Kar's Last Watch: one extra loot roll for the boarding pilot after a successful board, once per window. Runs after plunder(). */
export function traitPrizeCrew(world,target,pilot){
  if(!hasTrait(pilot,'regimeMarines'))return;
  const S=stateOf(pilot);
  if(!ready(S,'regimeMarines'))return;
  arm(S,'regimeMarines',R.regimeMarines.cooldown);
  const key=(target.prizeKey??target.id)+'|prize-crew';
  const gear=world.sealLoot?.(pilot,{defer:true,key,title:target.prizeTitle,destination:target.prizeDestination,family:'boarding',captainTier:target.captainTier,salvageRole:salvageRole(target),faction:target.fleetFaction??target.faction});
  let line='Prize crew: one extra loot roll';
  if(gear){
    const ledger=pilot.account.rewardLedger,claims=ledger.pending.filter(claim=>claim.key===key);
    ledger.pending=ledger.pending.filter(claim=>claim.key!==key);
    for(const claim of claims){
      target.lootManifest?.items.push({...claim.item,eligibleName:pilot.name,prizeCrew:true});
      if(target.lootOwners)target.lootOwners[claim.item.id]=pilot.legalId||pilot.id;
    }
    line+=': '+gear.rarity+' '+gear.name;
  }
  pilot.account.receipt+=' '+line+'.';
  pilot.account.lawNotice=pilot.account.receipt;
  cue(pilot,'regimeMarines',"G'Kar's Last Watch · "+line,'gold');
}
/** Latchkey Breach Guidance: the first hatch survey of a target counts double. Extra boarding points for `readings` surveys taken. */
export function traitSurveyBonus(pilot,readings){
  return readings>=1&&pilot&&hasTrait(pilot,'plunder-chance')?R['plunder-chance'].extraPoints:0;
}
export function traitSurveyScan(pilot,target){
  if(target.hatchBearings?.length===1&&hasTrait(pilot,'plunder-chance'))
    cue(pilot,'plunder-chance','Latchkey: first survey counted double, +'+R['plunder-chance'].extraPoints+' boarding points','gold');
}
