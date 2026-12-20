import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeCombat,observeOptional} from './encounter-visit-observations.mjs';

const pilot={id:'pilot',x:0,y:0,z:0,account:{}};
const contact=(id,ship={},wave)=>[id,{ship:{id,x:1000,y:0,z:0,...ship},wave}];
const observed=(rows,shots,impacts=[],previous=new Map())=>{
  const flags={},fights=new Map();
  observeCombat({tick:5,shots,impacts},pilot,new Map(rows),previous,flags,fights);
  return {flags,fights:[...fights.values()]};
};

test('a nearby shot identifies the two operating factions despite a stale or competing NPC target',()=>{
  const rows=[
    contact('sentri',{npcTarget:'pilot',faction:'civilian'},{faction:'centauri',clashRow:'border-reprisal'}),
    contact('frazi',{faction:'civilian'},{faction:'narn',clashRow:'border-reprisal'}),
  ];
  const shot={ownerId:'sentri',npcTrafficVictim:'frazi',x:800,y:0,z:0};
  assert.deepEqual(observed(rows,[]).flags,{});
  assert.deepEqual(observed(rows,[{...shot,x:4200}]).flags,{});
  assert.deepEqual(observed(rows,[{...shot,npcTrafficVictim:'pilot'}]).flags,{});
  assert.deepEqual(observed(rows,[shot]),{
    flags:{conflict:true,factionCombat:true},fights:[{participants:['centauri','narn'],clashRow:'border-reprisal'}],
  });
});

test('a finishing hit distinguishes pirate attacks from unidentified attacks on a commercial hull',()=>{
  for(const row of ['commerce-raid','shipping-attack']){
    const attacker=contact('jackal',{}, {faction:'outlaw',clashRow:row});
    const freighter=contact('merchant',{kind:'freighter',legalRole:'civilian'}, {faction:'drazi',clashRow:row});
    const impact={ownerId:'jackal',targetId:'merchant',tick:5,x:1000,y:0,z:0};
    const previous=new Map([freighter]);
    assert.deepEqual(observed([attacker],[],[{...impact,tick:4}],previous).flags,{});
    assert.deepEqual(observed([attacker],[],[impact],previous),{
      flags:row==='commerce-raid'?{conflict:true,piratesVsCivilian:true}:{conflict:true,unattributedCombat:true},
      fights:[{participants:['drazi','outlaw'],clashRow:row}],
    });
  }
});

test('under-fire distress and customs offers remain separate from a local noncombat recovery',()=>{
  const freight={id:'freighter',frontierEventId:'incident',x:1000,y:0,z:0,hull:100};
  const event={type:'distress',id:'incident',freighterId:'freighter',attackerIds:[],rescue:{stage:'under-fire',crew:[]}};
  const world={frontierEncounter:event,raiders:[freight]};
  let flags={};
  observeOptional(world,pilot,flags);
  assert.deepEqual(flags,{optional:true,distressContact:true});
  flags={};
  event.mode='recovery';
  observeOptional(world,pilot,flags);
  assert.deepEqual(flags,{optional:true,distressContact:true,optionalNoncombat:true});
  flags={};
  event.relaySystem='epsilon';
  observeOptional(world,pilot,flags);
  assert.deepEqual(flags,{});
  world.frontierEncounter={type:'smuggling',id:'incident',freighterId:'freighter'};
  observeOptional(world,pilot,flags);
  assert.deepEqual(flags,{optional:true,customsWarrant:true});
});
