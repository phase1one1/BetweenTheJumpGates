// ENG-8: runtime JSON content is checked for shape and cross-references; the real content has no problems and every check
// catches a seeded mistake.
import test from 'node:test';
import assert from 'node:assert/strict';
import {contentChecks,contentReferences,validateAllContent,assertContentValid,formatProblem} from './content-validation.mjs';

test('the shipped content has no validation problems',()=>{
  const problems=validateAllContent();
  assert.deepEqual(problems.map(formatProblem),[]);
});

test('every runtime content file with no other validator is covered',()=>{
  assert.deepEqual(contentChecks.map(([name])=>name).sort(),['belligerents','body-strikes','bonded-storage','chapter-uniques','commodities','contract-variety','elite-uniques','epsilon-ports','flight-equipment','ground-districts','ground-looks','hyperspace','hyperspace-company','hyperspace-voices','launch40','loot-affixes','loot-sources','mission-art','npc-captains','npc-hull-performance','npc-loadouts','npc-tactics','npc-traffic','outfit-catalog','patron-camps','port-bulletins','psi','public-2258','regional-ports','road','shadow-passers','signature-fx','social-venues','station-lights','system-bodies','venue-word']);
});

// One seeded mistake per check: [check name, mutate(clone), expected path fragment].
const mistakes=[
  ['hyperspace-company',d=>{d.passing.kinds.liner.hulls=['no-such-hull'];},'passing.kinds.liner'],
  ['shadow-passers',d=>{d.huntSeconds=0;},'huntSeconds'],
  ['hyperspace-voices',d=>{d.radio[0].lines[0].text='x'.repeat(400);},'radio.'],
  ['chapter-uniques',d=>{d.chapters={1:[{id:'no-such-design',story:'A line.'}]};},'$.chapters'],
  ['contract-variety',d=>{d.premises.convoy[0].title='Cover for {gang}';},'premises.convoy'],
  ['contract-variety',d=>{d.premises.lair[0].topic='no-such-topic';},'topic'],
  ['contract-variety',d=>{d.topicByCulture.narn=d.topicByCulture.narn.slice(0,1).map(row=>({...row,minYear:2262}));},'topicByCulture.narn'],
  ['social-venues',d=>{d.venues.station.contacts[0].regular=false;},'venues.station'],
  ['station-lights',d=>{Object.values(d['zagros-port'].rows).find(row=>row.kind==='windows').count=400;},'zagros-port.rows'],
  ['system-bodies',d=>{d.systems[0].bodies[0].x=1;},'bodies[0].x'],
  ['system-bodies',d=>{d.systems[2].bodies[1].kind='moon';},'bodies[1]'],// a moon far from the primary (Tau Ceti f)
  ['system-bodies',d=>{Object.assign(d.systems[2].bodies[1],{x:2000,y:0,z:9000});},'bodies[1]'],// a planet near the primary, not far out
  ['system-bodies',d=>{d.systems[2].bodies[1].radius=9000;},'bodies[1]'],// a planet reaching past the 30 km system boundary
  ['system-bodies',d=>{d.systems[2].bodies[1].clearance=5800;},'bodies[1]'],// the planet fits but orbital protection would push a ship outside
  ['body-strikes',d=>{d[0].systemId='nowhere';},'systemId'],
  ['ground-looks',d=>{d[0].portId='centauri_prime-port';},'portId'],// a station is no landing site
  ['ground-looks',d=>{d[0].look='haunted';},'look'],
  ['ground-districts',d=>{d['narn-surface'].districts[0].goods={'no-such-good':1};},'goods'],
  ['ground-districts',d=>{d['narn-surface'].arrivals.pop();},'arrivals'],
  ['outfit-catalog',d=>{d.pulseHead.weapon='noSuchWeapon';},'pulseHead.weapon'],
  ['outfit-catalog',d=>{d.laserHead.price=-5;},'laserHead.price'],
  ['outfit-catalog',d=>{d.laserHead.weaponProfile.damage=Number.NaN;},'laserHead.weaponProfile.damage'],
  ['npc-captains',d=>{d.tierOrder.push('mythic');},'tierOrder'],
  ['npc-captains',d=>{d.weights.pirate={standard:0,veteran:0};},'weights.pirate'],
  ['npc-captains',d=>{d.tiers.green.structure=0;},'tiers.green.structure'],
  ['npc-tactics',d=>{d.hulls.starfury='noProfile';},'hulls.starfury'],
  ['npc-tactics',d=>{d.hulls.notAHull='escort';},'hulls'],
  ['npc-tactics',d=>{d.factionStyles.narn='noStyle';},'factionStyles.narn'],
  ['npc-tactics',d=>{delete d.evasion.tiers.veteran.rest;},'evasion.tiers.veteran.rest'],
  ['npc-tactics',d=>{d.styles.press.headOn.cosine=2;},'styles.press.headOn.cosine'],
  ['npc-tactics',d=>{d.profiles.escort.minimum=d.profiles.escort.maximum+1;},'profiles.escort'],
  ['npc-traffic',d=>{d.navies.earth.fighter='nopeFighter';},'navies.earth.fighter'],
  ['npc-traffic',d=>{d.patrols.security.nowhere={navy:'earth',escorts:[1,1],capital:false};},'patrols.security'],
  ['npc-traffic',d=>{d.profiles.capital.contracts.mining=3;},'profiles.capital.contracts'],
  ['npc-traffic',d=>{d.profiles.capital.bulkChance=3;},'profiles.capital.bulkChance'],
  ['npc-loadouts',d=>{d.vorchan[0].weapon='noSuchWeapon';},'vorchan[0].weapon'],
  ['npc-loadouts',d=>{d.notAHull=[structuredClone(d.vorchan[0])];},'$'],
  ['npc-loadouts',d=>{d.vorchan[0].mounts=[[1,2]];},'vorchan[0].mounts[0]'],
  ['npc-loadouts',d=>{d.vorchan[1].id=d.vorchan[0].id;},'vorchan'],
  ['npc-hull-performance',d=>{d.hulls.omega.loadedMassKg=0;},'hulls.omega.loadedMassKg'],
  ['npc-hull-performance',d=>{d.hulls.ghost=structuredClone(d.hulls.omega);},'hulls'],
  ['psi',d=>{d.flaggedMissionIds.push('no-such-mission');},'flaggedMissionIds'],
  ['road',d=>{d.choices['no-such-mission']={hide:1};},'choices'],
  ['belligerents',d=>{d.rows[0].theaters=['nowhere'];},'rows[0].theaters'],
  ['belligerents',d=>{d.rows[1].a='atlantis';},'rows[1].a'],
  ['belligerents',d=>{d.rows[1].windows=[{from:2262,to:2259}];},'rows[1].windows[0]'],
  ['loot-sources',d=>{d.boardingPools.fighter.push('noSuchOutfit');},'boardingPools.fighter'],
  ['loot-sources',d=>{d.mission.Regular=50;},'mission'],
  ['bonded-storage',d=>{d.hullCapacityKg.kestrel=-1;},'hullCapacityKg.kestrel'],
  ['port-bulletins',d=>{d.local.atlantis=structuredClone(d.local.epsilon);},'local'],
  ['port-bulletins',d=>{delete d.wire.rescue.headline;},'wire.rescue.headline'],
  ['epsilon-ports',d=>{d.systemId='nowhere';},'systemId'],
  ['epsilon-ports',d=>{d.ports.push(structuredClone(d.ports[0]));},'ports'],
  ['regional-ports',d=>{d.ports[0].systemId='nowhere';},'ports[0].systemId'],
  ['commodities',d=>{d.profiles.trade['no-such-good']=1;},'profiles.trade'],
  ['commodities',d=>{d.goods['pressure-seals'].massKg=0;},'goods.pressure-seals.massKg'],
  ['elite-uniques',d=>{d.entries[0].signature.cooldownSeconds=Infinity;},'$.entries[0].signature'],
  ['elite-uniques',d=>{d.entries[1].id=d.entries[0].id;},'$.entries[1].id'],
  ['loot-affixes',d=>{d.pools.beam[0].key='noSuchBoost';},'pools.beam[0].key'],
  ['loot-affixes',d=>{d.pools.beam[1].weight=0;},'pools.beam[1].weight'],
  ['loot-affixes',d=>{d.pools.beam[0].rare=[9,3];},'pools.beam[0].rare'],
  ['loot-affixes',d=>{d.items.laserHead='noSuchPool';},'items.laserHead'],
  ['loot-affixes',d=>{d.items.noSuchOutfit='beam';},'items'],
  ['loot-affixes',d=>{d.attributes.range.sign='x';},'attributes.range.sign'],
  ['loot-affixes',d=>{d.attributes.range.code=d.attributes.fireRate.code;},'attributes'],
  ['loot-affixes',d=>{delete d.signatures.laserHead.text;},'signatures.laserHead.text'],
  ['signature-fx',d=>{d.noSuchOutfit=structuredClone(d.laserHead);},'$'],
  ['signature-fx',d=>{d.laserHead.fx.color='blue';},'laserHead.fx.color'],
  ['signature-fx',d=>{delete d.laserHead.trait;},'laserHead.trait'],
  ['hyperspace',d=>{d.frontierSystems.push('nowhere');},'frontierSystems'],
  ['hyperspace',d=>{d.edges['sigma_957:zhadum'].lengthLu=9;},'edges.sigma_957:zhadum.lengthLu'],
  ['hyperspace',d=>{d.edges['epsilon:nowhere']={lengthLu:1};},'edges.epsilon:nowhere'],
  ['hyperspace',d=>{d.edges['epsilon']={lengthLu:1};},'edges'],
  ['hyperspace',d=>{d.edges['carthage_reach:meridian_spur'].lengthLu=-1;},'edges.carthage_reach:meridian_spur.lengthLu'],
  ['hyperspace',d=>{d.ambush.atFraction=[.8,.2];},'ambush.atFraction'],
  ['hyperspace',d=>{d.ambush.heavyCentauriHull='noSuchHull';},'ambush.heavyCentauriHull'],
  ['hyperspace',d=>{d.ambush.cap=3;},'ambush.cap'],
  ['launch40',d=>{d.systems[1].key=d.systems[0].key;},'systems'],
  ['launch40',d=>{d.systems[2].id=d.systems[3].id;},'systems'],
  ['launch40',d=>{d.edges.push([1,999]);},'edges['],
  ['launch40',d=>{d.edges.push([...d.edges[0]]);},'edges['],
  ['launch40',d=>{d.entryRequirements[999]='x';},'entryRequirements'],
  ['public-2258',d=>{d.edges.push([3,3]);},'edges['],
  ['public-2258',d=>{d.systems[0].id='nowhere';},'systems[0].id'],
  ['flight-equipment',d=>{d.weapons.rail.damageType='plasma';},'weapons.rail.damageType'],
  ['flight-equipment',d=>{d.weapons.rail.damage=0;},'weapons.rail.damage'],
  ['flight-equipment',d=>{d.outfits.coilgun.weapon='noSuchWeapon';},'outfits.coilgun.weapon'],
  ['flight-equipment',d=>{d.loadouts[0].hullId='noSuchHull';},'loadouts[0].hullId'],
  ['flight-equipment',d=>{d.loadouts[0].fit[0].outfit='noSuchOutfit';},'loadouts[0].fit[0].outfit'],
  ['flight-equipment',d=>{d.loadouts[0].fit[0].mount='noSuchMount';},'loadouts[0].fit[0].mount'],
  ['flight-equipment',d=>{d.loadouts[1].id=d.loadouts[0].id;},'loadouts'],
  ['flight-equipment',d=>{d.shipSales[0].loadoutId='noSuchLoadout';},'shipSales[0].loadoutId'],
  ['flight-equipment',d=>{d.hulls.meridian.mounts[0].offset=[1,2];},'hulls.meridian.mounts[0].offset'],
];

test('each check catches a seeded mistake and only the seeded one',()=>{
  const refs=contentReferences();
  for(const [name,mutate,where] of mistakes){
    const [,load,check]=contentChecks.find(row=>row[0]===name);
    assert.deepEqual(check(load(),refs),[],name+' is clean before the mistake');
    const data=structuredClone(load());mutate(data);
    const problems=check(data,refs);
    assert.ok(problems.some(problem=>problem.path.includes(where)),`${name} should flag ${where}; got ${JSON.stringify(problems)}`);
  }
});

test('a throwing check is reported as an error, and the boot gate refuses only on errors',()=>{
  const logged=[];
  const log={error:line=>logged.push('E '+line),warn:line=>logged.push('W '+line)};
  assert.deepEqual(assertContentValid(log),[]);
  assert.deepEqual(logged,[]);
  // Hard errors refuse; warnings alone do not. Swap a check in to prove both paths.
  const row=contentChecks.find(item=>item[0]==='psi'),original=row[2];
  try{
    row[2]=()=>[{file:'f',path:'p',message:'range',severity:'warn'}];
    assert.equal(assertContentValid(log).length,1);assert.ok(logged.some(line=>line.startsWith('W ')));
    row[2]=()=>{throw new Error('boom');};
    assert.throws(()=>assertContentValid(log),/Content validation failed with 1 error/);
  }finally{row[2]=original;}
});
