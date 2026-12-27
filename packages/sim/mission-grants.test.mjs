// Effect `grant` (mission-grants.mjs): an answer paid in things. Orders and fittings, a full locker, and the order's change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyGrants,grantMark,grantProblem,grantText,stageGrant,wasGranted} from './mission-grants.mjs';
import {orderChange,orderHulls,redeemShipOrder} from './ship-orders.mjs';
import {prizeValue} from './prize-hulls.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {crippleProblem} from './mission-cripple.mjs';

const fall=missionDefinitions.find(row=>row.id==='ch5-fall');
const effectOf=(node,id)=>fall.nodes[node].choices.find(choice=>choice.id===id).effects.find(effect=>effect.type==='grant');
const order=effectOf('forward','want'),fittings=effectOf('forwardFlown','who');
function pilotAtStation(){const region=createRegion(),world=region.get('epsilon');addPilot(world,'p','Pilot');const p=world.pilots.get('p');Object.assign(p,{docked:true,portId:'station'});p.account.items=[];return {region,world,p};}
const staged=effect=>{const member={id:'seat'};stageGrant([member],effect);return member.consequences;};

test('a grant is an order or a list of outfits, never both',()=>{
  assert.equal(grantProblem(order),null);assert.equal(grantProblem(fittings),null);
  for(const bad of [{type:'grant'},{type:'grant',...order,outfits:fittings.outfits},{type:'grant',outfits:[]},{type:'grant',outfits:['cannon']},{type:'grant',outfits:[{outfit:'rangerScreen',grade:'Elite Unique'}]},{type:'grant',outfits:[{hull:'kestrel'}]},{type:'grant',order:{hulls:['nothing'],maxValueCr:7200}},{type:'grant',order:{...order.order,change:1}}])assert.ok(grantProblem(bad),JSON.stringify(bad));
});
test('the order reaches the pilot once, any listed cruiser fits inside it, and the yard pays the difference',()=>{
  const {p}=pilotAtStation(),rows=applyGrants(p,staged(order),{runId:'r1',title:'5.4'});
  assert.equal(rows.length,1);assert.equal(rows[0].status,'received');assert.ok(wasGranted(grantMark(rows)));assert.ok(!wasGranted({}));
  const [item]=p.account.items,hulls=orderHulls(item);assert.deepEqual(hulls,order.order.hulls);
  for(const hull of hulls)assert.equal(prizeValue(hull)+orderChange(item,hull),order.order.maxValueCr,hull+' and its change are worth the order');
  const credits=p.account.credits,done=redeemShipOrder(p,item,hulls[0]);
  assert.ok(done.ship,done.refusal);assert.equal(p.account.credits-credits,done.change);assert.ok(!p.account.items.some(row=>row.id===item.id),'the order is used');
});
test('fittings that do not fit in the locker wait at Babylon 5, and none is lost',()=>{
  const {p}=pilotAtStation();
  // Fill the locker with earlier sets first.
  for(let n=0;n<20&&!p.account.rewardLedger?.pending.length;n++)applyGrants(p,staged(fittings),{runId:'before-'+n,title:'before'});
  const before=p.account.items.length+(p.account.rewardLedger?.pending??[]).length;
  const rows=applyGrants(p,staged(fittings),{runId:'r2',title:'5.4'});
  const waiting=p.account.rewardLedger?.pending??[];
  assert.equal(rows.length,fittings.outfits.length);assert.equal(p.account.items.length+waiting.length,before+fittings.outfits.length);
  assert.ok(waiting.length>0,'a full locker takes no more');
  assert.ok(waiting.every(row=>row.destination==='station'));assert.equal(new Set(rows.map(row=>row.id)).size,rows.length);
  for(const row of rows){assert.equal(row.rarity,'Unique');assert.ok(grantText(fittings).includes(row.name.split(' shield')[0]),row.name);}assert.match(grantText(order),/7,200 cr\. You keep the change/);
});
test('a crew that puts its own lights out is not shown as hit',()=>{
  const groups=new Map([['vorro',{}]]);
  assert.equal(crippleProblem({type:'cripple',group:'vorro',dark:true},groups),null);
  assert.ok(crippleProblem({type:'cripple',group:'vorro',dark:true,hullShown:.2},groups));
});

test('a row with ifOwned gives a prize the pilot lacks, by each locker, and the usual prize when all are owned',()=>{
  const row={outfit:'gimbalJets',grade:'Unique',ifOwned:['coilgun','railgun']},effect={type:'grant',outfits:[row]};
  assert.equal(grantProblem(effect),null);
  assert.ok(grantProblem({type:'grant',outfits:[{...row,ifOwned:[]}]}));
  assert.ok(grantProblem({type:'grant',outfits:[{...row,ifOwned:['rangerScreen-none']}]}));
  assert.match(grantText(effect),/or one you lack/);
  const veteran=pilotAtStation(),fresh=pilotAtStation();
  const give=(who,run)=>applyGrants(who.p,staged(effect),{runId:run,title:'5.4',region:who.region})[0].name;
  const usual=give(veteran,'a'),second=give(veteran,'b'),third=give(veteran,'c'),all=give(veteran,'d');
  assert.equal(new Set([usual,second,third]).size,3,'never one the pilot owns while another is open');
  assert.equal(all,usual,'all owned: the usual prize');
  assert.equal(give(fresh,'e'),usual,'another pilot’s own locker counts');
});
