// Generated contracts that differ from each other (owner 2026-12-19): sites, victims, named raiders, pay for time and written text.
// Everything runs on the real generator, ports and content, and on real old saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addPilot} from './flight.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {briefProblems,spoilerProblems,rewardLine} from './mission-brief.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {contractOpposition,opposition,scaledCredits,threatSummary,tierGear,bountyAt} from './combat-rank-scaling.mjs';
import {contractEdition} from './contract-bounty.mjs';
import {contractRow,varietyContent} from './contract-variety.mjs';
import {checkContractVariety} from './contract-variety-check.mjs';
import {contractPorts,supplyCandidates,supplyCost} from './contract-supply.mjs';
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {gateStop,gatePoint,missionWorld} from './mission-routes.mjs';
import {encounterSegmentDistance} from './encounter-locations.mjs';
import {locate,requestJump,tickRegion} from './regional.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const boards=[];
for(const seed of ['variety-a','variety-b'])for(const year of [2258,2259,2260])for(let epoch=0;epoch<12;epoch++)boards.push({seed,year,epoch,jobs:generateMissionContracts(seed,year,epoch)});
const jobs=boards.flatMap(board=>board.jobs),of=variant=>jobs.filter(def=>def.contract.variant===variant);
const enter=def=>Object.values(def.nodes).flatMap(node=>node.enter??[]);
const ally=def=>enter(def).find(effect=>effect.type==='spawn'&&!effect.hostile),foe=def=>enter(def).find(effect=>effect.type==='spawn'&&effect.hostile);
const levels=[1,3,4,6,8,10,12,15];
const average=rows=>rows.reduce((sum,value)=>sum+value,0)/rows.length;

function start(def,{level=1,pilots=['ace']}={}){
  const region=newRegion(),{contact}=def,definitions=[...sweepDefinitions.filter(item=>item.id!==def.id),def],crew=[];
  for(const id of pilots){
    const world=region.get(contact.systemId);addPilot(world,id,id);
    const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;pilot.account.contractLevel=level;pilot.account.credits=1000;
    prepare(region,def,pilot);place(region,pilot,contact.systemId,{portId:contact.portId});crew.push(pilot);
  }
  const card=missionSystemView(region,crew[0],definitions).contracts.find(row=>row.id===def.id);
  assert.ok(missionOrder(region,crew[0],{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const game={region,definitions,crew,pilot:crew[0],card,run:()=>region.missionGraph.runs.at(-1),
    step:seconds=>{for(let n=0;n<Math.round(seconds*30);n++){advanceMissionSystem(region,1/30,definitions);tickRegion(region,1/30);}},
    ships:group=>findMissionEntities(region,game.run(),group)};
  return game;
}
const destroy=ship=>Object.assign(ship,{hull:0,destroyed:true});
const creditsOf=pilot=>pilot.account.credits;

test('combat work happens at many kinds of site, and two jobs at one site are apart',()=>{
  const sites=new Map();
  for(const def of of('intercept')){const {id}=def.contract.site,key=id+':'+def.contract.workSystemId;sites.set(id,(sites.get(id)??0)+1);(sites[key]??=[]).push(foe(def).position);}
  assert.ok(sites.size>=6,[...sites.keys()].join());
  assert.ok(Math.max(...sites.values())<of('intercept').length/2,'no site is most of the work');
  const gaps=Object.values(sites).flatMap(points=>points.slice(1).map((at,i)=>Math.hypot(...at.map((v,n)=>v-points[i][n]))));
  assert.ok(gaps.length>20&&average(gaps)>1500,'mean distance '+average(gaps));
});

test('farther work allows more time',()=>{
  const range=def=>Math.hypot(...foe(def).position),local=of('intercept').filter(def=>def.contract.jumps===0).sort((a,b)=>range(a)-range(b));
  assert.ok(local.at(-1).nodes.intercept.timeout>local[0].nodes.intercept.timeout);
});

test('every board is valid, reads whole, and fits the card',()=>{
  for(const {jobs:board} of boards)validateMissionDefinitions([...sweepDefinitions.filter(def=>!board.some(job=>job.id===def.id)),...board]);
  for(const def of jobs)for(const view of [def,...levels.map(level=>contractEdition(def,level)).filter(view=>view!==def)]){
    const text=[view.title,view.premise,view.stakes,...Object.values(view.brief).flat(),...Object.values(view.nodes).flatMap(node=>(node.hails??[]).map(hail=>hail.speaker+hail.text))].join('\n');
    assert.ok(!/[{}]|undefined|NaN|\[object/.test(text),def.id+' '+text);
    assert.deepEqual([...briefProblems(view.brief),...spoilerProblems(view)],[],def.id);
    assert.ok(view.title.length<=80&&view.brief.job.length<160,view.brief.job);
    if(def.contract.variant==='supply')assert.ok((view.brief.job+view.brief.success).includes(String(def.nodes.supply.objective.quantity)),'the card names the amount');
  }
});

test('Markab posts work until its quarantine, and none is posted at, for or supplied from it after that',()=>{
  const touches=def=>def.contact.systemId==='markab'||def.contract.workSystemId==='markab'||def.contract.destinationId==='markab'||Object.values(def.nodes).some(node=>['deliver','supply','dock'].includes(node.objective.type)&&node.objective.systemId==='markab');
  const posted=year=>Array.from({length:16},(_,epoch)=>generateMissionContracts('markab',year,epoch)).flat();
  assert.ok(posted(2259).some(def=>def.contact.systemId==='markab')&&posted(2259).some(def=>def.contact.systemId!=='markab'&&touches(def)));
  for(const year of [2260,2261,2262])assert.deepEqual(posted(year).filter(touches).map(def=>def.id),[]);
  // Nothing is sold there either: an order it alone could fill is not posted.
  for(const port of contractPorts.filter(port=>port.systemId!=='markab')){
    const before=new Set(supplyCandidates(port,2259).map(([id])=>id));
    for(const [id] of supplyCandidates(port,2261)){assert.ok(before.has(id));assert.ok(Number.isFinite(supplyCost(port,id,2,{year:2261,flags:{}}).cost));}
  }
});

test('a newcomer can read what is going on and what the job changes, before accepting',()=>{
  for(const def of jobs.filter(job=>!job.contract.favour))assert.ok(def.contract.topic?.title&&def.contract.topic.text,def.id);
  for(const variant of ['strike','supply','intercept']){
    const def=of(variant).find(job=>!job.contract.reliefIncidentId&&job.contract.effect),game=start(def),{contract}=game.card,changes=contract.changes.join(' ');
    assert.deepEqual(contract.topic,def.contract.topic);assert.match(changes,/^.+ standing: \+1, or −1 if you fail\./);assert.ok(!/^Helps /.test(changes));
    if(variant==='intercept')assert.match(changes,/Raids in .+ rarer/);
    if(variant==='supply')assert.match(changes,/costs less for a while/);
    if(variant!=='strike')continue;
    // The card states the very standing the settlement then moves.
    const enemy=def.contract.enemy,before=game.pilot.account.missionStanding?.[enemy]??0;
    place(game.region,game.pilot,def.contract.workSystemId,{position:[9000,0,0]});game.ships('toll-collectors').forEach(destroy);game.step(2);
    assert.equal(game.run().stage,'success');
    assert.ok(changes.includes('−'+(before-game.pilot.account.missionStanding[enemy])+' '),changes);
  }
});

test('a port rarely posts the same title twice running',()=>{
  let pairs=0,same=0;
  for(let i=1;i<boards.length;i++){
    const before=boards[i-1],now=boards[i];if(before.seed!==now.seed||before.year!==now.year)continue;
    for(const def of now.jobs.filter(job=>!job.contract.favour&&!job.contract.reliefIncidentId)){
      const last=before.jobs.find(job=>job.contact.portId===def.contact.portId&&job.contract.variant===def.contract.variant&&!job.contract.favour&&!job.contract.reliefIncidentId);
      if(last){pairs++;same+=last.title===def.title;}
    }
  }
  assert.ok(pairs>200&&same/pairs<.15,same+' of '+pairs);
});

test('rows of this place and moment apply only there, and come up more often than general ones',()=>{
  const general=Array.from({length:8},(_,i)=>({id:'general-'+i}));
  const rows=[...general,{id:'here',systems:{here:['markab']}},{id:'dest',systems:{dest:['narn']}},{id:'after',requires:'canon.narnSurrender'},
    {id:'before',unless:'canon.narnSurrender'},{id:'neither',unlessAny:['canon.narnSurrender','canon.narnFreed']},{id:'year',minYear:2259,maxYear:2259}];
  const share=facts=>{const counts={};for(let port=0;port<40;port++)for(let epoch=0;epoch<60;epoch++){const {id}=contractRow(rows,{key:'p'+port,epoch,culture:'unheard-of',year:2258,flags:{},...facts});counts[id]=(counts[id]??0)+1;}return counts;};
  const quiet=share({here:'sol'}),most=counts=>average(general.map(row=>counts[row.id]));
  assert.deepEqual([quiet.here,quiet.dest,quiet.after,quiet.year],[undefined,undefined,undefined,undefined]);
  const there=share({here:'markab',year:2259,flags:{'canon.narnSurrender':true}});
  assert.equal(there.before,undefined);assert.equal(there.neither,undefined);assert.equal(there.dest,undefined);
  assert.ok(there.here>2*most(there)&&there.after>2*most(there)&&there.year>1.3*most(there)&&there.here>there.year,JSON.stringify(there));
  assert.ok(share({here:'sol',dest:'narn'}).dest>0);
});

test('the content check names what is wrong with a row',()=>{
  const refs={systemIds:new Set(Object.keys(systemNames)),canonFlags:new Set(JSON.stringify(varietyContent).match(/canon\.[A-Za-z0-9]+/g))};
  assert.deepEqual(checkContractVariety(varietyContent,refs),[]);
  const wrong=(family,change)=>{const data=structuredClone(varietyContent);Object.assign(data.premises[family].at(-1),change);return checkContractVariety(data,refs).map(problem=>problem.message).join('|');};
  for(const [family,change,message] of [['convoy',{episode:'Chrysalis'},/1x01 Title/],['convoy',{episode:'2x18 Confessions and Lamentations',minYear:2261,maxYear:2261},/season 2/],['convoy',{systems:{dest:['atlantis']}},/unknown system/],
    ['supply',{systems:{dest:['narn']}},/does not exist for supply/],['lair',{requires:'canon.nothing'},/unknown canon flag/],['lair',{title:'Find {ship}'},/no value for/],['lair',{job:'x'.repeat(200)},/characters when filled/]])assert.match(wrong(family,change),message);
});

test('a shakedown waits for the pilot, then goes for the freighters, and one that lives calls for help',()=>{
  const def=of('intercept').find(job=>job.contract.scene==='shakedown'&&ally(job).ships.length>=2&&job.contract.jumps===0&&!bountyAt(job,1));
  const game=start(def);
  const health=()=>game.ships('haulers').map(ship=>ship.hull+ship.armor+ship.shield),full=health();
  game.step(90);
  assert.deepEqual(health(),full,'nobody is hurt while the pilot is still at the port');
  destroy(game.ships('haulers')[0]);
  const at=game.ships('haulers')[1];
  place(game.region,game.pilot,def.contract.workSystemId,{position:[at.x+1500,at.y,at.z]});
  game.step(3);
  const names=new Set(game.ships('haulers').map(ship=>ship.id));
  const calls=game.run().hailEvents.map(hail=>hail.speaker);
  assert.ok(calls.includes(at.name),'the call comes from a freighter that is still flying: '+calls.join());
  assert.ok(!calls.includes(ally(def).ships[0].name));
  game.step(5);
  assert.ok(game.ships('toll-collectors').some(ship=>names.has(ship.npcTarget)),'a raider goes for a freighter');
});

test('each freighter saved pays once, on the card and on the result, with a wing pilot who leaves and one who stays',()=>{
  const def=of('intercept').find(job=>job.contract.scene==='shakedown'&&ally(job).ships.length===3&&job.contract.jumps===0);
  assert.match(rewardLine(def.rewards),/for each freighter saved/);assert.match(def.brief.success,/for each freighter saved/);
  const paid=[0,1,3].map(saved=>{
    const game=start(def);
    const before=creditsOf(game.pilot);
    game.ships('haulers').slice(saved).forEach(destroy);game.ships('toll-collectors').forEach(destroy);
    game.step(2);
    const run=game.run();assert.equal(run.stage,'success');assert.equal(run.survivorBonus.saved,saved);assert.equal(run.survivorBonus.total,3);
    const pay=creditsOf(game.pilot)-before;game.step(5);
    assert.equal(creditsOf(game.pilot)-before,pay,'settled once');
    return pay;
  });
  const each=paid[1]-paid[0];
  assert.ok(each>0);assert.equal(paid[2]-paid[0],3*each);
  // A pilot who drops out of the region mid-run does not stop the settlement, and the run's record stays finite.
  const game=start(def);
  const world=locate(game.region,'ace');world.pilots.delete('ace');game.step(1);world.pilots.set('ace',game.pilot);
  game.ships('toll-collectors').forEach(destroy);game.step(2);
  assert.equal(game.run().stage,'success');assert.equal(game.run().survivorBonus.credits,3*each);
  assert.ok(!/null/.test(JSON.stringify(game.run().survivorBonus)));
});

test('raiders fly under their gang: call signs for fighters, ship names for frigates',()=>{
  for(const def of of('intercept').slice(0,60)){
    const gang=varietyContent.gangs.find(row=>row.id===def.contract.gang.id);
    for(const level of levels){
      const ships=contractOpposition(def,level),names=ships.map(ship=>ship.name);
      assert.ok(ships.length<=4&&new Set(names).size===names.length,names.join());
      for(const name of names)assert.ok([...gang.calls,...gang.frigates,...varietyContent.captains.map(row=>row.name+' · '+row.ship)].includes(name),name);
    }
  }
});

test('a captain turns up from level 4, more often later, and flies exactly as the card says',()=>{
  const rows=of('intercept'),share=level=>rows.filter(def=>bountyAt(def,level)).length/rows.length;
  assert.equal(share(3),0);assert.ok(share(4)>0&&share(12)>share(4)&&share(12)<.4);
  for(const level of [4,12]){
    const def=rows.find(job=>bountyAt(job,level)&&job.contract.jumps===0),plain={...def,contract:{...def.contract,bounty:undefined,captain:undefined}},{captain}=def.contract;
    assert.ok(scaledCredits(def,100,level)>scaledCredits(plain,100,level),'a price on a head pays more');
    assert.ok(tierGear(def,level).chance>0,'and always has a chance of gear');
    const game=start(def,{level}),view=contractEdition(def,level);
    assert.equal(game.card.title,view.title);assert.equal(game.card.brief.job,view.brief.job);
    assert.equal(game.card.contract.threat,threatSummary(contractOpposition(def,level)));assert.ok(game.card.contract.threat.startsWith(captain.name));
    assert.equal(game.card.contract.bounty.hook,captain.hook);
    assert.equal(game.run().definitionSnapshot.title,view.title);
    const leader=game.ships('toll-collectors').find(ship=>ship.name.startsWith(captain.name));
    assert.ok(leader,'the captain is there');assert.equal(leader.name,captain.name+' · '+captain.ship);
    place(game.region,game.pilot,def.contract.workSystemId,{position:[leader.x+900,leader.y,leader.z]});game.step(1);
    assert.ok(game.run().hailEvents.some(hail=>hail.speaker===leader.name&&hail.text===captain.taunt),'and hails in person');
  }
});

test('pay follows time: gates beat a local fight, and no order for goods loses money',()=>{
  const pay=rows=>average(rows.map(def=>def.rewards.credits/(def.contract.war+1)));
  const calm=rows=>rows.filter(def=>def.contract.war===0);
  const long=calm(of('convoy')).filter(def=>def.contract.jumps===3&&!def.contract.favour),local=calm(of('intercept')).filter(def=>def.contract.jumps===0);
  assert.ok(pay(long)>1.5*pay(local),pay(long)+' against '+pay(local));
  for(const {year,jobs:board} of boards)for(const def of board.filter(job=>job.contract.variant==='supply')){
    const {commodityId,quantity,portId}=def.nodes.supply.objective;
    assert.ok(def.rewards.credits>supplyCost(portById.get(portId),commodityId,quantity,{year,flags:{}}).dearest,def.id);
  }
  for(const def of jobs)assert.ok(Number.isSafeInteger(def.rewards.credits)&&Number.isFinite(def.contract.minutes??0),def.id);
});

test('a convoy never has its own port between it and the gate',()=>{
  for(const def of of('convoy')){
    const {systemId,position}=ally(def),port=missionWorld(systemId).sites.find(site=>site.kind==='port'&&!site.surface);
    if(port)assert.ok(encounterSegmentDistance(port,position,gateStop(systemId))>=450,def.id+' starts at '+position);
  }
});

test('a convoy of three mixed freighters crosses every gate together and pays for the extra ones',()=>{
  const def=of('convoy').find(job=>job.contract.jumps===2&&ally(job).ships.length===3&&new Set(ally(job).ships.map(ship=>ship.hullId)).size===2);
  assert.ok(def);
  const game=start(def),route=def.contract.route,ships=()=>game.ships('relief'),ids=ships().map(ship=>ship.id);
  for(let leg=0;leg<route.length-1;leg++){
    game.step(30);// the convoy comes out of the last gate
    const stop=gateStop(route[leg]),gate=gatePoint(route[leg]);
    for(const raider of Object.keys(game.run().groups).filter(name=>name.startsWith('ambush')).flatMap(game.ships))destroy(raider);
    ships().forEach((ship,i)=>Object.assign(ship,{x:stop[0]+i*150,y:stop[1],z:stop[2],missionStop:{arrived:true,left:0,done:true}}));// their call at the station is over
    place(game.region,game.pilot,route[leg],{position:[gate[0]+40,gate[1],gate[2]-700]});
    game.step(1);
    requestJump(locate(game.region,'ace'),'ace',{destination:route[leg+1]});
    for(let n=0;n<90&&game.run().node==='leg'+leg;n++)game.step(1);
    assert.equal(game.run().node,'leg'+(leg+1));
    assert.deepEqual(ships().map(ship=>ship.id),ids);
    assert.ok(ships().every(ship=>ship.hull>0&&game.region.get(route[leg+1]).traffic.includes(ship)),'all three are through gate '+(leg+1));
  }
  for(const raider of Object.keys(game.run().groups).filter(name=>name.startsWith('ambush')).flatMap(game.ships))destroy(raider);
  game.step(8);// out of the gate, not yet at the rendezvous
  destroy(ships()[0]);
  const node=game.run().definitionSnapshot.nodes[game.run().node],[x,y,z]=node.objective.destination;
  ships().slice(1).forEach((ship,i)=>Object.assign(ship,{x:x+i*60,y,z}));
  place(game.region,game.pilot,route.at(-1),{position:[x,y+300,z+300]});
  // The berth opens when the second wave has come and is beaten too.
  for(let n=0;n<120&&game.run().stage==='active';n++){game.step(1);for(const raider of Object.keys(game.run().groups).filter(name=>name.startsWith('ambush')).flatMap(game.ships))destroy(raider);}
  assert.equal(game.run().stage,'success','two of three are enough');
  assert.equal(game.run().survivorBonus.saved,2);
  assert.ok(game.run().survivorBonus.credits>0);
});

// Owner playtest 2026-12-19: the tracked panel said "Reward collected" after the contact was destroyed and the contract failed.
test('a failed contract with nothing to collect says it failed',()=>{
  const def=of('observation').find(job=>job.contract.jumps===0)??of('observation')[0];
  assert.ok(def);
  const game=start(def);
  place(game.region,game.pilot,def.contract.workSystemId,{position:[0,4000,0]});
  game.step(1);
  destroy(game.ships('unfamiliar-contact')[0]);
  game.step(2);
  assert.equal(game.run().stage,'failure');
  const row=missionSystemView(game.region,game.pilot,game.definitions).active;
  assert.equal(row?.objectiveType,'complete','the finished run is still the tracked one');
  assert.equal(row.next,'Mission failed');
});

test('contracts accepted before this change keep their names, opposition and pay',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('./fixtures/saves/'+name+'.json',import.meta.url),'utf8'));
  const runs=value=>!value||typeof value!=='object'?[]:value.definitionSnapshot?.contract?[value]:Object.values(value).flatMap(runs);
  // Levels 9, 12 and 16 were re-pinned when every Thentus gained a shield (owner 2026-12-19): its strength sets both the crew and the pay.
  const was={0:[120,['Raider/salt-jackal/green']],4:[140,null],9:[160,['Raider/frazi/standard','Raider/salt-jackal/standard']],12:[215,['Raider frigate/thentus/veteran','Raider/starfury/green']],16:[235,['Raider frigate/thentus/champion','Raider/salt-jackal/green']]};
  const threat={0:'Green Salt Jackal',4:'Green Salt Jackal pair',9:'Green Frazi with Salt Jackal escort',12:'Standard Thentus frigate with Starfury escort',16:'Elite Thentus frigate with Salt Jackal escort'};
  for(const name of ['v7-2026-12-contract-convoy-mid-route','gate-facing-contract-convoy-mid-route','v7-npc-observation-contract-convoy-mid-route']){
    const [run]=runs(read(name)),def=run.definitionSnapshot;
    assert.equal(def.contract.gang,undefined);
    for(const [level,[credits,ships]] of Object.entries(was)){
      assert.equal(scaledCredits(def,def.rewards.credits,+level),credits,name+' pay at '+level);
      assert.equal(threatSummary(contractOpposition(def,+level)),threat[level]);
      if(ships)assert.deepEqual(opposition(def,+level).map(ship=>ship.name+'/'+ship.hullId+'/'+ship.tier),ships,name+' at '+level);
    }
    assert.equal(contractEdition(def,12),def);
  }
});
