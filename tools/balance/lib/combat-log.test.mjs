import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {aggregateCombat,readCombatLines} from './combat-log.mjs';

const old={kind:'combat',time:'2026-12-01T10:00:00Z',save:'x',ship:'frazi-retrofit',hull:'frazi',fit:{primary:'quarry',secondary:['seeker']},seconds:20,kills:2,died:true,cause:'quarry',
  weapons:{quarry:{fired:10,hit:5,damage:50,unit:'shot'}},locks:{attempts:2,completions:1},missiles:{fired:1,hit:1,expired:0,lost:0},taken:{total:30,byWeapon:{quarry:30},bySource:{}},
  reactor:{engines:.4,defenses:.2,weapons:.4},healthStart:200,healthEnd:0,friendlyHits:0};
const fresh={...old,mission:{id:'m',node:'n',version:2},chapter:1,rank:0,nodeVisits:2,attempt:1,enemies:[{hull:'raider',tier:'green',faction:'outlaw',count:2,killed:2}],allies:{count:0},ward:null,
  movement:{meanSpeed:200,meanRange:900,minRange:300,overdriveSeconds:3,driftSeconds:1,strafeSeconds:2,powerChanges:1},healthMin:0,shieldDownSeconds:5};

test('old-format combat lines still read and aggregate exactly as before; new fields add keys only',()=>{
  const dir=mkdtempSync(join(tmpdir(),'b5-combat-log-'));
  try{
    const file=join(dir,'a.jsonl');
    writeFileSync(file,JSON.stringify(old)+'\nnot json\n'+JSON.stringify(fresh)+'\n');
    const {fights,bad}=readCombatLines([file]);
    assert.equal(fights.length,2);assert.equal(bad,1);
    const before=aggregateCombat([old]);
    assert.deepEqual({fights:before.fights,seconds:before.seconds,meanSeconds:before.meanSeconds,kills:before.kills,deaths:before.deaths,causes:before.causes},{fights:1,seconds:20,meanSeconds:20,kills:2,deaths:1,causes:{quarry:1}});
    assert.deepEqual(before.weapons,{quarry:{fired:10,hit:5,damage:50,unit:'shot',fights:1,hitRate:.5}});
    assert.deepEqual(before.locks,{attempts:2,completions:1,seconds:0,rate:.5});
    assert.deepEqual(before.missiles,{fired:1,hit:1,expired:0,lost:0,hitRate:1});
    assert.deepEqual(before.taken,{quarry:30});assert.deepEqual(before.ships,{'frazi-retrofit':{fights:1,deaths:1}});
    assert.deepEqual(before.reactor,{engines:.4,defenses:.2,weapons:.4});
    assert.equal(before.movement,null);assert.equal(before.healthPath,null);assert.deepEqual(before.byMission,{});
    const both=aggregateCombat(fights);
    assert.equal(both.weapons.quarry.fired,20);
    assert.equal(both.byMission['m/n'].revisits,1);assert.equal(both.byMission['m/n'].retries,0);assert.equal(both.movement.fights,1);assert.equal(both.healthPath.meanHealthMin,0);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
