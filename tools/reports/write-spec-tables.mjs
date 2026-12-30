// Writes Appendix A of the design spec (the per-item data tables) from the data the game runs on.
// Usage: node tools/reports/write-spec.mjs rewrites both appendices in place. Alone: node tools/reports/write-spec-tables.mjs <output.md>
// The repository root is process.cwd(). Output is deterministic: no dates, fixed order.
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=process.cwd();
const out=process.argv[2];
if(!out){console.error('usage: node write-spec-tables.mjs <output.md>');process.exit(2);}
const load=path=>import(pathToFileURL(resolve(root,path)).href);
const json=path=>JSON.parse(readFileSync(resolve(root,path),'utf8'));

const flight=await load('packages/sim/flight-content.mjs');
const {flightLoadouts,weapons,ammunition,damageTypes,outfitStock,shipSales,navalShipSales}=flight;
const perf=await load('packages/sim/outfit-performance.mjs');
const npcPerf=await load('packages/sim/npc-performance.mjs');
const npcEnergy=await load('packages/sim/npc-energy.mjs');
const sweep=await load('packages/sim/compound-sweep.mjs');
const boxes=await load('packages/sim/ship-boxes.mjs');
const fleet=await load('packages/sim/fleet-roster.mjs');
const prize=await load('packages/sim/prize-hulls.mjs');
const catalogPresentation=await load('packages/sim/catalog-presentation.mjs');
const stock=await load('packages/sim/systems-stock.mjs');
const ports=await load('packages/sim/port-services.mjs');
const quotes=await load('packages/sim/market-quotes.mjs');
const galaxy=await load('packages/sim/galaxy-sortie.mjs');
const bodies=await load('packages/sim/system-bodies.mjs');
const hyper=await load('packages/sim/hyperspace.mjs');
const dealer=await load('packages/sim/faction-dealer.mjs');
const benefits=await load('packages/sim/faction-benefits.mjs');
const standing=await load('packages/sim/faction-standing.mjs');
const navalMod=await load('packages/sim/naval-commissions.mjs');
const factionShips=await load('packages/sim/faction-ships.mjs');
const factionCatalog=await load('packages/sim/faction-catalog.mjs');
const war=await load('packages/sim/faction-war.mjs');
const captains=await load('packages/sim/npc-captains.mjs');
const champions=await load('packages/sim/prize-champions.mjs');
const compact=await load('packages/sim/compact-routes.mjs');
const elite=await load('packages/sim/elite-uniques.mjs');
const affixes=await load('packages/sim/item-affixes.mjs');
const lootMod=await load('packages/sim/loot-sources.mjs');
const hired=await load('packages/sim/hired-crew.mjs');
const mining=await load('packages/sim/mining.mjs');
const mage=await load('packages/sim/mage-tools.mjs');
const whiteStar=await load('packages/sim/white-star.mjs');
const beamAim=await load('packages/sim/beam-aim.mjs');
const hitVolumes=await load('packages/sim/hit-volumes.mjs');
const npcGroups=await load('packages/sim/npc-weapon-groups.mjs');
const armory=await load('packages/sim/armory-variants.mjs');
const hardware=await load('packages/sim/hardware-inventory.mjs');
const storage=await load('packages/sim/bonded-storage.mjs');
const theatres=await load('packages/sim/battle-theatres.mjs');
const routeClashes=await load('packages/sim/route-clashes.mjs');
const seasons=await load('packages/sim/encounter-seasons.mjs');
const rescueChoices=await load('packages/sim/rescue-choices.mjs');
const flightSim=await load('packages/sim/flight.mjs');
const regional=await load('packages/sim/regional.mjs');
const restrictedSystems=await load('apps/server/restricted-systems.mjs');
const siteRange=await load('packages/sim/site-range.mjs');
const starChart=await load('apps/client/galaxy-map.js');
const vaults=await load('packages/sim/regional-vaults.mjs');
const trafficProfiles=await load('packages/sim/traffic-profile.mjs');
const {missionDefinitions}=await load('content/missions/index.mjs');
const belligerents=json('content/systems/belligerents.json');
const {contactPrograms}=await load('packages/sim/contact-confidence.mjs');
const access=json('content/consequences/access.json');
const commoditiesJson=json('content/systems/commodities.json');
const launch=json('content/systems/launch40.json');
const registry=json('content/systems/public-2258.json');
const hyperJson=json('content/systems/hyperspace.json');
const traffic=json('content/systems/npc-traffic.json');
const crewRules=json('content/systems/npc-captains.json');
const tactics=json('content/systems/npc-tactics.json');
const npcLoadouts=json('content/systems/npc-loadouts.json');
const lootSources=json('content/systems/loot-sources.json');
const affixData=json('content/loot/affixes.json');

// ---------- formatting helpers ----------
const num=(n,d=3)=>{
  if(n===undefined||n===null||n==='')return '';
  if(typeof n!=='number')return String(n);
  if(!Number.isFinite(n))return String(n);
  const r=Number(n.toFixed(d));
  return String(r);
};
const num5=n=>num(n,5); // weapon and drive figures, which the formulas divide by
const cell=v=>String(v??'').replaceAll('|','/').replaceAll('\n',' ');
const table=(head,rows)=>{
  const lines=['| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|'];
  for(const row of rows){
    if(row.length!==head.length)throw new Error('A row of the table "'+head.join(', ')+'" has '+row.length+' cells: '+row.join(' | '));
    lines.push('| '+row.map(cell).join(' | ')+' |');
  }
  return '\n'+lines.join('\n')+'\n'; // the blank lines keep neighbouring tables and text apart
};
/** A `const name=[...]` or `const name={...}` literal that a module does not export. Throws when it is gone or no longer a plain literal. */
const constLiteral=(path,name)=>{
  const source=readFileSync(resolve(root,path),'utf8'),found=new RegExp('^const '+name+'=(?:new Set\\()?(?=[\\[{])','m').exec(source);
  if(!found)throw new Error(path+' no longer has a literal "const '+name+'".');
  const start=found.index+found[0].length;
  let depth=0,quote='';
  for(let i=start;i<source.length;i++){
    const c=source[i];
    if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
    if(c==='/'&&source[i+1]==='/'){i=source.indexOf('\n',i);if(i<0)break;continue;}
    if(c==='/'&&source[i+1]==='*'){i=source.indexOf('*/',i)+1;if(i<1)break;continue;}
    if('\'"`'.includes(c))quote=c;
    else if('[{('.includes(c))depth++;
    else if(']})'.includes(c)&&--depth===0){
      try{return Function('return '+source.slice(start,i+1))();}
      catch(error){throw new Error('Could not read '+name+' in '+path+': '+error.message);}
    }
  }
  throw new Error('Could not find the end of '+name+' in '+path+'.');
};
/** A `const name=123` that a module does not export. */
const constNumber=(path,name)=>{
  const found=new RegExp('^const '+name+' ?= ?(-?[\\d.]+);','m').exec(readFileSync(resolve(root,path),'utf8'));
  if(!found)throw new Error(path+' no longer has a number "const '+name+'".');
  return Number(found[1]);
};
const expect=(ok,message)=>{if(!ok)throw new Error('Spec tables: '+message);};
const point=offset=>'('+offset.map(v=>num(v,2)).join(', ')+')';
const pct=n=>num(n*100,1)+'%';
const titleCase=s=>String(s).replace(/[-_]/g,' ').replace(/^./,c=>c.toUpperCase());
const sysName=id=>galaxy.allSystemNames[id]??id;
const portName=id=>ports.portById.get(id)?.name??id;
const portLabel=id=>{const p=ports.portById.get(id);return p?p.name+' ('+sysName(p.systemId)+')':id;};
const outfitName=id=>{const o=flight.outfitStock.find(x=>x.id===id);return o?.name??id;};
// The running game's systems, with the private berths of the restricted ones.
const clearanceCode=/clearance=\(interactionRadius\(station\)\+(\d+)\)\/Math\.hypot\(x,y,z\)/.exec(readFileSync(resolve(root,'packages/sim/flight.mjs'),'utf8'));
expect(clearanceCode,'the launch point is worked out differently now; correct A4.7.');
const departureClearance=Number(clearanceCode[1]);
const region=regional.createRegion();restrictedSystems.attachRestrictedSystems(region);
const doc=[];
const add=(...parts)=>{doc.push(...parts);};
const h1=t=>add('','# '+t,'');
const h2=(id,t,text)=>add('','## '+id+'. '+t,'',text,'');
const h3=(t,text)=>add('','### '+t,'',...(text?[text,'']:[]));

h1('Appendix A. Data tables');
add('Every table in this appendix is generated from the data the game runs on (`node tools/reports/write-spec.mjs` refreshes it), so the numbers are exact. Distances are metres, speeds metres per second, masses kilograms, power watts or megawatts as labelled, times seconds, prices credits. Rotation rates are radians per second. Systems are named as the player sees them; the internal id is given where the data files use it.');

// ---------- A1 hulls ----------
const hullIds=[...new Set(flightLoadouts.map(l=>l.hullId))];
const factionOfHull=new Map();
for(const d of navalMod.navalDealers)for(const row of d.hulls)for(const id of row.slice(2))factionOfHull.set(id,factionLabel(d.faction));
function factionLabel(f){return ({earth:'EarthForce',narn:'Narn Regime',centauri:'Centauri Republic',minbari:'Minbari Federation',rangers:'Rangers',ranger:'Rangers',drazi:'Drazi Freehold',shadow:'Shadows',vorlon:'Vorlons',civilian:'Civilian'})[f]??f;}
for(const p of factionCatalog.alienPackages)factionOfHull.set(p.id,({centauri_prime:'Centauri Republic',narn:'Narn Regime',minbar:'Minbari Federation',zhabar:'Drazi Freehold'})[p.vendor]);
const hullFactionOverrides={meridian:'Civilian (Earth Alliance)',kestrel:'Earth Alliance',frontier:'Civilian',aurora:'EarthForce (Starfury)',lantern:'Civilian',gantry:'Civilian',swift:'Civilian',caravan:'Civilian',
  'white-star':'Rangers (Minbari design)','vorlon-fighter':'Vorlons','shadow-fighter':'Shadows',technomage:'Technomages','sun-hawk':'Drazi Freehold',
  starfury:'EarthForce','psi-starfury':'Psi Corps',thunderbolt:'EarthForce','salt-jackal':'Pirates (Salt Jackal)','shadow-scout':'Shadows',cargo:'Civilian freight','bulk-freighter':'Civilian freight',
  'omega-hybrid':'EarthForce (Clark loyalists)','dark-ship':'Shadows','shadow-vessel':'Shadows','vorlon-transport':'Vorlons','shadow-planet-killer':'Shadows','vorlon-planet-killer':'Vorlons','grid-satellite':'Station defence','ground-building':'Building on a planet','ground-house':'Building on a planet','rescue-roof':'Building on a planet','roof-lamp':'Building on a planet','signal-mast':'Centauri Republic (jamming mast)','cargo-crate':'Freight','shadow-wreck':'Shadows','earth-wreck-disc':'EarthForce','earth-wreck-hull':'EarthForce','earth-wreck-engine':'EarthForce','earthforce-one':'EarthForce (the President’s ship)',
  'gallery-scout':'Unnamed raiders (A View from the Gallery)','gallery-breacher':'Unnamed raiders (A View from the Gallery)','gallery-carrier':'Unnamed raiders (A View from the Gallery)'};
const hullFaction=id=>hullFactionOverrides[id]??factionOfHull.get(id)??'';
const factoryFit=id=>flightLoadouts.find(l=>l.hullId===id&&!l.hangarOnly&&!/-(mirage|veil|probe|repair)$/.test(l.id)&&!l.id.endsWith('-advanced'))??flightLoadouts.find(l=>l.hullId===id);
const saleOf=id=>[...shipSales,...navalShipSales].find(s=>s.hullId===id);
const alienOf=id=>factionCatalog.alienPackages.find(p=>p.id===id);
const size=hullId=>{const e=sweep.hullExtents(boxes.shipBoxes({hullId}));return {length:2*e.z,width:2*e.x,height:2*e.y};};
const mountClass=m=>Array.isArray(m.offset);
const systemSlotIds=new Set([...stock.systemSlots,...stock.trailingSystemSlots,'hold']);

h2('A1','Hulls','These tables list every ship hull in the game. A1.1 to A1.4 cover the 44 hulls with a factory fit (the hulls a player can fly or take as a prize); A1.5 gives the NPC fleet rosters, including the hulls only NPCs fly; A1.6 gives every NPC hull its flight performance. A1.7 gives the guns and launchers NPC ships fire, A1.8 the retrofit positions a player can buy, and A1.9 the ships a new pilot chooses from.');

const fits=hullIds.map(id=>({id,fit:factoryFit(id)}));
h3('A1.1 Structure, hold and fitting limit');
add('Hull is structure points. Armour is the damage that must be worn through before structure. Shield is that of the factory fit: capacity and peak recharge per second. Hold is cargo units. Dry mass is the ship without outfits. The fitting limit is the outfit mass the hull can carry; it already includes every allowance the hull class grants, and mass is the only limit on what fits. The salvage locker is the mass of stored outfits the ship can carry, a separate allowance from the fitting limit. Size is the length, width and height of the collision boxes.','');
add(table(['Hull','Id','Faction','Class','Hull','Armour','Shield (cap / recharge)','Hold','Dry mass kg','Fitting limit kg','Salvage locker kg','Size L x W x H m'],
  fits.map(({id,fit})=>{
    const s=size(id),h=fit.hull;
    return [h.name,id,hullFaction(id),h.shipClass+(h.storageClass?' ('+h.storageClass+')':''),num(h.hull),num(h.armor),num(fit.shield)+' / '+num(fit.recharge),num(h.cargoCrates),num(h.dryMassKg),num(h.outfitMassKg),num(h.salvageCapacityKg),num(s.length,1)+' x '+num(s.width,1)+' x '+num(s.height,1)];
  })));

h3('A1.2 Power, drive and handling');
const balanced=npcEnergy.NPC_ALLOCATION;
add('First table: what the formulas of sections 6.2 and 6.3 read, for the factory fit. Each figure is final: the 1.25 global speed scale (and the second 1.25 on supported speed) is already inside rated thrust and supported speed; the power figures are never scaled.','',
  '- Reactor is the output and essential the load that is always drawn. Distributable power is reactor minus essential, and the factory value is also the baseline of the shield recharge formula.',
  '- Drive rated is `driveRatedW`, the power at which the drive gives its full thrust and speed. Weapon rated is `weaponRatedW`, the power at which weapon power reaches 1.',
  '- Idle draw is `idleFraction`, the share of engine power drawn with no thrust.',
  '- Capacitor is its capacity in charge units, and the multiplier on its recharge.',
  '- Rated thrust and supported speed are the drive values at full engine power.',
  '- Loaded mass is dry mass plus the factory fit and its full magazines.',
  '- Bounding radius is the distance from the centre of the hull to the farthest corner of its collision boxes, and handling multiplier the hull\'s own factor; both go into turn scale, which is listed as it comes out for the factory fit (roll scale is the same until jets are fitted).',
  '- Lane trim multiplies hyperspace lane speed (section 9.4).','',
  'The drive and thrust health factors are 1 on every hull. A fitted drive, reactor or set of jets changes these figures by the amounts in A3.1.','');
add(table(['Hull','Reactor MW','Essential MW','Drive rated MW','Weapon rated MW','Idle draw','Capacitor (cap / recharge scale)','Rated thrust MN','Supported speed','Loaded mass kg','Bounding radius m','Handling multiplier','Turn scale','Lane trim'],
  fits.map(({id,fit})=>{
    const d=fit.drive;
    expect(d.thrustHealthFactor===1&&d.driveHealthFactor===1,id+' has a drive health factor other than 1; give it a column.');
    for(const key of ['reactorAvailableW','essentialW','driveRatedW','weaponRatedW','idleFraction','driveRatedThrustN','driveSupportedSpeedMps','loadedMassKg','turnScale'])
      expect(Number.isFinite(d[key]),id+' has no '+key+'.');
    expect(d.turnScale===d.rollScale,id+' has a factory roll scale of its own; give it a column.');
    return [fit.hull.name,num5(d.reactorAvailableW/1e6),num5(d.essentialW/1e6),num5(d.driveRatedW/1e6),num5(d.weaponRatedW/1e6),num(d.idleFraction),num(d.capacitorCapacity??100)+' / '+num5(d.capacitorRechargeScale??1),num5(d.driveRatedThrustN/1e6),num5(d.driveSupportedSpeedMps),num(d.loadedMassKg),num(sweep.hullBound(boxes.shipBoxes({hullId:id})),2),num(d.handlingMultiplier??1),num5(d.turnScale),num5(hyper.hullTrimOf(fit.hull))];
  })));
add('','Second table: the result at the default balanced power split (engines 42%, defences 18%, weapons 40%). Weapon power is the fraction that sets gun cadence and capacitor recharge. Yaw, pitch and roll are rate limits. Overdrive is that of the fitted drive: the gain in speed limit, the gain in thrust and the capacitor drained per second.','');
add(table(['Hull','Top speed','Accel','Yaw','Pitch','Roll','Weapon power','Overdrive (speed / thrust / drain)'],
  fits.map(({fit})=>{
    const d=fit.drive,c=perf.driveCapability(balanced,d),o=d.overdrive;
    expect(o&&[o.speed,o.thrust,o.drain].every(Number.isFinite),fit.id+' has no overdrive profile.');
    return [fit.hull.name,num(c.speedLimit,1),num(c.ratedAcceleration,1),num(c.yawLimit),num(c.pitchLimit),num(c.rollLimit),num(c.weaponPower),'+'+pct(o.speed)+' / +'+pct(o.thrust)+' / '+num(o.drain)];
  })));

const mountSummary=hull=>hull.mounts.filter(m=>!systemSlotIds.has(m.id)).map(m=>m.id+(mountClass(m)?' '+point(m.offset)+(m.extra?' extra':''):' ['+m.socket+']')).join('; ');
const fitText=fit=>fit.fit.filter(f=>!/Factory(Drive|Reactor|Thrusters)$/.test(f.outfit)).map(f=>{
  const name=stockName(f.outfit);return f.mount+': '+name+(f.rounds?' x'+f.rounds:'');
}).join('; ');
function stockName(id){return flight.getFittingOutfit(id)?.name??id;}
h3('A1.3 Mounts and factory fit');
add('A weapon mount is listed as its id and muzzle position (x to starboard, y up, z toward the nose, metres from the hull centre). Any weapon fits any weapon mount: mounts have no size or type that limits them, and the weapon\'s own kind, not the mount, decides which trigger fires it (the factory fit of the Nial is the one exception, A3.1a). A mount marked "extra" is separate from the hull\'s two head mounts (the first primary and the first secondary gun), which name the fit. An internal slot is listed as id [kind] and takes only an outfit of that kind. Every hull also has the six system slots (marines, plating, scanner, drive, reactor, thrusters), a hold converter slot and, on capital hulls, an auxiliary reactor slot that takes only a reactor upgrade. "x N" is the rounds loaded at purchase. The factory drive, reactor and thrusters every hull is built with are left out of the fit column (A3.7).','');
add(table(['Hull','Mounts','Factory fit (mount: outfit)'],fits.map(({fit})=>[fit.hull.name,mountSummary(fit.hull),fitText(fit)])));

h3('A1.4 How a hull is obtained, and what it costs');
add('Price is the shipyard price; "trade-in value" is the full-condition hull value used when a ship is sold or traded in. "Boarding tier" is the size of crew the hull can field when it is boarded (0 smallest, 4 capital). Licence level and vendor: an alien hull sells only at its vendor port to a pilot holding that licence level; naval hulls need the faction naval licence level and the stated standing; see A6. "Starter" marks a fit that the pilot screen offers (A1.9); every other fit is hangar-only: it comes with a bought, won or boarded ship and cannot be chosen for a new pilot.','');
const starter=fit=>fit.hangarOnly?'':'yes';
const acquisition=id=>{
  const s=saleOf(id),a=alienOf(id);
  if(id==='white-star')return 'Ranger commission only (claim at Minbar shipyard)';
  if(s?.naval)return 'Naval yard '+portName(s.ports[0])+'; licence level '+s.level+'; '+factionLabel(s.faction)+' standing +'+s.minStanding;
  if(s?.vendor&&a)return 'Licensed hull at '+portName(s.vendor+'-port')+'; licence level '+s.level+(s.minPilotLevel?'; pilot level '+s.minPilotLevel:'')+'; plus a retrofit charge of '+s.retrofit;
  if(s?.permit)return 'Sold at '+s.ports.map(portName).join(', ')+' to a pilot with the '+s.permit+' permit';
  if(s?.ports)return 'Sold at '+s.ports.map(portName).join(', ');
  if(s)return 'Sold at every shipyard whose stock lists it (A5.3)';
  const fleetRow=prize.playerFleetHulls[id];
  if(fleetRow)return 'Prize or fleet hull only: taken by boarding or won, never sold new';
  return 'Not for sale';
};
const prizeData=id=>{const f=prize.playerFleetHulls[id];return f?{tier:f[0],value:f[1]}:{tier:prize.prizeTier(id),value:prize.prizeValue(id)};};
add(table(['Hull','Factory fit id','Starter','How obtained','Price','Trade-in value','Boarding tier'],
  fits.map(({id,fit})=>{const s=saleOf(id),p=prizeData(id);return [fit.hull.name,fit.id,starter(fit),acquisition(id),s?num(s.price):'',p.value?num(p.value):'',p.value||p.tier?num(p.tier):''];})));

h3('A1.4a Other fits of the same hulls');
add('The other named fits of the same hulls. They share the hull row in A1.1. The last column lists only the mounts that differ from the factory fit.','');
const fitDifference=l=>{
  const line=f=>f.mount+': '+stockName(f.outfit)+(f.rounds?' x'+f.rounds:''),base=factoryFit(l.hullId).fit;
  const same=new Set(base.map(line)),mounts=new Set(l.fit.map(f=>f.mount));
  return [...l.fit.map(line).filter(text=>!same.has(text)),...base.filter(f=>!mounts.has(f.mount)).map(f=>f.mount+': empty')].join('; ')||'nothing';
};
add(table(['Fit id','Hull','Name','Starter','Differs from the factory fit'],
  flightLoadouts.filter(l=>l.id!==factoryFit(l.hullId).id).map(l=>[l.id,l.hullId,l.name,starter(l),fitDifference(l)])));

// ---------- A1.5 NPC-only hulls and A1.6 NPC performance ----------
const npcFleetIds=Object.keys(fleet.fleetFits);
h3('A1.5 NPC fleet rosters (structure and guns)');
add('An NPC ship uses the fleet roster values below, not the player fit of A1.1: the two differ, and the crew tier factors of A7.1 multiply hull and shield. "NPC only" hulls have no player fit at all. The guns are in A1.7. "Fighters carried" is the hull and number a warship can launch.','',
  'Every NPC ship has one capacitor, which starts full and pays for its main gun, its extra weapon groups, its capital rack and its point defence. Recharge is per second and does not depend on the crew. The cooldown divisor is `0.83 + 0.32 x weapon power`; a gun\'s cooldown is divided by it. A hull that is not listed here (a player hull flown by a hired crew, for example) uses the figures of the Cargo freighter row, except the Kestrel, which uses those of the Starfury row.','');
const npcPower=id=>{const p=npcEnergy.npcWeaponPower({hullId:id});return [npcEnergy.NPC_CAPACITY,num5(npcEnergy.npcRecharge({hullId:id})),num5(.83+.32*p)];};
for(const id of hullIds.filter(h=>!fleet.fleetFits[h]))
  expect(JSON.stringify(npcPower(id))===JSON.stringify(npcPower(id==='kestrel'?'starfury':'cargo')),'the A1.5 note about unlisted hulls is wrong for '+id+'.');
add(table(['Hull id','Name','Faction','NPC only','Hull','Armour','Shield','Capacitor','Recharge /s','Cooldown divisor','Fighters carried'],
  npcFleetIds.map(id=>{const f=fleet.fleetFits[id],bay=f.fighterComplement;return [id,f.name,hullFaction(id),hullIds.includes(id)?'':'yes',num(f.hull),num(f.armor),num(f.shield),...npcPower(id),bay?bay.hullId+' x'+bay.maxLaunches:''];})));

h3('A1.6 NPC flight performance (every fleet hull)');
add('An NPC ship flies by the same formula as a player ship at the default balanced power split. "Source" says where its drive data comes from: its own entry in the NPC hull data, the player hull of the same name, or another hull it flies like. Crew tiers (A7.1) then scale throttle and turn.','');
const npcHullIds=[...new Set([...Object.keys(fleet.fleetFits),'corsair'])];
add(table(['Hull id','Top speed','Accel','Yaw','Pitch','Roll','Loaded mass kg','Source'],
  npcHullIds.map(id=>{const p=npcPerf.hullPerformance(id);return [id,num(p.speedLimit,1),num(p.ratedAcceleration,1),num(p.yawLimit),num(p.pitchLimit),num(p.rollLimit),num(p.loadedMassKg),p.source];})));

h3('A1.7 NPC guns, launchers and point defence by hull');
add('What an ordinary NPC ship fires, before its crew tier. Base weapon is the profile in A2.3 (or A2.2 for point defence), which gives everything not shown here; where the numbers differ, this table wins. Shots per cycle is how many shots one cooldown pays for, each costing the capacitor charge shown; rounds is the whole magazine, blank for no limit. Muzzles are positions from the hull centre (x to starboard, y up, z toward the nose).','',
  '- **main**: fires while the target is within 30 degrees of the nose and in range, stepping through its muzzles in order. The crew multiplies its damage. The time between volleys is crew cooldown factor x cycle / cooldown divisor (A1.5); a beam that burns for a time keeps its whole burn and scales only the rest of the cycle.',
  '- **forward** and **turret**: extra groups with their own cooldown, fired by the same rules, every muzzle at once. Forward needs the target within 30 degrees of the nose; turret fires all round. The crew multiplies the damage and, for a group whose cost follows its damage, the cost. A missile in these groups or in a main gun leaves with no lock time.',
  '- **rack**: the capital missile rack. The target must be inside the missile\'s lock cone for its lock time; every ready launcher then fires together. Each launcher has its own share of the rounds and its own cycle. The crew changes none of its numbers.',
  '- **pd**: shoots missiles locked on the ship (section 7.3). Its cycle is exactly as shown and the crew changes nothing.','');
const npcGunRows=npcFleetIds.flatMap(id=>{
  const f=fleet.fleetFits[id],rows=[];
  const row=(group,arc,weapon,w,mounts,shots,cycle,rounds,note)=>rows.push([id,group,arc,weapon,mounts.length,shots,num5(w.damage),num5(w.range),w.primitive==='guided_projectile'?'all':num5(w.fullRange),num5(cycle),num5(w.energyCost),rounds??'',mounts.map(m=>point(m.offset)).join(' '),note??'']);
  const roster=weapon=>{const w=fleet.fleetWeapons[weapon];expect(w,id+' names an unknown fleet weapon '+weapon+'.');return w;};
  if(f.weapon)row('main','main',f.weapon,roster(f.weapon),f.battery,f.salvoSize??1,roster(f.weapon).cooldown,f.mainMagazine);
  const rack=f.secondaryRack;
  if(rack)row('rack','rack',rack.weapon,roster(rack.weapon),rack.mounts,'1 per launcher',rack.cooldown,rack.magazine,rack.mountMagazine+' rounds per launcher');
  const authored=npcLoadouts[id]??[],groups=npcGroups.npcGroupsFor(id,1);
  expect(groups.length===authored.length,id+' weapon groups do not match npc-loadouts.json.');
  groups.forEach((g,i)=>row(g.id,g.arc,g.weapon.id,g.weapon,g.mounts,g.arc==='pd'?1:g.mounts.length,g.weapon.cooldown,g.ammo,
    [g.fallback?'only when the main magazine is empty':'',g.arc!=='pd'&&authored[i].energyCost===undefined?'cost follows the crew\'s damage':''].filter(Boolean).join('; ')));
  return rows;
});
for(const id of Object.keys(npcLoadouts))expect(id==='_about'||npcFleetIds.includes(id),'npc-loadouts.json names an unknown hull '+id+'.');
add(table(['Hull id','Group','Arc','Base weapon','Mounts','Shots per cycle','Damage per shot','Range m','Full damage to m','Cycle s','Capacitor per shot','Rounds','Muzzles','Notes'],npcGunRows));
add('','Exceptions: a champion freighter (Cargo freighter or Bulk freighter) fires `championFreighterGun` from '+Object.entries(fleet.freighterDefenseMounts).map(([id,mounts])=>mounts.map(m=>point(m.offset)).join(' and ')+' on the '+id).join(', ')+'; other freighters are unarmed. A named champion (A7.2) fires the weapon listed there from its hull\'s own muzzles. The lead raider of a Narn resistance strike fires the Anvil (`heavyGuided`, A2.2) from its main muzzles. A hired crew fires the weapons of its hull\'s factory fit (A1.3) at the A2.2 numbers.','');

h3('A1.8 Retrofit positions');
add('A retrofit position is a frame that adds one more weapon mount to a ship the player owns (section 7). Positions are bought in order; each one costs the price and adds the frame mass shown, and takes any weapon. The class sets the number of positions: '+Object.entries(flight.retrofitPositionCounts).map(([cls,count])=>cls+' '+count).join(', ')+'. The muzzle of each position is given in buying order (x to starboard, y up, z toward the nose). A hull that is not listed has no retrofit position.','');
for(const id of Object.keys(flight.retrofitClass))expect(hullIds.includes(id)&&flight.retrofitOffers(id).length===flight.retrofitPositionCounts[flight.retrofitClass[id]],'the retrofit positions of '+id+' do not match its class.');
add(table(['Hull','Class','Positions','Price each','Frame mass each kg','Muzzle positions'],
  fits.filter(({id})=>flight.retrofitOffers(id).length).map(({id,fit})=>{
    const offers=[...flight.retrofitOffers(id)].sort((a,b)=>a.position-b.position);
    expect(offers.every((o,i)=>o.position===i+1&&o.price===offers[0].price&&o.massKg===offers[0].massKg),'the retrofit positions of '+id+' differ in price or mass; give each its own row.');
    return [fit.hull.name,flight.retrofitClass[id],offers.length,num(offers[0].price),num(offers[0].massKg),offers.map(o=>point(o.offset)).join(' ')];
  })));

h3('A1.9 Ships offered to a new pilot');
add('The pilot screen offers every fit that is not hangar-only, under the name shown. The default is `'+flight.defaultLoadoutId+'`.','');
add(table(['Fit id','Name shown','Hull','Fit (mount: outfit)'],flightLoadouts.filter(l=>!l.hangarOnly).map(l=>[l.id,l.name,l.hullId,fitText(l)])));
{
  const rows=[],open=region.get('wayfarer'),home=region.get('epsilon'),first=open.nextSpawn;
  for(let i=0;i<8;i++){
    flightSim.addPilot(open,'spec-'+i,'spec');flightSim.addPilot(home,'spec-'+i,'spec');
    const a=open.pilots.get('spec-'+i),b=home.pilots.get('spec-'+i);
    expect(a.x===b.x&&a.z===b.z,'the spawn offsets differ by system; list them per system.');
    rows.push([i+1,num(a.x),num(a.y),num(b.y),num(a.z),num(a.launchLane)]);
  }
  for(const world of [open,home]){for(let i=0;i<8;i++)world.pilots.delete('spec-'+i);}
  expect(first===region.get('proxima').nextSpawn,'spawn places no longer start from the same number.');
  add('','A pilot who enters a system takes the next of eight places in turn, so ships do not start inside each other. Positions are metres from the system origin; the launch lane is the sideways offset the same pilot gets when leaving a berth (A4.7).','');
  add(table(['Place','x','y','y in Epsilon','z','Launch lane'],rows));
}

// ---------- A2 weapons ----------
h2('A2','Weapons and ammunition','Every weapon profile the game has. How the fields work is in sections 7.2 and 7.3; the outfits that carry a player weapon are in A3. Columns:\n\n'+[
  'Damage: the hit in points before the layer multipliers of A2.1. For a burst it is each pulse; for a beam that burns for a time it is the whole burn.',
  'Cooldown: seconds before weapon power (and, for an NPC, the crew) scales it. A charged gun also needs its winding time and a missile its lock time, both listed separately.',
  'Energy: the capacitor charge one shot costs. For a charged gun the winding draws it.',
  'Range: the distance at which the shot ends. "Full damage to" is how far it keeps full damage and "End damage" the fraction left at maximum range, falling in a straight line between them, or by way of the knee given in the notes. A guided missile does full damage at any distance ("all").',
  'Speed: the muzzle or launch speed. Beams are instant.',
  'Hit radius: what is added around the shot when it is tested against a target. The first figure applies when a pilot fires it and the second when an NPC, a hired crew or a station does; one figure means both are the same. A beam widens with distance: "1.5 + 0.2%" is 1.5 m plus 0.2% of the distance, never more than '+beamAim.BEAM_AIM_CAP+' m.',
  'Blast: the radius of an area blast and the radius inside which it does full damage. From there it falls in a straight line to nothing.',
  'Missile seeker: lock time; the lock cone as a half angle from the nose; the arming range, inside which it can neither lock nor do damage; turn rate at launch; and interception health, the hits point defence needs to destroy it.',
].map(line=>'- '+line).join('\n'));
const dmgRows=Object.entries(damageTypes).map(([k,v])=>[k,pct(v.shield),pct(v.armor),pct(v.hull)]);
h3('A2.1 Damage types');
add('A hit does its damage multiplied by the multiplier of the layer it strikes: shield first, then armour, then hull.','');
add(table(['Damage type','vs shield','vs armour','vs hull'],dmgRows));

// Every field a weapon may carry. A new one must be shown in weaponRow (or explained) before it is added here.
const weaponFields=new Set(['name','primitive','damageType','damage','cooldown','range','fullRange','endDamage','radius','playerRadius','speed','ammo','color',
  'chargeSeconds','rockDamage','energyCost','holdEnergyPerSecond','heldEnergyPerSecond','turnRate','acquisitionCos','lockSeconds','armingRange','falloffRange','falloffDamage',
  'flashSeconds','burstShots','burstSeconds','beamSeconds','beamTurnRate','aimClass','interceptHealth','armorPower','trackingTurret','shipDamage','shipRange',
  'shipFullRange','shipEndDamage','interceptCooldown','acquireSeconds','interceptChance','pointDefense','shipCooldown','missileReserveRounds','heldBeam',
  'heldMinSeconds','heldRecoverySeconds','supportGun','ratedDamage','alternateCadence','signatureTrait','signatureFx','eliteId','baseWeaponId','splashFactor','emp']);
const asPilot={pilots:new Map([['pilot',{}]])};
const coneText=w=>{const c=beamAim.beamCone(w);return num5(c.base)+' + '+pct(c.slope);};
const radiusText=w=>{
  if(beamAim.beamCone(w))return coneText(hitVolumes.shotProfile(asPilot,'pilot',w));
  const player=hitVolumes.shotProfile(asPilot,'pilot',w).radius,npc=hitVolumes.shotProfile(asPilot,'npc',w).radius;
  return player===npc?num5(npc):num5(player)+' / '+num5(npc);
};
const blastText=w=>{const blast=w.ammo&&ammunition[w.ammo]?.blast;return blast?num(blast.radius)+' / '+num(blast.fullRadius):'';};
const weaponNotes=w=>{
  const notes=[],beam=w.primitive==='beam',missile=w.primitive==='guided_projectile';
  if(w.falloffRange&&!missile)notes.push('knee: damage x'+num5(w.falloffDamage)+' at '+num5(w.falloffRange)+' m');
  if(w.beamSeconds)notes.push('burns '+num5(w.beamSeconds)+' s'+(w.beamTurnRate?', an NPC\'s beam turns '+num5(w.beamTurnRate)+' rad/s':''));
  if(w.heldBeam)notes.push('held by a pilot: draws '+num5(w.heldEnergyPerSecond)+'/s, at least '+num5(w.heldMinSeconds)+' s, then '+num5(w.heldRecoverySeconds)+' s recovery');
  if(w.burstShots>1)notes.push(w.burstShots+' pulses '+num5(w.burstSeconds)+' s apart');
  if(w.chargeSeconds)notes.push('winds in '+num5(w.chargeSeconds)+' s, ready hold draws '+num5(w.holdEnergyPerSecond)+'/s'+(w.ratedDamage?', cost rated on '+num5(w.ratedDamage)+' damage':''));
  if(w.rockDamage)notes.push('x'+num5(w.rockDamage)+' against rock');
  if(w.pointDefense){
    notes.push('against ships: '+num5(w.shipDamage)+' damage, '+num5(w.shipRange??w.range)+' m, full to '+num5(w.shipFullRange??w.fullRange)+' m, end x'+num5(w.shipEndDamage??w.endDamage)+', cooldown '+num5(w.shipCooldown??w.cooldown)+' s');
    notes.push('against missiles: hit chance '+pct(w.interceptChance)+', acquires in '+num5(w.acquireSeconds)+' s, cooldown '+num5(w.interceptCooldown??w.cooldown)+' s'+(w.missileReserveRounds?', keeps '+w.missileReserveRounds+' rounds for them':''));
  }
  if(w.trackingTurret)notes.push('tracking turret');
  if(w.supportGun)notes.push('support gun');
  if(w.alternateCadence)notes.push('mounts fire in turn, '+num5(w.alternateCadence)+' s apart');
  if(w.armorPower!==undefined&&w.armorPower!==100)notes.push('x'+num5(w.armorPower/100)+' against armour');
  if(w.splashFactor)notes.push('blast does x'+num5(w.splashFactor)+' of the damage');
  if(w.emp)notes.push('EMP: x'+num5(w.emp.damageFactor)+' of the damage to shields within '+num5(w.emp.radius)+' m, full inside '+num5(w.emp.fullRadius)+' m');
  if(w.eliteId)notes.push('elite of '+w.baseWeaponId);
  if(beam)notes.push('drawn for '+num5(w.flashSeconds)+' s');
  return notes.join('; ');
};
const weaponRow=(id,w)=>{
  for(const key of Object.keys(w))expect(weaponFields.has(key),'weapon '+id+' has a field no column shows: '+key+'.');
  const missile=w.primitive==='guided_projectile',cone=w.acquisitionCos===undefined?'':num(Math.acos(w.acquisitionCos)*180/Math.PI,2)+'°';
  return [id,w.name,w.primitive,w.damageType,num5(w.damage),num5(w.cooldown),num5(w.energyCost),num5(w.range),missile?'all':num5(w.fullRange),missile?'':num5(w.endDamage),num5(w.speed),radiusText(w),w.ammo??'',blastText(w),
    missile?[num5(w.lockSeconds)+' s',cone,num5(w.armingRange)+' m',num5(w.turnRate)+' rad/s',num(w.interceptHealth??1)].join(' / '):'',w.color,weaponNotes(w)];
};
const weaponHead=['Weapon id','Name','Mechanism','Type','Damage','Cooldown s','Energy','Range m','Full damage to m','End damage','Speed','Hit radius m','Ammunition','Blast (radius / full)','Missile seeker (lock / cone / arming / turn / health)','Colour','Notes'];

// Every weapon belongs to exactly one table: a player outfit's, an NPC or station gun's, a player-flown fleet hull's, or an Elite Unique's.
// The Rare and Unique copies of an outfit's weapon are not listed: A3.1 and A3.5 give what changes.
const allWeaponIds=Object.keys(weapons);
const gradeWeapons=new Set(armory.armoryGrades.filter(g=>g.qualityIndex).map(g=>g.weapon).filter(Boolean));
const isFleet=id=>id.startsWith('fleet-');
const fitOutfitIds=[...new Set(flightLoadouts.flatMap(l=>l.fit.map(item=>item.outfit)))];
const factorySystem=/Factory(Drive|Reactor|Thrusters)$/;
const stockIds=new Set(outfitStock.map(o=>o.id));
const unsoldIds=[...new Set([...fitOutfitIds,...Object.keys(affixData.items)])].filter(id=>!stockIds.has(id)&&!isFleet(id)&&!factorySystem.test(id)).sort();
const fleetPartIds=fitOutfitIds.filter(isFleet);
const unsold=unsoldIds.map(id=>{const o=flight.getFittingOutfit(id);expect(o,'a factory fit or boost family names an unknown outfit '+id+'.');return {...o,id};});
const outfitWeapons=new Set([...outfitStock,...unsold].map(o=>o.weapon).filter(Boolean));
const npcOnlyWeapons=new Set(Object.keys(fleet.fleetWeapons));
const unfittedWeapons=['trainer','thread','laneMissile'];
for(const id of unfittedWeapons)expect(weapons[id]&&!outfitWeapons.has(id),'the weapon '+id+' is now carried by an outfit; correct the A2.3 note.');
const weaponGroup=id=>{
  const groups=[outfitWeapons.has(id)&&'player',(npcOnlyWeapons.has(id)||unfittedWeapons.includes(id))&&'npc',isFleet(id)&&'fleet',weapons[id].eliteId&&'elite',gradeWeapons.has(id)&&'grade'].filter(Boolean);
  expect(groups.length===1,'weapon '+id+' belongs to '+(groups.length?groups.join(' and '):'no table')+'.');
  return groups[0];
};
const weaponsIn=group=>allWeaponIds.filter(id=>weaponGroup(id)===group);
h3('A2.2 Player weapons');
add('The weapons that outfits carry, at their Regular values. A Rare or Unique copy of an outfit uses these numbers with its boosts applied (A3.1 for the main stat, A3.5 for the rest). Hired crews fire these too.','');
add(table(weaponHead,weaponsIn('player').map(id=>weaponRow(id,weapons[id]))));
h3('A2.3 NPC and station weapons');
add('What NPC ships and station batteries fire; no outfit carries them. An ordinary NPC ship fires the profile itself as its main gun, with the damage multiplied by its crew tier (A7.1). Its extra weapon groups and its missile rack start from a profile here and may replace numbers: A1.7 gives the result for every hull. Stations scale the damage and set their own range and cooldown (A4.5). A pilot flying a fleet hull never fires these rows, but the copies in A2.4. Three rows have no fleet hull: `trainer` is the gun of training targets and escort raiders that name no other, `laneMissile` the escort raiders\' missile, and `thread` a beam nothing fires, kept as the reference for the energy cost of NPC beams.','');
add(table(weaponHead,weaponsIn('npc').map(id=>weaponRow(id,weapons[id]))));
h3('A2.4 Weapons of a fleet hull flown by a pilot');
add('What a pilot fires from the factory guns of a fleet hull: a prize, a naval purchase or a commission. No NPC ship, hired crew or station fires these rows. Each is final: the tuning for the hull\'s role is already in it, so it overrides any general figure for that role in section 7. One row per hull and weapon group; every mount of the group in A1.3 carries the same weapon, and the parts are in A3.6.','');
const fleetHullOf=id=>{const hull=[...hullIds].sort((a,b)=>b.length-a.length).find(h=>id.startsWith('fleet-'+h+'-'));expect(hull,'no hull for '+id+'.');return hull;};
add(table(['Hull','Group',...weaponHead.slice(1)],
  weaponsIn('fleet').map(id=>{const hull=fleetHullOf(id);return [hull,id.slice(('fleet-'+hull+'-').length),...weaponRow(id,weapons[id]).slice(1)];})));
h3('A2.5 Elite Unique weapon profiles');
add('Each Elite Unique weapon fires its own profile in place of the base weapon (see A3.4 for the item).','');
add(table(weaponHead,weaponsIn('elite').map(id=>weaponRow(id,weapons[id]))));

h3('A2.6 Ammunition');
add('Mass is per round and price in credits per round. Blast gives the radius of the blast and the radius of full damage; it hits every ship inside it, the launcher\'s included.','');
add(table(['Id','Name','Faction','Mass kg','Price','Blast (radius / full)'],
  Object.values(ammunition).map(a=>[a.id,a.name,a.faction,num(a.massKg),num(a.price),a.blast?num(a.blast.radius)+' / '+num(a.blast.fullRadius):''])));

// ---------- A3 outfits ----------
h2('A3','Outfits','Every outfit in the game. A3.1 lists those that dealers sell or a compact supplies; A3.1a those that only come with a ship, a drop or a container; A3.2 the auxiliary modules; A3.6 the factory parts of fleet hulls; A3.7 the factory drive, reactor and thrusters. Price is the credit cost at a dealer. Slot is the kind of mount the outfit needs: "weapon" fits any weapon mount of any hull, anything else only an internal slot of that name. Mass counts against the hull\'s fitting limit (A1.1) and is the only limit; size is shown by the Outfitter and, for an outfit with no price, raises its resale value (A3.1a), but never limits a fit. Effect lists the numbers the outfit changes. Grade bonus is what the Rare grades (three steps) and the Unique add to the main stat, with the Unique\'s name. Sellers are the ports whose outfitter lists the item (A5.3 gives the full stock per port); an item with a permit sells only to pilots holding that compact.');
const statSkip=new Set(['Mount','Mass','Firing mode','Overdrive']);
const statNames={speed:'muzzle speed',energyCost:'energy'};
/** The factory mounts where an outfit fires on the other trigger than its own kind. */
const fitTrigger=id=>{
  const own=flight.weaponTrigger(flight.getFittingOutfit(id));
  const other=[...new Set(flight.flightLoadouts.flatMap(l=>l.fit.filter(m=>m.outfit===id&&m.trigger&&m.trigger!==own).map(m=>'the '+m.trigger+' trigger from the '+m.mount+' mount of '+l.id)))];
  return other.length?', but on '+other.join(' and '):'';
};
const outfitEffect=item=>{
  if(item.weapon)return 'Fires `'+item.weapon+'` on the '+flight.weaponTrigger(flight.getFittingOutfit(item.id))+' trigger'+fitTrigger(item.id)+(item.magazine?'; magazine '+item.magazine+' rounds':'');
  const d=catalogPresentation.describeCatalogItem(item.id);
  expect(d?.stats?.length,'the outfit '+item.id+' has no description to list.');
  const stats=d.stats.filter(s=>!statSkip.has(s.label)).map(s=>s.label+' '+s.value);
  if(item.category==='drive'&&item.overdrive)stats.push('Overdrive +'+pct(item.overdrive.speed)+' speed, +'+pct(item.overdrive.thrust)+' thrust, drain '+num(item.overdrive.drain));
  if(item.hyperRating)stats.push('Hyperspace rating '+num(item.hyperRating));
  if(item.hyperTraits)stats.push('Hyper traits: '+Object.entries(item.hyperTraits).map(([k,v])=>k+' '+JSON.stringify(v)).join(', '));
  if(item.group)stats.push('trigger '+item.group);
  return stats.join('; ');
};
const quality=item=>{
  const q=item.quality;if(!q)return '';
  const unit=(q.unit??'').trim(),also=Object.entries(q.uniqueWeapon??{}).map(([k,v])=>{expect(statNames[k],'no name for the Unique override '+k+' of '+item.id+'.');return statNames[k]+' '+num(v);});
  return (q.label??q.property)+(unit?' ('+unit+')':'')+': Rare +'+(q.rareBonuses??[]).map(v=>num(v)).join('/')+', Unique +'+num(q.uniqueBonus)+' ('+q.uniqueName+')'+(q.fixedUnique?', exact and without other boosts':'')+(also.length?', which also sets '+also.join(' and '):'');
};
const slotOf=o=>o.weapon?'weapon':o.socket??'';
const hangarPorts=ports.ports.filter(p=>p.services.hangar&&p.services.hangar.outfitter!==false);
const sells=item=>{
  if(!dealer.outfitSellable(item))return item.permit?'Compact '+item.permit+' berth only':'Not sold (drop only)';
  const at=hangarPorts.filter(p=>item.ports?item.ports.includes(p.id):dealer.stocked(p.services.hangar,'outfitter',item.id)).map(p=>p.id);
  const permit=item.permit?' (permit '+item.permit+')':'';
  const names=at.map(id=>sysName(ports.portById.get(id).systemId));
  return (names.length>6?names.length+' ports':names.join(', ')||'none')+permit;
};
const categories=[...new Set(outfitStock.map(o=>o.category))];
h3('A3.1 Outfits by slot');
for(const cat of categories){
  const items=outfitStock.filter(o=>o.category===cat);
  add('','**'+titleCase(cat)+'**','');
  add(table(['Id','Name','Faction','Slot','Size','Mass kg','Price','Effect','Grade bonus','Sellers'],
    items.map(o=>[o.id,o.name,o.faction??'',slotOf(o),o.size??'',num(o.massKg),num(o.price),outfitEffect(o),quality(o),sells(o)])));
}
h3('A3.1a Outfits that no dealer sells');
add('They come with the ships named, and some also as drops, container prizes or vault prizes. "Dealer value" is the worth a dealer starts from when buying the item back (half is paid); none of them has a price. A part that a factory issued with its hull and that has no price sells for nothing.','');
const containerBases=new Set(lootMod.containerPool().map(item=>item.id)),vaultsOf=id=>vaults.regionalVaults.filter(v=>v.eliteBaseIds.includes(id)).map(v=>v.name);
add(table(['Id','Name','Slot','Size','Mass kg','Dealer value','Effect','Grade bonus','Comes from'],
  unsold.map(o=>{
    const ships=[...new Set(flightLoadouts.filter(l=>l.fit.some(f=>f.outfit===o.id)).map(l=>l.id))];
    const from=[ships.length?'fits: '+ships.join(', '):'',containerBases.has(o.id)?'drops and containers':'',...vaultsOf(o.id)].filter(Boolean);
    expect(from.length,'nothing in the game gives the outfit '+o.id+'.');
    return [o.id,o.name,slotOf(o),o.size??'',num(o.massKg),num(storage.outfitValue({outfitId:o.id})),outfitEffect(o),quality(o),from.join('; ')];
  })));
h3('A3.2 Auxiliary modules and rare components');
add('Auxiliary modules plug into the auxiliary weapons interface and boost the component named. "Base effect" is the Regular value; Rare and Unique grades add the bonuses shown.','');
const aux=Object.values(stock.allItems).filter(i=>i.category==='auxiliary');
add(table(['Id','Name','Boosts','Effect','Base effect','Grade bonus'],
  aux.map(i=>[i.id,i.name,i.componentCategory,i.statLabel,num(i.baseStat)+(i.statUnit??''),'Rare +'+(i.quality?.rareBonuses??[]).map(v=>num(v)).join('/')+', Unique +'+num(i.quality?.uniqueBonus)+' ('+i.quality?.uniqueName+')'])));

h3('A3.3 Technomage tools');
add('Technomage tool outfits (mage utility slot) are fitted only on the technomage service fits and need the haven permit or test mode.','');
const probeText='Not yet active: launches but returns no readings';
expect(mage.mageTools.probe.effect===probeText&&mage.mageTools.probe.active===false,'the survey drone now does something else; describe it in A3.3.');
const toolEffect=t=>t.effect===probeText?'Launches a drone: uses a charge and starts the cooldown, but returns no readings':t.effect;
add(table(['Tool','Effect','Charges per sortie','Cooldown s','Duration s'],
  Object.entries(mage.mageTools).map(([id,t])=>[id,toolEffect(t),num(t.charges),num(t.cooldownMs/1000),t.durationMs&&t.active!==false?num(t.durationMs/1000):''])));

h3('A3.4 Elite Uniques');
add('An Elite Unique is a hand-designed Unique of one base item. When boarding salvage or a container rolls Unique and the Unique chance is below 100%, one Unique result in '+Math.round(1/lootMod.eliteUniqueChance)+' is an Elite Unique chosen from this list; the rest are ordinary Uniques. No mission gives one; finishing the campaign gives one (11.13). Dealers do not stock them. The boost is its fixed gain, the trade-off its fixed cost; the signature is a special effect with its cooldown in seconds (for a weapon whose signature is a fixed firing profile, the figure is its cycle time).','');
add(table(['Id','Name','Base item','Group','Boost','Trade-off','Signature','Signature cooldown or cycle s'],
  elite.eliteDesigns.map(e=>[e.id,e.name,e.baseName,e.group,e.boost,e.tradeoff,e.signature?.text??'',e.signature?.cooldownSeconds!==undefined?num(e.signature.cooldownSeconds):''])));

h3('A3.5 Boost families (Rare and Unique item boosts)');
add('A Rare item carries one to three boosts and a Unique one up to five (a pool larger than three scales each Unique boost down). Each boost is an attribute drawn from the pool of the item\'s family. The range is the gain at that grade in the attribute\'s unit; weight is the share of the item\'s power budget the attribute consumes per unit. Rare budget '+affixData.budgetPoints.rare.join(' to ')+' points, Unique '+affixData.budgetPoints.unique.join(' to ')+'; each extra Rare boost beyond the first appears with '+affixData.rareExtraChancePercent+'% chance (maximum '+affixData.maxRareBoosts+'). Price multiplier by Rare boosts: '+Object.entries(affixData.price.rareMultiplierByBoosts).map(([k,v])=>k+' boost x'+v).join(', ')+'; buyback adds '+pct(affixData.price.buybackPerExtraBoost)+' per extra boost.','');
add(table(['Family','Attribute','Unit','Direction','Weight','Rare range','Unique range'],
  Object.entries(affixData.pools).flatMap(([fam,list])=>list.map(e=>{const a=affixData.attributes[e.key];return [fam,a.label+' ('+e.key+')',a.unit.trim(),a.sign==='-'?'reduces':'raises',num(e.weight),e.rare.map(v=>num(v)).join(' to '),e.unique?e.unique.map(v=>num(v)).join(' to '):''];}))));
add('','Which family each item belongs to:','');
const famOf={};for(const [item,fam] of Object.entries(affixData.items))(famOf[fam]??=[]).push(item);
add(table(['Family','Items'],Object.entries(famOf).map(([f,list])=>[f,list.join(', ')])));
add('','Unique signature effects (the special effect of the Unique grade of each weapon):','');
add(table(['Base item','Signature','Effect'],Object.entries(affixData.signatures).map(([id,s])=>[id,s.name,s.text])));

h3('A3.6 Factory parts of the fleet hulls');
add('The guns and shield generators that a fleet hull (a prize, a naval purchase or a commission) is built with. They fit only their own hull, have no price and take no grade. The weapons are in A2.4.','');
add(table(['Id','Hull','Name','Slot','Size','Mass kg','Effect'],fleetPartIds.map(id=>{
  const o=flight.getFittingOutfit(id);expect(o?.factoryHull,'the fleet part '+id+' has no hull.');
  return [id,o.factoryHull,o.name,slotOf(o),o.size??'',num(o.massKg),o.weapon?'Fires `'+o.weapon+'` on the '+flight.weaponTrigger(o)+' trigger'+(o.magazine?'; magazine '+o.magazine+' rounds':''):'Shield capacity '+num(o.shield)+'; peak recharge '+num(o.recharge)+' /s'];
})));
h3('A3.7 Factory drive, reactor and thrusters');
{
  const plain={Drive:{thrustMultiplier:1,speedMultiplier:1,jumpHops:1,hyperRating:1},Reactor:{reactorBonusW:0},Thrusters:{turnBonusPercent:0,rollBonusPercent:0}};
  const seen=new Set();
  for(const l of flightLoadouts)for(const {outfit} of l.fit){
    const kind=factorySystem.exec(outfit)?.[1];if(!kind)continue;
    const o=flight.getFittingOutfit(outfit);seen.add(o.factoryHull+kind);
    expect(o.massKg===0&&o.price===0&&Object.entries(plain[kind]).every(([k,v])=>o[k]===v),outfit+' is no longer a neutral factory part; list it.');
  }
  expect(hullIds.every(id=>['Drive','Reactor','Thrusters'].every(kind=>seen.has(id+kind))),'a hull has no factory drive, reactor or thrusters; correct A3.7.');
}
add('Every hull is built with its own factory drive, reactor and thrusters, which fit only that hull. They weigh nothing, cost nothing and change nothing: the figures in A1.2 already stand for them. A factory drive has a reach of 1 lane per jump and a hyperspace rating of 1; its overdrive is the stock one shown in A1.2.');

// Every place that names an outfit must name one listed above.
{
  const auxIds=new Set(aux.map(i=>i.id)),ammoIds=new Set(Object.keys(ammunition));
  const listed=new Set([...stockIds,...unsoldIds,...auxIds,...ammoIds,...fleetPartIds]);
  const base=id=>id.replace(/_(?:r[1-3]|u|e)$/,'');
  const named={
    'a factory fit':fitOutfitIds.filter(id=>!factorySystem.test(id)),
    'a boost family':Object.keys(affixData.items),
    'a Unique signature':Object.keys(affixData.signatures),
    'an Elite Unique':elite.eliteDesigns.map(e=>e.baseOutfitId),
    'a graded outfit':hardware.hardwareGrades().map(g=>g.baseOutfitId??g.id),
    'a container':[...containerBases],
    'a boarding pool':Object.values(lootSources.boardingPools).flat(),
    'a regional vault':vaults.regionalVaults.flatMap(v=>v.eliteBaseIds),
    'a port outfitter':ports.ports.flatMap(p=>p.services.hangar?.outfitter?.stock??[]),
    'a faction supplier':benefits.sponsoredStock.map(r=>r.item),
    'a dealer line':constLiteral('packages/sim/faction-dealer.mjs','dealers').flatMap(([,,advanced,top,set])=>[advanced,top,...set]),
    'a faction honor':Object.values(dealer.factionHonors).flatMap(h=>h.choices),
    'the dealer basics':constLiteral('packages/sim/faction-dealer.mjs','basics'),
    'a station zone':access.stations.flatMap(st=>st.zones.flatMap(z=>z.outfits??[])),
    'a contact':Object.values(contactPrograms).map(c=>c.endorsement).filter(e=>e?.kind==='outfit').map(e=>e.outfitId),
  };
  for(const [where,ids] of Object.entries(named)){
    expect(ids.length>0,'found no outfits in '+where+'; its data changed shape.');
    for(const id of ids)expect(listed.has(base(id)),where+' names the outfit '+id+', which no table lists.');
  }
}

// ---------- A4 systems ----------
h2('A4','Systems, bodies, gates, lanes and ports','Systems are numbered in chart order. Gate is the gate position in metres from the system origin and its yaw (radians; 0 faces +z). Bodies are listed with centre position and radius in metres; the primary body is the one ports and missions refer to. Star is the spectral class, surface temperature in kelvin, radius in solar radii and apparent sky distance in AU. Lanes are the hyperspace links between gates with their length in lane units (1 unit = '+hyperJson.lane.metresPerLu+' m of lane) and the seconds a rating-1 drive needs ('+hyperJson.secondsPerLane+' s per unit). Traffic profile selects the NPC traffic budget (A7.4). A4.7 places the ports, A4.8 gives the star-chart positions and A4.9 names each venue\'s regular.');
const restricted=Object.fromEntries(compact.restrictedRecords.map(([from,id,name,permit,portName,berth])=>[id,{from,name,permit,portName,berth}]));
const cultureOf=id=>galaxy.systemProfiles[id]?.culture??restricted[id]?.permit??'';
const trafficOf=id=>galaxy.systemProfiles[id]?.traffic??'';
const enter=launch.entryRequirements;
for(const [id,r] of Object.entries(restricted))expect(region.get(id).permit===r.permit,'the permit of '+id+' is not the one its road asks for.');
for(const key of Object.keys(enter))expect(restricted[launch.systems.find(s=>String(s.key)===key)?.id],'system '+key+' has an entry requirement but no permit.');
h3('A4.1 System list');
add('Piracy is the number the contract rules of section 11 read: the piracy weight of the system\'s traffic profile in A7.4, the same in every year. Security starts at 0 in every system and year and is moved only by the local effects of finished jobs and missions, from -3 to 3. The entry requirement is the personal permit the gate asks for (A6.3); without one the system is closed.','');
add(table(['#','Id','Name','Role','Controlling culture','Traffic','Piracy','Star','Gate (x, y, z) / yaw','Entry requirement','Ports'],
  launch.systems.map(s=>{
    const star=bodies.systemStar(s.id),gate=bodies.systemGate(s.id);
    const here=ports.ports.filter(p=>p.systemId===s.id).map(p=>p.name+' ['+p.id+']');
    if(restricted[s.id])here.push(restricted[s.id].portName+' ['+s.id+'-port]');
    return [s.key,s.id,s.name,s.role,cultureOf(s.id),trafficOf(s.id),restricted[s.id]?'':trafficProfiles.trafficProfile(s.id).contracts.piracy??0,star?star.spectralClass+', '+num(star.temperatureK)+' K, '+num(star.radiusSolar)+' R, '+num(star.distanceAu)+' AU':'',gate?gate.position.map(v=>num(v,0)).join(', ')+' / '+num(gate.yaw):'',restricted[s.id]?titleCase(restricted[s.id].permit)+' permit':'',here.join('; ')];
  })));
h3('A4.2 Bodies');
add(table(['System','Body id','Name','Kind','Primary','x','y','z','Radius m','Clearance m'],
  launch.systems.flatMap(s=>bodies.systemBodies(s.id).map(b=>[s.name,b.id,b.name,b.kind,b.primary?'yes':'',num(b.x,0),num(b.y,0),num(b.z,0),num(b.radius,0),num(b.clearance,0)]))));
h3('A4.3 Hyperspace lanes');
add('Each row is one lane (both directions). How far the beam turns at each system on a route comes from the chart positions in A4.8, and storms from the chance in section 9.4. Lane limits: '+hyperJson.limits.minLu+' to '+hyperJson.limits.maxLu+' units (core systems up to '+hyperJson.limits.coreMaxLu+'; frontier systems from '+hyperJson.limits.frontierMinLu+').','');
const keyToId=new Map(launch.systems.map(s=>[s.key,s.id]));
const edgeRows=[];
const seenEdge=new Set();
for(const [a,b] of launch.edges){
  const ia=keyToId.get(a),ib=keyToId.get(b);const k=hyper.edgeKey(ia,ib);if(seenEdge.has(k))continue;seenEdge.add(k);
  const leg=hyper.legOf(ia,ib);
  expect(leg.bendDeg===hyperJson.defaults.bendDeg&&leg.hazard===hyperJson.defaults.hazard,'the lane '+ia+' : '+ib+' sets its own bend or hazard; check whether the game reads it.');
  edgeRows.push([sysName(ia)+' - '+sysName(ib),ia+' : '+ib,num(leg.lengthMilli/1000),num(leg.lengthMilli/1000*hyperJson.lane.metresPerLu,0),num(leg.lengthMilli/1000*hyperJson.secondsPerLane,1)]);
}
add(table(['Link','Ids','Length (units)','Length m','Seconds at rating 1'],edgeRows));
add('',"Lane links with a permit or token requirement are those into systems with an entry requirement in A4.1; the permit's road is listed in A6.3.",'');

h3('A4.4 Ports and services');
add('Every port is a station or planetside berth. Missions (the contract terminal) and Bar (the social venue) are present at every station and at the Epsilon III weather station; New Harbor, Vega VII and Coriana VI are landing berths with no services. Market is the commodity exchange: the pressure-seal ask / bid prices of the port (full goods in A5). Hangar services give repair, re-arm and refit rates (credits per unit of work as listed) and whether the port has a shipyard and an outfitter. A port with no hangar offers no repair.','');
const portRows=[...ports.ports].map(p=>{
  const s=p.services,h=s.hangar;
  return [p.id,p.name,sysName(p.systemId),p.kind,p.berth,s.bar?.name??'',s.market?s.market.name+' ('+(s.market.profile??commoditiesJson.portProfiles[p.id]??'')+', seals '+s.market.buy+' / '+s.market.sell+')':'',h?h.name+': repair '+h.repair+', rearm '+h.rearm+(h.refit!==undefined?', refit '+h.refit:'')+(h.shipyard?'; shipyard stock '+h.shipyard.stock.join(', '):'; shipyard')+(h.outfitter?'; outfitter stock '+h.outfitter.stock.join(', '):'; outfitter'):'none'];
});
const privateHangar=id=>{const h=region.get(id).privatePort.services.hangar;return h?h.name+': repair '+h.repair+', rearm '+h.rearm+(h.shipyard?'; shipyard stock '+h.shipyard.stock.join(', '):'')+(h.outfitter?.stock?.length?'; outfitter stock '+h.outfitter.stock.join(', '):'; outfitter has no stock'):'none';};
for(const [id,r] of Object.entries(restricted))portRows.push([id+'-port',r.portName,sysName(id),id==='outer_veil'?'planet':'station',r.berth,r.berth+' (private)','none',privateHangar(id)]);
add(table(['Port id','Name','System','Kind','Berth desk','Bar','Market','Hangar'],portRows));
h3('A4.5 Station batteries');
add('Stations with armed batteries fire them at hostile ships in range. Damage is the weapon base damage times the scale; cooldown in seconds.','');
const batteryRows=[];
for(const p of ports.ports)for(const b of p.batteries??[]){const w=weapons[b.weapon];batteryRows.push([p.name,b.id,b.weapon,w?num(w.damage*(b.damageScale??1),1):'',num(b.range??w?.range),num(b.fullRange??w?.fullRange),num(b.cooldown??w?.cooldown)]);}
add(table(['Station','Battery','Weapon','Damage','Range m','Full reach m','Cooldown s'],batteryRows));

h3('A4.6 The state of each system by year');
add('Who holds each system in each campaign year, and the figures other rules read: war level (0 to 3, section 17.13), Shadow and Vorlon lean (0 to 100, sections 9.4 and 17.12), Psi Corps presence (0 to 1, multiplies Psi Corps attention) and influence. The star chart shows the controller and the three largest influence shares; it never shows lean. A row with a story flag replaces the ordinary row for that year once the flag is set; when two apply, the one listed later wins. Systems not listed are outside these rules: war level 0, no lean, no Psi Corps presence.','');
const consequences=await load('packages/sim/consequences.mjs');
add('The flag `canon.narnFreed` brings no row of its own: it leaves every figure here as it was. What it ends is the Centauri occupation in A6.5. Narn changes hands in this table only with the row for `canon.allianceFounded`.','');
for(const id of Object.keys(galaxy.allSystemNames))if(!consequences.envelope.excluded[id])for(const year of consequences.envelopeYears)for(const flags of [{},{'canon.narnSurrender':true}])
  expect(JSON.stringify(consequences.envelopeRow(id,year,flags).row)===JSON.stringify(consequences.envelopeRow(id,year,{...flags,'canon.narnFreed':true}).row),'canon.narnFreed now changes the row of '+id+'; correct the A4.6 note.');
const yearRows=[];
for(const id of Object.keys(galaxy.allSystemNames)){
  if(consequences.envelope.excluded[id])continue;
  const entry=consequences.envelope.systems[id]??consequences.envelope.regions[consequences.envelope.regionOf[id]];
  if(!entry)throw new Error('No yearly row for system '+id);
  const row=(year,flag)=>{
    const graph={year,flags:flag?{[flag]:true}:{}},lean=consequences.effectiveLean(graph,id),share=consequences.effectiveInfluence(graph,id);
    const controller=consequences.envelopeRow(id,year,graph.flags).row.controller.map(titleCase).join(' and ');
    return [controller,consequences.warIntensity(graph,id),lean.shadow,lean.vorlon,num(consequences.psiPresence(id,year,graph.flags)??0,2),
      consequences.influenceFactions.filter(x=>share[x]).map(x=>titleCase(x)+' '+share[x]).join(', ')];
  };
  let last=null;
  for(const year of consequences.envelopeYears){
    const values=row(year,null);
    if(last&&JSON.stringify(last.values)===JSON.stringify(values))last.to=year;
    else{last={from:year,to:year,values};yearRows.push({id,flag:'',span:last,values});}
  }
  for(const m of entry.milestones??[])for(const year of Object.keys(m.rows).map(Number))yearRows.push({id,flag:m.when.flag,span:{from:year,to:year},values:row(year,m.when.flag)});
}
add(table(['System','Year','After story flag','Controller','War level','Shadow lean','Vorlon lean','Psi Corps presence','Influence %'],
  yearRows.map(r=>[sysName(r.id),r.span.from===r.span.to?r.span.from:r.span.from+'–'+r.span.to,r.flag,...r.values])));

h3('A4.7 Port positions and launch points');
add('Positions are metres from the system origin. "Dock point" is the point the distance to the port is measured from, and a pilot can dock inside the interaction radius around it. A ship that leaves starts at the launch point, at rest, facing the departure direction; its launch lane (A1.9) is added to x, and when another ship is within '+constNumber('packages/sim/flight.mjs','departureLaneSpacing')+' m of that place the nearest free lane is used, to the left first. Site radius is the size of the site itself. Gates are in A4.1.','');
{
  const sitePorts=[...ports.ports.map(p=>[p.id,p.systemId]),...Object.keys(restricted).map(id=>[id+'-port',id])];
  add(table(['Port','System','Dock point (x, y, z)','Interaction radius m','Site radius m','Departure direction','Launch point (x, y, z)'],sitePorts.map(([id,systemId])=>{
    const site=region.get(systemId).sites.find(x=>x.id===id&&x.kind==='port');expect(site,'the port '+id+' has no site in '+systemId+'.');
    const c=siteRange.interactionPoint(site),reach=siteRange.interactionRadius(site),d=site.departure;
    expect(Array.isArray(d),'the port '+id+' has no departure direction.');
    const k=(reach+departureClearance)/Math.hypot(...d),name=ports.portById.get(id)?.name??region.get(systemId).privatePort.name;
    return [name,sysName(systemId),point([c.x,c.y,c.z]),num(reach),num(site.radius),'('+d.map(v=>num(v)).join(', ')+')',point([c.x+d[0]*k,c.y+d[1]*k,c.z+d[2]*k])];
  })));
}
h3('A4.8 Star chart positions');
add('Where each system sits on the star chart: a sheet 900 wide and 560 high, x to the right and y downward. The hyperspace beam bends by the change of bearing between these points (section 9.4).','');
{
  const open=starChart.arrange(),closed=starChart.restrictedPlacement(open);
  add(table(['System','Chart x','Chart y'],launch.systems.map(s=>{const at=open.get(s.id)??closed.get(s.id);expect(at,s.id+' has no place on the star chart.');return [s.name,num(at.x),num(at.y)];})));
}
h3('A4.9 Venue regulars');
add('The regular is the person who is always in a port\'s bar and passes on rumours. A port that is not listed has no regular.','');
{
  const rows=[...ports.ports,...Object.keys(restricted).map(id=>region.get(id).privatePort)].flatMap(p=>{
    const bar=p.services.bar,regulars=(bar?.venue?.contacts??[]).filter(c=>c.regular);
    expect(regulars.length<=1,p.id+' has more than one regular.');
    return regulars.map(c=>[p.name,sysName(p.systemId),bar.name,c.name,c.species,c.role]);
  });
  expect(rows.length>0,'no venue has a regular; the venue data changed shape.');
  add(table(['Port','System','Venue','Regular','Species','Job'],rows));
}

// ---------- A5 commodities ----------
h2('A5','Commodities, markets and dealer stock','Goods are bought in whole units. Mass and hold units say how much of the hold one unit takes. War sensitivity (0 to 1) is how strongly the price follows the local war level; luxury goods ignore it. Ask is the price the port charges, bid the price it pays; initial stock is the normal stock, to which the market recovers. Stock moves the price: every four units below normal add one credit to the ask, and the same way for the bid above normal. Pressure seals are quoted by every port; the other goods by the port\'s trade profile or local specialty.');
h3('A5.1 Goods');
add(table(['Id','Name','Mass kg','Hold units','War sensitivity','Luxury','Supplied by'],
  Object.entries(commoditiesJson.goods).map(([id,g])=>[id,g.name,num(g.massKg),num(g.hold),num(g.warSensitivity),g.luxury?'yes':'',g.suppliedBy??''])));
const goodIds=['pressure-seals',...Object.keys(commoditiesJson.goods).filter(id=>id!=='pressure-seals')];
h3('A5.2 Market profiles and port quotes');
add('Each market port follows a trade profile (trade, rescue, industry or science) that fixes the quote for seven goods; the pressure-seal quote is set by the port itself; a few ports add a local specialty good. Cells are ask / bid / normal stock. Bulk ore sells at '+mining.miningDefinition.unitPrice+' credits a unit at '+mining.miningDefinition.sellPorts.map(portName).join(' and ')+' and '+mining.oreSalePrice({id:'none',services:{market:{}}})+' at every other market.','');
const profileGoods=[...new Set(Object.values(commoditiesJson.profiles).flatMap(p=>Object.keys(p)))];
add(table(['Profile',...profileGoods.map(id=>commoditiesJson.goods[id].name)],Object.entries(commoditiesJson.profiles).map(([name,prof])=>[name,...profileGoods.map(id=>prof[id]?prof[id].join(' / '):'')])));
const marketPorts=ports.ports.filter(p=>p.services.market);
add('','Port quotes (profile, pressure seals, local specialty goods):','');
add(table(['Port','System','Profile','Pressure seals','Local specialty goods'],
  marketPorts.map(p=>{const rows=quotes.commodityRows(p.id),profileName=commoditiesJson.portProfiles[p.id]??p.services.market.profile;
    const seal=rows.find(r=>r.id==='pressure-seals');
    const local=Object.entries(commoditiesJson.localQuotes[p.id]??{}).map(([g,v])=>commoditiesJson.goods[g].name+' '+v.join(' / '));
    return [p.name,sysName(p.systemId),profileName,seal.buy+' / '+seal.sell+' / '+seal.initialStock,local.join('; ')];})));
add('',"Station zones add extra goods and outfits for pilots who can use the zone (A6.4).",'');

h3('A5.3 Dealer stock by port');
add('Shipyard: the hulls a port can sell (a licensed or naval hull still needs the licence and standing of A6). Outfitter: the ordinary outfits on sale. Ports are limited to those with a hangar; the daily Rare consignment and faction requisitions are in A6.2. Each list is complete: a port sells an outfit only when it is named here, or through the suppliers of A6.2, a station zone (A6.4) or a contact\'s endorsement. Being basic gear does not put an outfit on every shelf; it means that a port which stocks it keeps selling it to a pilot whose standing is Hostile. The basics are: '+constLiteral('packages/sim/faction-dealer.mjs','basics').map(outfitName).join(', ')+'.','');
const allSales=[...shipSales,...navalShipSales,...factionShips.factionShips];
const salesAt=(portId,hangar)=>allSales.filter(sale=>!sale.commissionOnly&&(!sale.vendor||sale.naval||portId===sale.vendor+'-port')&&(!sale.ports||sale.ports.includes(portId))&&dealer.stocked(hangar,'shipyard',sale.hullId)).map(sale=>(sale.variantId??sale.hullId)+' '+num(sale.price)+(sale.level?' (licence '+sale.level+')':'')+(sale.minStanding?' (standing +'+sale.minStanding+')':'')+(sale.permit?' (permit '+sale.permit+')':''));
const stockRows=hangarPorts.map(p=>{
  const hangar=p.services.hangar;
  const outfits=outfitStock.filter(o=>dealer.outfitSellable(o)&&!o.permit&&(o.ports?o.ports.includes(p.id):dealer.stocked(hangar,'outfitter',o.id))).map(o=>o.id);
  return [p.name+' ('+sysName(p.systemId)+')',salesAt(p.id,hangar).join(', '),outfits.join(', ')];
});
for(const [id,r] of Object.entries(restricted)){
  const sales=allSales.filter(sale=>sale.ports?.includes(id+'-port')&&!sale.variantId);
  if(sales.length)stockRows.push([r.portName+' ('+sysName(id)+')',sales.map(sale=>sale.hullId+' '+num(sale.price)+' (permit '+sale.permit+')').join(', '),'(none)']);
}
add(table(['Port','Hulls (id price)','Outfits'],stockRows));
add('','A shipyard offers a hull when the port has no vendor rule or is the hull vendor, the port is in the hull ports list (if it has one) and the port stock list (if it has one) names it. Ports with no stock list offer every unrestricted hull. A licensed alien hull needs the licence level of A6.3; a naval hull needs licence level and standing; a dealer kit needs its standing and also everything its hull needs (A6.3). The price of a licensed or naval hull moves by 0.5% per point of standing with the vendor faction, from 10% cheaper at +20 or more to 10% dearer at -20 or less. Outfits shown are ordinary stock; standing, contacts and station zones add items (A6), and one or two Rare consignment lots appear daily.','');

// ---------- A6 factions ----------
h2('A6','Factions, standing, licences and access','Standing with a faction runs from -100 to +100 and is stored per pilot. Thresholds below set the named bands. Suppliers are the factions that stock outfits for friendly pilots. Naval licences, hull licences and permits gate hulls and routes. Zones are the parts of a station each with prerequisites.');
h3('A6.1 Standing bands');
add(table(['Band','Standing'],[['Honored','100'],['Distinguished','90 or more'],['Ally','75 or more'],['Trusted','40 or more'],['Friendly','15 or more'],['Neutral','between -15 and 15'],['Suspicious','-15 or less'],['Hostile','-30 or less'],['Enemy','-60 or less'],['Public enemy','-90 or less']]));
h3('A6.2 Faction suppliers and honors');
add('Each faction stocks a supplier item at a participating port. Friendly (+15) unlocks the friendly item, and the supplier item needs the standing shown; at +90 a Rare requisition lot appears at the home dealer, and at +100 a single Unique honor item may be claimed.','');
const dealerLines=constLiteral('packages/sim/faction-dealer.mjs','dealers');
expect(dealerLines.length>0&&dealerLines.every(row=>row.length===5&&Array.isArray(row[4])&&ports.portById.has(row[1])),'the dealer lines in faction-dealer.mjs changed shape.');
add(table(['Faction','Supplier name','Supplier item','Standing','At','Friendly item (+15)','At','Honor (+100) name','Honor choices'],
  Object.entries(benefits.suppliers).map(([f,s])=>{const fr=benefits.sponsoredStock.find(r=>r.faction===f&&r.required===standing.thresholds.friendly);const h=dealer.factionHonors[f];
    return [f,s.name,s.label+' ('+s.item+')','+'+s.required,s.where,fr?outfitName(fr.item)+' ('+fr.item+')':'',fr?portName(fr.port):'',h.name,h.choices.join(', ')];})));
add('','Reserved Rare lines at each home dealer: the advanced line needs trusted (+40) standing, the elite line allied (+75), the requisition set +90. '+dealer.reservedLines.filter(r=>r.required===standing.thresholds.friendly).map(r=>r.item+' at '+portName(r.port)).join(' and ')+' are reserved at friendly (+15).','');
add(table(['Faction','Dealer port','Advanced Rare item','Elite Rare item','Requisition set (+90)'],dealerLines.map(([f,port,adv,el,req])=>[f,portName(port),adv,el,req.join(', ')])));
h3('A6.3 Licences, hull sales and permits');
add('Alien hulls need a licence level of their vendor, earned through missions; a trusted (+40) standing with the vendor’s faction also counts as level 2; naval qualifications need standing and a licence level (2 = naval qualification, 4 = heavy command). Dealer kit packages put chosen outfits on a hull at a '+factionShips.kitDiscountPercent+'% discount on the parts.','');
add(table(['Hull','Vendor port','Licence level','Price (incl. retrofit)','Retrofit charge','Extra requirement'],
  factionCatalog.alienPackages.map(p=>{const s=shipSales.find(x=>x.hullId===p.id);return [p.name,portName(p.vendor+'-port'),p.level,num(s.price),num(s.retrofit),s.minPilotLevel?'pilot level '+s.minPilotLevel:''];})));
add('','**Naval yards** (hull sold at the faction port to a pilot with the licence level and standing):','');
add(table(['Faction','Yard','Port','Hull','Price','Licence level','Standing needed'],
  navalShipSales.map(s=>[factionLabel(s.faction),navalMod.navalDealer(s.ports[0]).yard,portName(s.ports[0]),s.name,num(s.price),s.level+(s.level===2?' (naval qualification)':' (heavy command)'),'+'+s.minStanding])));
add('','**Dealer kit packages**. A kit is a hull with the parts already fitted. The pilot needs the standing and, for a licensed hull, the licence as well; a Ranger kit also needs a current Ranger commission.','');
const kitNeeds=s=>['standing +'+s.minStanding+' with '+s.factionName,s.vendor?'licence level '+s.level+' of '+portName(s.vendor+'-port'):'',s.minPilotLevel?'pilot level '+s.minPilotLevel:'',s.permit?titleCase(s.permit)+' permit':'',s.faction==='ranger'?'Ranger commission':''].filter(Boolean).join('; ');
add(table(['Package','Hull','Port','Parts','Price','Requires'],
  factionShips.factionShips.map(s=>[s.name,s.hullId,portName(s.ports[0]),s.components.map(c=>c.name).join(', '),num(s.price),kitNeeds(s)])));
add('','**Compact permits** (personal permits for restricted roads):','');
add(table(['Permit','Road (in order)','Entry requirement','Notes'],
  ['vorlon','shadow','haven'].map(permit=>{const route=compact.routeOfPermit(permit);return [permit,route.map(r=>sysName(r.from)+' to '+r.name).join('; '),[...new Set(route.map(r=>{const k=launch.systems.find(s=>s.id===r.systemId)?.key;return enter[String(k)];}).filter(Boolean))].join(', '),permit==='haven'?'The haven token is a technomage reward':'Closed to everyone once the ancients depart'];})));
const rangerChoices=constLiteral('packages/sim/white-star.mjs','rangerChoices');
const choiceIds=value=>!value||typeof value!=='object'?[]:[...(typeof value.id==='string'&&'label' in value?[value.id]:[]),...Object.values(value).flatMap(choiceIds)];
const rangerSources=Object.entries(rangerChoices).flatMap(([id,choices])=>{
  const mission=missionDefinitions.find(m=>m.id===id);if(!mission||mission.retired)return []; // kept in the code for old saves only
  const offered=new Set(choiceIds(mission));
  for(const choice of choices)expect(offered.has(choice),id+' has no choice '+choice+' that earns the Ranger commission.');
  return [mission.title+' (`'+id+'`, choice '+choices.join(' or ')+')'];
});
expect(rangerSources.length>0,'no mission a pilot can play earns the Ranger commission.');
add('','The Ranger commission (a White Star claimed free at '+portName(whiteStar.rangerCommissionPort)+') is earned by finishing one of these missions successfully with the choice named: '+rangerSources.join('; ')+'. It is lost for good if the pilot signs the Shadow compact or withdraws it.','');

h3('A6.4 Station zones');
add('A station splits into zones. A pilot can enter a zone when the zones it requires are open to them; clearance zones read as closed while the pilot carries a local warrant or Psi Corps pursuit. Services are what a zone offers; extra goods and outfits are sold only to pilots who can use the zone.','');
add(table(['Station','Zone','Requires','Default','Clearance','Services','Opened by','Closed from','Extra goods (ask / bid / stock)','Extra outfits'],
  access.stations.flatMap(st=>st.zones.map(z=>[st.label,z.label+' ['+z.id+']',(z.requires??[]).join(', '),z.default?'yes':'',z.clearance?'yes':'',(z.services??[]).join(', '),z.openedBy??'',z.closedFrom?z.closedFrom.flag+' ('+z.closedFrom.reason+')':'',Object.entries(z.goods??{}).map(([g,v])=>commoditiesJson.goods[g]?.name+' '+v.join('/')).join('; '),(z.outfits??[]).join(', ')]))));

h3('A6.5 Who fights whom');
add('A row is active when one of its windows matches the campaign year and flags. Skirmishes and wars stage clashes between the two sides at border systems; occupations keep the occupier hostile to the occupied. Border factor multiplies clash frequency by distance from the border (rank 0 border, then one jump in, then deeper): '+json('content/systems/belligerents.json').border.factors.join(', ')+'. The neutral system '+[...war.neutralSystems].map(sysName).join(', ')+' (Babylon 5) never stages clashes. "Border only" means the two sides are hostile only in a border system or a listed theater. The clash systems are those where the row stages clashes when its first window opens; "no border" means the two sides share none, so the factor is 1. Ships per side is the most a side brings to a staged clash, blank for no special limit, and the interval factor multiplies the time between clashes. The flag `canon.narnFreed` ends the Centauri and Narn war and occupation rows in any year.','');
/** The systems where a row stages clashes, by distance from the border, worked out by the game's own rule. */
const clashSystems=r=>{
  if(r.clashes===false)return '';
  const w=r.windows[0],byRank=new Map();
  for(const {id} of launch.systems){
    const world={systemId:id};
    war.stampWorldWar(world,w.from,w.flag?{[w.flag]:true}:{},true);
    if(!war.clashPairs(world).some(pair=>pair.id===r.id))continue;
    const rank=world.borderRank??'none';
    byRank.set(rank,[...(byRank.get(rank)??[]),sysName(id)]);
  }
  expect(byRank.size,'the war row '+r.id+' stages clashes nowhere.');
  return [...byRank].sort(([a],[b])=>String(a).localeCompare(String(b))).map(([rank,names])=>(rank==='none'?'no border':'rank '+rank)+': '+names.join(', ')).join('; ');
};
add(table(['Row','Side A','Side B','Kind','Windows','Clashes','Clash systems by distance from the border','Theaters','Border only','Ships per side','Interval factor','Needs the Shadow war'],
  war.belligerentRows.map(r=>[r.id,r.a,[].concat(r.b).join(', '),r.kind,r.windows.map(w=>w.from+(w.to!==w.from?'-'+w.to:'')+(w.flag?' with '+w.flag:'')+(w.noFlag?' unless '+[].concat(w.noFlag).join(' or '):'')).join('; '),r.clashes===false?'no':'yes',clashSystems(r),(r.theaters??[]).map(sysName).join(', '),r.borderOnly?'yes':'',r.maxSide??'',r.intervalScale??1,r.needsShadowWar?'yes':''])));
for(const row of belligerents.rows)for(const key of Object.keys(row))expect(['id','a','b','kind','windows','clashes','theaters','borderOnly','maxSide','intervalScale','needsShadowWar','cite'].includes(key),'the war row '+row.id+' has a field no column shows: '+key+'.');
expect(war.activeBelligerents(2260,{'canon.narnFreed':true}).every(r=>r.id!=='centauri-narn-occupation')&&war.activeBelligerents(2259,{'canon.narnFreed':true}).every(r=>r.id!=='centauri-narn-war'),'canon.narnFreed no longer ends the Centauri and Narn rows; correct A6.5.');

const hullName=id=>{const name=fleet.fleetFits[id]?.name??flightLoadouts.find(l=>l.hullId===id)?.hull?.name;expect(name,'no hull called '+id+'.');return name;};
const hullList=ids=>{const count=new Map();for(const id of ids)count.set(id,(count.get(id)??0)+1);return [...count].map(([id,n])=>(n>1?n+' ':'')+hullName(id)).join(', ');};
h3('A6.6 Theatre scenes');
add('The fights that the battle theatres of A6.7 stage. The ships are the smallest form of the scene; section 17 says how a larger battle adds to them. "Protects" is the ship the defenders cover. An unidentified attacker is shown without a faction.','');
const scenes=constLiteral('packages/sim/route-clashes.mjs','scenes');
const sceneFields=new Set(['id','a','b','title','incident','targets','closed','hulls','lead','cargo','passengers','unidentified','yaw']);
for(const x of scenes){
  expect(routeClashes.routeScene(x.id)&&x.hulls?.length===2,'the scene '+x.id+' changed shape.');
  for(const key of Object.keys(x))expect(sceneFields.has(key),'the scene '+x.id+' has a field no column shows: '+key+'.');
}
add(table(['Scene id','Attacker','Defender','Attacker ships','Defender ships','Protects','Passengers aboard','Unidentified attacker','Title shown'],
  scenes.map(x=>[x.id,titleCase(x.a),titleCase(x.b),hullList(x.hulls[0]),hullList(x.hulls[1]),x.cargo??'',x.passengers?'yes':'',x.unidentified?'yes':'',x.title])));
h3('A6.7 Battle theatres by period');
const pacing=constLiteral('packages/sim/battle-theatres.mjs','pacing'),phaseGroups=constLiteral('packages/sim/battle-theatres.mjs','phaseGroups');
add('In these systems the theatre replaces the ordinary clash clock of A7.4. The tier gives the chance the star chart shows and the time between battles:','');
const sizeShares=sizes=>sizes?Object.entries(sizes).map(([size,share])=>size+' '+pct(share)).join(', '):'scene as listed';
add(table(['Tier','Chance shown','Interval s','Battle sizes'],Object.entries(pacing).map(([id,t])=>[id,pct(t.chance),t.interval.join(' to '),sizeShares(t.sizes)])));
const localForces=constLiteral('packages/sim/battle-theatres.mjs','localForces');
add('','A system can name local forces instead. They replace the sizes of its tier, and a lead given here replaces the capital ship of that navy (17.13, Sizes):','');
add(table(['Local forces','Battle sizes','Lead ship'],Object.entries(localForces).map(([id,x])=>[id,sizeShares(x.sizes),Object.entries(x.lead??{}).map(([navy,hulls])=>titleCase(navy)+': '+Object.keys(hulls).map(hullName).join(' or ')).join('; ')])),'');
// When each group is in force, with a story state that must bring it up (checked against battleTheatre below).
const gone={'canon.ancientsDeparted':true};
const periods={
  early:['2258',{year:2258}],
  earthLanes:['2258 to 2260, where no other row of that time applies',{year:2260}],
  narnWar:['2259, before Narn surrenders',{year:2259}],
  postSurrender:['2259, after Narn surrenders or is freed',{year:2259,flags:{'canon.narnSurrender':true}}],
  shadowWar:['2260, during the Shadow war',{year:2260,shadowWar:true}],
  shadowWarOpenZagros:['2260, during the Shadow war once the Zagros blockade is lifted (replaces the Zagros row above)',{year:2260,shadowWar:true,flags:{'canon.zagrosBlockadeLifted':true}}],
  ancientWar:['2261, during the Shadow war',{year:2261,shadowWar:true}],
  leaguePatrols:['2261 after the Shadow war, where no other row of that time applies; 2262 after the Centauri withdraw',{year:2262,flags:{'canon.centauriWithdrawn':true}}],
  postAncientsLeague:['2261, once the ancients have departed',{year:2261,flags:gone}],
  casteEvacuation:['2261 after the Shadow war, until Earth is liberated or the side story `side-proxima` is settled',{year:2261}],
  minbariPatrols:['2261 after the Shadow war, where no other row of that time applies',{year:2261,flags:{'canon.earthLiberated':true}}],
  earthWar:['2261 after the Shadow war, until Earth is liberated',{year:2261}],
  shippingAttacks:['2262, until the mission `ch5-movements` is settled',{year:2262}],
  centauriWar:['2262, after the mission `ch5-movements`, until the Centauri withdraw',{year:2262,flags:{'ch5.pod':'any'}}],
};
expect(Object.keys(phaseGroups).join()===Object.keys(periods).join(),'the theatre periods changed ('+Object.keys(phaseGroups).join()+'); describe them in A6.7.');
const theatreRow=(period,tier,title,systems,ids,forces)=>{expect(!forces||localForces[forces],'a theatre names the unknown local forces '+forces+'.');for(const id of ids)expect(scenes.some(x=>x.id===id),'a theatre names the unknown scene '+id+'.');return [period,tier,title,systems.map(sysName).join(', '),ids.join(', '),forces??''];};
for(const [phase,groups] of Object.entries(phaseGroups)){
  const {year,flags={},shadowWar=false}=periods[phase][1],[,title,systems]=groups[0];
  const found=theatres.battleTheatre({systemId:systems[0],campaignYear:year,encounterFlags:flags,shadowWar});
  expect(found?.outlook.title===title,'the theatre period '+phase+' no longer runs as A6.7 says.');
}
const epsilonEarly=theatres.battleTheatre({systemId:'epsilon',campaignYear:2258}),epsilonLate=theatres.battleTheatre({systemId:'epsilon',campaignYear:2261,encounterFlags:gone});
expect(epsilonEarly?.visitOnly&&epsilonEarly.varyFirstScene&&epsilonLate?.visitOnly,'the incidents of Epsilon changed; correct A6.7.');
add('','Scenes run in the order listed, one after the other; a war that A6.5 has running in the system takes a turn too. Once the ancients have departed, and in Epsilon, the first scene is drawn at random. Epsilon\'s incidents start only while a pilot is there and are shown with a '+pct(epsilonEarly.outlook.chance)+' chance. Where the 2261 rows name the same system, the order of precedence is: caste evacuation, Earth civil war, the rows for the departed ancients, the League patrols, the Minbari patrols.','');
add(table(['Period','Tier','Title shown','Systems','Scenes, in order','Local forces'],[
  theatreRow('2258 to 2262','trade',epsilonEarly.outlook.title,['epsilon'],epsilonEarly.scenes),
  theatreRow('From 2261, once the ancients have departed (replaces the row above)','trade',epsilonLate.outlook.title,['epsilon'],epsilonLate.scenes),
  ...Object.entries(phaseGroups).flatMap(([phase,groups])=>groups.map(([tier,title,systems,ids,forces])=>theatreRow(periods[phase][0],tier,title,systems,ids,forces))),
]));
h3('A6.8 Seasonal incidents');
add('Subjects for the local incidents of section 17: each gives an ordinary rescue, escort or defence a story that fits the year. A row can come up while every condition in it holds. Mode is the kind of incident it can dress; blank fits a defence. After a rescue the pilot may hand the load over by radio: the referral pays no bonus and raises standing with the faction named by 1, and the paid transfer adds the bonus shown to the fee and changes no standing. The last two goods columns name the good that the referral makes 10% cheaper in that system, and the good that gets dearer there when the ship is lost after a pilot answered the call (section 17).','');
const incidentOffers=r=>{
  const offers=rescueChoices.rescueOffers({theme:r,rescue:{}},{account:{}},0);
  expect(offers.length===2&&offers[0].action==='rescue-faction'&&offers[1].action==='rescue-paid','the incident '+r.id+' no longer offers one referral and one paid transfer.');
  expect(!offers[0].localSupply||offers[0].localSupply===r.supply,'the referral for '+r.id+' lowers the price of another good.');
  return offers;
};
const incidentFields=new Set(['id','supply','mode','year','systems','title','brief','kind','faction','unless','unlessAny','requires','shadow']);
add(table(['Id','Title','Year','Systems','Mode','Aboard','Faction','Needs flag','Blocked by flag','Needs the Shadow war','Referral (goes to)','Paid transfer (bonus)','Referral makes cheaper','Loss makes dearer','What the pilot is told'],
  seasons.seasonIncidents.map(r=>{
    for(const key of Object.keys(r))expect(incidentFields.has(key),'the incident '+r.id+' has a field no column shows: '+key+'.');
    return [r.id,r.title,r.year,r.systems.map(sysName).join(', '),r.mode??'',r.kind==='passenger'?'passengers':r.kind,titleCase(r.faction),r.requires??'',[r.unless,...(r.unlessAny??[])].filter(Boolean).join(' or '),r.shadow?'yes':'',...incidentOffers(r).map((o,i)=>i?o.label+' (+'+o.credits+' cr)':o.label+' ('+titleCase(o.faction)+')'),incidentOffers(r)[0].localSupply?commoditiesJson.goods[r.supply].name:'',r.supply?commoditiesJson.goods[r.supply].name:'',r.brief];
  })));

h3('A6.9 Interceptor contracts');
add('While a pilot carries the load of one of these incidents to its destination, the employer may send one hired interceptor after it (section 17). It comes only in the year shown, and never once the cancelling story flag is set. A load that is not listed is never intercepted.','');
const interceptors=constLiteral('packages/sim/transit-interception.mjs','contracts');
add(table(['Load (A6.8)','Employer','Hull','Year','Cancelled by flag'],
  Object.entries(interceptors).map(([id,row])=>{
    const incident=seasons.seasonIncidents.find(r=>r.id===id);
    expect(incident,'the interceptor contract '+id+' names no seasonal incident.');
    expect(row.length>=3&&row.length<=4&&fleet.fleetFits[row[1]],'the interceptor contract '+id+' has changed shape.');
    return [incident.title+' (`'+id+'`)',row[0],fleet.fleetFits[row[1]].name,row[2],row[3]??''];
  })));

// ---------- A7 NPCs ----------
h2('A7','NPC captains, champions, traffic and hire','A captain tier is the skill of an NPC crew. The factors scale the ship it flies: throttle (fraction of the ship\'s own maximum), turn (fraction of its turn rates), gun cooldown, hull and shield structure, weapon damage. Credit bonus is added to the credits in the ship\'s purse, which are paid out when it is boarded; destroying the ship drops no credits. Rare and Unique are the chances in percent that a drop is Rare or Unique hardware.');
h3('A7.1 Crew tiers');
add(table(['Tier','Label','Throttle','Turn','Weave (1 = full)','Cooldown','Structure','Shield','Weapon damage','Credit bonus','Rare %','Unique %'],
  Object.keys(crewRules.tiers).map(t=>{const c=crewRules.tiers[t];return [t,c.label,num(c.throttle),num(c.turn),c.weave!==undefined?num(c.weave):'1',num(c.cooldown),num(c.structure),num(c.shield),num(c.weaponDamage),num(c.creditBonus),num(c.rarePercent),num(c.uniquePercent??0)];})));
add('','`ancient` is only for Shadow ships met outside the story (9.4). No ordinary crew rolls it or is promoted to it.','');
add('','Tier weights for traffic by legal role (percent), and the champion multiplier by system traffic class:','');
add(table(['Role','Standard','Veteran','Champion'],Object.entries(crewRules.weights).map(([r,w])=>[r,w.standard,w.veteran,w.champion])));
add(table(['Traffic class','Champion multiplier'],Object.entries(crewRules.trafficChampionMultiplier).map(([k,v])=>[k,num(v)])));
h3('A7.2 Named champions');
add('Named champions are single prize ships with a fixed captain, hail line and tactic. Their drop chance for a Unique item is '+num(champions.CHAMPION_UNIQUE_PERCENT)+'%.','');
add(table(['Id','Captain','Hull','Armour','Shield','Weapon','Tactic','Signature item'],
  Object.entries(champions.prizeChampions).map(([id,c])=>[id,c.captain,c.hull,c.armor,c.shield,c.weapon,c.tactic,c.signatureName])));
h3('A7.3 AI behaviour');
add('Throttle is the fraction of the ship\'s maximum speed each behaviour asks for. Tactic profiles set the preferred engagement distance as a fraction of the weapon range, hard minimum and maximum distances, band width, lateral movement and pursuit.','');
add(table(['Behaviour','Throttle fraction'],Object.entries(tactics.throttle).map(([k,v])=>[k,num(v)])));
add(table(['Profile','Preferred','Minimum m','Maximum m','Band','Lateral','Pursuit','Special'],
  Object.entries(tactics.profiles).map(([id,p])=>[id,num(p.preferred),num(p.minimum),num(p.maximum),num(p.band),num(p.lateral),num(p.pursuit),['strafe','dart'].filter(k=>p[k]).join(', ')])));
add('Strafing hulls: '+tactics.strafingHulls.join(', ')+'. Disengage time '+tactics.disengageSeconds+' s; a defending wing pursues out to '+num(tactics.defendingWingPursuitRange)+' m.','');
h3('A7.4 Traffic profiles and schedules');
add('Each system has a traffic profile. Lanes is the number of approach lanes at the port (one fleet wave occupies a lane while it is visiting). Ship budget is the number of traffic ships a system may carry; the standing patrol reserve and the war budget are added to it. Services is the number of scheduled service runs that start from the system, each a wave that shuttles between this system and a neighbour with a ship budget of at least 7 (service size, where given, caps the ships in such a wave). Bulk chance is the chance that a freight leader is a bulk freighter rather than a cargo freighter. Reinforce is the chance an armed leader gets one extra guard. Patrol gives the waves a standing patrol runs and the escorts per wave. Errand weights choose what each wave of NPC ships is doing in the system; they never choose what a port\'s Contracts terminal posts. The piracy weight is also the system\'s piracy value (A4.1), which the contract rules of section 11 read. Local security, from -3 to 3, changes the patrol weight by +50% for each level above 0 and by -20% for each level below, and the piracy and smuggling weights by a third less for each level above 0 and a third more for each level below. A visit lasts '+traffic.visitSeconds+' s at a port, stretched by a factor drawn from '+traffic.stayFactor.join(' to ')+'; a route refreshes after '+traffic.refreshAfterLegs+' legs; NPC ships are disabled rather than destroyed '+pct(traffic.npcDisableChance)+' of the time; war budget bonus by war level '+traffic.warBudget.join(', ')+'.','');
add(table(['Profile','Label','Lanes','Ship budget','Services','Bulk chance','Reinforce','Patrol waves','Patrol escorts','NPC traffic errand weights','Outlook shown on the star chart'],
  Object.entries(traffic.profiles).map(([id,p])=>[id,p.label,p.lanes,p.shipBudget,p.services+(p.serviceSize?' (size '+p.serviceSize+')':''),num(p.bulkChance),num(p.reinforce),p.patrol.waves,p.patrol.escorts.join(' to '),Object.entries(p.contracts).map(([k,v])=>k+' '+v).join(', '),p.activity])));
for(const [id,p] of Object.entries(traffic.profiles))for(const key of Object.keys(p))expect(['label','activity','lanes','shipBudget','services','serviceSize','bulkChance','reinforce','patrol','contracts'].includes(key),'the traffic profile '+id+' has a field no column shows: '+key+'.');
add('','**Patrols**: navy on duty at a system with security, how many escorts, and the capital visitor schedule.','');
add(table(['System','Navy','Escorts','Capital','Capital visitor'],
  Object.entries(traffic.patrols.security).map(([id,p])=>[sysName(id),p.navy,p.escorts.join(' to '),p.capital?'yes':'no',p.visitor?p.visitor.hullId+' every '+p.visitor.everySeconds+' s, '+pct(p.visitor.chance)+' chance, stays '+p.visitor.staySeconds+' s':''])));
add('Reserve security '+traffic.patrols.reserveSecurity+'; respawn after '+traffic.patrols.respawnSeconds.capital+' s (capital) or '+traffic.patrols.respawnSeconds.escort+' s (escort); a disabled ship lingers '+traffic.patrols.disabledLingerSeconds+' s; patrols orbit at radius '+traffic.patrols.orbit.radius+' m, height '+traffic.patrols.orbit.height+' m, speed '+traffic.patrols.orbit.speed+' m/s.','');
add('','**Staged clashes** between belligerents, by war level (1 border, 2 deeper, 3 heart of the war):','');
const cl=traffic.clashes;
add(table(['War level','Interval s','Duration s','Leaders (role weights)','Guards (count, role weights)'],
  Object.keys(cl.intervalSeconds).map(k=>[k,cl.intervalSeconds[k].join(' to '),cl.durationSeconds[k].join(' to '),Object.entries(cl.leaders[k]).map(([r,v])=>r+' '+v).join(', '),cl.guards[k].count.join(' to ')+': '+Object.entries(cl.guards[k].roles).map(([r,v])=>r+' '+v).join(', ')])));
add('Sides start '+cl.separation+' m apart, never closer than '+cl.minPilotDistance+' m to the pilot or '+cl.minSiteDistance+' m to a station. A fight is staged live only once a pilot has been in the system for '+cl.watchSeconds+' s, and the system still counts as watched for '+cl.watchGraceSeconds+' s after the last pilot leaves. A clash ends when one side has no ship left, when its objective is settled or when its duration runs out; the survivors then leave (section 17).','');
for(const key of Object.keys(cl))expect(['note','intervalSeconds','durationSeconds','leaders','guards','separation','minPilotDistance','minSiteDistance','watchSeconds','watchGraceSeconds','retreatAfterSeconds'].includes(key),'npc-traffic.json has a clash figure that A7.4 does not show: '+key+'.');
add('','**Errands**: the ships a wave on each errand is made of. Leaders and guards are drawn by role, and the faction\'s ship for the role is in the table below. A corsair is a Salt Jackal, and a freighter is a Bulk freighter at the profile\'s bulk chance and otherwise a Cargo freighter. From war level 2 a patrol uses the war columns.','');
add(table(['Errand','Purpose the ship gives','Plan','Role','Leaders (hull class weights)','Escort count weights (0, 1, 2, ...)','Guards','Leaders at war','Escort count weights at war'],
  Object.entries(traffic.contracts).map(([id,c])=>[id,c.motivation,c.plan,c.role,Object.entries(c.leaders).map(([k,v])=>k+' '+v).join(', '),c.escorts.join(', '),Object.entries(c.guards).map(([k,v])=>k+' '+v).join(', '),Object.entries(c.warLeaders??{}).map(([k,v])=>k+' '+v).join(', '),(c.warEscorts??[]).join(', ')])));
for(const [id,c] of Object.entries(traffic.contracts))for(const key of Object.keys(c))expect(['plan','role','leaders','guards','escorts','warLeaders','warEscorts','motivation'].includes(key),'the errand '+id+' has a field no column shows: '+key+'.');
add('','**Ships by role for each faction**. A single name is the only ship for the role; numbers are weights. The Drazi, Shadow and Vorlon rows are used only in route battles and story missions; they have no frigate, and a frigate there is the cruiser.','');
const localNavies=constLiteral('packages/sim/route-battle-fleet.mjs','localNavies');
const roleCell=v=>v===undefined?'':typeof v==='string'?hullName(v):Object.entries(v).map(([h,w])=>hullName(h)+' '+(typeof w==='object'?w.weight+' from '+w.fromYear:w)).join(', ');
add(table(['Faction','Capital','Cruiser','Frigate','Fighter'],
  [...Object.entries(traffic.navies),...Object.entries(localNavies)].map(([f,n])=>{
    for(const key of Object.keys(n))expect(['capital','cruiser','frigate','fighter'].includes(key),'the navy '+f+' has an unknown role '+key+'.');
    return [titleCase(f),...['capital','cruiser','frigate','fighter'].map(r=>roleCell(n[r]))];
  })));
h3('A7.5 Hired crews');
add('A pilot can hire up to '+hired.MAX_HIRES+' crews, each flying its own hull. The rate is the credits for one paid day of '+hired.DUTY_SECONDS+' s of flight, paid in advance (section 10). A yard hires out the hulls below that it also sells, under the same condition as a sale.','');
const hirePorts=[...hangarPorts,...Object.keys(restricted).map(id=>region.get(id).privatePort).filter(p=>p.services.hangar)];
add(table(['Hull','Rate (credits per paid day)','Hired out at','Condition'],hullIds.filter(id=>hired.dutyRate(id)).map(id=>{
  const sale=shipSales.find(s=>s.hullId===id);expect(sale,'the hired hull '+id+' is sold nowhere.');
  const at=hirePorts.filter(p=>dealer.stocked(p.services.hangar,'shipyard',id)&&(!sale.ports||sale.ports.includes(p.id))&&(!sale.vendor||p.id===sale.vendor+'-port'));
  expect(at.length,'no port hires out '+id+'.');
  return [hullName(id),hired.dutyRate(id),at.length>8?at.length+' ports: '+at.map(p=>p.name).join(', '):at.map(p=>p.name+' ('+sysName(p.systemId)+')').join(', '),
    [sale.level?'licence level '+sale.level:'',sale.minPilotLevel?'pilot level '+sale.minPilotLevel:'',sale.permit?titleCase(sale.permit)+' permit':''].filter(Boolean).join('; ')];
})));
h3('A7.6 Loot, containers and boarding pools');
add('Mission and champion rewards roll a grade with these odds (percent). For boarding salvage and containers, one Unique result in '+Math.round(1/lootMod.eliteUniqueChance)+' becomes an Elite Unique (A3.4); a mission never gives one. Containers are bought at ports. Boarding pools list the outfits a boarded ship of that class can yield.','');
add(table(['Source','Regular','Rare','Unique'],[['Mission reward',...['Regular','Rare','Unique'].map(k=>lootSources.mission[k])],['Named champion',...['Regular','Rare','Unique'].map(k=>lootSources.namedChampion[k])],...lootSources.containers.map(c=>[c.name+' ('+num(c.price)+' cr)',c.odds.Regular,c.odds.Rare,c.odds.Unique])]));
add(table(['Boarded ship class','Possible outfits'],Object.entries(lootSources.boardingPools).map(([k,v])=>[k,v.join(', ')])));
h3('A7.7 Named routes');
add('Waves that always run, apart from the ordinary errands of A7.4. Each starts in its start system and flies to its stops in turn, then begins again.','');
{
  const path='packages/sim/faction-fleet.mjs',source=readFileSync(resolve(root,path),'utf8');
  const extra=[...source.matchAll(/^  if\((\w+)(?:\(region\))?\)routes\.push\((\[.*\])\);\r?$/gm)].map(m=>[m[1],Function('return '+m[2])()]);
  const when={shadowWar:'during the Shadow war',rangerCourierActive:'from 2260'};
  expect(extra.length===2&&extra.every(([key])=>when[key])&&source.split('routes.push(').length===3,'the conditional named routes in faction-fleet.mjs changed.');
  add(table(['Route','Start system','Stops','Faction','Ships, lead first','Runs'],[...constLiteral(path,'namedRoutes').map(r=>['',r]),...extra].map(([key,[id,start,stops,faction,...ships]])=>
    [titleCase(id),sysName(start),stops.map(sysName).join(', '),titleCase(faction),ships.map(hullName).join(', '),key?when[key]:'always'])));
}
h3('A7.8 Regional vaults');
add('A regional vault is a container sold only at one port, to a pilot who qualifies. It costs '+num(vaults.regionalVaults[0].price)+' credits and rolls the odds of the Vault shipping container in A7.6, with that container\'s Rare and Unique results. Only its Elite Unique result differs: it is one of the Elite Uniques listed here (A3.4).','');
{
  const who={'vault-survey-freight':'anyone','vault-ranger':'a pilot with a current Ranger commission','vault-nial':'a pilot able to buy the Nial','vault-interface':'a pilot able to buy the Flyer or the Nial','vault-vorlon':'a pilot able to buy the Vorlon fighter','vault-technomage':'a pilot able to buy the Technomage transport'};
  add(table(['Vault','Port','Who may buy','Elite result (base item)'],vaults.regionalVaults.map(v=>{
    expect(who[v.id]&&(who[v.id]==='anyone')===!v.eligible,'the vault '+v.id+' has a condition A7.8 does not describe.');
    const at=ports.portById.get(v.portId)??region.get(v.portId.replace(/-port$/,''))?.privatePort;expect(at,'the vault '+v.id+' is sold at no port.');
    return [v.name,at.name+' ('+sysName(at.systemId)+')',who[v.id],v.eliteBaseIds.map(base=>{const e=elite.eliteDesigns.find(x=>x.baseOutfitId===base);expect(e,'no Elite Unique for '+base+'.');return e.name+' ('+base+')';}).join(', ')];
  })));
}

writeFileSync(resolve(root,out),doc.join('\n').replace(/\n{3,}/g,'\n\n')+'\n','utf8');
console.log('wrote '+out);
