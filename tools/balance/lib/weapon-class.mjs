// Maps any weapon id of the playtest log (stock, boosted or rolled) to its base weapon and an aim class, using the real weapon table.
//   stock    rangerNeutron, lumen, pulse, rail
//   boosted  laserHead_r2_fr65Weapon, railgun_r1_fr190Weapon
//   rolled   laserHead_u_m1024_fr50_cc95_fd120_rg125_fl200Weapon   (<base>_u_<modifiers...>Weapon; the unique grade carries a roll id m<n>)
// Classes: beam, heavyBeam (medium/heavy aim class or held beams), pulse (plain projectiles), burst (burst projectiles that are not point defence),
// kinetic (charged projectiles: rail and coil guns), guided (missiles), pointDefence (auto-fired, excluded from aim fitting).
// An id the tables cannot resolve is {known:false, reason}; it is reported by the calibrator and never guessed.
import {weapons} from '../../../packages/sim/flight-content.mjs';
import {parseAffixedId} from '../../../packages/sim/item-affixes.mjs';
import outfitCatalog from '../../../packages/sim/outfit-catalog.json' with {type:'json'};

export const AIM_CLASSES=Object.freeze(['beam','heavyBeam','pulse','burst','kinetic']);
export const classLabels=Object.freeze({beam:'beam',heavyBeam:'heavy beam',pulse:'pulse',burst:'burst',kinetic:'kinetic',guided:'guided',pointDefence:'point defence'});
// A graded id is the engine's own grammar (item-affixes parseAffixedId) once the Weapon suffix is gone. An id that looks graded (_u / _r1 token) but
// does not parse is mis-shaped and reported unknown rather than mapped to a base.
const LOOKS_GRADED=/_(?:u|e|r\d)(?:_|$)/;
const stripWeapon=id=>id.endsWith('Weapon')?id.slice(0,-6):id;

/** The base weapon of an id: a rolled or boosted id loses its grade and modifiers; a stock id is its own base. */
export function baseWeaponId(id){
  if(typeof id!=='string')return null;
  const profile=lookup(id);
  if(profile?.baseWeaponId)return profile.baseWeaponId;
  const stripped=stripWeapon(id),parsed=parseAffixedId(stripped);
  if(parsed)return parsed.baseId;
  return LOOKS_GRADED.test(stripped)?null:id;
}
function lookup(id){
  try{return weapons[id];}catch{return undefined;}
}
/** The weapon profile of an id, falling back to the base weapon (and the outfit that carries it) when the exact rolled id is not resolvable. */
function profileOf(id,base){
  return lookup(id)??lookup(base)??lookup(base+'Weapon')??(outfitCatalog[base]?.weapon?lookup(outfitCatalog[base].weapon):undefined);
}
/** {id, base, cls, primitive, pointDefence, aimFit, known:true} or {id, known:false, reason}. */
export function classifyWeapon(id){
  const base=baseWeaponId(id);
  if(base===null)return {id,base:null,known:false,reason:'mis-shaped graded id '+id+' (does not parse as an affixed id)'};
  const profile=profileOf(id,base);
  if(!profile)return {id,base,known:false,reason:'no weapon profile for '+id+(base&&base!==id?' (base '+base+')':'')};
  const {primitive}=profile;
  let cls;
  if(profile.pointDefense)cls='pointDefence';
  else if(primitive==='guided_projectile')cls='guided';
  else if(primitive==='beam')cls=profile.aimClass==='heavy'||profile.aimClass==='medium'||profile.heldBeam?'heavyBeam':'beam';
  else if(primitive==='charged_projectile')cls='kinetic';
  else if(primitive==='burst_projectile')cls='burst';
  else if(primitive==='projectile')cls='pulse';
  else return {id,base,known:false,reason:'unrecognised primitive '+primitive+' for '+id};
  return {id,base,cls,primitive,pointDefence:cls==='pointDefence',aimFit:AIM_CLASSES.includes(cls),known:true};
}
