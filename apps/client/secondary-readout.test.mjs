import assert from'node:assert/strict';import{test}from'node:test';
import{describeLoadout}from'../../packages/sim/flight-content.mjs';import{secondaryReadout}from'./secondary-readout.mjs';
test('factory missile and charged rod displays identify their real ammunition at zero and loaded',()=>{
 const missile=describeLoadout('kestrel-interceptor');assert.match(secondaryReadout({ammo:0},missile).text,/0 Sparrow missiles/);
 const rail=describeLoadout('meridian-courier'),view=secondaryReadout({ammo:28},rail);assert.equal(view.text,'28 Coilgun rounds');assert.match(view.title,/Flank coilgun.*28 Tungsten rail rod/);
});
test('mixed coilgun and railgun mounts stay distinct even when they share rod ammunition',()=>{
 const base=describeLoadout('meridian-courier'),coil=base.secondary;
 const fit={...base,id:'fx',weaponGroups:{secondary:[coil,{...coil,mountId:'rail',id:'tungstenRail',name:'Tungsten railgun'},{...coil,mountId:'coil-two'}]}};
 const pilot={ammo:8,mountAmmo:{rail:6,'coil-two':2}};
 // Only one type is live at a time: the coilgun pair first, the railgun after the cycle key.
 const first=secondaryReadout(pilot,fit);
 assert.equal(first.text,'10 Coilgun rounds');assert.equal(first.cycle.active,1);assert.equal(first.cycle.next,'Railgun');
 assert.match(first.title,/ACTIVE/);assert.equal(first.title.split('\n').filter(l=>/ACTIVE/.test(l)).length,2);
 const second=secondaryReadout({...pilot,secondaryChoice:{fx:'tungstenRail'}},fit);
 assert.equal(second.text,'6 Railgun rounds');assert.equal(second.cycle.active,2);assert.equal(second.cycle.next,'Coilgun');
});
test('one secondary type shows no cycle hint',()=>{
 assert.equal(secondaryReadout({ammo:28},describeLoadout('meridian-courier')).cycle,null);
});
test('distinct launchers sharing ammunition show only the selected magazine',()=>{
 const base=describeLoadout('kestrel-interceptor'),weapon=base.secondary;
 const fit={...base,id:'mixed',weaponGroups:{secondary:[{...weapon,id:'factory',name:'Factory rack'},{...weapon,id:'aftermarket',mountId:'other',name:'Aftermarket rack'}]}};
 const pilot={ammo:4,mountAmmo:{other:8}};
 const first=secondaryReadout(pilot,fit),second=secondaryReadout({...pilot,secondaryChoice:{mixed:'aftermarket'}},fit);
 assert.match(first.text,/4 Factory rack/);assert.match(second.text,/8 Aftermarket rack/);
 assert.match(first.cycle.next,/Aftermarket/);
});
test('different magazines sum only by ammunition type, retaining per-mount counts in details',()=>{
 const base=describeLoadout('kestrel-interceptor'),missile=base.secondary;
 const fit={...base,weaponGroups:{secondary:[missile,{...missile,mountId:'other'}, {...missile,mountId:'heavy',ammo:'heavyMissile',name:'Heavy rack'}]}};
 const view=secondaryReadout({ammo:2,mountAmmo:{other:3,heavy:4}},fit);assert.equal(view.text,'5 Sparrow missiles / 4 Anvil Nuclear Missiles');assert.match(view.title,/other.*3 Sparrow/);assert.match(view.title,/heavy.*4 Anvil Nuclear/);
});
test('capacitor-only secondary weapons do not fabricate rounds or an empty magazine',()=>{
 const fit={secondary:{mountId:'one'},weaponGroups:{secondary:[{id:'beam',mountId:'one',name:'Long beam',primitive:'beam'},{id:'charged',mountId:'two',name:'Energy accelerator',chargeSeconds:1}]}};
 const view=secondaryReadout({ammo:99},fit);assert.equal(view.text,'Long beam · energy');assert.doesNotMatch(view.text,/99|rounds/);
 assert.equal(secondaryReadout({secondaryChoice:{[fit.id]:'charged'}},fit).text,'Energy accelerator · charge / release');
 assert.equal(secondaryReadout({}, {weaponGroups:{secondary:[]}}).text,'No secondary');
});
test('point defense names automatic defense and secondary fire',()=>{
 const weapon={id:'pd',mountId:'pd',name:'Guardian',primitive:'beam',pointDefense:true};
 const view=secondaryReadout({}, {weaponGroups:{secondary:[weapon]}});assert.match(view.text,/auto defense \/ primary fire at selected ship/);assert.match(view.title,/missiles take priority/);
});
test('a ship with its stock secondary hardpoint unfitted reads as no secondary instead of throwing',()=>{
 const empty=describeLoadout('meridian-courier~laserHead~courierScreen~-');
 assert.equal(empty.secondary,undefined);
 const view=secondaryReadout({ammo:0},empty);
 assert.equal(view.text,'No secondary');assert.match(view.title,/No secondary weapon fitted/);
});
test('a ship with several weapon groups gets one short line per group',()=>{
 const fit={secondary:{mountId:'a'},weaponGroups:{secondary:[
  {id:'pulse',mountId:'a',name:'White Star fusion pulse'},
  {id:'cordon',mountId:'b',name:'Cordon',ammo:'pointDefenseRounds',pointDefense:true},
  {id:'umbrella',mountId:'c',name:'Silent Umbrella',pointDefense:true}]}};
 const view=secondaryReadout({ammo:24,mountAmmo:{b:24}},fit);
 assert.equal(view.lines.length,3);
 assert.ok(view.lines.includes('Fusion pulse · energy'));
 assert.ok(view.lines.includes('24 Cordon bursts · auto defense'));
 assert.ok(view.lines.includes('Silent Umbrella · auto defense'));
 assert.ok(view.lines.every(line=>line.length<=36&&!/ \/ /.test(line)));
 assert.deepEqual(secondaryReadout({},{weaponGroups:{secondary:[]}}).lines,['No secondary']);
});
test('a Caravan with six side guns adds no line to the secondary readout',()=>{
 const armed=describeLoadout('caravan-hauler@broadside-port-1=pulseHead,broadside-port-2=pulseHead,broadside-port-3=pulseHead,broadside-starboard-1=pulseHead,broadside-starboard-2=pulseHead,broadside-starboard-3=pulseHead');
 assert.deepEqual(secondaryReadout({},armed).lines,secondaryReadout({},describeLoadout('caravan-hauler')).lines);
});
test('a launcher on a side mount is an ordinary manual secondary row',()=>{
 const fit=describeLoadout('caravan-hauler@broadside-port-1=mediumLauncher');
 const view=secondaryReadout({mountAmmo:{'broadside-port-1':4}},fit),row=view.rows.find(entry=>!entry.pointDefense);
 assert.equal(row.count,4);assert.match(row.label,/Pike/);
});
test('side-mounted point defense stays in automatic defense',()=>{
 const view=secondaryReadout({},describeLoadout('caravan-hauler@broadside-port-1=defenseLaser'));
 assert.ok(view.rows.length>0&&view.rows.every(row=>row.pointDefense));
});
test('selecting a different forward Pike rack reports only its usable rounds',async()=>{
 const {replacementFit}=await import('../../packages/sim/flight-content.mjs');
 const {cycleSecondary,activeSecondaryWeapons}=await import('../../packages/sim/secondary-select.mjs');
 const fit=replacementFit(describeLoadout('vorchan-fleet'),'mediumLauncher','port-rail');
 const rounds={'port-rail':8,'missile-rack-1':4};
 const pilot={ammo:rounds[fit.secondary.mountId],mountAmmo:rounds};
 const labels=new Set();
 for(let i=0;i<2;i++){
   const active=activeSecondaryWeapons(pilot,fit);
   assert.equal(active.length,1);
   const [row]=secondaryReadout(pilot,fit).rows;
   assert.equal(row.count,rounds[active[0].mountId]);
   assert.ok(row.label.includes(active[0].name));
   labels.add(row.label);
   assert.ok(cycleSecondary(pilot,fit));
 }
 assert.equal(labels.size,2);
});
test('real Vorchan side refit does not add its Pike magazine to the factory rack',async()=>{
 const {replacementFit}=await import('../../packages/sim/flight-content.mjs');
 const fit=replacementFit(describeLoadout('vorchan-fleet'),'mediumLauncher','ion-turrets-1');
 const {cycleSecondary}=await import('../../packages/sim/secondary-select.mjs');
 // The bought launcher and the factory rack are two types: each shows its own rounds while it is the active one.
 const pilot={ammo:4,mountAmmo:{'ion-turrets-1':8}},shown=[secondaryReadout(pilot,fit).text];
 assert.equal(cycleSecondary(pilot,fit),true);shown.push(secondaryReadout(pilot,fit).text);
 assert.deepEqual(shown.map(text=>parseInt(text)).sort(),[4,8],shown.join(' | '));
 assert.ok(shown.every(text=>/Pike/.test(text)));
});
test('a rolled railgun with a second type fitted still shows as the active secondary (owner 2026-11-29)',async()=>{
 const {replacementFit}=await import('../../packages/sim/flight-content.mjs');
 const {secondaryTypes}=await import('../../packages/sim/secondary-select.mjs');
 let fit=describeLoadout('gantry-standard');fit=replacementFit(fit,'railgun_r1','flank');fit=replacementFit(fit,'missileRack','port-gun');
 assert.equal(secondaryTypes(fit).length,2,'railgun and missile rack are two types');
 const view=secondaryReadout({ammo:8,mountAmmo:{}},fit);
 assert.notEqual(view.text,'No secondary');assert.equal(view.rows.filter(r=>!r.pointDefense).length,1);
 assert.doesNotMatch(view.cycle.next,/^[a-z]+[A-Z]/,'the cycle hint names the next weapon, not its id');
});
