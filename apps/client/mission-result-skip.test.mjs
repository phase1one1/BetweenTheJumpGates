import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resultSections,resultWorthShowing} from './mission-result-ui.mjs';

// Owner 2026-11-28: a 0 cr result with nothing else is spam; skip the full-screen card.
test('a 0 cr result with nothing else is not shown; anything to report still is',()=>{
  const bare={runId:'r',title:'Intercept Raiders',outcome:'failure',credits:0,items:[],licenses:[],permits:[],reputation:[],remembers:[],choices:[]};
  assert.equal(resultWorthShowing(bare),false);
  assert.equal(resultWorthShowing({...bare,credits:110}),true);
  assert.equal(resultWorthShowing({...bare,contractLevel:{from:3,to:2}}),true);
  // Owner 2026-11-28: an absent pilot is not interrupted, even when the result has effects to report.
  assert.equal(resultWorthShowing({...bare,absent:"You weren't in Epsilon when the job was done."}),false);
  assert.equal(resultWorthShowing({...bare,absent:"You weren't in Epsilon when the job was done.",effects:[{text:'Security raised'}],epilogue:'x'}),false);
  assert.equal(resultWorthShowing({...bare,items:[{name:'Ablative hull plates',rarity:'Rare',status:'received'}]}),true);
  assert.equal(resultWorthShowing({...bare,reputation:[{faction:'earth',amount:-1}]}),true);
});

test('a campaign dispatch is shown at the top of a debrief and stays in the journal for an absent pilot',()=>{
  const dispatch={speaker:'Homeworld Relief Anchorage',headline:'Narn crews return to gate duty',text:'Relief captains can hail us on approach.'};
  const result={outcome:'failure',credits:0,dispatches:[dispatch]};
  assert.deepEqual(resultSections(result).sections[0],{
    id:'dispatches',title:'Campaign dispatch',rows:[{text:dispatch.headline,note:dispatch.speaker+' · '+dispatch.text}],
  });
  assert.equal(resultWorthShowing(result),true);
  const absent={...result,absent:'The wing finished while you were away.'};
  assert.equal(resultWorthShowing(absent),false);
  assert.equal(resultSections(absent).sections[0].rows[0].text,dispatch.headline);
});

test('a chapter reset is visible in the debrief and journal only when granted',()=>{
  const result={outcome:'success',chapterEnd:3,credits:0};
  const reward=r=>resultSections(r).sections.find(s=>s.id==='skill-reset');
  assert.equal(reward(result),undefined);
  const earned={...result,skillResetChapter:3};
  assert.equal(resultWorthShowing(earned),true);
  assert.equal(reward(earned).rows[0].text,'+1 skill reset');
  assert.match(reward(earned).rows[0].note,/Chapter 3.*Skills/);
  assert.equal(reward({...earned,outcome:'failure'}),undefined);
});

test('side goals have their own block, from a new result and from one stored earlier',()=>{
  const goals=result=>{const {sections}=resultSections({outcome:'success',credits:10,...result});return [sections.find(row=>row.id==='optional')?.rows.map(row=>[row.text,row.note]),sections.find(row=>row.id==='effects')?.rows.map(row=>row.text)];};
  const want=[['Save the tug','Done'],['Pass close by','Not done']];
  assert.deepEqual(goals({optional:[{label:'Save the tug',done:true},{label:'Pass close by',done:false}],effects:['Security raised.']}),[want,['Security raised.']]);
  assert.deepEqual(goals({effects:['Optional: Save the tug — completed.','Optional: Pass close by — not completed.']}),[want,undefined]);
});

test('a failed mission says why it gives both sides a point; a won one does not',()=>{
  const title=(outcome,pull)=>resultSections({outcome,credits:0,pull}).sections.find(section=>section.id==='pull').title;
  assert.equal(title('failure',{order:1,ambition:1}),'Pull · after a failure, one for each side');
  assert.equal(title('success',{order:2,ambition:0}),'Pull');
});
