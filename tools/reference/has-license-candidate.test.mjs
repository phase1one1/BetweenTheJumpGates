// Test-only model. Trusted snapshots and authorization proofs are assumed, not implemented.
import test from 'node:test';
import assert from 'node:assert/strict';

function evaluate({requested,subject,context,snapshot}) {
  if (!context.registeredIds.includes(requested)) return {ok:false,code:'UNKNOWN_LICENSE'};
  if (!context.canReadSubject) return {ok:false,code:'UNAUTHORIZED_READ'};
  if (!snapshot || snapshot.complete !== true) return {ok:false,code:'STATE_UNAVAILABLE'};
  if (snapshot.campaign !== context.campaign || snapshot.character !== subject) return {ok:false,code:'SUBJECT_MISMATCH'};
  if (snapshot.revision !== context.requiredRevision || snapshot.registry !== context.registry)
    return {ok:false,code:'STALE_STATE'};
  return {ok:true,value:snapshot.licenseIds.includes(requested)};
}
const input=()=>({requested:'license.fixture.pilot',subject:'character.a',
  context:{campaign:'campaign.a',registry:'pack.a',requiredRevision:3,registeredIds:['license.fixture.pilot'],canReadSubject:true},
  snapshot:{campaign:'campaign.a',character:'character.a',registry:'pack.a',revision:3,complete:true,licenseIds:['license.fixture.pilot']}});

test('only a complete matching fresh snapshot establishes positive or negative membership',()=>{
  const x=input(); assert.deepEqual(evaluate(x),{ok:true,value:true});
  x.snapshot.licenseIds=[]; assert.deepEqual(evaluate(x),{ok:true,value:false});
});
test('unavailable and stale state are not absence and cannot be safely negated',()=>{
  const cases=[{...input(),snapshot:null}, {...input(),snapshot:{...input().snapshot,complete:false}},
    {...input(),snapshot:{...input().snapshot,revision:2}}, {...input(),snapshot:{...input().snapshot,registry:'pack.old'}}];
  for(const x of cases) {const result=evaluate(x); assert.equal(result.ok,false); assert.equal(Object.hasOwn(result,'value'),false);}
});
test('other characters, campaigns, unknown IDs and unauthorized reads never establish a result',()=>{
  const wrongCharacter=input(); wrongCharacter.snapshot.character='character.b';
  const wrongCampaign=input(); wrongCampaign.snapshot.campaign='campaign.b';
  const unknown=input(); unknown.requested='license.fixture.unknown';
  const forbidden=input(); forbidden.context.canReadSubject=false;
  for (const x of [wrongCharacter,wrongCampaign,unknown,forbidden]) {
    const result=evaluate(x); assert.equal(result.ok,false); assert.equal(Object.hasOwn(result,'value'),false);
  }
});
