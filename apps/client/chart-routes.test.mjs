import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compactSummary} from '../../packages/sim/compact-summary.mjs';
import {neighbors} from '../../packages/sim/galaxy-sortie.mjs';
import {compactLinks,compactMarks,itinerary} from './chart-routes.mjs';

const state=patrons=>({missionSystem:{compact:compactSummary({patrons})}});
const exits=id=>(neighbors[id]??[]).map(destination=>({destination}));

test('only personally authorized compact and haven roads appear in the chart',()=>{
  assert.deepEqual(compactLinks(state({})),[]);
  const links=compactLinks(state({compact:'shadow',haven:true}));
  assert.deepEqual(links.map(({from,to})=>[from,to]),[
    ['sigma_957','zhadum'],['farpoint_relay','outer_veil'],['outer_veil','silent_archive'],
  ]);
  assert.equal(links.some(link=>link.to==='vorlon_homeworld'),false);
  assert.equal(links[0].toName,'Z’ha’dum');
  assert.deepEqual(compactMarks(state({compact:'shadow'})).get('zhadum'),{permit:'Shadow compact',system:'Z’ha’dum',from:'Sigma 957'});
  assert.equal(compactMarks(state({broken:true,brokenFrom:'shadow'})).size,0);
  assert.deepEqual(compactLinks(state({broken:true,brokenFrom:'shadow'})),[]);
});

test('an authorized destination is routable from Epsilon and on arrival at each road step',()=>{
  for(const [patrons,destination] of [[{compact:'shadow'},'zhadum'],[{compact:'vorlon'},'vorlon_homeworld'],[{haven:true},'silent_archive']]){
    const links=compactLinks(state(patrons));
    const path=itinerary('epsilon',destination,exits('epsilon'),links);
    assert.equal(path.at(-1),destination);
    for(const [index,id] of path.slice(1,-1).entries()){
      const nextRoutes=[...exits(id),...links.filter(link=>link.from===id||link.to===id).map(link=>({destination:link.from===id?link.to:link.from}))];
      assert.equal(itinerary(id,destination,nextRoutes,links).at(-1),destination,`arrival at ${path[index+1]}`);
    }
  }
});

test('a homeworld road closed by the ancients’ departure is not drawn, marked or routed; the haven road stays',()=>{
  for(const [compact,destination] of [['vorlon','vorlon_homeworld'],['shadow','zhadum']]){
    const gone={missionSystem:{compact:compactSummary({patrons:{compact,haven:true}},{departed:true})}},links=compactLinks(gone);
    assert.deepEqual(links.map(link=>link.to),['outer_veil','silent_archive']);
    assert.deepEqual([...compactMarks(gone).keys()],['silent_archive']);
    assert.deepEqual(itinerary('epsilon',destination,exits('epsilon'),links),[]);
    assert.equal(itinerary('epsilon','silent_archive',exits('epsilon'),links).at(-1),'silent_archive');
  }
});

test('the current system still uses server-provided exits',()=>{
  const links=compactLinks(state({compact:'shadow'}));
  assert.deepEqual(itinerary('sigma_957','zhadum',[],links),[]);
  assert.deepEqual(itinerary('sigma_957','zhadum',[{destination:'zhadum'}],links),['sigma_957','zhadum']);
});
