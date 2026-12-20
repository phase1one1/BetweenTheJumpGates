import test from 'node:test';
import assert from 'node:assert/strict';
import {influenceSegments,sharesText,controllerText,badgeText,influenceLines,influenceAriaLabel,influenceColors} from './influence-chart.mjs';

const row=(over={})=>({top:[{faction:'centauri',share:62},{faction:'narn',share:21},{faction:'civilian',share:9}],controller:['centauri'],...over});

test('segments are proportional, labelled and coloured from a fixed map',()=>{
  const segments=influenceSegments(row());
  assert.deepEqual(segments.map(s=>s.faction),['centauri','narn','civilian']);
  assert.equal(segments[2].label,'League / civilian');
  assert.equal(segments[0].color,influenceColors.centauri);
  assert.ok(Math.abs(segments.reduce((sum,s)=>sum+s.width,0)-100)<.2);
  assert.equal(new Set(segments.map(s=>s.color)).size,3);
});
test('shares and controller text',()=>{
  assert.equal(sharesText(row()),'Centauri 62 · Narn 21 · League / civilian 9');
  assert.equal(controllerText(row()),'Held by Centauri');
  assert.equal(controllerText(row({controller:['centauri','narn']})),'Held by Centauri and Narn');
  assert.equal(badgeText(row({controller:['centauri','narn']})),'Centauri / Narn');
});
test('aria label carries the same text and nothing relies on colour',()=>{
  const label=influenceAriaLabel(row());
  assert.match(label,/Centauri 62 · Narn 21 · League \/ civilian 9/);
  assert.match(label,/Held by Centauri/);
  assert.equal(influenceAriaLabel(undefined),'');
});
test('shadow and vorlon never appear, empty rows render nothing',()=>{
  const sneaky=row({top:[{faction:'shadow',share:50},{faction:'vorlon',share:30},{faction:'narn',share:20}],controller:['shadow','narn']});
  const text=[...influenceLines(sneaky),influenceAriaLabel(sneaky),badgeText(sneaky)].join(' ');
  assert.doesNotMatch(text,/shadow|vorlon/i);
  assert.deepEqual(influenceSegments(undefined),[]);
  assert.deepEqual(influenceLines({}),[]);
  assert.equal(JSON.stringify(influenceSegments(row())).includes('lean'),false);
});

test('the faction bar never carries a lean (E10: lean discovery lines were removed)',()=>{
  const withLean=row({lean:{shadow:'strong'}});
  assert.doesNotMatch([...influenceLines(withLean),influenceAriaLabel(withLean),badgeText(withLean)].join(' '),/shadow|vorlon/i);
});

// P5: war chip and market line. Words only; intensity never depends on colour.
import {warChipText,warMarketLine,warAriaLabel,warWords} from './influence-chart.mjs';
test('the war chip names the intensity in words and lists the shortages',()=>{
  assert.equal(warChipText({war:2,shortage:[{name:'medical supplies',pct:40},{name:'drive coolant',pct:32}]}),'Front line · shortage: medical supplies, drive coolant');
  assert.equal(warChipText({war:1,shortage:[]}),'Tense');
  assert.equal(warChipText({war:1}),'Tense');
  assert.equal(warChipText({war:3,shortage:[{name:'preserved food',pct:48}]}),'Siege · shortage: preserved food');
  assert.deepEqual(Object.values(warWords),['Tense','Front line','Siege']);
  assert.equal(warAriaLabel({war:2,shortage:[{name:'medical supplies',pct:40}]}),'War economy. Front line · shortage: medical supplies.');
  assert.doesNotMatch(warChipText({war:2,shortage:[{name:'medical supplies',pct:40}]}),/#|rgb|color|colour/i);
});
test('the market line gives each shortage with its size, and names nothing when no good is short',()=>{
  assert.equal(warMarketLine({war:2,shortage:[{name:'medical supplies',pct:40}]}),'Front-line shortage: medical supplies (+40%)');
  assert.equal(warMarketLine({war:3,shortage:[{name:'medical supplies',pct:40},{name:'drive coolant',pct:32}]}),'Front-line shortage: medical supplies (+40%), drive coolant (+32%)');
  assert.equal(warMarketLine({war:1,shortage:[{name:'medical supplies',pct:20}]}),'Tense market, shortage: medical supplies (+20%)');
  assert.equal(warMarketLine({war:2,shortage:[]}),'');
  assert.equal(warMarketLine(undefined),'');
});
test('a malformed, quiet or hostile war row renders nothing or only safe text',()=>{
  for(const bad of [undefined,null,{},{war:0},{war:4},{war:'2'},{war:1.5},{war:2,shortage:'medicine'},[]]){
    if(bad&&bad.war===2){assert.equal(warChipText(bad),'Front line');continue;}
    assert.equal(warChipText(bad),'');assert.equal(warAriaLabel(bad),'');assert.equal(warMarketLine(bad),'');
  }
  assert.equal(warChipText({war:2,shortage:[{name:'',pct:10},{name:7,pct:10},{name:'x',pct:NaN},{name:'x',pct:-5},null,{name:'ok',pct:12.6}]}),'Front line · shortage: ok');
  assert.equal(warMarketLine({war:2,shortage:[{name:'ok',pct:12.6}]}),'Front-line shortage: ok (+13%)');
  assert.equal(warChipText({war:2,shortage:Array.from({length:9},(_,i)=>({name:'g'+i,pct:20}))}),'Front line · shortage: g0, g1, g2, g3','at most four goods are named');
  assert.equal(warChipText({war:1,__proto__:{war:3}}),'Tense','own value wins');
});
