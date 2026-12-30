import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {test} from 'node:test';
import {missionScenePortrait} from './mission-scene-portrait.mjs';
import {radioCue,radioIdentity} from './radio-presentation.mjs';

const atlas='/test/controllers.webp';
const location=(systemId,systemName)=>({controllers:atlas,location:()=>({systemId,systemName})});
const portraits=new Set(readdirSync(new URL('./social/v2/portraits/',import.meta.url))
  .filter(name=>name.endsWith('.webp')).map(name=>name.slice(0,-5)));
const yearPortrait=year=>name=>missionScenePortrait({speaker:{name}},year,portraits)?.id;

test('a lamp line stands under its own heading, whoever signals',()=>{
  assert.equal(radioIdentity({speaker:'Kel’Rosh',lamp:true},{}).label,'Signal lamp');assert.equal(radioIdentity({speaker:'Kel’Rosh'},{}).label,'Open channel');
});

test('Babylon 5 control is case-insensitive and takes priority over the local region and named portraits',()=>{
  const options={...location('narn','Narn'),portrait:()=>assert.fail('Traffic Control is an anonymous shift operator')};
  for(const speaker of ['BABYLON 5 TRAFFIC CONTROL','Babylon 5 Traffic Control','b5 control']){
    const identity=radioIdentity({speaker,faction:'earth'},options);
    assert.equal(identity.speaker,'Babylon 5 Traffic Control');
    assert.equal(identity.faction,'control');
    assert.equal(identity.portrait,atlas);
    assert.equal(identity.portraitKind,'controller');
    assert.equal(identity.controllerTile,0);
    assert.deepEqual(radioCue({speaker,faction:'earth'},options).notes,[660,880]);
  }
  assert.equal(radioIdentity({speaker:'traffic control'},location('epsilon','Epsilon')).controllerTile,0);
});

test('generic Traffic Control uses the local callsign and the established region culture',()=>{
  for(const [systemId,systemName,tile] of [
    ['gthar_approach','Quadrant 14',3],['ragesh','Ragesh',4],['teshar_gate','Psi Draconis',5],['zagros','Zagros',6],
  ]){
    const options=location(systemId,systemName);
    const first=radioIdentity({speaker:'Traffic control'},options);
    assert.equal(first.speaker,systemName+' Traffic Control');
    assert.equal(first.controllerTile,tile);
    assert.deepEqual(radioIdentity({speaker:'TRAFFIC CONTROL'},options),first);
  }
  const earth=radioIdentity({speaker:'Traffic control'},location('sol','Sol'));
  assert.equal(earth.speaker,'Sol Traffic Control');
  assert.ok([1,2].includes(earth.controllerTile));
  assert.ok([7,8].includes(radioIdentity({speaker:'Traffic Control'},location('new_harbor','Ross 128')).controllerTile));
});

test('a named receiving station takes priority and generic dock control uses the local berth',()=>{
  const minbar=radioIdentity({speaker:'yedor delegation anchorage flight control'},location('sol','Sol'));
  assert.equal(minbar.speaker,'Yedor Delegation Anchorage Flight Control');
  assert.equal(minbar.controllerTile,5);
  const sol=radioIdentity({speaker:'Dock control'},location('sol','Sol'));
  assert.equal(sol.speaker,'Io Transfer Point Dock Control');
  assert.ok([1,2].includes(sol.controllerTile));
});

test('actual named speakers retain their portrait and year gate',()=>{
  const current=radioIdentity({speaker:'Commander Susan Ivanova',faction:'security'},
    {...location('epsilon','Epsilon'),portrait:yearPortrait(2260)});
  assert.equal(current.speaker,'Commander Susan Ivanova');
  assert.equal(current.portraitKind,'portrait');
  assert.equal(current.portrait,'canon-ivanova-2260');
  const before=radioIdentity({speaker:'Tomas Rusk'},
    {...location('epsilon','Epsilon'),portrait:yearPortrait(2260)});
  const after=radioIdentity({speaker:'Tomas Rusk'},
    {...location('epsilon','Epsilon'),portrait:yearPortrait(2261)});
  assert.equal(before.portrait,'tomas-rusk-2258');
  assert.equal(after.portrait,'tomas-rusk-2261');
});

test('unidentified contacts, anonymous warships and controllers absent from the atlas use badges',()=>{
  const context={...location('epsilon','Epsilon'),portrait:yearPortrait(2260)};
  for(const hail of [{speaker:'Unknown contact',faction:'unidentified'},{speaker:'NNS Vengeance',faction:'narn'}]){
    const identity=radioIdentity(hail,context);
    assert.equal(identity.speaker,hail.speaker);
    assert.equal(identity.portraitKind,'badge');
    assert.equal(identity.portrait,identity.insignia);
    assert.match(identity.insignia,/^data:image\/svg\+xml/);
  }
  assert.notEqual(radioIdentity({speaker:'NNS Vengeance',faction:'narn'},context).insignia,
    radioIdentity({speaker:'Unknown contact'},context).insignia);
  const league=radioIdentity({speaker:'Traffic control'},location('brakir','Brakir'));
  assert.equal(league.speaker,'Brakir Traffic Control');
  assert.equal(league.portraitKind,'badge');
  assert.equal(league.controllerTile,undefined);
});

test('somebody in the pilot’s own hold does not call over an open channel',()=>{
  assert.equal(radioIdentity({speaker:'Isa, aboard'},location('farpoint_relay','Procyon')).label,'In your hold');
  assert.equal(radioIdentity({speaker:'Evening Round'},location('farpoint_relay','Procyon')).label,'Open channel');
});
