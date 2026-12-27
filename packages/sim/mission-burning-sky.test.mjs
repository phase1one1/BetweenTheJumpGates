import assert from 'node:assert/strict';
import {test} from 'node:test';
import {locate,regionalState} from './regional.mjs';
import {place} from './mission-autoplay-support.mjs';
import {overThePlanet,court} from './movements-flight-support.mjs';
import {surfaceFrame} from './surface-points.mjs';

// 5.5's night over Centauri Prime, flown with the real controls in a chapter 5 ship: the fleet that jumps in, stops above the palace and fires down,
// the six family ships, and the way down and out. The yard and the chase are in mission-movements.test.mjs. Slow file (scripts/test.mjs).
const prime='centauri_prime',cruisers=['narn-1','narn-2','narn-3','narn-4'],guns=[...cruisers,'drazi-1','drazi-2'];
const site=s=>s.region.get(prime).sites.find(item=>item.id===court);
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const lands=s=>{s.fly();const pad=site(s);if(!s.pilot.docked&&range(pad,s.pilot)<140&&s.pilot.speed<25)s.send(s.pilot,{interact:Math.floor(s.clock*4)%2===0,brake:true});};

test('the fleet flies in, ends the two who stayed, stops above the palace with its bows down, and every hit lands there from its own guns',()=>{
  const s=overThePlanet(),{up}=surfaceFrame(prime,[site(s).x,site(s).y,site(s).z]),above=ship=>(ship.x-site(s).x)*up[0]+(ship.y-site(s).y)*up[1]+(ship.z-site(s).z)*up[2];
  s.until(()=>s.run().node==='lift',60,()=>s.fly());assert.equal(s.run().node,'lift');
  assert.ok(!s.group('holdout-1')[0].destroyed);
  // Everybody is under way before anybody stops: a cruiser covers more than two kilometres in front of the pilot.
  let nearest=Infinity,flown=0,last,biggest=0;const grounds=new Set(),hits=[];
  const watch=()=>{
    s.fly();const world=s.region.get(prime),[lead]=s.group('narn-1');
    if(lead){if(last)flown+=range(lead,last);last={x:lead.x,y:lead.y,z:lead.z};}
    for(const group of guns)for(const ship of s.group(group))nearest=Math.min(nearest,range(ship,s.pilot));
    for(const impact of world.impacts??[])if(impact.ground&&!grounds.has(impact.id)){grounds.add(impact.id);hits.push(range(impact,site(s)));}
    if(Math.round(s.clock*30)%60===0)biggest=Math.max(biggest,Buffer.byteLength(JSON.stringify(regionalState(s.region,s.pilot.id))));
  };
  s.until(()=>s.heard.has('straight-down'),90,watch);assert.ok(s.heard.has('straight-down'));
  for(const group of ['holdout-1','holdout-2'])assert.ok(s.group(group).every(ship=>ship.destroyed),group+' is gone');
  assert.ok(hits.length>0&&!s.heard.has('break-off')&&s.group('fighters-1').every(ship=>ship.missionHold),'the palace is hit before the first fighters are let go');
  assert.ok(flown>2000,'the first cruiser flies in: '+flown.toFixed(0)+' m');assert.ok(nearest<900,'and close to the pilot: '+nearest.toFixed(0)+' m');
  for(const group of cruisers)for(const ship of s.group(group)){
    assert.ok(above(ship)>1500&&above(ship)<2700,group+' stands above the palace: '+above(ship).toFixed(0)+' m');
    const nose=[Math.sin(ship.yaw)*Math.cos(ship.pitch),Math.sin(ship.pitch),Math.cos(ship.yaw)*Math.cos(ship.pitch)];
    assert.ok(nose[0]*up[0]+nose[1]*up[1]+nose[2]*up[2]<-.8,group+' has its bow down');
  }
  s.until(()=>false,8,watch);
  assert.ok(hits.length>=8,'hits on the ground: '+hits.length);assert.ok(Math.min(...hits)>85,'none on the landing pad');assert.ok(Math.max(...hits)<800,'all in the palace quarter: '+Math.max(...hits));
  console.log('flown',flown.toFixed(0),'nearest',nearest.toFixed(0),'hits',hits.length,'snapshot',biggest);
  assert.ok(biggest<65536,'the full state stays under 64 KB: '+biggest);
  assert.equal(s.region.missionGraph.flags['ch5.palace'],'burning');
});

test('a pilot who fights gets most of the family ships out and lands beside the beams; one who watches loses them',()=>{
  const s=overThePlanet();assert.equal(s.view().placeName,'Approach above the palace');s.until(()=>s.run().node==='lift',60,()=>s.fly());
  assert.ok(s.heard.has('doors'),'the fleet captain has his say');
  const lift=s.until(()=>s.run().node!=='lift',200,()=>s.fly());assert.equal(s.run().node,'landing');
  const away=s.region.missionGraph.flags['ch5.families'];assert.ok(away>=3&&away<=6,'away: '+away);
  assert.ok([...s.group('fighters-1'),...s.group('fighters-2')].every(ship=>ship.missionCeased||ship.destroyed||ship.disabled),'the fighters are called back');
  const landed=s.until(()=>s.run().node==='fall',120,()=>lands(s));assert.equal(s.run().node,'fall');for(const id of ['lamps','bridge','sixty'])assert.ok(s.heard.has(id),id+' is heard before the landing');
  assert.equal(s.pilot.account.missionCargo,undefined,'the message is in the lieutenant’s coat');
  console.log('lift',lift.toFixed(0),'s, away',away,'landing',landed?.toFixed(0),'s, pilot hull',(s.pilot.hull/s.pilot.maxHull).toFixed(2));
  // Out again, under the same ships, with nineteen people.
  place(s.region,s.pilot,prime,{portId:court});s.choose('registry');s.send(s.pilot,{interact:false});s.step();assert.equal(s.run().node,'liftoff');s.launch();
  s.until(()=>s.pilot.jump||locate(s.region,s.pilot.id)?.systemId!==prime,90,()=>s.fly());
  assert.ok(s.heard.has('bird'));assert.ok(!s.heard.has('cousin'));
  place(s.region,s.pilot,'selari_crossing',{portId:'selari_crossing-port'});s.until(()=>s.run().node==='registry',5);assert.equal(s.run().node,'registry');
  const idle=overThePlanet();idle.until(()=>idle.run().node==='lift',60,()=>idle.fly());
  const lost=idle.until(()=>idle.run().node!=='lift',200,()=>idle.send(idle.pilot,{brake:true}));
  assert.equal(idle.run().node,'taken','nobody was in the way');idle.step();assert.ok(idle.view().actions.some(action=>action.action==='retryStep'),'the panel can offer the second try at once');assert.ok(idle.heard.has('fourth-lost'),'the loss that ends it is told');
  const shots=()=>idle.region.get(prime).impacts?.filter(impact=>impact.ground).map(impact=>impact.id)??[],before=new Set(shots());let more=0;idle.until(()=>more>0,20,()=>{more+=shots().filter(id=>!before.has(id)).length;});assert.ok(more>0,'and the palace is still under fire');
  assert.equal(idle.region.missionGraph.flags['ch5.families'],undefined);console.log('idle: lost after',lost.toFixed(0),'s');
});

test('a pilot who sold the way to the shipyards sees them hit first, and the palace after them',()=>{
  const s=overThePlanet({flags:{'ch5.columnLog':'nakesh'}});s.until(()=>s.run().node==='lift',60,()=>s.fly());
  const far=[];const watch=()=>{s.fly();for(const impact of s.region.get(prime).impacts??[])if(impact.ground)far.push([s.clock,range(impact,site(s))]);};
  s.until(()=>s.heard.has('yards'),60,watch);assert.ok(s.heard.has('yards'));const at=s.clock;s.until(()=>s.run().node!=='lift',35,watch);
  assert.ok(far.some(([t,d])=>t<at+20&&d>1200),'the yards first');assert.ok(far.some(([t,d])=>t>at+21&&d<800),'then the palace');
});
