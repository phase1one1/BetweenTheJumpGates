import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerText,completeSections,laterSection,numberRows} from './campaign-complete-ui.mjs';

const record={pilot:'Captain',title:'Keeper of the Lamp',well:['Iona Vale'],badly:[],missing:[],numbers:{ship:'Meridian'},
  answer:{side:'order',order:3,ambition:1},years:[{year:2258,title:'1.1',choice:'I can escort Quiet Ash.',pull:'order'},{year:2259,choice:null}]};

test('what came after is open for a pilot who flew it, and asked for by one who has not',()=>{
  const later={title:'Sleeping in Light',year:2281,flown:false,pages:[{title:'Coriana VI',text:'A ship.',voices:[]}]};
  assert.equal(laterSection(later).open,false);assert.match(laterSection(later).offer,/Sleeping in Light is in your Journal/);
  assert.equal(laterSection({...later,flown:true}).open,true);assert.equal(laterSection(undefined),null);
});
test('a year the log never kept says so, and empty lists are left out',()=>{
  const view=completeSections(record);
  assert.equal(view.years[1].line,'Not in your log.');assert.equal(view.years[0].glyph,'◇');
  assert.deepEqual(view.people.map(([label])=>label),['Remember you well']);
  assert.deepEqual(view.numbers,[['Ship you finished in','Meridian']]);
});
test('numbers the save never counted have no line, and one ship is not "1 ships"',()=>{
  assert.deepEqual(numberRows({}),[]);
  assert.deepEqual(numberRows({escorted:1,lost:2}).map(([,value])=>value),['1 ship','2 ships']);
});
test('the question is answered by what the pilot did',()=>{
  assert.match(answerText({side:'order',order:3,ambition:1}).heading,/Who/);
  assert.match(answerText({side:'ambition',order:1,ambition:3}).heading,/What/);
  assert.notEqual(answerText({side:'even',order:2,ambition:2}).heading,answerText({side:'even',order:0,ambition:0}).heading);
});

test('the count is explained in plain words, and an older save heads its numbers with the year they began',()=>{
  for(const side of ['order','ambition','even'])assert.match(answerText({side,order:2,ambition:side==='even'?2:1}).text,/order.*ambition|ambition.*order/,side);
  assert.equal(completeSections(record).numbersHeading,'Your five years');
  assert.equal(completeSections({...record,numbers:{...record.numbers,since:2260}}).numbersHeading,'Since 2260');
  assert.deepEqual(completeSections(record).keep,[['Title','Keeper of the Lamp']]);
  assert.equal(completeSections(record).prize,null);
  const prize={id:'drop-1',name:'Violet Hour',rarity:'Elite Unique',category:'weapon',status:'received',chapter:5,prize:{acquisition:'Named by a Centauri gunner.'}};
  const view=completeSections({...record,prize},{items:[{id:'drop-1'}]}).prize;
  assert.equal(view.name,'Violet Hour');assert.match(view.where,/yours, in your ship locker/);
  for(const early of [undefined,{items:[]}])assert.match(completeSections({...record,prize},early).prize.where,/yours, in your ship locker/,'before the snapshot with the item arrives');
  assert.match(completeSections({...record,prize:{...prize,status:'bonded'}},{items:[]}).prize.where,/Bonded Storage/);
  assert.match(completeSections({...record,prize:{...prize,status:'waiting',berth:'station'}},{items:[]}).prize.where,/waiting at Babylon 5/);
});
