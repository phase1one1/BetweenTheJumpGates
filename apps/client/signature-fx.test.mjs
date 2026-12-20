import assert from 'node:assert/strict';
import test from 'node:test';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {signatureFxTable} from '../../packages/sim/signature-fx.mjs';
import {cueLooks,cueSound,firePitch,shotLook,traitHudModel} from './signature-fx.mjs';
import {colorOf,shotSignature,trailProfile} from './weapon-feel.mjs';
import {soundEvents} from './audio-mix.mjs';

const uniques=Object.entries(signatureFxTable).filter(([key])=>!['version','note'].includes(key));

test('every weapon Unique looks and sounds unlike its regular weapon',()=>{
  const seen=new Set();
  for(const [base,entry] of uniques){
    const unique=weapons[base+'_uWeapon'];
    assert.ok(unique,base);
    assert.equal(unique.signatureFx,entry.fx);
    assert.deepEqual(shotSignature(unique).color,colorOf(entry.fx.color),base+' fires its own colour');
    assert.ok(firePitch(unique)!==1,base+' has a sound twist');
    seen.add(entry.fx.color);
  }
  assert.equal(seen.size,uniques.length,'no two Uniques share a fire colour');
  assert.equal(firePitch(weapons.lumen),1);
});

test('Midnight at Proxima is blue with a white core, not red; Red Mass Driver leaves a crimson contrail',()=>{
  const midnight=weapons.laserHead_uWeapon,regular=weapons.lumen;
  const [r,g,b]=shotSignature(midnight).color,[rr,,rb]=shotSignature(regular).color;
  assert.ok(b>r&&b>g&&rr>rb,'blue against the regular red laser');
  assert.deepEqual(colorOf(midnight.signatureFx.coreColor),[1,1,1]);
  const driver=trailProfile(weapons.railgun_uWeapon,'high'),stock=trailProfile(weapons.tungstenRail,'high');
  assert.ok(driver.color[0]>.9&&driver.color[2]<.3,'crimson');
  assert.ok(stock.color[2]>stock.color[0],'the standard railgun trail stays blue');
  assert.ok(driver.halo.color[0]>.9&&driver.core.alpha===1);
});

test('signature trails exist for guns and missiles that have none, and respect the quality budget',()=>{
  const twin=trailProfile(weapons.pulseHead_uWeapon,'high');
  assert.ok(twin&&twin.twin>0,'Double Sunrise has two wakes');
  assert.ok(trailProfile(weapons.pulseHead_uWeapon,'low').life<twin.life,'low quality shortens it');
  const smoke=trailProfile(weapons.heavyLauncher_uWeapon,'high');
  assert.ok(smoke.color[0]<.2&&smoke.core.color[0]>.9,'near-black smoke with ember core');
  assert.equal(trailProfile(weapons.laserHead_uWeapon,'high'),null,'a beam leaves no trail');
});

test('the hot look replaces the bolt colour only while the trait is active',()=>{
  const gun=weapons.closeEscort_uWeapon;
  assert.equal(shotLook(gun,{}).color,'#8ef066');
  assert.equal(shotLook(gun,{fx:'hot'}).color,'#ffb13d');
  assert.equal(shotLook(weapons.lumen,{fx:'hot'}).color,weapons.lumen.color);
  assert.equal(shotLook(undefined,{fx:'hot'}),undefined);
});

test('HUD chips: pips show what a trait is building and heat shows its meter',()=>{
  const rows=traitHudModel([
    {trait:'coldLens',name:'Cold lens',pips:3,max:5,active:true,meter:0},
    {trait:'heatSink',name:'Heat sink',pips:0,max:1,active:false,meter:.5},
    {trait:'fan',name:'Fan',pips:1,max:1,active:true,cue:'fan',cueTick:7},
    {trait:'pair',name:'Pair',pips:0,max:0,active:false}]);
  assert.equal(rows[0].text,'Cold lens ●●●○○');
  assert.equal(rows[1].text,'Heat sink ○ 50 %');
  assert.equal(rows[2].cue,'fan');
  assert.equal(rows[3].text,'Pair');
  assert.equal(traitHudModel([{trait:'kiln',name:'Kiln',meter:.75}])[0].text,'Kiln 75 %');
  assert.deepEqual(traitHudModel(undefined),[]);
});

test('every cue the sim can raise has a look and a registered sound',()=>{
  const types=['coldLens','secondGrid','heatSink','fan','breaker','surveyMark','stitch','overpenetration','quickFollowUp','quickFollowUpCharge',
    'secondBlastPrime','secondBlast','hardened','chorus','umbrella','closeGuard'];
  for(const type of types){
    assert.ok(cueLooks[type],type+' look');
    assert.ok(soundEvents[cueSound(type)],type+' sound '+cueSound(type));
    colorOf(cueLooks[type].color);colorOf(cueLooks[type].end);
  }
  assert.equal(cueSound('overpenetration'),'unique.cue.strong');
});
