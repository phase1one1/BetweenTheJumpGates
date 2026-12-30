// Fleet weapon and hull tables, rosters, gate slots and contact counts shared by faction-fleet.mjs and fleet-ops.mjs (split from faction-fleet.mjs, code moved unchanged).
import {scoutMouth} from './shadow-scout.mjs';
import {darkShipMuzzle} from './dark-ship.mjs';
import {galleryGuns} from './gallery-ships.mjs';
import {vortexSeconds} from './jump-timing.mjs';
import {rateAccelerator} from './accelerator-rating.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {trafficSeed as hash} from './npc-pilots.mjs';
import {chooseShape,formationSlots,fighterHulls,cruiseMotionProfile} from './formations.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {capitalScale,hullSpatialScale,isCapitalHull} from './capital-hulls.mjs';
import {battlecrabMuzzle} from './shadow-vessel.mjs';
import {planetKillerEmitters} from './shadow-planet-killer.mjs';
import {octurionTurrets} from './octurion.mjs';
import {maximusTurretSeat,maximusWingGunMuzzle} from './maximus.mjs';
import {npcWeaponCost} from './npc-energy.mjs';
import {novaGunMounts,novaLaunchMounts} from './nova-layout.mjs';
import {olympusGunMounts} from './olympus-layout.mjs';
import {thunderboltGunMounts} from './thunderbolt-layout.mjs';
import {fighterMuzzle} from './shadow-fighter-layout.mjs';
import {vorlonFighterMuzzles} from './vorlon-ships.mjs';
import {sunHawkPlasmaMounts} from './sun-hawk.mjs';
const shot=(name,damage,color,cooldown,speed,damageType='particle')=>({
  name,primitive:'projectile',damageType,damage,color,cooldown,speed,energyCost:0,
  range:1440,fullRange:720,endDamage:.65,radius:1.1,
});
// A range override extends the maximum without moving the falloff knee. For sustained beams, cooldown is the whole
// cycle and damage is spread over beamSeconds. beamTurnRate is how fast the beam follows its target in radians per second.
const beam=(name,damage,color,cooldown,knee,options)=>({
  name,primitive:'beam',damageType:'thermal',damage,color,cooldown,range:Math.round(knee*2.5),energyCost:0,
  fullRange:knee*.55,falloffRange:knee,falloffDamage:.45,endDamage:.10,radius:.62,flashSeconds:.20,
  ...options,
});

// A slow single pulse held for a short burn (owner 2026-12-05): same damage and cycle, delivered over beamSeconds so the
// pilot can drag the beam onto the target. aimClass sets the hit width (beam-aim.mjs).
const heldPulse=aimClass=>({beamSeconds:.4,beamTurnRate:1.2,aimClass});

// shot/beam leave energyCost at 0; the real cost is filled in below from the
// player-catalog analogue of each weapon (npc-energy.mjs).
const unpricedFleetWeapons={
  furyPulse:shot('Starfury pulse cannon',13,'#ffad65',.85,790),
  fraziParticle:shot('Frazi particle gun',17,'#ffc373',.94,700),
  sentriParticle:shot('Sentri particle gun',8,'#f7a573',.86,910),
  nialFusion:shot('Nial fusion cannon',10,'#80ddff',.92,850),
  rangerPatrolNeutron:beam('White Star forward neutron beam',60,'#9ef5dd',5.4,1550,{beamSeconds:2.5,beamTurnRate:.45,aimClass:'heavy'}),
  omegaLaser:beam('Omega heavy laser cannon',26,'#ff9b68',3.9,1880,{range:7050}),
  // Babylon 5 uses its own beam color and long-range, low-damage pulse battery.
  b5GridLaser:beam('Babylon 5 grid laser',26,'#ff302e',3.9,1880,{range:7050}),
  b5GridHeavyLaser:beam('Babylon 5 heavy grid laser',30,'#ff302e',4.5,1900,{range:7125}),
  b5GridPulse:{...shot('Babylon 5 twin pulse cannon',6,'#ffbc70',3,1250),range:4100,fullRange:3100},
  // Earthforce destroyer rebuilt with Shadow technology (chapter 4.3, plan docs/plans/chapters/ch4-civil-war.md): the Omega's beam, heavier, in purple.
  hybridSpinal:beam('Hybrid spinal beam',30,'#c07bff',4.6,1980),
  // Nova: many light heavy-plasma guns (22 seats, a salvo of six per cycle); each bolt is a fraction of an Omega beam and
  // reaches only the default 1.44 km projectile range, against the Omega laser's 7.05 km.
  novaPlasma:shot('Nova heavy plasma cannon',6,'#ffa557',3,720,'blast'),
  hyperionPulse:shot('Hyperion medium pulse cannon',17,'#ffbc70',1.2,740),
  // Olympus corvette (2026-12-04): twin bow pulse cannons and a side cannon, a little heavier than the Hyperion's bow guns.
  olympusPulse:shot('Olympus pulse cannon',18,'#ffbc70',1.1,760),
  // SA-26 Thunderbolt: one chin cannon that hits harder and cycles faster than a Starfury's wing pulse.
  thunderboltPulse:shot('Thunderbolt chin pulse cannon',22,'#ffad65',.75,820),
  artemisRail:rateAccelerator({...shot('Artemis railgun',25,'#fff0b3',2.35,7690,'penetrator'),
    primitive:'charged_projectile',chargeSeconds:.55,range:7500}),
  gquanLaser:beam("G'Quan heavy laser cannon",24,'#d4fe80',4.2,1860,{range:6975}),
  tlothPlasma:shot("T'Loth heavy plasma cannon",15,'#ffa557',1.6,680,'blast'),
  thentusLaser:beam('Thentus medium laser',22,'#c9fd82',2,1380,{range:5175}),
  dagkarMissile:{...shot("Dag'Kar shipkiller missile",36,'#ffb363',4.2,790,'blast'),
    primitive:'guided_projectile',range:6384,fullRange:2400,endDamage:.85,turnRate:.86,
    acquisitionCos:.84,lockSeconds:.5,armingRange:34,interceptHealth:1},
  capitalMissile:{...shot('Heavy capital guided missile',27,'#ffb363',10,650,'blast'),
    primitive:'guided_projectile',range:4788,fullRange:1850,endDamage:.8,turnRate:.9,
    acquisitionCos:.88,lockSeconds:.9,armingRange:180,interceptHealth:2},
  octurionLaser:beam('Octurion heavy battle laser',30,'#ffbd76',4.5,1900,{range:7125}),
  // Heavy forward plasma gun (loadout plan 2026-11-28): about 55 damage out to 2.6 km; the light ion turrets are in npc-loadouts.json.
  vorchanPlasma:{...shot('Vorchan plasma accelerator',55,'#ff9461',4.2,900,'blast'),range:2600,fullRange:1300},
  maximusArray:shot('Maximus twin particle array',13,'#ffcf85',1.52,804),
  sharlinNeutron:beam('Sharlin neutron cannon',30,'#66defe',4.6,2040,heldPulse('heavy')),
  tinashiFusion:shot('Tinashi fusion cannon',18,'#99eaff',1.7,830),
  torothaFusion:beam('Torotha fusion cannon',16,'#a1ecff',2.8,1350,heldPulse('medium')),
  corsairGun:shot('Salvaged particle cannon',11,'#ff995e',1.3,590),
  championFreighterGun:shot('Reinforced freighter defense array',15,'#ffc078',1.35,780),
  jackalRepeater:shot('Overwound particle repeater',15,'#ff934f',1.05,750),
  spurInduction:shot('Drillworks induction gun',21,'#c4defa',1.52,810,'impact'),
  shadowRay:beam('Scout cutting beam',18,'#dd74f4',2.7,1620),
  // Dark ship (chapter 5): the scout's cutting beam, a little heavier and longer-reaching for a medium warship, in a cold green-white.
  darkShipBeam:beam('Dark ship cutting beam',22,'#b4f0c4',3.2,1750),
  // The scout's cutting beam scaled for a fighter: a shorter cycle and a longer reach than a Starfury's pulse.
  shadowFighterRay:beam('Shadow fighter cutting beam',24,'#dd74f4',1.8,1560),
  shadowSlicer:beam('Shadow vessel slicer beam',90,'#ed73ff',5.2,2250,{beamSeconds:1,beamTurnRate:.4,aimClass:'heavy'}),
  // Both under the 25 % one-shot ceiling at every captain tier (npc-damage-ceiling.test.mjs).
  vorlonFighterBeam:beam('Vorlon fighter energy beam',30,'#f4f09a',3.2,1500,heldPulse('medium')),
  vorlonTransportBeam:beam('Vorlon transport energy beam',30,'#f8f2a8',4.6,1900,heldPulse('heavy')),
  mageLance:beam('Techno-mage lance',18,'#c9a6ff',3.2,1700),
  sunHawkPlasma:shot('Sun-Hawk medium plasma cannon',18,'#ffb14e',1.7,700,'blast'),
  // Earth defence-grid platform (grid-satellite.mjs): a guided missile with the same projectile and intercept rules as every other missile.
  gridMissile:{...shot('Defence platform missile',26,'#9fd8ff',5.5,640,'blast'),primitive:'guided_projectile',range:5320,fullRange:2000,endDamage:.85,turnRate:.9,
    acquisitionCos:.84,lockSeconds:.5,armingRange:60,interceptHealth:1},
};
export const fleetWeapons=Object.freeze(Object.fromEntries(Object.entries(unpricedFleetWeapons).map(([id,weapon])=>
  [id,{...weapon,energyCost:npcWeaponCost(id,weapon)}])));

// Socket positions use the flight meshes' forward +Z frame, in metres.
// Fire control cycles through the sockets in order, pairing capital emitters.
const axial=(name,x,y,z)=>[{id:name,offset:[x,y,z]}];
const wings=(name,x,y,z)=>[{id:'starboard-'+name,offset:[x,y,z]},{id:'port-'+name,offset:[-x,y,z]}];
// Defensive hardpoints on armed freighters.
export const freighterDefenseMounts=Object.freeze({
  cargo:wings('defense',5,6,31),
  // Alongside the bridge on top of the bow disc (bulk-freighter-layout.mjs).
  'bulk-freighter':wings('defense',6,2,40),
});
export const fit=(name,weapon,hull,armor,shield,...banks)=>Object.freeze({name,weapon,hull,armor,shield,battery:banks.flat()});
export const capital=(id,name,weapon,hull,armor,shield,...banks)=>Object.freeze({...fit(name,weapon,hull,armor,shield,...banks),
  salvoSize:2,battery:banks.flat().map(bank=>({...bank,offset:bank.offset.map(v=>v*capitalScale(id))}))});
const scaledMounts=(id,mounts,units=capitalScale(id))=>mounts.map(mount=>({...mount,offset:mount.offset.map(v=>v*units*hullSpatialScale(id))}));
// Each physical launcher has its own reserve and cycle.
const capitalRack=(id,weapon,mountMagazine,cooldown,mounts)=>Object.freeze({weapon,
  magazine:mountMagazine*mounts.length,mountMagazine,cooldown,mounts:scaledMounts(id,mounts)});
const baseFits={
  // Class review 2026-11-28 (docs/reviews/class-review-20261128.md): starfury x0.8, frazi x0.7, nial x0.5, artemis x0.85, vorchan x0.65, thentus x0.75 health.
  starfury:fit('Starfury','furyPulse',64,21,19,wings('pulse',1.15,-.9,3.65)),
  // Psi Corps black-ops Starfury (hyperspace sites, 2026-12-04): the Starfury's hull, armour, shield and pulse guns, plus a missile rack
  // (npc-loadouts.json). The client draws it with the Psi Corps livery (apps/client/scene.js, starfury-livery.js).
  'psi-starfury':fit('Psi Corps Starfury','furyPulse',64,21,19,wings('pulse',1.15,-.9,3.65)),
  frazi:fit('Frazi fighter','fraziParticle',67,25,13,wings('gun',3.2,.1,8.1)),
  sentri:fit('Sentri fighter','sentriParticle',76,27,28,wings('gun',3.6,-.13,1.52)),
  nial:fit('Nial fighter','nialFusion',42,12,19,axial('keel',-1.949,-1.125,2.24)),
  'white-star':Object.freeze({...fit('White Star','rangerPatrolNeutron',290,175,240,axial('forward-emitter',0,-1,29.8)),ownJumpPoint:true}),
  // Omega mounts sit on the canon hull (apps/client/omega.js, 2026-12-04): prow = twin cheek-gun muzzles, cheek and
  // aft-cheek = bow flanks, racks = drum flank. Fighter bays stay launch points clear of the hull, abeam the drum.
  omega:Object.freeze({...capital('omega','Omega destroyer','omegaLaser',680,360,320,wings('prow',8.7,.1,84.7),wings('cheek',7.7,2.1,70),wings('aft-cheek',7.7,2.1,62)),
    secondaryRack:capitalRack('omega','capitalMissile',2,10,[
      {id:'port-capital-rack',offset:[-9.6,6,20.6]},{id:'starboard-capital-rack',offset:[9.6,6,20.6]},
    ]),
    fighterComplement:Object.freeze({hullId:'starfury',maxLaunches:2,launchMounts:scaledMounts('omega',[
      {id:'port-fighter-bay',offset:[-45,0,20.6]},{id:'starboard-fighter-bay',offset:[45,0,20.6]},
    ])}),
  }),
  // Omega-hybrid (chapter 4.3): the Omega's mounts and racks with a tougher hull and a heavier spinal beam. The client draws the Omega
  // until the black organic re-skin lands (separate visual task).
  'omega-hybrid':Object.freeze({...capital('omega-hybrid','Hybrid destroyer','hybridSpinal',760,240,200,wings('prow',8.7,.1,84.7),wings('cheek',7.7,2.1,70),wings('aft-cheek',7.7,2.1,62)),
    secondaryRack:capitalRack('omega-hybrid','capitalMissile',2,10,[
      {id:'port-capital-rack',offset:[-9.6,6,20.6]},{id:'starboard-capital-rack',offset:[9.6,6,20.6]},
    ]),// no fighter complement: the battle's hull count is the mission's (plan budget)
  }),
  // Nova (apps/client/nova.js, nova-layout.mjs, 2026-12-04): the Omega's predecessor, a gun platform with no main beam. All 22
  // twin-barrel muzzle seats cycle six at a time. The model is authored in base metres (capitalScale 1).
  nova:Object.freeze({...capital('nova','Nova dreadnought','novaPlasma',600,320,280,novaGunMounts),salvoSize:6,
    fighterComplement:Object.freeze({hullId:'starfury',maxLaunches:2,launchMounts:scaledMounts('nova',novaLaunchMounts)}),
  }),
  // Hyperion mounts sit on the canon hull (apps/client/hyperion.js, 2026-12-04): prow = the outer bow-top barrels'
  // muzzles, upper = the dorsal turret's twin barrels.
  // Olympus mounts sit on the model (apps/client/olympus.js, olympus-layout.mjs, 2026-12-04): the main battery is the twin bow
  // barrels' muzzles and the port side cannon; the pod turrets and missile racks are in npc-loadouts.json.
  olympus:fit('Olympus corvette','olympusPulse',330,160,0,olympusGunMounts.slice(0,3)),
  // Thunderbolt: heavier than a Starfury (hull 64, armor 21, shield 19) and better armed, turning more slowly (npc-hull-performance.json).
  thunderbolt:fit('Thunderbolt','thunderboltPulse',92,30,26,thunderboltGunMounts),
  // Shadow fighter (shadow-fighter-layout.mjs): its one weapon port is the muzzle.
  'shadow-fighter':fit('Shadow fighter','shadowFighterRay',120,60,0,axial('port',...fighterMuzzle)),
  hyperion:fit('Hyperion cruiser','hyperionPulse',480,230,0,wings('prow',1.24,3.79,46.9),wings('upper',.55,7.03,33.9)),
  // Artemis rail mounts sit on the hull (apps/client/artemis.js, 2026-12-04): the twin bow barrels' muzzles.
  artemis:fit('Artemis heavy frigate','artemisRail',251,126,0,wings('rail',6.74,-1.47,43.89)),
  gquan:Object.freeze({...fit("G'Quan cruiser",'gquanLaser',650,330,300,wings('upper',5,1.73,94),wings('lower',9,-1.73,87)),salvoSize:2,
    secondaryRack:capitalRack('gquan','capitalMissile',2,10,[
      {id:'port-capital-rack',offset:[-66,0,-46]},{id:'starboard-capital-rack',offset:[66,0,-46]},
    ]),
    fighterComplement:Object.freeze({hullId:'frazi',maxLaunches:2,launchMounts:scaledMounts('gquan',[
      {id:'port-fighter-bay',offset:[-82,0,-55]},{id:'starboard-fighter-bay',offset:[82,0,-55]},
    ])}),
  }),
  // T'Loth mounts sit on the canon hull (apps/client/tloth.js, 2026-12-04): the muzzles of the two twin-barrel bow guns on
  // each blade, prow = the lower guns, dorsal = the upper guns.
  tloth:fit("T'Loth assault ship",'tlothPlasma',490,285,0,wings('prow',21.8,-6.3,62.7),wings('dorsal',21.8,6.3,62.7)),
  // Thentus mounts sit on the miniature hull (apps/client/thentus.js, 2026-12-04): the muzzles of the two guns lying
  // forward between the hull and the blades.
  thentus:fit('Thentus frigate','thentusLaser',199,92,30,wings('pincer',5.6,-.9,-1.8)),
  // mainMagazine: a guided-missile main gun is a finite magazine (8 rounds); the empty ship falls back to its light turrets.
  dagkar:Object.freeze({...fit("Dag'Kar missile frigate",'dagkarMissile',270,140,30,wings('rack',2.2,0,11.8)),mainMagazine:8}),
  octurion:Object.freeze({...fit('Octurion battleship','octurionLaser',850,425,460,
    ...octurionTurrets.map(([x,y,z],i)=>wings('battery-'+(i+1),x,y,z+9.2))),salvoSize:2,
    secondaryRack:capitalRack('octurion','capitalMissile',2,14,[
      {id:'port-capital-rack',offset:[-38,-2,8]},{id:'starboard-capital-rack',offset:[38,-2,8]},
    ])}),
  vorchan:fit('Vorchan warship','vorchanPlasma',221,111,31,wings('rail',3.1,-1.05,42.8)),
  // Maximus mounts sit on the reference-built hull (apps/client/maximus.js, 2026-12-04): array = the forward guns on
  // the wings' straight edge (muzzles), waist = the forward turret dome's flanks.
  maximus:fit('Maximus defense frigate','maximusArray',263,126,48,wings('array',...maximusWingGunMuzzle),wings('waist',...maximusTurretSeat)),
  sharlin:Object.freeze({...capital('sharlin','Sharlin warcruiser','sharlinNeutron',700,320,510,axial('central',0,0,73),wings('upper',5.3,10,74),wings('lower',5.3,-10,74)),
    ownJumpPoint:true,
    // No guided missiles: Minbari warships use beams only (loadout plan 2026-11-28); the heavy neutron group is in npc-loadouts.json.
  }),
  // Tinashi mounts sit on the canon hull (apps/client/tinashi.js, 2026-12-04): the inner barrel muzzle of the twin-barrel
  // mount block on each ventral fin (the only guns 3q-01 and 3q-02 show).
  tinashi:fit('Tinashi frigate','tinashiFusion',420,180,92,wings('fusion',12.53,-30.13,-5.7)),
  // The Torotha's fusion cannon fires from its rounded nose tip (apps/client/torotha.js, 2026-12-04).
  torotha:fit('Torotha assault frigate','torothaFusion',255,106,75,axial('median',0,0,37)),
  // Civilian freighters carry a modest shield (owner 2026-12-05): it buys an escort time to answer, and does not make a ward safe.
  cargo:fit('Cargo freighter',null,160,55,45),
  'bulk-freighter':fit('Bulk freighter',null,370,115,100),
  // The scout's ray fires from the snout tip between its jaws (apps/client/shadow-scout.js, 2026-12-04).
  'shadow-scout':fit('Shadow scout','shadowRay',285,106,0,axial('cutter',...scoutMouth)),
  // Dark ship (dark-ship.mjs, apps/client/dark-ship.js): a medium warship (White Star and Vorchan class hull, a light shield),
  // used in chapter 5 and local route battles. No navy table, shipyard or regular traffic roll.
  'dark-ship':fit('Dark ship','darkShipBeam',300,140,70,axial('cutter',...darkShipMuzzle)),
  'shadow-vessel':fit('Shadow vessel','shadowSlicer',1120,660,0,axial('slicer',...battlecrabMuzzle)),
  // NPC-only story hull (never sold); story copies spawn invulnerable. Canon defences: short-range beams at the control junction.
  'shadow-planet-killer':fit('Shadow planet-killer','shadowRay',6000,3000,0,
    planetKillerEmitters.map((offset,i)=>({id:'control-beam-'+(i+1),offset}))),
  // The Earth President's ship (earthforce-one.mjs): NPC-only and unarmed; story copies spawn invulnerable and only a scripted loss ends one.
  // A free-floating freight crate: no drive and no crew. A mission anchors it and may have a pilot scan it.
  'cargo-crate':fit('Cargo crate',null,60,20,0),
  // Buildings on a planet (ground-building.mjs): the first is drawn by its landing site.
  'ground-building':fit('Building',null,220,60,0),
  'roof-lamp':fit('Signal lamp',null,20,0,0),
  'rescue-roof':fit('Roof with people on it',null,220,60,0),
  'ground-house':fit('House',null,60,20,0),
  'signal-mast':fit('Signal mast',null,150,60,0),
  // A drifting piece of a battlecrab (shadow-vessel.mjs): no drive, no crew, no guns. A mission has a pilot scan it.
  'shadow-wreck':fit('Shadow ship wreckage',null,600,400,0),
  // Torn pieces of an Earth ship (earth-wreck.mjs): no drive, no crew, no guns. A mission places them and may have a pilot scan them.
  'earth-wreck-disc':fit('Torn disc section',null,600,400,0),
  'earth-wreck-hull':fit('Torn hull section',null,600,400,0),
  'earth-wreck-engine':fit('Torn engine section',null,600,400,0),
  'earthforce-one':fit('Earthforce One',null,2600,1100,700),
  // The unnamed raiders of "A View from the Gallery" (gallery-ships.mjs). Story spawns only: never sold, taken as a prize or met in traffic.
  // Scout: hull and armour between a Nial and a Starfury, a slightly better shield than either; one light gun in two pods.
  'gallery-scout':fit('Unidentified scout','sentriParticle',54,16,24,galleryGuns.scout.map((offset,i)=>({id:'shoe-gun-'+(i+1),offset}))),
  // Breacher: between a Salt Jackal and a Thentus, most of it armour, because it has to arrive; one twin gun.
  'gallery-breacher':fit('Unidentified boarding craft','corsairGun',150,95,15,galleryGuns.breacher.map((offset,i)=>({id:'brow-gun-'+(i+1),offset}))),
  // Carrier: between a T'Loth and a G'Quan. The eye and the two shoe guns of the first hoop fire in turn; its turrets are in npc-loadouts.json.
  'gallery-carrier':Object.freeze({...fit('Unidentified warship','omegaLaser',580,300,160,galleryGuns.carrier.map((offset,i)=>({id:['eye','starboard-shoe','port-shoe'][i],offset}))),ownJumpPoint:true}),
  'salt-jackal':fit('Salt Jackal corsair','corsairGun',110,65,0,axial('chin',0,0,12)),
  // Vorlon hulls (vorlon-ships.mjs). Story set-piece copies are spawned invulnerable; the planet-killer's weapon is scripted.
  'vorlon-fighter':fit('Vorlon fighter','vorlonFighterBeam',150,95,150,axial('lance',...vorlonFighterMuzzles.lance)),
  // The transport flies tentacles first; its beam leaves the front of the lobe bundle.
  'vorlon-transport':fit('Vorlon transport','vorlonTransportBeam',620,380,520,axial('bow',0,0,22)),
  'vorlon-planet-killer':fit('Vorlon planet-killer',null,9000,4500,6000),
  // Canon hulls a story mission may spawn as set pieces (always with the invulnerable flag; mission-graph.mjs).
  technomage:fit('Techno-mage transport','mageLance',150,70,140,axial('nose',0,-.6,17.3)),
  'sun-hawk':fit('Sun-Hawk','sunHawkPlasma',520,260,150,...sunHawkPlasmaMounts.map(({id,offset})=>[{id,offset}])),
  // Earth defence-grid platform (grid-satellite.mjs, chapter 4.4): no drive, a medium warship's hull and shield, two missile racks and a
  // point-defence gun (npc-loadouts.json). Story spawns only, always hostile and anchored; never invulnerable, never `killableBy`.
  // Starboard keeps the original magazine. The port launcher cycles separately as a forward group in npc-loadouts.json.
  'grid-satellite':Object.freeze({...fit('Defence platform','gridMissile',420,200,180,axial('starboard-rack',5,0,10)),mainMagazine:16}),
};
// Main batteries above are already in base metres, including capital()'s unit conversion.
// Racks and launch decks convert from design units directly in scaledMounts.
// Hulls of peoples nobody in the game can name. A hostile mission ship on one, with no `faction` of its own, is of the side 'unknown', not an outlaw.
export const unknownHulls=new Set(['gallery-scout','gallery-breacher','gallery-carrier','dark-ship']);
export const fleetFits=Object.freeze(Object.fromEntries(Object.entries(baseFits).map(([id,base])=>
  [id,hullSpatialScale(id)===1?base:Object.freeze({...base,battery:scaledMounts(id,base.battery,1)})])));
export const navies=trafficRules.navies;
export const factionNames={earth:'EarthForce',narn:'Narn',centauri:'Centauri',minbari:'Minbari',rangers:'Ranger',
  drazi:'Drazi',shadow:'Shadow',vorlon:'Vorlon'};
const fighters=fighterHulls;
const hullHalfWidths=new Map(Object.keys(fleetFits).map(hullId=>[
  hullId,Math.max(...shipBoxes({hullId}).map(({x,hx})=>Math.abs(x)+hx)),
]));
export function charterRandom(identity){
  let seed=hash(trafficRules.seed+'|'+identity);
  return ()=>{
    seed=(seed+0x6d2b79f5)>>>0;
    let mixed=Math.imul(seed^(seed>>>15),seed|1);
    mixed^=mixed+Math.imul(mixed^(mixed>>>7),mixed|61);
    return ((mixed^(mixed>>>14))>>>0)/4294967296;
  };
}

// A navy role table entry is a weight, or {weight,fromYear}: the hull joins the roll once the campaign year reaches fromYear.
// A year-gated hull is never rolled when the year is unknown. A table with no eligible entry falls back to its first hull.
export const tableWeight=entry=>typeof entry==='number'?entry:entry?.weight??0;
export function eligibleWeights(table,year){
  const open=Object.fromEntries(Object.entries(table).filter(([,entry])=>
    typeof entry==='number'||!(entry?.fromYear>0)||(Number.isFinite(year)&&year>=entry.fromYear))
    .map(([id,entry])=>[id,tableWeight(entry)]));
  return Object.values(open).some(weight=>weight>0)?open:{[Object.keys(table)[0]]:1};
}

export function weighted(weights,random){
  const entries=Object.entries(weights);
  let roll=random()*entries.reduce((total,[,weight])=>total+weight,0);
  return entries.find(([,weight])=>(roll-=weight)<0)[0];
}

export function navyHull(faction,role,random,year){
  const navy=navies[faction] ?? navies.earth;
  if(typeof navy[role]==='string')return navy[role];
  // A table with one eligible hull rolls nothing, so a year-gated entry that is not open yet leaves the random stream as it was.
  const open=eligibleWeights(navy[role],year),ids=Object.keys(open);
  return ids.length===1?ids[0]:weighted(open,random);
}

// Retired hull ids and the hull that took their place (owner 2026-12-04: the Primus had no reference model; the Octurion is the one
// Centauri capital). Every place that makes a ship from a hull id passes it through currentHullId, so an old save or pinned mission
// definition that still names a retired hull spawns the current one. The save migration rewrites stored ships (save-migrations.mjs).
export const retiredHullIds=Object.freeze({primus:'octurion'});
export const currentHullId=hullId=>Object.hasOwn(retiredHullIds,hullId)?retiredHullIds[hullId]:hullId;

export function member(id,retiredOrCurrentHullId,displayName) {
  const hullId=currentHullId(retiredOrCurrentHullId),fit=fleetFits[hullId], kind=fit.weapon ? 'escort' : 'freighter';
  return {id,hullId,name:displayName,kind,x:0,y:0,z:0,yaw:0,pitch:0,
    maxHull:fit.hull,hull:fit.hull,maxArmor:fit.armor,armor:fit.armor,maxShield:fit.shield,shield:fit.shield};
}

// The tight slots a group keeps while passing through the gate mouth (unchanged: the gate is narrow).
function gateSlotFor(wave,i) {
  const craft=wave.members[i];
  if(i===0)return {gateX:0,gateY:0};
  if(fighters.has(craft.hullId)){
    const n=wave.members.slice(1,i).filter(peer=>fighters.has(peer.hullId)).length;
    const side=n%2?-1:1;
    const large=isCapitalHull(wave.members[0].hullId);
    return {gateX:side*(large?76:34),gateY:n>=2?-58:58};
  }
  const n=wave.members.slice(1,i).filter(peer=>!fighters.has(peer.hullId)).length;
  const side=n%2 ? 1 : -1;
  const hullSpacing=hullHalfWidths.get(wave.members[0].hullId)+hullHalfWidths.get(craft.hullId);
  return {gateX:side*(hullSpacing+10),gateY:n>=2?-54:0};
}

// Cruise slots come from the wave's formation: a shape (wedge, line abreast, echelon, or an escort screen around a freighter) with
// spacing scaled by hull class. Cached per wave and rebuilt only when its hull list changes.
const formationCache=new WeakMap();
// The cache is valid while every member keeps its id and hull; compared member by member, with no per-call string or array.
const sameMembers=(cached,members)=>cached.ids.length===members.length && members.every((craft,n)=>cached.ids[n]===craft.id && cached.hulls[n]===craft.hullId);
export function slotFor(wave,i) {
  let cached=formationCache.get(wave);
  if(!cached || !sameMembers(cached,wave.members)){
    const hulls=wave.members.map(craft=>craft.hullId),ids=wave.members.map(craft=>craft.id);
    const seed=hash(wave.id),shape=chooseShape(hulls,seed),gate=hulls.map((_,n)=>gateSlotFor(wave,n));
    cached={ids,hulls,shape,gate,slots:formationSlots(hulls,shape,seed,gate.map(slot=>Math.sign(slot.gateX)),true),
      motion:wave.members.map(craft=>cruiseMotionProfile(hash(craft.id)))};
    formationCache.set(wave,cached);
    wave.shape=shape;
  }
  const slot=cached.slots[i] ?? {x:0,y:0,t:0};
  return {cruiseX:slot.x,cruiseY:slot.y,cruiseT:slot.t,motion:cached.motion[i],...cached.gate[i]};
}

const fighterLead=1.5; // moved here from faction-fleet.mjs (its only use is wingDelay)
// departureAt + vortexSeconds, as faction-fleet.mjs derives it from the same traffic rules.
export const waveDuration=trafficRules.visitSeconds+vortexSeconds;
export const hasFighters=wave=>wave.members.some(peer=>fighters.has(peer.hullId));
export function wingDelay(wave,craft,fighterWave=hasFighters(wave)) {
  return fighterWave && !fighters.has(craft.hullId) ? fighterLead : 0;
}

export function npcShipCount(world,{includeIncoming=false}={}){
  const ships=[...(world.traffic ?? []),...(world.ambientTraffic ?? []),...(world.raiders ?? []),...(world.targets ?? []),
    ...fleetContacts(world,includeIncoming)];
  return new Set(ships.filter(ship=>ship && !ship.destroyed).map(ship=>ship.id)).size;
}

export const localOffset=(wave,craft,fighterWave)=>wingDelay(wave,craft,fighterWave)+(craft.routeDelay ?? 0);
export const effectiveTime=(wave,i)=>wave.seconds-localOffset(wave,wave.members[i]);
export const activeFleetContacts=world=>fleetContacts(world,false);
// Same as activeFleetContacts but a ship destroyed this tick is still listed (observers such as combat telemetry need it to count the kill).
export const fleetContactsWithWrecks=world=>fleetContacts(world,false,true);
function fleetContacts(world,includeIncoming,includeDestroyed=false) {
  if(world.tradeRestricted || world.dockingClosed)return [];
  // Asked several times a tick in every system: whether a wave has fighters is looked up once, not once for each of its ships.
  const contacts=[];
  for(const wave of world.fleetWaves ?? []){
    const fighterWave=!wave.standing && hasFighters(wave);
    for(const craft of wave.members){
      if(craft.destroyed && !includeDestroyed)continue;
      if(!wave.standing){
        const seconds=wave.seconds-localOffset(wave,craft,fighterWave);
        if(!((includeIncoming||seconds>=0) && seconds<waveDuration))continue;
      }
      contacts.push(craft);
    }
  }
  return contacts;
}
