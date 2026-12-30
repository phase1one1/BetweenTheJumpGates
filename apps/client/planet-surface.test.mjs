import test from 'node:test';
import assert from 'node:assert/strict';
import {GroundDetail,PlanetLight,PLANET_QUALITY,planetQuality} from './planet-detail.js';
import {cityLightsOf} from './arrival-preload.js';
import {ditherByte} from './dither.mjs';

test('each quality step down spends less on the planet surface, and an unknown setting is High',()=>{
  const {low,medium,high}=PLANET_QUALITY;
  for(const key of ['scales','reach','anisotropy']) {
    assert.ok(low[key]<=medium[key]&&medium[key]<=high[key],key);
    assert.ok(low[key]<high[key],key);
  }
  assert.equal(low.cityLights,false);
  assert.equal(high.cityLights,true);
  assert.equal(planetQuality(undefined),high);
  assert.equal(planetQuality('low'),low);
});

test('city lights follow who lives there',()=>{
  const centauri=cityLightsOf('centauri_prime','centauri');
  for(const [id,culture] of [['centauri_prime','centauri'],['sol','earth'],['minbar','minbari']])assert.ok(cityLightsOf(id,culture)>.6,id);
  const narn=cityLightsOf('narn','narn');
  assert.ok(narn>0&&narn<centauri/2,'Narn is sparse');
  for(const [id,culture] of [['epsilon','neutral'],['sigma_957','frontier'],['vorlon_homeworld','vorlon'],['outer_veil','haven'],['somewhere',undefined],['x','shadow']])
    assert.equal(cityLightsOf(id,culture),0,id);
});

test('no surface fetch needs implicit gradients, so a branch can skip it',()=>{
  const ground=GroundDetail.prototype.getCustomCode.call({},'fragment'),light=PlanetLight.prototype.getCustomCode.call({},'fragment');
  const source=Object.values(ground).join('\n')+Object.values(light).join('\n');
  assert.doesNotMatch(source,/texture2D\s*\(|TEXRD|\btexture\s*\(/);
  const main=ground.CUSTOM_FRAGMENT_UPDATE_DIFFUSE,firstBranch=main.search(/\bif\s*\(/);
  assert.ok(firstBranch>0);
  // Derivatives are undefined inside a branch: all are taken before the first one (the cloud layer's sit ahead of its own).
  for(const match of main.matchAll(/dFd[xy]\(groundP\)/g))assert.ok(match.index<firstBranch);
  assert.ok(main.indexOf('dFdx(vDiffuseUV)')<main.indexOf('cloudShift>=0.'));
});

test('Low binds no city lights and one detail scale',()=>{
  const bound={},buffer={updateFloat3(){},updateFloat2:(name,...value)=>{bound[name]=value;},updateFloat(){}};
  const scene={metadata:{quality:'low'},getEngine:()=>({getCaps:()=>({maxAnisotropy:16})})};
  const texture={};
  PlanetLight.prototype.bindForSubMesh.call({scene,key:{direction:{x:0,y:-1,z:0}},cityLights:1,material:{diffuseTexture:texture}},buffer);
  GroundDetail.prototype.bindForSubMesh.call({scene},buffer);
  assert.equal(bound.planetCities[0],0);
  assert.equal(bound.groundDetail[0],1);
  assert.equal(texture.anisotropicFilteringLevel,PLANET_QUALITY.low.anisotropy);
});

test('dither keeps the average of a value between two steps',()=>{
  let sum=0;
  for(let y=0;y<64;y++)for(let x=0;x<64;x++) {
    const byte=ditherByte(100.25,x,y);
    assert.ok(byte===100||byte===101);
    sum+=byte;
  }
  assert.ok(Math.abs(sum/4096-100.25)<.05);
});
