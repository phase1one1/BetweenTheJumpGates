// 4.1 Falling Toward Apotheosis, the lane from the first transport to the count: the weapon, the tow, the film, the debris, and who is lost to them.
// What is answered at the dock and whom the pilot warns is in chapter4-apotheosis.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {atTheScale,LANE,NIGHT,TRANSPORTS,BOATS,nodes,ring,put,beside,fly,over,toWarn,tell,allIn,beat,noFight,until} from './chapter4-apotheosis-support.mjs';
import {place,prepare} from './mission-autoplay-support.mjs';

test('the weapon crosses the sun, stops, charges and breaks Ventari; the radio is back after that, and the weapon is gone before the way home',()=>{
  const c=toWarn(atTheScale('listed')),seen={};
  const mark=(key,value)=>{if(value&&seen[key]===undefined)seen[key]=c.driver.seconds;};
  until(c,'home',()=>{noFight(c);beside(c.pilot,c.ship(NIGHT));const [pk]=c.ships('pk');
    mark('there',pk);mark('rests',pk?.missionAnchored);mark('strike',c.flags['canon.karDeshDestroyed']);mark('live',c.began('run'));mark('gone',seen.there&&(!pk||pk.missionDeparted));},240);
  seen.home=c.driver.seconds;const order=['there','rests','strike','live','gone','home'];
  assert.deepEqual([...order].sort((a,b)=>seen[a]-seen[b]),order,JSON.stringify(seen));
  assert.ok(c.began('run')-seen.strike>nodes.shot.events.find(event=>event.id==='strike').effects[0].chargeSeconds+7,'the planet is broken before the radio is back');
  const dead=c.said.filter(row=>['warn','eclipse','shot'].includes(row.node)&&row.at<c.began('run'));
  assert.ok(dead.length>6&&dead.every(row=>row.lamp||/Steady Hand|Deep Nine|Small Lamp|Night Scale/.test(row.speaker)),'nobody speaks on a dead radio');
  assert.match(c.said.find(row=>row.at>=c.began('run')).speaker,/beacon/,'the mine’s own beacon is the first thing on it');
});
test('Night Scale: her drive dies, she lies still, a pilot on the line brings her through and one who never comes loses her with half the count',()=>{
  for(const tow of [true,false]){
    const c=allIn(toWarn(atTheScale('listed'))),night=()=>c.ship(NIGHT);
    until(c,'shot',()=>{noFight(c);over(c)();});fly(c,()=>false,6,()=>{noFight(c);beside(c.pilot,night(),3000);});
    const from=[night().x,night().y,night().z];fly(c,()=>false,3,()=>beside(c.pilot,night(),3000));
    assert.ok(Math.hypot(night().x-from[0],night().y-from[1],night().z-from[2])<2,'she does not drift on');
    assert.equal(c.view().targetId,night().id);assert.match(c.view().objectives[0].progress,/Night Scale needs a tow · fly within 350 m/);
    until(c,'tally',()=>{noFight(c);beside(c.pilot,night(),tow?250:3000);},220);
    assert.equal(c.flags['ch4.coopSurvivors'],tow?'full':'half');assert.equal(!!c.line(/^We feel you/),tow);
    if(tow)assert.ok(c.line(/That’s the last of them/));else assert.equal(night()?.destroyed??true,true,'the front took her');
    fly(c,()=>false,8,()=>beside(c.pilot,{x:2700,y:0,z:1900}));
    assert.ok(c.line(tow?/^…two hundred and six/:/^We’ve lost Night Scale. Two hundred and six/));
  }
});
test('the debris panel says how far the front is from Night Scale, and it is true: it falls as the front comes and she stands',()=>{
  const c=toWarn(atTheScale('listed'));until(c,'run',()=>{noFight(c);over(c)();beside(c.pilot,c.ship('coop-second-shift')??c.ship(NIGHT),500);},220);
  const read=()=>{const [,far,unit]=JSON.stringify(c.view().objectives).match(/Debris front · ([\d.]+) (k?m) from Night Scale/)??[];return far&&String(unit==='km'?far:far/1000);};
  c.ship('coop-second-shift')&&(c.ship('coop-second-shift').disabled=true);
  const rows=[];fly(c,()=>false,60,()=>{noFight(c);put(c.pilot,[9000,3000,2000]);const km=read();if(km&&rows.at(-1)!==+km)rows.push(+km);});
  assert.ok(rows.length>5,'shown: '+rows);assert.ok(rows.at(-1)<rows[0]&&rows.at(-1)>0,rows.join());
  let last,notice;until(c,'tally',()=>{noFight(c);put(c.pilot,[9000,3000,2000]);last=read()??last;notice=c.pilot.account.lawNotice||notice;},80);notice=c.pilot.account.lawNotice||notice;assert.equal(c.flags['ch4.coopSurvivors'],'half');
  assert.ok(+last<=.1,'the number reaches nothing as it takes her: '+last);assert.match(notice,/^Night Scale lost · the debris front reached her$/);
  assert.equal(c.ships('coop-second-shift').some(ship=>!ship.destroyed&&!ship.missionDeparted),false,'nor is a dead transport left behind it');
});
test('the film: a pilot in range who keeps it in view has it; nobody films it from the tow line, and letting go to film leaves time to bring her in',()=>{
  const film=nodes.shot.optional.objective,facing=(pilot,ship)=>{const [dx,dy,dz]=[ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z];pilot.yaw=Math.atan2(dx,dz);pilot.pitch=Math.atan2(dy,Math.hypot(dx,dz));};
  const c=toWarn(atTheScale('listed'));until(c,'shot',()=>{noFight(c);over(c)();});
  const pk=()=>c.ship('pk');
  assert.ok(fly(c,()=>c.flags['ch4.filmed'],30,()=>{noFight(c);const ship=pk(),away=Math.hypot(ship.x-ring[0],ship.y-ring[1],ship.z-ring[2]),k=(film.radius-600)/away;
    put(c.pilot,[ship.x+(ring[0]-ship.x)*k,ship.y+(ring[1]-ship.y)*k,ship.z+(ring[2]-ship.z)*k]);facing(c.pilot,ship);}),'filmed');
  const d=toWarn(atTheScale('listed'));until(d,'shot',()=>{noFight(d);over(d)();});
  until(d,'run',()=>{noFight(d);beside(d.pilot,d.ship(NIGHT));if(d.ship('pk'))facing(d.pilot,d.ship('pk'));},120);
  assert.equal(!!d.flags['ch4.filmed'],false,'the tow line never comes near enough in time');
});
test('the film: the panel counts its time down, a film that is running is finished whatever the clock says, and the shot of the break does not cost it',()=>{
  const film=nodes.shot.optional,row=c=>c.view().objectives.find(item=>item.id.includes(':optional:'))?.text,stand=c=>()=>{
    noFight(c);const ship=c.ship('pk');if(!ship)return;const [dx,dy,dz]=[ship.x-ring[0],ship.y-ring[1],ship.z-ring[2]],away=Math.hypot(dx,dy,dz),k=(away-film.objective.radius+600)/away;
    put(c.pilot,[ring[0]+dx*k,ring[1]+dy*k,ring[2]+dz*k]);c.pilot.yaw=Math.atan2(dx,dz)+(c.away?Math.PI:0);c.pilot.pitch=c.away?0:Math.atan2(dy,Math.hypot(dx,dz));};
  const c=toWarn(atTheScale('listed'));until(c,'shot',()=>{noFight(c);over(c)();});
  fly(c,()=>false,3,()=>{noFight(c);over(c)();});assert.match(row(c),new RegExp('· '+(film.timeout-3)+' s left$'));
  // He begins three seconds before the time is up, and has his back to it while the shot has the camera.
  fly(c,()=>c.run.elapsed>film.timeout-3,60,()=>{noFight(c);over(c)();});
  assert.ok(fly(c,()=>c.flags['ch4.filmed'],25,()=>{const shot=c.run.eventTimes?.['shot:break-seen'];c.away=shot!==undefined&&c.run.elapsed-shot<4&&c.run.elapsed-shot>1;stand(c)();}),'filmed');
  assert.equal(c.run.node,'shot','the step waits for the end of it');
  const d=toWarn(atTheScale('listed'));until(d,'shot',()=>{noFight(d);over(d)();});fly(d,()=>d.run.elapsed>film.timeout+1,60,()=>{noFight(d);over(d)();});
  assert.match(row(d),/· too late now$/);assert.equal(d.view().objectives.find(item=>item.id.includes(':optional:')).status,'failed');
});
test('the two shots: the bow has not reached the sun as the first begins and the hull is in front of it as it ends, and the second begins before the crust parts',()=>{
  const c=toWarn(atTheScale('listed')),beat=nodes.eclipse.events.find(event=>event.id==='pk-arrive'),{position,radius,from,seconds}=beat.beat;
  // the point beside the ship that the sun stands behind, seen from the shot's camera (the direction to Ventari's sun: tools/validation/body-strike-edge.mjs)
  const sun=[-533,29,-846].map(n=>n/1000.3),far=Math.hypot(...from),camera=position.map((n,i)=>n+3.463*radius*from[i]/far);
  const ahead=()=>{const pk=c.ship('pk'),at=[pk.x,pk.y,pk.z],deep=at.reduce((sum,n,i)=>sum+(n-camera[i])*sun[i],0),d=camera.map((n,i)=>n+deep*sun[i]-at[i]);return Math.hypot(...d)*Math.sign(d[0]*Math.sin(pk.yaw)+d[2]*Math.cos(pk.yaw));};
  until(c,'eclipse');fly(c,()=>c.run.eventTimes?.['eclipse:pk-arrive']!==undefined,30,over(c));const start=ahead();
  fly(c,()=>false,seconds-.3,over(c));const end=ahead();
  assert.ok(start>2431,'bare at the start: '+start);assert.ok(end>-900&&end<1200,'behind the hull at the end, not the prongs before it: '+end);
  const events=nodes.shot.events,at=id=>events.find(event=>event.id===id).after;assert.ok(at('break-seen')<at('ventari-breaks')&&at('ventari-breaks')-at('break-seen')<nodes.shot.events.find(event=>event.id==='break-seen').beat.seconds);
});
test('leaving and coming back in each flown step: the run goes on for a wingmate, and a pilot alone finds it where it was',()=>{
  for(const step of ['cover','warn','eclipse','shot','run','tally']){
    const c=allIn(atTheScale('listed',{pilots:2})),[one,two]=c.all,go=()=>{noFight(c);beside(one,c.ship(NIGHT)??{x:ring[0],y:ring[1],z:ring[2]});beside(two,c.ship(NIGHT)??{x:ring[0],y:ring[1],z:ring[2]},300);if(['cover','calling'].includes(c.run.node))over(c)();};
    if(step!=='cover')until(c,step,go,320);
    place(c.region,two,'epsilon',{portId:'station'});fly(c,()=>false,2,()=>{noFight(c);if(c.run.node!=='cover')beside(one,c.ship(NIGHT)??{x:2700,y:0,z:1900});});
    assert.equal(c.run.stage,'active');place(c.region,two,LANE,{position:[2700,300,2200]});
    until(c,'home',go,360);
    assert.equal(c.flags['ch4.coopSurvivors'],'full',step);assert.equal(c.run.members.length,2);
  }
});
test('nobody waits longer than twenty-five seconds for something to happen on the lane',()=>{
  for(const [answer,told] of [['listed',BOATS],['silent',[]],['jammed',[]]]){
    const c=toWarn(atTheScale(answer));for(const group of told)tell(c,group);
    until(c,'home',()=>{noFight(c);beside(c.pilot,c.ship(NIGHT)??{x:ring[0],y:ring[1],z:ring[2]});},320);
    // a step's own start, and each line of it
    const marks=[...c.steps.map(row=>row.at),...c.said.map(row=>row.at)].sort((a,b)=>a-b),gaps=marks.slice(1).map((at,i)=>at-marks[i]);
    assert.ok(Math.max(...gaps)<=25.5,answer+' longest quiet '+Math.max(...gaps).toFixed(1)+' after '+marks[gaps.indexOf(Math.max(...gaps))].toFixed(1)+' '+JSON.stringify([...c.steps,...c.said.map(row=>[row.at.toFixed(1),row.text.slice(0,30)])]));
  }
});
test('all three transports lost: the evacuation fails wherever it happens',()=>{
  for(const step of ['eclipse','shot','run']){
    const c=toWarn(atTheScale('paying'));until(c,step,()=>{noFight(c);over(c)();},220);
    beat(c,...TRANSPORTS.filter(group=>c.ship(group)));
    if(step==='run'){// Long Tare has gone by then
      assert.equal(c.run.stage,'active');continue;
    }
    fly(c,()=>c.run.node==='lost',3);assert.equal(c.run.node,'lost',step);c.choose('lost');assert.equal(c.run.stage,'failure');assert.equal(c.flags['ch4.coopSurvivors'],'none');
  }
});
test('transports shot down before the debris comes are not left adrift for the pilot to fly home past',()=>{
  const c=allIn(toWarn(atTheScale('listed'))),down=['coop-second-shift',NIGHT];until(c,'run',()=>{noFight(c);over(c)();beside(c.pilot,c.ship('coop-second-shift')??c.ship(NIGHT),500);},220);
  fly(c,()=>false,3,()=>{noFight(c);over(c)();});
  for(const group of down)for(const ship of c.ships(group))if(!ship.missionDeparted){ship.disabled=true;ship.speed=ship.vx=ship.vy=ship.vz=0;}
  until(c,'tally',()=>{noFight(c);over(c)();},40);until(c,'home',()=>{noFight(c);over(c)();},60);
  assert.ok(c.line(/^We’ve lost Night Scale/));
  assert.equal(TRANSPORTS.flatMap(c.ships).some(ship=>!ship.destroyed&&!ship.missionDeparted),false,'nobody is left out there');
});
