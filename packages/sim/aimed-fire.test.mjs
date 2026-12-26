// The extended `bombard` order (station-combat.mjs stepAimedFire): ships that keep station turn their bows to their aims and fire their own guns at the
// ground, ships under way fire at another group (`at`); and what goes with it: `killableBy: 'story'`, surface points, a row of ships breaking up.
import assert from 'node:assert/strict';
import test from 'node:test';
import {real,rig5} from './chapter5-fixture.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {immuneTo} from './named-killer.mjs';
import {surfaceFrame} from './surface-points.mjs';

const prime='centauri_prime',portId='centauri_prime-surface',court=[-1844,1336,4487],{over,ground,up}=surfaceFrame(prime,court);
const from=(e,n)=>ground(e,n).map((v,i)=>v-court[i]),aims=[from(-60,-330),from(240,-300)];
const ship=(hullId,extra)=>({hullId,name:'Test '+hullId,role:'support',faction:'narn',...extra});
function rig(effects,extra={}){
  const def={...structuredClone(real('ch5-movements')),requirements:{},start:'stage',nodes:{stage:{title:'Stage',text:'Hold.',enter:effects,objective:{type:'wait',seconds:300},onSuccess:'done',...extra},
    done:{title:'Done',text:'Done.',objective:{type:'choice'},choices:[{id:'ok',label:'Go home',consequence:'Home.',next:'success'}]}}};delete def.policyVersion;def.rewards={credits:1000,failureCredits:0};
  const c=rig5(6,def,{systemId:prime,at:over(-900,300,900)});c.group=name=>findMissionEntities(c.region,c.run,name);c.world=()=>c.region.get(prime);return c;
}
const spawn=(group,position,row,extra={})=>({type:'spawn',group,systemId:prime,position,ships:[row],hostile:false,hold:true,formation:'loose',...extra});
const order={type:'bombard',systemId:prime,portId,group:'guns',aims,nose:true,burn:1.8};

test('a ship on station turns its bow to each aim in turn, and only its own gun hits, there',()=>{
  const c=rig([spawn('guns',over(0,1900,300),ship('gquan',{invulnerable:true})),order]),hits=[],seen=new Set();let beams=0;
  for(let t=0;t<30;t+=1/30){c.driver.step([]);
    for(const shot of c.world().shots)if(shot.ground){beams++;const [guns]=c.group('guns');assert.ok(Math.hypot((shot.fromX??shot.x)-guns.x,(shot.fromY??shot.y)-guns.y,(shot.fromZ??shot.z)-guns.z)<2600);}
    for(const impact of c.world().impacts)if(impact.ground&&!seen.has(impact.id)){seen.add(impact.id);hits.push(impact);}}
  const [guns]=c.group('guns'),nose=[Math.sin(guns.yaw)*Math.cos(guns.pitch),Math.sin(guns.pitch),Math.cos(guns.yaw)*Math.cos(guns.pitch)];
  assert.ok(nose.reduce((sum,v,i)=>sum+v*up[i],0)<-.9,'bow down');assert.ok(beams>0&&hits.length>=4,'hits '+hits.length);
  for(const hit of hits)assert.equal(hit.ownerId,guns.id);
  const near=hits.map(hit=>aims.findIndex(aim=>Math.hypot(hit.x-court[0]-aim[0],hit.y-court[1]-aim[1],hit.z-court[2]-aim[2])<60));
  assert.ok(!near.includes(-1),JSON.stringify(hits.slice(0,14).map(hit=>[hit.x-court[0],hit.y-court[1],hit.z-court[2]].map(Math.round)))+JSON.stringify(aims.map(aim=>aim.map(Math.round))));assert.equal(new Set(near).size,2,'both aims get their turn');
});
test('a ship under way fires at the group it passes; a story kill needs the story',()=>{
  const c=rig([spawn('guns',over(0,1900,2400),ship('gquan',{invulnerable:true})),spawn('stays',over(0,1500,600),ship('octurion',{faction:'centauri',killableBy:'story'})),
    {type:'maneuver',group:'guns',destination:over(0,1800,900),speed:200},{type:'bombard',systemId:prime,group:'guns',at:'stays'}],
    {events:[{id:'end',after:12,trigger:{kind:'elapsed'},effects:[{type:'cripple',group:'stays',by:'guns',fatal:true}]}]});
  let fired=0;for(let t=0;t<11;t+=1/30){c.driver.step([]);if(c.world().shots.some(shot=>shot.ownerId===c.group('guns')[0].id||shot.owner===c.group('guns')[0].id))fired++;}
  const [stays]=c.group('stays');assert.ok(fired>0,'fires on the way');assert.ok(immuneTo(stays,c.p.id)&&immuneTo(stays,c.group('guns')[0].id)&&immuneTo(stays,'station:x:1'));
  assert.ok(!stays.destroyed);
  for(let t=0;t<4;t+=1/30)c.driver.step([]);assert.ok(stays.destroyed,'the story ends her');
});
test('the validator refuses a bad order, and a ten-ship row breaks one after another',()=>{
  const def=structuredClone(real('ch5-movements')),others=missionDefinitions.filter(row=>row.id!==def.id),find=()=>def.nodes.landing.enter.find(effect=>effect.type==='bombard');
  validateMissionDefinitions([...others,def]);
  for(const bad of [{aims:[]},{aims:[[1,2]]},{burn:9},{nose:'down'},{at:'nobody'}]){const row=find(),kept={...row};Object.assign(row,bad);assert.throws(()=>validateMissionDefinitions([...others,def]),JSON.stringify(bad));for(const key of Object.keys(row))delete row[key];Object.assign(row,kept);}
  const row=Array.from({length:10},(_,i)=>spawn('row',over(-1500+i*300,900,900),ship('sun-hawk',{faction:'drazi',invulnerable:true}),i?{join:true}:{}));
  const c=rig(row,{events:Array.from({length:10},(_,i)=>({id:'blow-'+i,after:1+i*1.5,trigger:{kind:'elapsed'},effects:[{type:'scriptedStrike',group:'row',kind:'internal',seconds:2}]}))});
  const left=()=>c.group('row').filter(entry=>!entry.destroyed).length;for(let t=0;t<11;t+=1/30)c.driver.step([]);const half=left();assert.ok(half>2&&half<8,'left '+half);
  for(let t=0;t<14;t+=1/30)c.driver.step([]);assert.equal(left(),0);
});
test('surface points: up is away from the planet, and ground points lie on it',()=>{
  const centre=[-2312,-1709,6868];
  for(const point of [ground(0,0),ground(400,-300)])assert.ok(Math.abs(Math.hypot(...point.map((v,i)=>v-centre[i]))-3800)<2);
  assert.ok(Math.hypot(...over(0,2000,0).map((v,i)=>v-centre[i]))>Math.hypot(...court.map((v,i)=>v-centre[i]))+1995);
});
