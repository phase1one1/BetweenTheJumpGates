// The long checks of the player model (SLOW_FILES): multi-seed duels on the bench (pilot-bench.mjs) and one flown mission fight.
// Relations only. Skill order in whole mission fights is pilot-skill-order.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bench,median} from './pilot-bench.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureDifficulty} from './mission-combat-flight.mjs';

const tail=id=>id.split(':')[1];
const report=(label,value)=>console.log('[pilot-human] '+label+' '+JSON.stringify(value));

// Whether that fight is hard is the owner's to say. This asks that it takes place and that a pilot can win it.
test('the default test pilot fights the ch1-firing-line trader escort in the current mission, and it can be won',{timeout:300000},()=>{
  const row=measureDifficulty(missionDefinitions.find(m=>m.id==='ch1-firing-line'),{seeds:4,definitions:missionDefinitions}).find(entry=>entry.nodeId==='trader');
  report('G',row);
  assert.equal(row.runs,4);assert.equal(row.fought,true);assert.ok(row.win>0,'none of 4 runs was won');
});

test('targeting: a skilled escort fires on the ward\'s attacker first, not on the nearer idle ship, and no less often than a novice',{timeout:300000},()=>{
  const groups=[{name:'ward',hullId:'cargo',position:[0,0,1600],hostile:false},{name:'raider',hullId:'frazi',position:[350,0,2300],attackGroup:'ward'},{name:'idle',hullId:'frazi',position:[-350,0,700],idle:true}];
  const firstOnRaider=skill=>[1,2,3,4,5,6].filter(seed=>tail(bench({skill,seed,seconds:30,warmup:4,wardGroup:'ward',groups,until:out=>out.firstFireTarget}).firstFireTarget??'')==='raider').length;
  const skilled=firstOnRaider('skilled'),novice=firstOnRaider('novice');
  report('B',{skilled,novice});
  assert.ok(skilled>=4,'skilled went for the raider first in '+skilled+' of 6');
  assert.ok(novice<=skilled,'novice '+novice+' of 6 against skilled '+skilled);
});

test('fight or run: outmatched by a White Star, average and skilled pilots break off under overdrive and come out better than the same pilot that never runs',{timeout:900000},()=>{
  const duel=[{name:'bad',hullId:'white-star',position:[0,0,1500]}];
  for(const skill of ['average','skilled']){
    const runs=overrides=>[1,2,3,4,5,6].map(seed=>bench({skill,seed,overrides,seconds:90,groups:duel}));
    const running=runs(null),standing=runs({breakHull:0,breakShield:0});
    // Seconds survived, then the health left: both may last the whole bench.
    const score=run=>run.survived+run.left,lived=median(running.map(score)),stood=median(standing.map(score));
    report('C '+skill,{runs:running.map(run=>run.stats.runs),lived,stood});
    assert.ok(running.every(run=>run.stats.runs>=1),skill+' broke off: '+running.map(run=>run.stats.runs).join(','));
    assert.ok(running.every(run=>run.overdriveTicks>0),skill+' used the overdrive');
    assert.ok(lived>stood,skill+' scored '+lived+' (seconds survived + health left, median) against '+stood+' without fight-or-run');
  }
});

test('escort: a skilled pilot spends under half the fight away from its ward',{timeout:300000},()=>{
  const groups=[{name:'ward',hullId:'cargo',position:[0,0,1600],hostile:false},{name:'raider',hullId:'starfury',count:2,position:[350,0,2300],attackGroup:'ward'}];
  const away=[1,2,3].map(seed=>{const out=bench({skill:'skilled',seed,seconds:60,warmup:4,wardGroup:'ward',groups});return out.awayTicks/Math.max(1,out.ticks);});
  report('away',away);
  assert.ok(median(away)<.5,'skilled time away from the ward '+away.map(v=>v.toFixed(2)).join(','));
});

test('trigger discipline: tracking fire lowers the hit rate, which falls with aim error, and a skilled pilot hits more than a novice',{timeout:900000},()=>{
  const duel=[{name:'bad',hullId:'frazi',position:[0,0,1200]}];
  const rate=(skill,overrides=null)=>{
    const runs=[1,2,3,4,5,6].map(seed=>bench({skill,seed,overrides,seconds:40,groups:duel}));
    const ticks=runs.reduce((sum,run)=>sum+(run.beamTicks??0),0);
    return ticks?runs.reduce((sum,run)=>sum+(run.beamHitTicks??0),0)/ticks:0;
  };
  const on=rate('average'),off=rate('average',{holdDeg:0,holdSeconds:0});
  const byError=[2,6,12].map(errorDeg=>rate('average',{errorDeg}));
  const skilled=rate('skilled'),novice=rate('novice');
  report('I',{average:on,averageOff:off,byError,skilled,novice});
  assert.ok(on<off,'average '+on.toFixed(3)+' with tracking fire against '+off.toFixed(3)+' without');
  assert.ok(byError[0]>byError[1]&&byError[1]>byError[2],'hit rate by aim error 2/6/12 deg: '+byError.map(v=>v.toFixed(3)).join(', '));
  assert.ok(skilled>novice,'skilled '+skilled.toFixed(3)+' > novice '+novice.toFixed(3));
});

test('spread: twelve average-tier duels do not all end with the same health left',{timeout:300000},()=>{
  const left=[...Array(12).keys()].map(i=>bench({skill:'average',seed:i+1,seconds:45,groups:[{name:'bad',hullId:'starfury',count:2,position:[0,0,1500]}]}).left);
  report('F',left.map(v=>+v.toFixed(3)));
  assert.ok(Math.max(...left)-Math.min(...left)>.01,'health left '+left.map(v=>v.toFixed(2)).join(','));
});
