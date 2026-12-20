// Abstract match of assumed trusted committed facts; no claim or authorization service.
import test from 'node:test';
import assert from 'node:assert/strict';
const permits=(entitlement,docking)=>entitlement.sealed&&docking.current&&
  entitlement.character===docking.character&&entitlement.destination===docking.destination&&
  (docking.mode==='live'?docking.liveAuthorized:docking.mode==='claim_archive'&&docking.archiveAuthorized&&(!entitlement.restricted||docking.historicalAuthorized));
const grant=()=>({sealed:true,character:'pilot-a',destination:'port-a'});
const dock=()=>({current:true,character:'pilot-a',destination:'port-a',mode:'live',liveAuthorized:true,historicalAuthorized:false});

test('only the entitled pilot at exact current authorized destination passes',()=>{
  assert.equal(permits(grant(),dock()),true);
  assert.equal(permits(grant(),{...dock(),character:'pilot-b'}),false);
  assert.equal(permits(grant(),{...dock(),destination:'port-b'}),false);
  assert.equal(permits(grant(),{...dock(),current:false}),false);
  assert.equal(permits({...grant(),sealed:false},dock()),false);
});
test('restricted archive preserves destination and requires independent historical authorization',()=>{
  const entitlement={...grant(),restricted:true};
  const archived={...dock(),mode:'claim_archive',liveAuthorized:false,archiveAuthorized:true,historicalAuthorized:true};
  assert.equal(permits(entitlement,archived),true);
  assert.equal(permits(entitlement,{...archived,destination:'port-b'}),false);
  assert.equal(permits(entitlement,{...archived,historicalAuthorized:false}),false);
  assert.equal(permits(entitlement,{...archived,mode:'story_archive'}),false);
  assert.equal(permits(grant(),{...archived,historicalAuthorized:false}),true); // unrestricted example only
});
test('same-system test or cached prior docking alone gives false positives',()=>{
  const sameSystem=true,brokenCache=true;
  assert.equal(sameSystem,true);assert.equal(permits(grant(),{...dock(),destination:'port-b'}),false);
  assert.equal(brokenCache,true);assert.equal(permits(grant(),{...dock(),current:false}),false);
});
