// Sequential thought experiment; no DB, authorization, inventory or real concurrency.
import test from 'node:test';
import assert from 'node:assert/strict';
const initial=()=>({sealed:true,claimed:false,grants:0,receipts:new Map(),entitlement:{campaign:'campaign-a',id:'entitlement-a',run:'run-a',reward:'reward-a',character:'pilot-a',destination:'port-a',restricted:false},
  docking:{character:'pilot-a',destination:'port-a',generation:1,version:1,current:true},
  mode:'live',liveAuthorized:true,archiveEligible:false,historicalProof:null});
const request=()=>({id:'claim-a',campaign:'campaign-a',entitlement:'entitlement-a',run:'run-a',reward:'reward-a',character:'pilot-a',destination:'port-a',generation:1,version:1,actorAuthorized:true,disclosureAuthorized:true});
const identity=r=>({campaign:r.campaign,entitlement:r.entitlement,run:r.run,reward:r.reward,character:r.character,destination:r.destination});
function claim(s,r,{commit=true}={}) {
  if(!r.actorAuthorized)return 'unauthorized';
  const prior=s.receipts.get(r.id);
  if(prior){if(!r.disclosureAuthorized)return 'unauthorized';return JSON.stringify(prior)===JSON.stringify(identity(r))?'duplicate':'conflict';}
  if(s.claimed)return 'already_claimed';
  const d=s.docking;
  const e=s.entitlement;
  if(!s.sealed||!d.current||r.campaign!==e.campaign||r.entitlement!==e.id||r.run!==e.run||r.reward!==e.reward||r.character!==e.character||r.destination!==e.destination||r.character!==d.character||r.destination!==d.destination||r.generation!==d.generation||r.version!==d.version)return 'not_ready';
  if(s.mode==='live'){if(!s.liveAuthorized)return 'unauthorized';}
  else if(s.mode==='claim_archive'){
    if(!s.archiveEligible)return 'unauthorized';
    if(e.restricted&&(s.historicalProof?.character!==r.character||s.historicalProof?.destination!==r.destination||s.historicalProof?.entitlement!==r.entitlement))return 'unauthorized';
  } else return 'unsupported_mode';
  if(!commit)return 'uncommitted';
  s.claimed=true;s.grants++;s.receipts.set(r.id,identity(r));return 'committed';
}
function undock(s){s.docking.current=false;s.docking.version++;}

test('claim-first and undock-first serialize to different valid outcomes',()=>{
  const first=initial();assert.equal(claim(first,request()),'committed');undock(first);assert.equal(first.grants,1);
  const second=initial();undock(second);assert.equal(claim(second,request()),'not_ready');assert.equal(second.grants,0);
});
test('ABA redocking at same destination requires current generation and version',()=>{
  const s=initial();undock(s);s.docking.current=true;s.docking.generation++;s.docking.version++;
  assert.equal(claim(s,request()),'not_ready');
  assert.equal(claim(s,{...request(),generation:s.docking.generation,version:s.docking.version}),'committed');
});
test('authorized committed retry after undock returns receipt without another grant',()=>{
  const s=initial(),r=request();assert.equal(claim(s,r),'committed');undock(s);
  assert.equal(claim(s,r),'duplicate');assert.equal(s.grants,1);
  assert.equal(claim(s,{...r,destination:'port-b'}),'conflict');
  assert.equal(claim(s,{...r,disclosureAuthorized:false}),'unauthorized');
});
test('restricted haven or homeworld archive requires matching personal proof',()=>{
  for(const destination of ['haven-port','homeworld-port']){
    const s=initial(),r={...request(),destination};s.mode='claim_archive';s.archiveEligible=true;s.docking.destination=destination;s.entitlement.destination=destination;s.entitlement.restricted=true;
    s.historicalProof={character:'pilot-b',destination,entitlement:r.entitlement};assert.equal(claim(s,r),'unauthorized');
    s.historicalProof={character:'pilot-a',destination:'other-port',entitlement:r.entitlement};assert.equal(claim(s,r),'unauthorized');
    s.historicalProof={character:'pilot-a',destination,entitlement:'other'};assert.equal(claim(s,r),'unauthorized');
    s.historicalProof={character:'pilot-a',destination,entitlement:r.entitlement};assert.equal(claim(s,r),'committed');
  }
});
test('failed transaction and distinct sequential operation do not double grant',()=>{
  const s=initial(),r=request();assert.equal(claim(s,r,{commit:false}),'uncommitted');assert.equal(s.grants,0);
  assert.equal(claim(s,r),'committed');assert.equal(claim(s,{...r,id:'claim-b'}),'already_claimed');assert.equal(s.grants,1);
});
test('archive eligibility is required independently of restriction; unknown modes fail',()=>{
  const s=initial(),r=request();s.mode='claim_archive';
  assert.equal(claim(s,r),'unauthorized');s.archiveEligible=true;assert.equal(claim(s,r),'committed');
  for(const mode of ['other','story_archive',null]){const x=initial();x.mode=mode;assert.equal(claim(x,request()),'unsupported_mode');}
});
test('first claim requires live authorization; receipt retrieval is separately authorized',()=>{
  const s=initial(),r=request();s.liveAuthorized=false;assert.equal(claim(s,r),'unauthorized');
  s.liveAuthorized=true;assert.equal(claim(s,r),'committed');s.liveAuthorized=false;
  assert.equal(claim(s,r),'duplicate');
  for(const change of [{campaign:'other'},{entitlement:'other'},{run:'other'},{reward:'other'}])assert.equal(claim(s,{...r,...change}),'conflict');
  assert.equal(claim(s,{...r,disclosureAuthorized:false}),'unauthorized');
});
