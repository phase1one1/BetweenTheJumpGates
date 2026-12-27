import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion,regionalState} from './regional.mjs';
import {landingNews} from './landing-news.mjs';
import {rescueDispatch,lossDispatch} from './encounter-dispatch.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {recordIncidentEffect} from './local-effects.mjs';
import {activeIncidentRelief,incidentPriceReport,receiveIncidentRelief} from './incident-relief.mjs';
import {effectivePrices,warMultiplier} from './war-economy.mjs';
import {neighbors,systemNames} from './galaxy-sortie.mjs';

test('the port watch follows the prize life and reports it to adjacent public routes',()=>{
  const region=createRegion(),world=region.get('meridian_spur');
  const ship=world.targets.find(target=>target.boardable);
  const edition=()=>landingNews(region,world,{systemName:'Meridian Spur',routes:[]}).find(story=>story.source==='Port watch');
  assert.match(edition().headline,/Prize sighted.*Broken Tooth/);
  assert.match(edition().body,/Enna Vos/);
  assert.match(edition().body,/Spur Ghostshield recharge regulator/);
  ship.disabled=true;
  assert.match(edition().headline,/adrift/);
  ship.boardingState='scuttled';
  assert.match(edition().headline,/Recovery closed/);
  ship.boardingState='plundered';ship.plundered=true;
  assert.match(edition().headline,/boarded/);
  const neighbor=landingNews(region,region.get('new_harbor'),{systemName:'New Harbor',routes:[{name:'Meridian Spur',destination:'meridian_spur'}]});
  assert.match(neighbor.find(story=>story.source==='Meridian Spur').headline,/boarded/);
});

test('flight control does not call the approach routine while a mission’s enemies are over Babylon 5',()=>{
  const region=createRegion(),world=region.get('epsilon'),routine=()=>landingNews(region,world,{systemName:'Epsilon',routes:[]}).some(story=>/routine/.test(story.headline));
  assert.ok(routine());
  const raider={id:'r',missionRun:'run-1',hostile:true,hull:50};world.traffic.push(raider);assert.ok(!routine());
  raider.destroyed=true;assert.ok(routine(),'and it is routine again once they are gone');
});

test('port editions follow the Wayfarer outcome and report only adjacent visible routes',()=>{
  const region=createRegion(),world=region.get('epsilon');
  const state={systemName:'Epsilon',routes:[{destination:'new_harbor',name:'New Harbor'}]};
  const edition=()=>landingNews(region,world,state);
  assert.match(edition()[0].headline,/approach open/);
  world.objective.choice='rescue';world.objective.stage='complete';
  assert.match(edition()[0].headline,/survivors/);
  world.objective.choice='survey';
  assert.match(edition()[0].headline,/recording/);
  assert.deepEqual(edition().map(story=>story.source),['Epsilon flight control','Red Sector wire','New Harbor']);
  region.get('markab').tradeRestricted=true;
  state.routes.push({destination:'markab',name:'Markab'});
  assert.match(edition()[2].body,/quarantine/);
});

test('all seasonal incidents have distinct public outcomes and protect confidential names',()=>{
  const sensitive=new Set(['sealed-research','resistance-courier','nightwatch-witness','raid-recorder',
    'proxima-defectors','shipping-attacks','telepath-asylum']);
  const pilot={name:'Kestrel'},headlines=new Set();
  for(const theme of seasonIncidents){
    const world={systemId:theme.systems[0]};
    for(const sequence of [1,2]){
      const event={id:world.systemId+'-frontier-'+sequence,theme,
        rescue:{shipName:'The Fortunate Gull',captain:'Captain Confidential'}};
      const safe=rescueDispatch(world,event,pilot,false),lost=lossDispatch(world,event);
      assert.notEqual(safe.headline,lost.headline,theme.id);
      for(const story of [safe,lost]){
        assert.deepEqual(Object.keys(story),['headline','body']);
        assert.ok(story.headline.length<75);
        assert.ok(story.body.length<=190,story.body);
        assert.doesNotMatch(story.headline+' '+story.body,/frontier-[12]|Confidential/);
        if(sensitive.has(theme.id))assert.doesNotMatch(story.headline+' '+story.body,/Fortunate Gull|Kestrel/);
        else assert.match(story.body,/Fortunate Gull/);
      }
      assert.match(safe.body,/Patrol coverage has increased/);
      if(!sensitive.has(theme.id))assert.match(safe.body,/Kestrel/);
      if(sequence===1)headlines.add(safe.headline);
    }
  }
  assert.equal(headlines.size,seasonIncidents.length);
  const legacy={id:'contact-0',freighterId:'freighter-0',rescue:{shipName:'freighter-0'}};
  assert.doesNotMatch(rescueDispatch({systemId:'epsilon'},legacy,pilot,false).body,/freighter-0/);
  assert.match(lossDispatch({systemId:'epsilon'},legacy).body,/Patrol coverage has fallen/);
});

test('a market edition follows actual restocks, retains war prices and expires on time',()=>{
  const region=createRegion(),graph=initializeMissionSystem(region,[]),world=region.get('narn');
  graph.year=2260;
  const commodityId='medical-supplies',commodityName='Medical supplies',systemId=world.systemId;
  const theme=seasonIncidents.find(row=>row.id==='border-medical');
  const event={id:'shipment-one',theme,rescue:{shipName:'Foam Runner'}};
  const price=()=>effectivePrices(world)[commodityId];
  const wartime=warMultiplier(graph,systemId,commodityId);
  assert.ok(wartime>1);
  assert.doesNotMatch(rescueDispatch(world,event,{name:'Kestrel'},false).body,/have received/);
  assert.match(rescueDispatch(world,event,{name:'Kestrel'},true).body,/have received the medical shipment/);
  const newLoss=()=>{
    const effect=recordIncidentEffect(graph,systemId,{id:event.id,...lossDispatch(world,event)},
      {type:'price',commodityId,commodityName,multiplier:1.3,relief:{total:12,remaining:12,premium:.30}});
    effect.incident.body+=' 12 lots are needed. '+incidentPriceReport(graph,world,effect);
    return effect;
  };
  const edition=()=>landingNews(region,world,{routes:[]}).find(story=>story.source==='Market desk');
  const lost=newLoss(),initialPrice=price();
  assert.match(edition().body,/12 lots are needed/);
  region.trainingReplay=true;
  assert.equal(receiveIncidentRelief(graph,world,lost,5,'Kestrel'),undefined);
  region.trainingReplay=false;
  assert.deepEqual(receiveIncidentRelief(graph,world,lost,5,'Kestrel'),{delivered:5,remaining:7});
  assert.match(edition().body,/5 lots of medical supplies.*7 lots.*prices/i);
  assert.ok(initialPrice>price() && price()>wartime);
  const partial=activeIncidentRelief(graph,systemId,commodityId);
  assert.deepEqual(receiveIncidentRelief(graph,world,partial,20,'Kestrel'),{delivered:7,remaining:0});
  assert.match(edition().body,/7 lots of medical supplies.*filled the replacement order.*temporary shortage premium has cleared/);
  assert.equal(price(),wartime);
  graph.clock=100;
  event.id='shipment-two';
  const later=newLoss();
  assert.ok(later.untilClock>lost.untilClock);
  assert.equal(activeIncidentRelief(graph,systemId,commodityId).relief.remaining,12);
  graph.clock=lost.untilClock;
  assert.match(edition().body,/12 lots are needed/);
  graph.clock=later.untilClock;
  assert.equal(edition(),undefined);
});

test('local and one-hop fleet reports use the reader’s authority',()=>{
  const region=createRegion(),graph=initializeMissionSystem(region,[]),systemId='selari_crossing';
  const world=region.get(systemId),neutral=region.get('wayfarer');
  assert.ok(neighbors[neutral.systemId].includes(systemId));
  recordIncidentEffect(graph,systemId,{id:'fleet-test',headline:'Fleet engagement ends',body:'Stored report.',
    fleet:[{name:'Corsair',side:'centauri',enemy:'narn'},{name:'Kestrel',side:'narn',enemy:'centauri'}]},
    {type:'security',level:1});
  const local=landingNews(region,world,{routes:[]}).find(story=>story.source==='Centauri fleet gazette');
  const route={name:systemNames[systemId],destination:systemId,hops:1};
  const foreign=landingNews(region,neutral,{routes:[route]}).find(story=>story.source.endsWith('Regional dispatch'));
  assert.match(local.body,/commended Corsair.*protested interference by Kestrel.*opposing fleet/);
  assert.match(foreign.body,/Corsair supported Centauri ships.*Kestrel supported Narn ships/);
  assert.equal(landingNews(region,neutral,{routes:[{...route,hops:2}]}).some(story=>story.body.includes('Corsair')),false);
  graph.clock=3600;
  assert.equal(landingNews(region,world,{routes:[]}).some(story=>story.body.includes('Corsair')),false);
});

test('one-gate shortage updates get space beside campaign news and expire in both editions',()=>{
  const region=createRegion();initializeMissionSystem(region,[]);
  joinRegion(region,'captain','Captain');
  const world=region.get('epsilon'),graph=region.missionGraph;
  graph.year=2259;
  const state=regionalState(region,'captain');
  const route=state.routes.at(-1);
  assert.equal(route.hops,1);
  const record=(systemId,id,headline,body)=>recordIncidentEffect(graph,systemId,{id,headline,body},
    {type:'price',commodityId:'medical-supplies',commodityName:'Medical supplies',multiplier:1.25,
      relief:{total:12,remaining:12,premium:.25}});
  const effect=record(route.destination,'freight-delay','Clinic shipment lost','12 lots remain outstanding.');
  record('sol','farther-delay','Mars clinic shipment lost','12 lots remain outstanding.');
  const local=()=>landingNews(region,region.get(route.destination),{routes:[]});
  const wire=()=>landingNews(region,world,state);
  assert.ok(wire().some(story=>story.headline==='Centauri and Narn close to war'));
  assert.deepEqual(wire().find(story=>story.source===route.name),{
    source:route.name,headline:'Clinic shipment lost',body:'12 lots remain outstanding.',
  });
  assert.ok(local().some(story=>story.headline==='Clinic shipment lost'));
  assert.ok(!wire().some(story=>story.headline==='Mars clinic shipment lost'));
  assert.ok(!landingNews(region,world,{routes:[{...route,hops:2}]}).some(story=>story.headline==='Clinic shipment lost'));
  Object.assign(effect,{multiplier:1,incident:{...effect.incident,headline:'Clinic shortage cleared',body:'The clinic has recovered its supplies.'}});
  effect.relief.remaining=0;
  assert.ok(wire().some(story=>story.headline==='Clinic shortage cleared'));
  assert.ok(local().some(story=>story.headline==='Clinic shortage cleared'));
  graph.clock=effect.untilClock;
  assert.ok(!wire().some(story=>story.headline==='Clinic shortage cleared'));
  assert.ok(!local().some(story=>story.headline==='Clinic shortage cleared'));
});
