import test from 'node:test';
import assert from 'node:assert/strict';
import {flightStars} from './flight-stars.mjs';
import {systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {restrictedRecords} from '../../packages/sim/compact-routes.mjs';

const cultures=new Map(Object.entries(systemProfiles).map(([id,profile])=>[id,profile.culture]));
for(const [,id,,permit] of restrictedRecords)cultures.set(id,permit);

test('the flight sky repeats exactly within the existing point and far-plane budget',()=>{
  const sky=flightStars(),{positions,colors,indices}=sky;
  assert.deepEqual(sky,flightStars());
  assert.equal(indices.length,1700);
  assert.equal(positions.length,indices.length*3);
  assert.equal(colors.length,indices.length*4);
  assert.ok(indices.every((index,i)=>index===i));
  for(const i of indices){
    const distance=Math.hypot(positions[i*3],positions[i*3+1],positions[i*3+2]);
    assert.ok(Math.abs(distance-40000)<.01);
  }
});

test('equal areas include both sparse and dense patches with no empty sky sectors',t=>{
  const {positions,indices}=flightStars(),bins=Array(40).fill(0);
  for(const i of indices){
    const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2];
    const row=Math.floor((y/40000+1)*2),column=Math.floor((Math.atan2(z,x)+Math.PI)*5/Math.PI);
    bins[row*10+column]++;
  }
  const mean=indices.length/bins.length;
  t.diagnostic(`Stars per equal area: ${Math.min(...bins)} to ${Math.max(...bins)}, mean ${mean}`);
  assert.ok(bins.every(n=>n>0));
  assert.ok(bins.some(n=>n<.65*mean)&&bins.some(n=>n>1.6*mean));
});

test('small faint stars dominate, with restrained warm and cool tints and rare bright halos',t=>{
  const {colors,indices}=flightStars();
  let warm=0,neutral=0,cool=0,halos=0,faint=0;
  const sizes=new Set();
  for(const i of indices){
    const [r,g,b,size]=colors.subarray(i*4,i*4+4),peak=Math.max(r,g,b);
    assert.ok(peak<=1&&peak>0&&Math.min(r,g,b)>.65*peak);
    if(r>b)warm++;else if(r<.9*b)cool++;else neutral++;
    sizes.add(size);
    if(size>5){halos++;assert.ok(peak>.9);}
    if(peak<.6)faint++;
  }
  t.diagnostic(`${warm} warm, ${neutral} neutral, ${cool} cool, ${halos} halos`);
  assert.ok(warm>0&&cool>0&&neutral>warm&&neutral>cool);
  assert.ok(sizes.size>=3&&faint>indices.length/2);
  assert.ok(halos>0&&halos<indices.length*.05);
});

test('all public and restricted systems reuse one sky and restore Epsilon after a round trip',()=>{
  const data=flightStars(),{positions,colors,indices}=data,layouts=new Set();
  for(const [id,culture] of cultures){
    assert.equal(flightStars(id,culture,data),data);
    assert.equal(data.positions,positions);assert.equal(data.colors,colors);assert.equal(data.indices,indices);
    layouts.add(positions.slice(0,6).join(','));
    let halos=0;
    for(const i of indices){
      assert.ok(Math.abs(Math.hypot(positions[i*3],positions[i*3+1],positions[i*3+2])-40000)<.01,id);
      for(let c=0;c<3;c++)assert.ok(colors[i*4+c]>0&&colors[i*4+c]<=1,id);
      if(colors[i*4+3]>5)halos++;
    }
    assert.ok(halos<indices.length*.05,id);
  }
  assert.equal(layouts.size,cultures.size,'neighbours in one culture have distinct skies');
  flightStars('epsilon',cultures.get('epsilon'),data);
  assert.deepEqual(data,flightStars());
});

test('regional skies keep their character without filling space with bright points',()=>{
  function traits(id){
    const {positions,colors,indices}=flightStars(id,cultures.get(id));
    let warm=0,cool=0,equatorial=0,dim=0;
    for(const i of indices){
      const r=colors[4*i],b=colors[4*i+2];
      if(r>b)warm++;
      if(b>r*1.2)cool++;
      if(Math.abs(positions[i*3+1])<20000)equatorial++;
      if(Math.max(r,b)<.3)dim++;
    }
    return {warm,cool,equatorial,dim};
  }
  const base=traits('epsilon'),minbar=traits('minbar'),centauri=traits('centauri_prime'),shadow=traits('zhadum');
  assert.ok(centauri.warm>base.warm*2);
  assert.ok(minbar.cool>base.cool*1.5&&minbar.equatorial>base.equatorial*1.2);
  assert.ok(shadow.dim>flightStars().indices.length/2);
});
