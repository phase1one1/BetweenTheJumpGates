// One click, at most one prompt (owner 2026-12-05). installPlan says whether Install…, a drag onto a slot or Retrieve and fit
// goes straight to the order (0 prompts) or opens the one dialog (a mount picker, or the reason it cannot fit). Real hulls and gear.
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,isWeaponMount,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {installPlan,slotMount} from './outfitter-install-plan.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const gun=id=>hardwareInstance(grade(id),'t-'+id);
const prompts=plan=>plan.kind==='dialog'?1:0;

test('a mount the card already chose goes straight to the order, with no picker and no dialog',()=>{
  const fit=describeLoadout('aurora-standard');
  for(const mount of ['keel','rack','wing-gun']){
    const plan=installPlan(fit,gun('closeEscort'),mount);
    assert.deepEqual(plan,{kind:'direct',mountId:mount});assert.equal(prompts(plan),0);
  }
});

test('a selected slot is the only target, also when the part is too heavy for it and fits another mount',()=>{
  const fit=describeLoadout('meridian-courier'),mounts=fit.hull.mounts.filter(isWeaponMount).map(mount=>mount.id);
  const split=mounts.flatMap(slot=>hardwareGrades().filter(entry=>entry.category==='weapon').map(entry=>({slot,id:entry.outfitId??entry.id})))
    .filter(({slot,id})=>{const fits=mount=>!!replacementPreview(fit,id,true,mount).fit;return !fits(slot)&&mounts.some(fits);});
  assert.ok(split.length,'some weapon fits one mount and not the other');
  for(const {slot,id} of split){
    assert.equal(slotMount(fit,id,slot),slot,id);
    assert.equal(installPlan(fit,{id:'t',outfitId:id},slot).mountId,slot,id);
  }
  assert.equal(slotMount(fit,split[0].id,'scanner'),undefined);
  assert.equal(slotMount(fit,split[0].id,undefined),undefined);
});

test('exactly one empty mount is the target: no picker (Retrieve and fit, or Install… with nothing selected)',()=>{
  const fit=describeLoadout('aurora-standard');
  assert.ok(!fit.installed.some(entry=>entry.mountId==='wing-gun'),'the wing gun mount is free');
  assert.deepEqual(installPlan(fit,gun('closeEscort')),{kind:'direct',mountId:'wing-gun'});
});

test('with more than one choice and none made there is one prompt: the picker',()=>{
  const fit=describeLoadout('meridian-courier'); // chin and flank are both fitted, so the pilot picks which to replace
  const plan=installPlan(fit,gun('closeEscort'));
  assert.deepEqual(plan,{kind:'dialog',reason:'pick'});assert.equal(prompts(plan),1);
});

test('a hull with a single weapon mount needs no picker',()=>{
  // No shipped hull has only one, so take a real fit down to the mount the gun goes to.
  const fit=describeLoadout('aurora-standard'),{mountId}=installPlan(fit,gun('closeEscort'));
  const single={...fit,hull:{...fit.hull,mounts:fit.hull.mounts.filter(mount=>!isWeaponMount(mount)||mount.id===mountId)}};
  assert.equal(single.hull.mounts.filter(isWeaponMount).length,1);
  const plan=installPlan(single,gun('closeEscort'));
  assert.equal(plan.kind,'direct');
});

test('non-weapons and auxiliary parts are one click with no mount to choose',()=>{
  const fit=describeLoadout('meridian-courier');
  for(const id of ['courierDrive_r1','escortScreen_r1'])assert.equal(installPlan(fit,gun(id)).kind,'direct',id);
  assert.deepEqual(installPlan(fit,{id:'aux',template:'focus',category:'weapon'}),{kind:'direct'});
});

test('an item that cannot fit opens the one dialog, which explains why',()=>{
  const fit=describeLoadout('meridian-courier');
  const heavy={id:'heavy',template:'hardware',outfitId:'rangerNeutronHead',category:'weapon',rarity:'Regular'};
  const plan=installPlan(fit,heavy,'chin');
  assert.equal(plan.kind,'dialog');assert.equal(plan.reason,'refused');
});
