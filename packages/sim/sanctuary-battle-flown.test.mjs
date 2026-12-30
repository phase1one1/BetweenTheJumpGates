// The whole Sanctuary battle of 2.3 flown three ways on both choices: a pilot who fights, one who only follows and one who idles. The seed does not
// change this battle, so each flight runs once. Slow list: about a minute a flight.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findMissionEntities} from './mission-scenarios.mjs';
import {flyBattle} from './sanctuary-flight-support.mjs';

for(const choice of ['refuse','bounty'])for(const mode of ['idle','follow','fight']){
  test(`2.3 ${choice}: ${mode} pilot`,t=>{
    let ward,warship,scoutsAt,reserve=0,hold=0,gateAt,downAt,wardFire=0,reservesAttacked=false,strikePressed=false;
    const {run,driver}=flyBattle(choice,1,mode,({region,run,driver})=>{
      ward??=findMissionEntities(region,run,'narn-cruiser')[0];
      warship??=findMissionEntities(region,run,'centauri-warship')[0];
      if(warship?.destroyed)downAt??=driver.seconds;
      if(ward.missionGateRun)gateAt??=driver.seconds;
      if(ward.status==='Holding for hostile destruction')hold+=1/30;
      wardFire=Math.max(wardFire,warship?.damageBy?.[ward.id]??0);
      if(scoutsAt===undefined&&run.groups['centauri-scouts'])scoutsAt=driver.seconds;
      reserve=Math.max(reserve,run.groups['centauri-reserve']?.ids?.length??0);
      reservesAttacked ||= run.eventTimes?.['sanctuaryBattle:reserve-attack']!==undefined;
      strikePressed ||= run.eventTimes?.['sanctuaryBattle:strike-pressed']!==undefined;
    });
    t.diagnostic(`Outcome ${run.node} at ${driver.seconds.toFixed(1)} s, ward hull ${Math.round(ward.hull)}, ward gun damage ${Math.round(wardFire)}`);
    assert.ok(scoutsAt>0&&warship,'the hunt and the gate arrival both took place');
    assert.equal(reserve>0,choice==='bounty');
    if(choice==='bounty'&&mode!=='follow'){
      assert.equal(reservesAttacked,mode==='idle','the reserves exploit an intact strike against the cruiser');
    }
    if(choice==='bounty'||mode!=='follow')assert.equal(strikePressed,choice==='refuse'&&mode==='idle','the second flight joins a strike that nobody has thinned, and only without the bounty');
    if(mode==='fight'){
      assert.equal(run.node,'cruiserEscaped','a solo pilot can save the ward by intercepting its attackers');
      assert.ok(ward.hull>0&&hold>2&&wardFire>0,'the ward holds off the firing line and contributes real gun damage');
      assert.ok(downAt!==undefined&&gateAt>=downAt,'the warship was destroyed before the escape');
      assert.ok(driver.seconds>=200&&driver.seconds<480,'the battle retains its playable duration');
    }else{
      assert.equal(run.node,'cruiserLost');
      assert.ok(ward.disabled&&ward.crippled&&!ward.destroyed&&ward.hull>0,'hostile fire crippled the cruiser, and she survives it');
      assert.ok(Object.keys(ward.damageBy??{}).some(id=>id.includes(':centauri-')),'measured Centauri damage');
      assert.equal(gateAt,undefined,'the ward never began its jump');
    }
  });
}
