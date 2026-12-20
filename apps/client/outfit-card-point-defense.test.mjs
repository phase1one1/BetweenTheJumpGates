// Point-defense outfit cards show the acquisition, hit chance and reserve in plain words (owner 2026-11-29).
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {cardModel} from './outfit-card-model.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',account:{items:[],hardwareMounts:{},patrons:{}}};
const card=id=>cardModel({id},{fit,pilot,testMode:true});

const detail=(model,label)=>model.details.flatMap(group=>group.rows).find(([name])=>name===label)?.[1];
const core=(model,key)=>model.stats.find(row=>row.key===key)?.text;

test('tracking turrets explain selected ship fire without promising interception',()=>{
  for(const id of ['lumenTurret','gridTurret']){
    const model=card(id);
    assert.match(model.ident,/primary fire.*selected ship.*No missile defense/);
    assert.equal(core(model,'intercept'),undefined);
  }
});

test('the Guardian laser card shows a per-shot hit chance up front and slow acquisition in the details',()=>{
  const model=card('defenseLaser');
  assert.equal(core(model,'hit'),'45 %');
  assert.equal(detail(model,'Lock-on'),'0.6 s, slow on salvos');
});

test('the Cordon minigun card shows a per-round hit chance up front, fast acquisition and its missile reserve in the details',()=>{
  const model=card('defenseMinigun');
  assert.equal(core(model,'hit'),'25 %');
  assert.equal(detail(model,'Lock-on'),'0.15 s, fast');
  assert.equal(detail(model,'Missile reserve'),'60');
});

test('Rare and Unique point-defense cards keep the same lines',()=>{
  for(const id of ['defenseLaser_r2','defenseLaser_u','defenseMinigun_r2','defenseMinigun_u']){
    const model=card(id);
    assert.ok(detail(model,'Lock-on'),id);
    assert.ok(core(model,'hit'),id);
    assert.equal(model.stats.length,4,id+' shows four core stats');
  }
});
