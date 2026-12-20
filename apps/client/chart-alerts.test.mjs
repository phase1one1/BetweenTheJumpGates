import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,plotCourse,regionalState} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {systemNames,neighbors} from '../../packages/sim/galaxy-sortie.mjs';
import {patrolForecast} from '../../packages/sim/patrol-forecast.mjs';
import {itinerary,routeExposure,reachableSystems} from './chart-routes.mjs';
import {courseAdvice,chartReports,chartSupplyText} from './chart-alerts.mjs';
import {standingMarker} from './standing-overlay.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {marketSupplyLines} from './market-desk.js';

test('personal chart layer follows the occupying authority and keeps legal hostility separate',()=>{
  const account={missionStanding:{narn:95,centauri:-92}};
  assert.match(standingMarker('narn',{stance:'hostile'},account).text,/Distinguished \+95/);
  assert.match(standingMarker('narn',{occupier:'centauri'},account).text,/Public enemy -92/);
  assert.equal(standingMarker('unknown',{},account),null);
  assert.match(chartReports({report:{navy:'narn',battle:true,strength:3}}).join(' '),/fleet engagement.*3 naval escorts/);
});

test('entry restrictions are distinct from hostile patrols',()=>{
  assert.deepEqual(chartReports({stance:'hostile'}),[]);
  assert.match(chartReports({stance:'hostile',berthDenied:true})[0],/Docking refused.*Hail.*Babylon 5/);
});

test('the plotted detour actually avoids hostile drop-outs and still follows authorised gates',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'p','Captain');
  const pilot=world.pilots.get('p');
  pilot.account.missionStanding={earth:-60};
  const stances=patrolForecast(region,pilot.account),routes=regionalState(region,'p').routes;
  const destination='zhabar';
  const fast=itinerary('epsilon',destination,routes),safer=itinerary('epsilon',destination,routes,[],stances);
  const {via}=routeExposure(fast,stances);
  assert.ok(via.length>0);assert.deepEqual(routeExposure(safer,stances).via,[]);
  const advice=courseAdvice({path:fast,fast,safer,stances,names:systemNames,avoiding:false});
  assert.ok(advice.warning.includes(systemNames[via[0]])&&advice.warning.includes(stances[via[0]].reason));
  assert.match(advice.warning,/drop-out/);
  assert.match(advice.action,/Avoid/);
  for(const mode of [false,true,false]){
    assert.ok(plotCourse(world,'p',{destination,safer:mode,path:['zhadum']}));
    assert.deepEqual(pilot.course.path,mode?safer:fast);
    const {course}=regionalState(region,'p');
    assert.deepEqual(course.route.map(row=>row.id),pilot.course.path);
    assert.equal(!!course.safer,mode);
    assert.deepEqual(pilot.gateStage.path??pilot.gateStage.route?.path,pilot.course.path.slice(1));
  }
  assert.equal(plotCourse(world,'p',{destination:'zhadum',safer:true}),false);
  assert.deepEqual(pilot.course.path,fast);
});

test('route preview agrees with the shortest physical lane and flags a hostile final destination even on a detour',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'p','Captain');
  const pilot=world.pilots.get('p');
  pilot.account.missionStanding={centauri:-60};
  const stances=patrolForecast(region,pilot.account),routes=regionalState(region,'p').routes;
  const reachable=reachableSystems('epsilon',routes);
  assert.ok(!reachable.has('zhadum'));
  for(const destination of Object.keys(neighbors).filter(id=>id!=='epsilon')){
    const fast=itinerary('epsilon',destination,routes);
    assert.equal(reachable.has(destination),!!fast.length);
    assert.ok(plotCourse(world,'p',{destination}));
    assert.deepEqual(pilot.course.path,fast);
    const safer=itinerary('epsilon',destination,routes,[],stances);
    assert.ok(plotCourse(world,'p',{destination,safer:true}));
    assert.deepEqual(pilot.course.path,safer);
    if(destination==='centauri_prime'){
      const advice=courseAdvice({path:safer,fast,safer,names:systemNames,stances,avoiding:true});
      assert.match(advice.warning,/Hostile arrival at Centauri Prime/);
      assert.match(advice.action,/Shortest/);
    }
  }
});

test('a local dispatch describes changed conditions, trade and expiry without claiming safe passage',()=>{
  const lines=chartReports({report:{navy:'earth',patrol:true,raiders:true},
    changes:{next:1,security:-1,prices:[{name:'Food',pct:10}]}});
  assert.match(lines[0],/Earth.*Raider activity/);assert.match(lines[1],/More raiders.*Food \+10%.*1 contract cycle\./);
  assert.deepEqual(chartReports({stance:'neutral'}),[]);
});

test('supply text shows remaining lots and uses this trading post’s actual bid',()=>{
  const id='medical-supplies',name='Medical supplies';
  const shortage={id,name,status:'shortage',remaining:1,quote:{portName:'Another station',bid:999}};
  assert.match(chartSupplyText(shortage),/1 lot needed · Another station bids 999 cr per lot/);
  const {quote,...publicReport}=shortage;
  assert.equal(chartSupplyText(publicReport),'Medical supplies shortage · 1 lot needed');
  const rows=commodityRows('station',{[id]:10},{[id]:1.25});
  const row=rows.find(row=>row.id===id);
  assert.deepEqual(marketSupplyLines([shortage],rows),[
    'Medical supplies shortage · 1 lot needed · Current bid '+commodityTotal(row,'sell',1)+' cr per lot',
  ]);
  assert.deepEqual(marketSupplyLines([shortage],[{...row,stock:row.initialStock*2}]),[
    'Medical supplies shortage · 1 lot needed · No bid here',
  ]);
  assert.deepEqual(marketSupplyLines([shortage],[]),[]);
  for(const [status,message] of [['restored','Medical supplies shortage cleared'],['eased','Medical supplies prices eased']]){
    const supply={...publicReport,status,remaining:0};
    assert.equal(chartSupplyText(supply),message);
    assert.deepEqual(marketSupplyLines([supply],rows),[message]);
  }
});
