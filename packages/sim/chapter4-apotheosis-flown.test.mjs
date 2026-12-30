// 4.1's lane flown from the dock at Ventari to the count, by the ordinary controls, once for each answer: every way to answer can be played to a full
// count by a pilot who does what the panel says, the same pilot with idle hands loses Night Scale, and the numbers in the count follow the answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {atTheScale,flyer,flyTo,NIGHT} from './chapter4-apotheosis-support.mjs';

const fly=(answer,how,options)=>{const c=atTheScale(answer,options);flyTo(c,'home',c.all.map(pilot=>flyer(c,pilot,how)));return c;};
const halved=['silent','paying','jammed'];

for(const [answer,tell] of [['listed',['clinic','barge','school']],['paying',['school']],['silent',[]],['silent',['clinic']],['warned',['barge','clinic']],['drillV',['barge','clinic']],['jammed',['barge']],['relayed',['barge','clinic']]])
  test('flown: '+answer+(tell.length?', tells '+tell.join(' and '):', tells nobody'),()=>{
    // One flight can go wrong by chance: a fighter draws this pilot off the line and Night Scale is shot meanwhile. A few metres anywhere decide which
    // flight that is, so he starts from up to three places and brings her in from two of them.
    let through=0;const lost=[];
    for(const aside of [0,-200,200]){
      if(through===2)break;
      const c=fly(answer,{tell},{aside});
      assert.equal(c.run.node,'home');
      for(const group of tell)assert.ok(c.flags['ch4.told.'+group],group+' can be reached in time');
      assert.equal(!!c.flags['ch4.warnedInFlight'],answer==='silent'&&tell.length>0);
      if(!c.line(/That’s the last of them/)){lost.push(aside);continue;}
      through++;
      assert.ok(c.line(halved.includes(answer)?/^…a hundred and three/:/^…two hundred and six/));
    }
    assert.equal(through,2,'Night Scale is through from two of three places; lost from '+lost.join(' and ')+' m aside');
  });
test('flown: the film first and then the tow, and Night Scale is still in time',()=>{
  const c=fly('listed',{tell:['clinic'],film:true});
  assert.ok(c.flags['ch4.filmed']);assert.ok(c.line(/That’s the last of them/));
});
test('flown: a pilot who sits over the lane loses Night Scale, whoever the two sides leave alone',()=>{
  for(const answer of ['listed','silent','jammed']){
    const c=fly(answer,{tow:false,fight:false});
    assert.ok(c.line(/^We’ve lost Night Scale/),answer);assert.equal(c.flags['ch4.coopSurvivors'],'half');
  }
});
test('flown: two pilots share it, one films while the other tows',()=>{
  const c=atTheScale('listed',{pilots:2}),[one,two]=c.all;
  flyTo(c,'home',[flyer(c,one,{tell:['clinic']}),flyer(c,two,{tell:['school'],film:true,tow:false})]);
  assert.ok(c.flags['ch4.filmed']);assert.ok(c.line(/That’s the last of them/));assert.ok(c.ships(NIGHT).length<=1);
});
