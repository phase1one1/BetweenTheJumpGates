import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatAgo,formatHit,formatSummary} from './death-report.mjs';

test('a gun hit names the attacker, weapon and the layers it struck',()=>{
  assert.equal(formatHit({kind:'weapon',attacker:'Frazi raider',ship:'Frazi fighter',weapon:'particle cannon',shield:0,armor:12,hull:5,count:1,outcome:''}),
    'Frazi raider (Frazi fighter) \u00b7 particle cannon \u00b7 17 (armor 12, hull 5)');
  assert.equal(formatHit({kind:'weapon',attacker:'Frazi raider',ship:'Frazi raider',weapon:'particle cannon',shield:9,armor:0,hull:0,count:1,outcome:''}),
    'Frazi raider \u00b7 particle cannon \u00b7 9 shield');
});

test('a blast and a collision read as their own kinds',()=>{
  assert.equal(formatHit({kind:'blast',attacker:'Wreck 4',ship:'Vorchan',weapon:'Ship explosion',shield:0,armor:0,hull:64,count:1,outcome:''}),
    'Explosion \u00b7 Vorchan blast \u00b7 64 hull');
  assert.equal(formatHit({kind:'collision',attacker:'freighter',ship:'',weapon:'',shield:0,armor:0,hull:90,count:1,outcome:'destroyed'}),
    'Collision \u00b7 freighter \u00b7 90 hull \u2014 destroyed');
});

test('the shared NPC test beam reads as a pulse beam',()=>{
  assert.equal(formatHit({kind:'beam',attacker:'Raider',ship:'',weapon:'Range transponder pulse',shield:0,armor:0,hull:12,count:1,outcome:''}),
    'Raider · Pulse beam · 12 hull');
});

test('merged bursts show a count, tiny damage never shows as zero, and unknown sources degrade',()=>{
  assert.equal(formatHit({kind:'beam',attacker:'Raider',ship:'',weapon:'Pulse beam',shield:0.2,armor:0,hull:0,count:12,outcome:'disabled'}),
    'Raider \u00b7 Pulse beam \u00b7 1 shield \u00d712 \u2014 disabled');
  assert.equal(formatHit({kind:'missile',attacker:'',ship:'',weapon:'',shield:0,armor:30,hull:0,count:1,outcome:''}),
    'Unknown attacker \u00b7 missile \u00b7 30 armor');
  assert.equal(formatHit({kind:'other',attacker:'',ship:'',weapon:'',shield:3,armor:0,hull:0,count:1,outcome:''}),'Other \u00b7 Unknown source \u00b7 3 shield');
});

test('the summary and timing lines',()=>{
  assert.equal(formatSummary({recentTotal:141.6,attackers:3,recentSeconds:5}),'Last 5 s: 142 damage from 3 sources');
  assert.equal(formatSummary({recentTotal:20,attackers:1}),'Last 5 s: 20 damage from 1 source');
  assert.equal(formatAgo({ago:0}),'final');assert.equal(formatAgo({ago:2.46}),'\u22122.5 s');
});
