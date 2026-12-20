import assert from 'node:assert/strict';
import {test} from 'node:test';
import {battleIntelRows,battleIntelText,situationRows} from './battle-intel.mjs';
import {hyperOverlayText} from './hyper-overlay.mjs';

test('chart exposes public calls and available intercepts while hiding private and paid transfers',()=>{
  const call={id:'a',title:'Medical transfer',name:'Dawn',freighterId:'ship',stage:'under-fire'};
  const state={systemId:'home',distress:call,distressChannel:{...call,id:'secret'},
    battleIntel:{away:{title:'Blockade',size:'major',objective:'convoy',canIntercept:true,state:'reported',secondsLeft:120}}};
  const names={home:'Epsilon',away:'Gorash'};
  const [local,remote]=situationRows(state,names);
  assert.equal(local.target,'ship');
  assert.equal(remote.intercept,true);
  assert.match(remote.text,/Major operation · Convoy escort/);
  assert.doesNotMatch(remote.text,/120|left/);
  call.paid=true;
  state.battleIntel.away.reserved=true;
  assert.deepEqual(situationRows(state,names).map(row=>row.intercept),[false]);
});

test('chart reports put observed fights first and distinguish reports from forecasts',()=>{
  const reports={a:{state:'risk',title:'Border patrols',tier:'border'},b:{state:'recent',title:'Raiders'},c:{state:'active',title:'Fleet engagement'},
    d:{state:'reported',title:'Convoy distress',secondsLeft:130},bad:{state:'other',title:'Unknown'}};
  assert.deepEqual(battleIntelRows(reports,{a:'Alpha',b:'Beta',c:'Gamma',d:'Delta',bad:'Bad'}).map(row=>row.text),[
    'Fighting now · Fleet engagement','Contact reported · Convoy distress','Recent report · Raiders',
    'Possible fighting · Border · Border patrols']);
  assert.deepEqual(battleIntelRows(undefined,{}),[]);
  assert.equal(battleIntelText({state:'active',title:''}),'');
});

test('lane report follows the next system and disappears when it clears, during combat or while exiting',()=>{
  const hyper={state:'lane',next:{id:'a',name:'Alpha'},route:[],canDropOut:true};
  const intel={a:{state:'active',title:'Fleet engagement'},b:{state:'risk',title:'Border patrols'},
    c:{state:'reported',title:'Convoy distress',secondsLeft:10}};
  assert.equal(hyperOverlayText(hyper,{battleIntel:intel}).battle,'Alpha · Fighting now · Fleet engagement');
  assert.equal(hyperOverlayText({...hyper,next:{id:'b',name:'Beta'}},{battleIntel:intel}).battle,'Beta · Possible fighting · Border patrols');
  assert.equal(hyperOverlayText({...hyper,next:{id:'c',name:'Gamma'}},{battleIntel:intel}).battle,'Gamma · Contact reported · Convoy distress');
  assert.equal(hyperOverlayText(hyper,{}).battle,'');
  assert.equal(hyperOverlayText({...hyper,dropping:true},{battleIntel:intel}).battle,'');
  assert.equal(hyperOverlayText({...hyper,combat:{active:true}},{battleIntel:intel}).battle,'');
});
