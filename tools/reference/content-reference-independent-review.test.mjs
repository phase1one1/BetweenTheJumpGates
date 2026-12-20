// Independent examples, no production registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {isContentId} from '../../packages/contracts/content-id.mjs';
const exact=(records,id,kind)=>{
  const matches=records.filter(r=>r.id===id);
  if(matches.length!==1)return {ok:false};
  return {ok:matches[0].category===kind,revision:matches[0].revision};
};
test('valid ID spelling alone cannot establish registered category',()=>{
  const id='asset.fixture.ship';assert.equal(isContentId(id),true);
  assert.equal(exact([{id,category:'collision',revision:'r1'}],id,'visual_asset').ok,false);
});
test('same identity in two registry revisions must resolve only under its selected version',()=>{
  const r1=[{id:'asset.fixture.ship',category:'visual_asset',revision:'r1'}];
  const r2=[{id:'asset.fixture.ship',category:'visual_asset',revision:'r2'}];
  assert.equal(exact(r1,'asset.fixture.ship','visual_asset').revision,'r1');
  assert.equal(exact(r2,'asset.fixture.ship','visual_asset').revision,'r2');
  assert.equal(exact([...r1,...r2],'asset.fixture.ship','visual_asset').ok,false);
});
test('duplicates and guessed aliases cannot be silently selected',()=>{
  const base={id:'asset.fixture.ship',category:'visual_asset',revision:'r1'};
  assert.equal(exact([base,{...base}],'asset.fixture.ship','visual_asset').ok,false);
  assert.equal(exact([base],'asset.fixture.vessel','visual_asset').ok,false);
  assert.equal(isContentId('ASSET.fixture.ship'),false);
});
