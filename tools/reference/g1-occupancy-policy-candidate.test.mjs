// Finite proposal model only; no database, authentication or production fitting.
import test from 'node:test';
import assert from 'node:assert/strict';
function attempt(state,request){
  if(request.hullVersion!==state.hullVersion||request.shipVersion!==state.shipVersion)return {ok:false,code:'STALE',state};
  const item=state.items.find(x=>x.instance===request.instance);
  if(!item||item.reserved||item.owner!=='captain'||item.installed)return {ok:false,code:'ITEM_UNAVAILABLE',state};
  if(!state.hull[request.kind]?.includes(request.location))return {ok:false,code:'MISSING_LOCATION',state};
  if(state.placements.some(x=>x.kind===request.kind&&x.location===request.location))return {ok:false,code:'OCCUPIED',state};
  if(!request.capacityAndFitValidated)return {ok:false,code:'FIT_FAILED',state};
  const next=structuredClone(state);next.items.find(x=>x.instance===request.instance).installed=true;
  next.placements.push({kind:request.kind,location:request.location,instance:request.instance});next.shipVersion++;
  return {ok:true,state:next};
}
const baseline=()=>({hullVersion:3,shipVersion:8,hull:{slot:['a','b'],mount:['a']},items:[{instance:'one',definition:'same',owner:'captain',reserved:false,installed:false},{instance:'two',definition:'same',owner:'captain',reserved:false,installed:false}],placements:[]});
const req=(instance,kind,location)=>({hullVersion:3,shipVersion:8,instance,kind,location,capacityAndFitValidated:true});
test('one occupant per location, separate namespaces, independent matching templates',()=>{
  const start=baseline(),first=attempt(start,req('one','slot','a'));assert.equal(first.ok,true);
  const occupied=attempt(first.state,{...req('two','slot','a'),shipVersion:9});assert.equal(occupied.code,'OCCUPIED');assert.deepEqual(occupied.state,first.state);
  const second=attempt(first.state,{...req('two','mount','a'),shipVersion:9});assert.equal(second.ok,true);
  assert.equal(second.state.placements.length,2);assert.equal(second.state.items[0].definition,second.state.items[1].definition);
});
test('one physical instance cannot occupy two locations, even when locations differ',()=>{
  const first=attempt(baseline(),req('one','slot','a'));const second=attempt(first.state,{...req('one','slot','b'),shipVersion:9});
  assert.equal(second.code,'ITEM_UNAVAILABLE');assert.deepEqual(second.state,first.state);
});
test('stale or unavailable item and failed fit leave the entire state untouched',()=>{
  for(const change of [r=>r.hullVersion--,r=>r.shipVersion--,r=>r.capacityAndFitValidated=false]){
    const state=baseline(),before=structuredClone(state),r=req('one','slot','a');change(r);const result=attempt(state,r);
    assert.equal(result.ok,false);assert.deepEqual(state,before);assert.deepEqual(result.state,before);
  }
  const state=baseline();state.items[0].reserved=true;assert.equal(attempt(state,req('one','slot','a')).code,'ITEM_UNAVAILABLE');
});
test('competing requests against the same prior ship version cannot both commit',()=>{
  const initial=baseline(),a=attempt(initial,req('one','slot','a'));assert.equal(a.ok,true);
  const b=attempt(a.state,req('two','slot','a'));assert.equal(b.code,'STALE');assert.equal(b.state.placements.length,1);
});
