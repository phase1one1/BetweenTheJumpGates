import assert from 'node:assert/strict';
import test from 'node:test';
import {systemProfiles} from './galaxy-sortie.mjs';
import {routeClashPairs} from './route-clashes.mjs';
import {radioLines} from './radio-lines.mjs';

// Sweep the real route rotations on both sides of the campaign milestones.
const visits=new Map();
for(const [year,encounterFlags] of [
  [2258,{}],[2259,{}],[2259,{'canon.narnSurrender':true}],[2260,{}],[2261,{}],
  [2261,{'canon.ancientsDeparted':true}],
  [2261,{'canon.ancientsDeparted':true,'canon.earthLiberated':true}],
  [2262,{}],[2262,{'ch5.pod':true}],[2262,{'canon.centauriWithdrawn':true}],
]){
  for(const systemId of Object.keys(systemProfiles)){
    const world={systemId,campaignYear:year,encounterFlags,shadowWar:year===2260||year===2261};
    for(const scene of routeClashPairs(world)){
      const a=scene.unidentified||scene.a==='shadow'?'control':scene.a;
      const b=scene.b==='vorlon'?'control':scene.b==='civilian'?'security':scene.b;
      visits.set(year+'-'+scene.id,{scene,year,a,b});
    }
  }
}

const recognition=['friendly','neutral','hostile','help','kill'];
const actions=['incoming','reinforce','shields','critical','disabled','loss','retreat','victory'];
const events=['challenge','reply','attack','cover','cargo','distress','rescue',...recognition,...actions];

test('each route has its own exchange, fire reports and any required civilian calls',t=>{
  const unique=new Set(),scenes=new Set(),reports=new Map();
  for(const {scene,year,a,b} of visits.values()){
    const sceneId=scene.id;
    const check=(faction,event)=>{
      const pool=radioLines({sceneId,year,faction,event});
      assert.ok(pool.length,sceneId+' '+faction+' '+event);
      for(const line of pool){
        assert.ok(line.length<=80&&line.trim()===line,line);
        assert.equal(line.includes('{pilot}'),recognition.includes(event),line);
        assert.doesNotMatch(line.replace('{pilot}',''),/[{}]/);
        if(scene.unidentified)assert.doesNotMatch(line,/drakh|shadow|centauri|outlaw|raider/i);
        if(event==='cover'||event==='attack')assert.match(line,/hit/i);
        if(event==='cargo')assert.match(line,/hit|Impact/);
        unique.add(line);
      }
      return pool;
    };
    for(const [side,event] of [[a,'challenge'],[b,'reply'],[a,'attack'],[b,'cover']]){
      for(const line of check(side,event)){
        if(reports.has(line))assert.equal(reports.get(line),sceneId,line);
        reports.set(line,sceneId);
      }
    }
    for(const faction of new Set([a,b,'control'])){
      for(const event of actions)check(faction,event);
      if(faction!=='control')for(const event of recognition)check(faction,event);
    }
    if(scene.cargo){
      for(const event of ['cargo','distress',...recognition])check('civilian',event);
      check('control','rescue');
    }
    scenes.add(sceneId);
  }
  t.diagnostic(unique.size+' distinct lines across '+scenes.size+' scenes and '+visits.size+' year/scene pairs');
  assert.ok(scenes.size>=30);
  assert.ok(unique.size>=250);
});

test('silent and disguised belligerents never transmit, even in response to a pilot',()=>{
  for(const {scene,year} of visits.values()){
    const silent=['shadow','vorlon','unidentified'];
    if(scene.unidentified)silent.push(scene.a);
    for(const faction of silent)for(const event of events){
      assert.deepEqual(radioLines({sceneId:scene.id,faction,event,year}),[]);
    }
  }
});

test('alternate year lines on recurring routes respect the Alliance era',()=>{
  const reply=year=>radioLines({year,sceneId:'drazi-counterpiracy',event:'reply',faction:'drazi'});
  assert.doesNotMatch(reply(2261).join(' '),/Alliance/);
  assert.match(reply(2262).join(' '),/Alliance/);
});

test('a civilian and a security pilot on the same frequency keep separate roles',()=>{
  const sceneId='epsilon-freight-rescue';
  assert.deepEqual(radioLines({sceneId,faction:'civilian',event:'cover'}),[]);
  assert.deepEqual(radioLines({sceneId,faction:'security',event:'cargo'}),[]);
  assert.deepEqual(radioLines({sceneId,faction:'control',event:'kill'}),[]);
  assert.deepEqual(radioLines({sceneId,faction:'security',event:'constructor'}),[]);
  assert.deepEqual(radioLines({sceneId,faction:'constructor',event:'incoming'}),[]);
});
