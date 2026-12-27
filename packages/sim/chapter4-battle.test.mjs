// Designation balance of the real 4.3 battle (plan docs/plans/chapters/ch4-civil-war.md, engine item 1's content test), through the real
// engine and the real definition: the run starts at the reveal with the staging fleet in space. This is NOT a flown run: the marking pilot is
// placed (`hover`) beside its target every tick, nose on, holding a scan lock and firing, so it measures what designation and the pilot's
// guns are worth to the fleet, not navigation. The flythrough evidence for movement comes from the storyboard loop. An idle pilot (left at
// the staging marker) loses the line; the marking pilot breaks the line and covers the fleet's withdrawal. Relations, not tuning numbers.
// Slow (several simulated minutes per seed), so it is in scripts/test.mjs SLOW_FILES.
import {bareMission} from './bare-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {rig,ships,hover} from './fleet-battle-fixture.mjs';

const real=missionDefinitions.find(d=>d.id==='ch4-darkness-light');
function battleDefinition(){
  const def=structuredClone(real);def.requirements={};def.start='line';bareMission(def);
  delete def.nodes.taken;delete def.nodes.muster;delete def.nodes.leg;
  return def;
}
const battleSeconds=real.nodes.line.timeout+real.nodes.cover.timeout+real.nodes.withdraw.timeout;
const targets={line:['hybrids'],cover:['wing3-lead','wing3','rear','spine'],withdraw:['wing4']};
// Flies until the battle is decided (the run leaves the withdrawal) or the limit.
function fly(seed,fights){
  const r=rig(seed,battleDefinition()),at=real.nodes.leg.objective.position;Object.assign(r.p,{x:at[0],y:at[1],z:at[2]});
  for(let i=0;i<30*(battleSeconds+20)&&r.run.stage==='active'&&targets[r.run.node];i++){
    let command={};
    if(fights){
      const mark=targets[r.run.node].flatMap(group=>ships(r.region,r.run,group)).find(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0);
      if(mark){
        hover(r.p,mark);
        command={pdTarget:'traffic:'+mark.id,fire:r.run.node!=='line'||!mark.missionHold&&mark.designatedSeconds>0};
      }
    }
    r.driver.step([[r.p,command]]);
  }
  return {won:r.run.node==='wreck',node:r.run.node,seconds:Math.round(r.driver.seconds)};
}

test('4.3 designation balance: an idle pilot loses the White Star line; a pilot placed to mark and fire breaks the destroyers in time',()=>{
  const seeds=[1,2];
  const idle=seeds.map(seed=>fly(seed,false)),fought=seeds.map(seed=>fly(seed,true));
  assert.ok(idle.every(result=>!result.won),'idle: '+JSON.stringify(idle));
  assert.ok(fought.every(result=>result.won),'fighting: '+JSON.stringify(fought));
  assert.ok(fought.every(result=>result.seconds<battleSeconds*.8),'well inside the time limit: '+JSON.stringify(fought));
});
