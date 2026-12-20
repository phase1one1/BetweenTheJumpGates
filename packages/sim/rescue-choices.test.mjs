import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from './regional.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {distressHail,distressHit,distressView,stepDistress} from './distress-rescue.mjs';

function rescue(kind='passenger'){
  const region=createRegion(),world=region.get('riftwatch');
  region.missionGraph={year:2259,localEffects:[]};
  const [a,b,c]=['Mara','Tavi','Oren'].map(id=>{
    joinRegion(region,id,id);
    const home=region.get('epsilon'),p=home.pilots.get(id);
    home.pilots.delete(id);world.pilots.set(id,p);
    return Object.assign(p,{x:8500,y:150,z:400,legalId:'seat-'+id});
  });
  const event=launchFrontierEncounter(world,a,'distress',()=>.21);
  event.theme={kind,title:'Border run',brief:'We need a safe route.',faction:'narn'};
  const attackers=world.raiders.filter(s=>event.attackerIds.includes(s.id));
  const finish=()=>{
    distressHit(world,a,attackers[0]);distressHit(world,b,attackers[1]);
    for(const ship of attackers)ship.hull=0;
    stepDistress(world,event,0);
  };
  const view=p=>distressView(world,p,{direct:true});
  const hail=(p,action,commit,eventId=event.id)=>distressHail(world,p,
    {kind:'traffic',id:event.freighterId,eventId,action:'rescue-'+action,credits:9000,faction:'earth'},commit);
  return {region,world,event,a,b,c,finish,view,hail};
}

test('one passenger referral survives reload, preserves every share and limits public news to one incident',()=>{
  const {region,world,event,a,b,c,finish,view,hail}=rescue();
  a.account.missionStanding={narn:99};
  const start=a.account.credits,other=b.account.credits;
  hail(a,'paid');finish();
  assert.equal(view(c).choices,undefined);hail(c,'faction');
  const {choices,share}=view(a);
  assert.match(choices.find(item=>item.action==='rescue-faction').terms,/Narn \+1/);
  hail(a,'faction',undefined,'stale');
  assert.equal(event.rescue.resolution,undefined);
  const receipt=hail(a,'faction');
  assert.match(receipt.line,/Narn liaison/);
  assert.match(receipt.line,/Unique honor and Rare requisition at Narn/);
  assert.equal(a.account.missionStanding.narn,100);
  assert.equal(a.account.credits,start+share);
  assert.equal(a.account.encounterHistory.length,1);
  const news=region.missionGraph.localEffects;
  assert.equal(news.filter(e=>e.incident?.id===event.id).length,1);
  world.frontierEncounter=JSON.parse(JSON.stringify(event));
  world.pilots.delete(a.id);
  const returning={...a,id:'back'};
  world.pilots.set(returning.id,returning);
  hail(returning,'paid');hail(returning,'claim');
  assert.equal(a.account.credits,start+share);
  assert.equal(view(b).choices,undefined);
  hail(b,'paid');
  assert.equal(b.account.credits,other);
  const due=view(b).share;
  hail(b,'claim');assert.equal(b.account.credits,other+due);
  assert.equal(b.account.missionStanding.civilian,1);
  assert.equal(region.missionGraph.localEffects,news);
});

test('failed cargo handoff restores the claim, balance, standing, report, history and shared effect',()=>{
  const {region,event,a,b,finish,view,hail}=rescue('cargo');
  finish();
  const before=structuredClone(a.account),news=region.missionGraph.localEffects;
  assert.match(view(a).choices[0].label,/liaison/);
  const reply=hail(a,'faction',()=>{throw Error('checkpoint failed');});
  assert.match(reply.line,/retry/);
  assert.deepEqual(a.account,before);
  assert.equal(event.rescue.resolution,undefined);
  assert.equal(region.missionGraph.localEffects,news);
  hail(a,'claim');
  assert.deepEqual(a.account,before);
  const start=b.account.credits,{share}=view(b);
  assert.ok(view(b).choices.length);
  assert.match(hail(b,'paid').line,/auction/);
  assert.equal(b.account.credits,start+share+50);
  assert.equal(b.account.missionStanding?.civilian??0,0);
});

test('returning rescuer is greeted locally, while replay, expiry and freighter damage block referrals',()=>{
  const {region,world,event,a,b,finish,view,hail}=rescue();
  a.account.encounterHistory=[{id:'riftwatch-frontier-0',systemId:world.systemId}];
  assert.match(view(a).line,/remembers/);
  assert.doesNotMatch(view(b).line,/remembers/);
  finish();
  distressHit(world,a,world.raiders.find(s=>s.id===event.freighterId));
  hail(a,'faction');
  region.trainingReplay=true;hail(b,'faction');region.trainingReplay=false;
  stepDistress(world,event,100);hail(b,'faction');
  assert.equal(event.rescue.resolution,undefined);
  assert.equal(b.account.encounterHistory?.length??0,0);
});

test('specific recipients take sanctuary and evidence referrals without a rival penalty',()=>{
  for(const [id,kind,faction] of [['nightwatch-witness','passenger','ranger'],['shipping-attacks','cargo','ranger'],
    ['displaced-passengers','passenger','minbari'],['resistance-courier','cargo','narn'],['sealed-research','cargo','earth']]){
    const {event,a,finish,view,hail}=rescue(kind);
    event.theme.id=id;
    finish();
    assert.doesNotMatch(JSON.stringify(view(a)),/timing crystal/);
    const reply=hail(a,'faction');
    assert.equal(a.account.missionStanding[faction],1);
    if(id==='sealed-research')assert.match(reply.line,/timing crystal/);
    if(id==='resistance-courier')assert.equal(a.account.missionStanding.centauri??0,0);
  }
});

test('post-surrender traffic sale protects the letters and does not harm Narn standing',()=>{
  const {event,a,finish,view,hail}=rescue('cargo');
  event.theme.id='resistance-courier';
  finish();
  const {share,choices}=view(a),start=a.account.credits;
  assert.ok(choices.find(choice=>choice.action==='rescue-paid').terms.includes((share+30)+' cr'));
  assert.match(hail(a,'paid').line,/letters stayed private/);
  assert.equal(a.account.missionStanding?.narn??0,0);
  assert.equal(a.account.missionStanding?.centauri??0,0);
  assert.equal(a.account.credits,start+share+30);
});

test('only local medical handoffs lower prices and an ordinary wingmate claim preserves the result',()=>{
  for(const action of ['faction','paid']){
    const {region,event,a,b,finish,view,hail}=rescue('cargo');
    event.theme.id='border-medical';event.theme.title='Medical runner';
    finish();
    assert.equal(view(a).canClaim,false);
    const item=view(b).choices.find(choice=>choice.action==='rescue-'+action);
    assert.equal(item.terms.includes('Cheaper medicine'),action!=='paid');
    hail(b,action);
    assert.equal(view(a).canClaim,true);
    hail(a,'claim');
    const news=region.missionGraph.localEffects.filter(e=>e.incident?.id===event.id);
    assert.equal(news.length,1);
    assert.equal(news[0].type,action==='paid'?'security':'price');
    if(action!=='paid'){
      assert.equal(news[0].multiplier,.9);
      assert.match(news[0].incident.headline,/cargo reaches border clinics/);
      assert.match(news[0].incident.body,/Tavi assisted.*about 10% lower/);
    }
  }
});
