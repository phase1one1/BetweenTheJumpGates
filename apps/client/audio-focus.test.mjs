import test from 'node:test';
import assert from 'node:assert/strict';
import {createOutputStage} from './audio-stage.js';
import {createSoundEngine} from './audio-engine.js';
import {createWeaponVoices} from './weapon-voices.js';
import {ownSpace,spatialize,worldRefs,categories} from './audio-mix.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';

// Keep each parameter's instruction list, including cancelled releases. This
// checks the real bus graph without relying on a browser clock in Node.
function rig(){
  const gains=[],sources=[];
  function node(){
    return {connect(n){this.output=n;},disconnect(){this.output=null;}};
  }
  const ctx={currentTime:0,state:'running',destination:node(),
    createGain(){
      const gain={value:1,list:[],setValueAtTime(){},linearRampToValueAtTime(){},
        setTargetAtTime(value,time){this.list.push({value,time});},
        cancelScheduledValues(time){this.list=this.list.filter(e=>e.time<time);}};
      const n={...node(),gain};gains.push(n);return n;
    },
    createBiquadFilter:()=>({...node(),frequency:{},Q:{}}),
    createBufferSource(){const n={...node(),playbackRate:{},start(){}};sources.push(n);return n;},
    createBuffer:(_,length,rate)=>({duration:length/rate,copyToChannel(){}}),
  };
  const stage=createOutputStage(ctx,{limit:false}),fixed=gains.length;
  const samples=new Map(['comms_hail_open','explosion_capital','impact_hull_breach','impact_debris'].map(name=>
    [name,{wave:Float32Array.from({length:4800},(_,i)=>Math.sin(i*.08)),rate:24000}]));
  const engine=createSoundEngine(ctx,stage,samples,{random:()=>.5});
  const voices=createWeaponVoices(ctx,stage,engine,{random:()=>.5});
  const busAt=i=>{
    let current=sources.at(i).output.output;
    if(current.frequency)current=current.output;
    return current;
  };
  return {stage,engine,voices,ctx,gains,sources,fixed,busAt,
    lead:stage.bus('weaponLight').output.gain,fleet:stage.bus('ambience').output.gain,bed:stage.bus('ambience').output.output.gain};
}

test('overlapping alarms and hails hold one smooth dip, leaving the score and warning buses untouched',()=>{
  const {stage,engine,ctx,lead,bed}=rig();
  for(const name of ['music','alarm','hail','ui'])assert.equal(stage.bus(name).output,stage.master);
  for(const t of [0,.8,1.1,1.3,1.45,1.6]){
    ctx.currentTime=t;
    assert.ok(engine.play('alarm.missileLock'));
  }
  assert.ok(engine.play('hail'));
  const end=bed.list.at(-1).time;
  ctx.currentTime+=.1;engine.play('alarm.blast');
  assert.equal(bed.list.length,2);
  assert.equal(lead.list.length,2);
  assert.ok(lead.list[0].value<1&&lead.list[0].value>bed.list[0].value);
  assert.ok(end>ctx.currentTime+1);
  assert.deepEqual(bed.list[1],{value:1,time:end});
  ctx.currentTime=end+.2;
  stage.setVolumes({alerts:0});engine.play('alarm.scan');
  assert.equal(bed.list.length,2,'muted alerts must not move audible levels');
});

test('a fleet burst yields to the local pilot and applies the same user volume and trim on both paths',()=>{
  const {stage,engine,voices,ctx,fleet,lead,busAt,gains,fixed,sources}=rig();
  const shot=weapons.rangerFusion;
  assert.ok(voices.fire(shot,ownSpace,'rangerFusion',false));
  const far=busAt(-1);
  assert.ok(voices.fire(shot,ownSpace,'rangerFusion',true));
  const near=busAt(-1);
  assert.equal(near,stage.bus('weaponLight'));
  assert.notEqual(far,near);
  assert.equal(far.output,stage.bus('ambience').output);
  assert.equal(fleet.list.length,0);
  for(let i=0;i<80;i++){
    ctx.currentTime+=.06;
    engine.play('fire.pulse',{own:false});
  }
  assert.equal(lead.list.length,0);
  assert.equal(fleet.list.length,2);
  assert.ok(fleet.list[1].time>ctx.currentTime);
  stage.setVolumes({weapons:42});stage.setBusGainDb('weaponLight',-3);
  assert.deepEqual(far.gain.list,near.gain.list);
  assert.ok(fixed<=1+categories.length+8);
  assert.equal(gains.length-fixed,sources.length,'one existing envelope per voice');
  stage.dispose();
  assert.ok(gains.slice(0,fixed).every(n=>!n.output));
});

test('capital rupture stays forward when close, with distant accents counted only once',()=>{
  const {stage,engine,ctx,fleet,busAt}=rig();
  const blast=x=>engine.play('explosion.capital',{space:spatialize({x:0,y:0,z:0},{x,y:0,z:0},{ref:worldRefs.explosion.capital,reach:6000})});
  assert.ok(blast(2500));
  assert.equal(busAt(-1).output,stage.bus('ambience').output);
  ctx.currentTime=.1;assert.ok(blast(2500));
  assert.equal(fleet.list.length,0);
  ctx.currentTime=.2;assert.ok(blast(200));
  assert.equal(busAt(-1),stage.bus('explosion'));
  assert.equal(fleet.list.length,2);
  assert.ok(fleet.list[0].value<1);
});
