import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {dealerOutfits,testHangar} from '../../packages/sim/ship-shop.mjs';
import {cardModel,tileModel,traitLines} from './outfit-card-model.mjs';
import {displayLoadout} from './display-loadout.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',account:{items:[],hardwareMounts:{},patrons:{}}};
const stock=dealerOutfits(pilot,testHangar({}).hangar,'gorash');
const item=id=>stock.find(entry=>entry.id===id);
const model=(id,extra={})=>cardModel(item(id),{fit,pilot,testMode:true,price:'0 cr',...extra});

test('ammo cards use the quoted unit price, including test mode and local fees',()=>{
  const price=item=>cardModel({id:'heavyMissile',category:'ammunition',...item}).stats.find(row=>row.key==='price').value;
  assert.equal(price({}),100);
  assert.equal(price({price:0}),0);
  assert.equal(price({price:125}),125);
});

test('every dealer outfit has a card with at most three core stats (four for point defense) and short properties',()=>{
  for(const entry of stock){
    const card=cardModel(entry,{fit,pilot,testMode:true});
    assert.ok(card,entry.id);
    assert.ok(card.stats.length<=(card.ident?.startsWith('Point defense')?4:3),entry.id+' core stats');
    assert.ok(card.props.length<=5,entry.id+' properties');
    assert.ok(card.props.every(line=>line.length<=(entry.uniqueGrade==='elite'||card.grade==='elite'?110:70)),entry.id+' property lines are short: '+card.props.find(line=>line.length>70));
    assert.ok(['regular','rare','unique','elite'].includes(card.grade));
  }
});

test('every drive card shows its overdrive line (owner 2026-11-29)',()=>{
  const drives=stock.filter(entry=>entry.category==='drive'||entry.socket==='drive');
  assert.ok(drives.length>0);
  for(const entry of drives){
    const card=cardModel(entry,{fit,pilot,testMode:true});
    assert.ok(card.details.some(group=>group.rows.some(([label,value])=>label==='Overdrive'&&/^\+\d+% speed · \+\d+% thrust · \d+ energy\/s$/.test(value))),entry.id+': '+JSON.stringify(card.details));
  }
  const house=cardModel({id:'houseDrive'},{fit,pilot,testMode:true});
  assert.ok(house.details.some(group=>group.rows.some(([label,value])=>label==='Overdrive'&&value==='+40% speed · +25% thrust · 35 energy/s')),JSON.stringify(house.details));
});

// Owner request 2026-11-27: every player weapon and point-defence turret carries a one-line in-world quote; graded copies inherit it.
test('every player weapon card shows a short attributed quote, and the railgun reads strong against hulls',()=>{
  const ids=['coilgun','missileRack','houseEmitter','heavyParticle','precisionEmitter','closeEscort','laserHead','pulseHead','surveyLance',
    'railgun','lightLauncher','mediumLauncher','heavyLauncher','defenseLaser','defenseMinigun'];
  for(const id of [...ids,'railgun_r2','railgun_u','laserHead_r1']){
    const card=cardModel({id},{fit,pilot,testMode:true});
    assert.ok(card?.about.quote,id+' quote');
    assert.ok(card.about.quote.text.length<=90&&card.about.quote.by.length<=45,id+' quote is one short line');
  }
  assert.equal(cardModel({id:'railgun_u'},{fit,pilot}).about.quote.text,cardModel({id:'railgun'},{fit,pilot}).about.quote.text);
  assert.match(cardModel({id:'railgun'},{fit,pilot}).about.quote.text,/hull like butter/);
  assert.match(cardModel({id:'railgun'},{fit,pilot}).ident,/strong against hulls/);
  assert.match(cardModel({id:'coilgun'},{fit,pilot}).ident,/strong against armor/);
  assert.equal(cardModel({id:'courierScreen'},{fit,pilot}).about.quote,undefined);
});

test('every Unique card on the dealer list and in storage shows its signature line, compact exclusives included',()=>{
  const uniques=stock.filter(entry=>cardModel(entry,{fit,pilot,testMode:true}).grade==='unique');
  for(const id of ['crystalReactor','sheathShield','phaseDrive'])assert.ok(uniques.some(entry=>entry.id===id),id+' is listed as a Unique');
  for(const entry of uniques){
    const card=cardModel(entry,{fit,pilot,testMode:true});
    assert.match(card.signature,/^Signature · /,entry.id);
    assert.ok(!card.signature.includes('arrives soon'),entry.id);
  }
  assert.match(model('crystalReactor').signature,/^Signature · Held light: after 6 s without firing/);
  assert.match(model('sheathShield').signature,/^Signature · Quiet mending: /);
  assert.match(model('phaseDrive').signature,/^Signature · Phase slip: /);
  // The same line on a stored item (a compact reward held as hardware).
  const stored={id:'compact-reward',template:'hardware',outfitId:'phaseDrive',baseOutfitId:'phaseDrive',permit:'shadow',rarity:'Unique',name:'Veil phase drive'};
  assert.match(cardModel(stored,{fit,pilot,testMode:true}).signature,/Phase slip/);
});

test('core stats are chosen per category',()=>{
  const labels=id=>model(id).stats.map(row=>row.label);
  assert.deepEqual(labels('laserHead'),['Damage per second','Range','Damage per shot']);
  assert.deepEqual(labels('courierDrive'),['Hyper rating','Lock range','Speed']);
  assert.deepEqual(labels('compactScreen'),['Capacity','Recharge']);
  assert.deepEqual(labels('ablativePlating'),['Armor']);
  assert.deepEqual(labels('fusionReactor'),['Output']);
  assert.deepEqual(labels('vernierJets'),['Agility']);
  assert.deepEqual(labels('gateScanner'),['Scan range','Contacts']);
  assert.deepEqual(labels('focus'),['Weapon damage']);
});

test('weapon cards show the extended reach of regular, boosted and Elite weapons',()=>{
  const reach=id=>cardModel({id},{fit,pilot,testMode:true}).stats.find(row=>row.key==='range').value;
  assert.equal(reach('laserHead'),4500);
  assert.equal(reach('laserHead_e'),5250);
  assert.equal(reach('laserHead_r2_rg100'),4950);
  assert.equal(reach('railgun_u'),11250);
  assert.equal(reach('heavyLauncher'),10640);
  assert.equal(reach('heavyLauncher_e'),14896);
});

test('every mage tool states its effect and key numbers; the survey drone says it is not yet active',()=>{
  const cards=Object.fromEntries(['mage_mirage','mage_veil','mage_probe','mage_repair'].map(id=>[id,cardModel({id,category:'mage-utility'},{fit,pilot,testMode:true})]));
  for(const [id,card] of Object.entries(cards)){
    assert.ok(card,id);
    assert.ok(card.stats.length>=2&&card.ident,id+' has stats and an effect line');
    assert.ok(card.ident.length<=70,id);
    assert.ok(card.reqs.some(req=>/Mage service/.test(req.text)),id+' lists its operating requirement as a chip');
  }
  assert.deepEqual(cards.mage_mirage.stats.map(r=>r.label+r.value),['Charges3','Cooldown30','Lasts8']);
  assert.ok(cards.mage_repair.stats.some(r=>r.label==='Repairs'&&r.value===15));
  assert.match(cards.mage_probe.ident,/^Not yet active/);
  assert.ok(!cards.mage_probe.stats.some(r=>r.label==='Lasts'));
});

test('properties replace the tables: damage strength, range, rolls and drive traits',()=>{
  const laser=model('laserHead_r2');
  assert.match(laser.ident,/strong against shields/);
  assert.ok(laser.details.some(group=>group.rows.some(([label,value])=>label==='Full damage to'&&value==='360 m')),'full damage range is a detail');
  assert.deepEqual(laser.boosts,['+3 damage'],'the colour says it is a Rare: no "(rare roll)" tag');
  assert.ok(!laser.props.some(line=>/shield.armor/i.test(line)||/Damage at|Full damage/.test(line)));
  assert.ok(model('courierDrive').props.includes('Clean handoff: +25 % speed for 8 s'));
  assert.doesNotMatch(model('houseDrive').props.join('|'),/Current/);
  assert.match(model('houseDrive').props.join('|'),/Storm lock: 75 %/);
  assert.match(model('phaseDrive').props.join('|'),/1 hop skip/);
  assert.ok(!model('compactScreen').props.some(line=>/standard/i.test(line)));
  assert.deepEqual(traitLines({beamSurge:{bonus:.25,seconds:4}}),['Clean handoff: +25 % speed for 4 s']);
});

test('comparison against the installed part: green up and red down arrows with the difference',()=>{
  const drive=model('courierDrive');
  const hyper=drive.stats.find(row=>row.key==='hyper');
  assert.equal(hyper.delta.direction,'up');assert.equal(hyper.delta.text,'+0.5');
  assert.equal(drive.counterName,'Meridian factory drive');
  assert.equal(drive.stats.find(row=>row.key==='lock').delta.text,'+300 m');
  const screen=model('compactScreen');
  assert.equal(screen.stats.find(row=>row.key==='shield').delta.direction,'down','a smaller shield than the courier screen is a red arrow');
  assert.equal(screen.stats.find(row=>row.key==='recharge').delta.direction,'up');
  // Nothing is compared for an item that is itself installed.
  assert.ok(model('courierDrive',{installed:true}).stats.every(row=>!row.delta));
});

test('requirements are listed, and unmet ones are marked',()=>{
  const phase=model('phaseDrive',{testMode:false});
  const permit=phase.reqs.find(req=>/permit/i.test(req.text));
  assert.equal(permit.met,false);assert.match(permit.text,/Shadow permit/);
  const withPermit=cardModel(item('phaseDrive'),{fit,pilot:{...pilot,account:{...pilot.account,patrons:{compact:'shadow'}}},testMode:false});
  assert.equal(withPermit.reqs.find(req=>/permit/i.test(req.text)).met,true);
  assert.ok(model('courierDrive').reqs.every(req=>req.met));
  // A weapon too heavy for the headroom: the comparison leads with a red problem (mass is no longer a chip).
  const heavy=cardModel(item('rangerNeutronHead'),{fit,pilot,testMode:true});
  assert.match(heavy.comparison?.problem?.title??'',/^Too heavy/);
  const installed=model('courierDrive',{installed:true});
  assert.equal(installed.installed,true);assert.deepEqual(installed.reqs,[]);
});

test('outfit cards use the pilot’s fitting capacity and remote models can show the trained fit',()=>{
  const current={...pilot,loadoutId:'meridian-surveyor'};
  const before=cardModel(item('heavyLauncher'),{pilot:current,testMode:true}).comparison;
  const trained={...current,training:{ranks:{'mass-1':5}}};
  const after=cardModel(item('heavyLauncher'),{pilot:trained,testMode:true}).comparison;
  assert.ok(before.fit.over>0);
  assert.equal(after.fit.over,0);
  assert.equal(before.fit.after,after.fit.after);
  assert.ok(after.fit.capacity>before.fit.capacity);
  const id='meridian-surveyor~surveyLance~courierScreen~heavyLauncher';
  assert.equal(displayLoadout(id).id,id);
  assert.equal(describeLoadout(id),undefined,'viewing another pilot does not grant fitting permission');
});

test('grades: name, type line and tile text carry Regular, Rare or Unique, and rare tiles differ',()=>{
  const rare=['courierDrive_r1','courierDrive_r2','courierDrive_r3'].map(id=>tileModel(item(id)));
  assert.ok(rare.every(tile=>tile.grade==='rare'&&tile.title==='Courier vector drive \u00B7 Rare'));
  assert.equal(new Set(rare.map(tile=>tile.roll)).size,3,'the three rare rolls read differently');
  assert.match(rare[0].roll,/\+0\.06/);
  assert.equal(tileModel(item('courierDrive')).title,'Courier vector drive');
  const unique=tileModel(item('courierDrive_u'));
  assert.equal(unique.grade,'unique');assert.equal(unique.title,'Blue Shift Express \u00B7 Unique');
  assert.equal(model('courierDrive_r2').type,'Rare drive');
  assert.equal(model('courierDrive_u').type,'Unique drive');
  assert.equal(model('courierDrive').gradeLabel,'Common');
  const css=readFileSync(new URL('./outfit-card.css',import.meta.url),'utf8');
  const colour=name=>css.match(new RegExp('--grade-'+name+':(#[0-9a-f]{6})'))[1];
  assert.equal(new Set([colour('regular'),colour('rare'),colour('unique')]).size,3,'three distinct grade colours');
  assert.match(css,/\[data-grade=rare\]\{--grade:var\(--grade-rare\)/);
});

test('factory parts show built in, with no mass',()=>{
  const card=model('meridianFactoryDrive',{installed:true});
  assert.equal(card.massText,'built in');assert.equal(card.name,'Meridian factory drive');
  assert.deepEqual(card.stats.map(row=>row.num),['1','1,200','391']);
  assert.ok(card.props.some(line=>/replacing it sends it to your locker/i.test(line)));
});
