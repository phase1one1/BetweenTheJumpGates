import test from 'node:test';
import assert from 'node:assert/strict';
import {affixContract,affixBytes,affixedId,affixedName,affixesFromId,applyAffixes,buybackBasis,consignmentPrice,gradeIdOf,hasEffect,
  legacyAffixes,signatureLine,mainRatio,normalizeAffixes,parseAffixedId,poolOf,rareMultiplier,rollAffixes,secondaryFactor} from './item-affixes.mjs';
import {hardwareGrades,hardwareInstance,gradeOfOutfit} from './hardware-inventory.mjs';
import {affixedOutfit} from './affixed-outfits.mjs';
import {getFittingOutfit,weapons} from './flight-content.mjs';

const bases=hardwareGrades().filter(grade=>!grade.qualityIndex&&grade.quality&&!grade.permit);
const gradeOf=(base,index)=>hardwareGrades().find(grade=>grade.id===base.id+(index===4?'_u':index?'_r'+index:''));
const weaponOf=base=>base.weapon?weapons[base.weapon]:undefined;
const grade=index=>index===4?{rarity:'Unique',qualityIndex:4}:{rarity:'Rare',qualityIndex:index};
const ranges=(entry,kind)=>entry[kind];

test('contract: attributes have unique codes and words, every attribute has a sim effect',()=>{
  const {attributes}=affixContract;
  for(const [name,list] of [['code',Object.values(attributes).map(a=>a.code)],['prefix',Object.values(attributes).map(a=>a.prefix)],['suffix',Object.values(attributes).map(a=>a.suffix)]])
    assert.equal(new Set(list).size,list.length,'duplicate '+name);
  for(const [key,spec] of Object.entries(attributes)){
    assert.match(spec.code,/^[a-z]{2}$/,key+' code');
    assert.ok(spec.label&&spec.prefix&&spec.suffix&&['%',' pts'].includes(spec.unit)&&['+','-'].includes(spec.sign),key);
    assert.ok(hasEffect(key),key+' has no sim effect');
  }
  assert.notEqual(attributes.fireRate.code,'m');
});

test('contract: every pool range is its budget over its weight, and caps hold',()=>{
  const {budgetPoints,pools}=affixContract,snap=v=>v<10?Math.round(v*2)/2:Math.round(v);
  for(const [name,pool] of Object.entries(pools)){
    const scale=Math.max(0.75,Math.min(1,budgetPoints.uniqueSecondaryTotalCap/Math.max(1,pool.length)));
    assert.equal(new Set(pool.map(e=>e.key)).size,pool.length,name+' repeats an attribute');
    for(const entry of pool){
      assert.ok(affixContract.attributes[entry.key],name+'.'+entry.key+' is not an attribute');
      assert.deepEqual(entry.rare,budgetPoints.rare.map(b=>snap(b/entry.weight)),name+'.'+entry.key+' Rare');
      assert.deepEqual(entry.unique,budgetPoints.unique.map(b=>snap(b*scale/entry.weight)),name+'.'+entry.key+' Unique');
      assert.ok(entry.rare[0]<entry.rare[1]&&entry.unique[0]<entry.unique[1]);
      assert.ok(entry.unique[1]*entry.weight<=budgetPoints.unique[1]+1,'Unique cap '+name+'.'+entry.key);
      // A Unique roll never starts below the weakest Rare roll of the same attribute.
      assert.ok(entry.unique[0]>=entry.rare[0]*.9,name+'.'+entry.key+' Unique floor');
    }
    assert.ok(pool.length<=5,name);
  }
  assert.equal(affixContract.rareExtraChancePercent,30);
  assert.equal(affixContract.maxRareBoosts,3);
});

test('contract: every graded catalog item type is covered and no pool names a boost the item cannot use',()=>{
  assert.ok(bases.length>=30,'expected the whole hardware catalog');
  for(const base of bases){
    assert.ok(Object.hasOwn(affixContract.items,base.id),base.id+' has no boost pool');
    assert.ok(affixContract.pools[affixContract.items[base.id]],base.id+' names an unknown pool');
  }
  for(const id of Object.keys(affixContract.items))assert.ok(bases.some(base=>base.id===id),id+' is not a graded catalog item');
  for(const base of bases){
    const weapon=weaponOf(base);
    for(const entry of poolOf(base.id)){
      const key=entry.key,w=weapon;
      if(!w){assert.ok(['recharge','thrust','roll','magazine'].includes(key),base.id+' non-weapon boost '+key);continue;}
      const needs={chargeTime:'chargeSeconds',lockTime:'lockSeconds',turnRate:'turnRate',projectileSpeed:'speed',missileSpeed:'speed',rockDamage:'rockDamage',
        shipDamage:'shipDamage',fireRate:'cooldown',capCost:'energyCost',farDamage:'endDamage',range:'range',fullReach:'fullRange'}[key];
      if(needs)assert.ok(w[needs]!==undefined,base.id+' has no '+needs+' for '+key);
      if(key==='fullReach')assert.ok(w.fullRange<w.range,base.id+' has no falloff band');
      if(key==='farDamage')assert.ok(w.endDamage<1,base.id+' has no falloff');
      if(key==='magazine')assert.ok(base.magazine>0,base.id);
    }
  }
});

test('contract: every Unique has a signature capability entry with a name and one line of text',()=>{
  for(const base of bases){
    const s=affixContract.signatures[base.id];
    assert.ok(s&&s.name&&s.text&&typeof s.implemented==='boolean',base.id+' needs a signature');
    assert.ok(signatureLine(s).startsWith('Signature · '+s.name));
    if(!s.implemented)assert.ok(signatureLine(s).endsWith('(arrives soon)'));
    if(base.weapon&&!base.weapon.startsWith?.('x'))assert.ok(s.look||!weaponOf(base),base.id+' weapon Uniques name their fire look');
  }
  // Named auxiliary gear files its signature under its template id (focus, regulator, ...), not under a graded outfit; a catalog
  // outfit of tier Unique (the compact exclusives) under its own id.
  const auxiliary=['focus','regulator','screen','capacitor','drive-speed','plunder-chance'];
  const tierUnique=id=>getFittingOutfit(id)?.tier==='Unique';
  for(const id of Object.keys(affixContract.signatures))assert.ok(bases.some(b=>b.id===id)||auxiliary.includes(id)||tierUnique(id),id);
});

test('rolls are deterministic from the bytes and differ between item ids',()=>{
  const base=bases.find(b=>b.id==='laserHead');
  const a=rollAffixes(base,{...grade(4),bytes:affixBytes('drop-aaa')}),b=rollAffixes(base,{...grade(4),bytes:affixBytes('drop-aaa')});
  assert.deepEqual(a,b);
  assert.notDeepEqual(a,rollAffixes(base,{...grade(4),bytes:affixBytes('drop-bbb')}));
  assert.deepEqual(affixBytes('x'),affixBytes('x'));assert.notDeepEqual(affixBytes('x'),affixBytes('y'));
  assert.equal(affixBytes('x').length,32);
  assert.throws(()=>rollAffixes(base,{...grade(4),bytes:new Uint8Array(8)}));
});

test('a Rare always keeps its published main step; the extra-boost mix is about 49 / 42 / 9 percent',()=>{
  const mix=[0,0,0,0];
  for(const base of bases.filter(b=>poolOf(b.id).length>=2)){
    for(let i=0;i<4000;i++){
      const index=1+i%3,affixes=rollAffixes(base,{...grade(index),bytes:affixBytes(base.id+'|'+i)});
      assert.deepEqual(affixes[0],{key:base.quality.property,value:base.quality.rareBonuses[index-1],main:true});
      assert.ok(affixes.length>=1&&affixes.length<=3);
      assert.equal(new Set(affixes.map(a=>a.key)).size,affixes.length);
      mix[affixes.length]++;
      for(const row of affixes.slice(1)){
        const entry=poolOf(base.id).find(e=>e.key===row.key);
        assert.ok(entry,'boost outside the pool');
        assert.ok(row.value>=entry.rare[0]&&row.value<=entry.rare[1]&&Number.isInteger(row.value*2),row.key+' '+row.value);
      }
    }
    break;
  }
  const total=mix[1]+mix[2]+mix[3];
  assert.ok(Math.abs(mix[1]/total-.49)<.03&&Math.abs(mix[2]/total-.42)<.03&&Math.abs(mix[3]/total-.09)<.02,'mix '+mix.map(n=>(n/total).toFixed(3)));
});

test('fixed Uniques keep their published stats and rolled Uniques carry every boost in range',()=>{
  for(const base of bases){
    const pool=poolOf(base.id);
    for(let i=0;i<300;i++){
      const affixes=rollAffixes(base,{...grade(4),bytes:affixBytes(base.id+'#'+i)});
      if(base.quality.fixedUnique){
        assert.deepEqual(affixes,legacyAffixes(base,grade(4)));
        continue;
      }
      assert.equal(affixes.length,1+pool.length,base.id+' must carry the whole pool');
      assert.deepEqual(affixes.slice(1).map(a=>a.key),pool.map(e=>e.key));
      const main=affixes[0],band=base.quality.uniqueBonus*.05+1e-6;
      assert.ok(main.main&&Math.abs(main.value-base.quality.uniqueBonus)<=band,base.id+' main '+main.value);
      for(const row of affixes.slice(1)){
        const entry=pool.find(e=>e.key===row.key);
        assert.ok(row.value>=entry.unique[0]&&row.value<=entry.unique[1],base.id+' '+row.key+' '+row.value);
      }
    }
  }
});

test('ids round-trip: an id names exactly its boosts, and tampered ids are refused',()=>{
  for(const base of bases){
    for(let i=0;i<60;i++){
      const spec=grade(i%4===3?4:1+i%3),affixes=rollAffixes(base,{...spec,bytes:affixBytes(base.id+'!'+i)});
      const id=affixedId(base,spec,affixes),parsed=parseAffixedId(id);
      assert.equal(parsed.baseId,base.id);
      assert.deepEqual(affixesFromId(base,parsed),affixes,id);
      assert.equal(gradeIdOf(id),base.id+(spec.rarity==='Unique'?'_u':'_r'+spec.qualityIndex));
    }
    assert.equal(parseAffixedId(base.id),undefined);
    assert.equal(gradeIdOf(base.id),base.id);
  }
  const lumen=bases.find(b=>b.id==='laserHead');
  assert.equal(affixesFromId(lumen,parseAffixedId('laserHead_r2_fr999')),undefined,'value over the Rare cap');
  assert.equal(affixesFromId(lumen,parseAffixedId('laserHead_r2_fr40_cc80_rg100_fl200')),undefined,'four Rare boosts');
  assert.equal(affixesFromId(lumen,parseAffixedId('laserHead_r2_ps100')),undefined,'a boost outside the Lumen pool');
  assert.equal(affixesFromId(lumen,parseAffixedId('laserHead_r2_fr41')),undefined,'off-step value');
  assert.equal(affixesFromId(lumen,parseAffixedId('laserHead_u_m1200')),undefined,'main outside the band');
  assert.equal(getFittingOutfit('laserHead_r2_fr999'),undefined);
  assert.equal(getFittingOutfit('laserHead_r2_fr40_fr40'),undefined);
});

test('rolled boosts change the item: stats, weapon profile and name follow the stored list',()=>{
  const lumen=bases.find(b=>b.id==='laserHead'),weapon=weaponOf(lumen);
  const rare=[{key:'damage',value:3,main:true},{key:'fireRate',value:5},{key:'range',value:10}];
  const built=applyAffixes(lumen,weapon,grade(2),rare);
  assert.equal(built.id,'laserHead_r2_fr50_rg100');
  assert.equal(built.weapon.damage,weapon.damage+3);
  assert.ok(Math.abs(built.weapon.cooldown-weapon.cooldown/1.05)<1e-6);
  assert.ok(Math.abs(built.weapon.range-weapon.range*1.1)<1e-4);
  assert.equal(built.outfit.name,'Quickcycle Lumen pulse laser of the Far Lane');
  assert.equal(built.outfit.rolledBonus,3);assert.equal(built.outfit.signatureBonus,0);
  assert.equal(built.outfit.weapon,'laserHead_r2_fr50_rg100Weapon');
  const one=applyAffixes(lumen,weapon,grade(2),rare.slice(0,1));
  assert.equal(one.outfit.name,'Lumen pulse laser');
  const two=applyAffixes(lumen,weapon,grade(2),rare.slice(0,2));
  assert.equal(two.outfit.name,'Quickcycle Lumen pulse laser');
  // A Unique keeps its own canon name whatever it rolled.
  const unique=applyAffixes(lumen,weapon,grade(4),rollAffixes(lumen,{...grade(4),bytes:affixBytes('n')}));
  assert.equal(unique.outfit.name,lumen.quality.uniqueName);
  assert.equal(affixedName(lumen,'Unique',[]),lumen.quality.uniqueName);
});

test('a one-boost Rare and the published Unique are the pre-built grades, bit for bit',()=>{
  for(const base of bases){
    const weapon=weaponOf(base);
    for(const index of [1,2,3,4]){
      const prebuilt=gradeOf(base,index),spec=grade(index);
      const built=applyAffixes(base,weapon,spec,legacyAffixes(base,spec));
      assert.equal(built.id,prebuilt.id);
      for(const key of ['name','stat','baseStat','rolledBonus','signatureBonus',base.quality.property])assert.equal(built.outfit[key],prebuilt[key],base.id+' '+key);
      if(weapon){
        const old=weapons[prebuilt.weapon];
        for(const key of Object.keys(old))assert.deepEqual(built.weapon[key],old[key],base.id+' '+index+' weapon '+key);
      }
    }
  }
});

test('legacy mapping: a stored Rare without boosts reads as one boost, a Unique without boosts is rolled from its id',()=>{
  for(const base of bases.filter(b=>poolOf(b.id).length)){
    const rare=hardwareInstance(gradeOf(base,2),'drop-old-rare',{mode:'legacy'});
    assert.equal(rare.outfitId,base.id+'_r2');
    assert.equal(rare.affixes.length,1);
    const unique=hardwareInstance(gradeOf(base,4),'drop-old-unique');
    const again=hardwareInstance(gradeOf(base,4),'drop-old-unique');
    assert.deepEqual(unique,again);
    assert.equal(unique.affixes.length,base.quality.fixedUnique?1:1+poolOf(base.id).length);
    if(base.quality.fixedUnique)assert.equal(unique.outfitId,base.id+'_u');
    else assert.ok(unique.outfitId.startsWith(base.id+'_u_'));
    assert.equal(gradeOfOutfit(unique.outfitId).id,base.id+'_u');
    const kept=hardwareInstance(gradeOf(base,4),'drop-old-unique',{mode:'legacy'});
    assert.equal(kept.outfitId,base.id+'_u');
  }
});

test('stored boosts are never recomputed; a rebalance only clamps values above a cap',()=>{
  const lumen=bases.find(b=>b.id==='laserHead');
  const stored=[{key:'damage',value:3,main:true},{key:'fireRate',value:5}];
  assert.deepEqual(normalizeAffixes(lumen,grade(2),stored).affixes,stored);
  const instance=hardwareInstance(gradeOf(lumen,2),'drop-x',{affixes:stored});
  assert.deepEqual(instance.affixes,stored);
  const high=normalizeAffixes(lumen,grade(2),[{key:'damage',value:3,main:true},{key:'fireRate',value:90}]);
  assert.equal(high.affixes[1].value,8);assert.equal(high.clamped,true);
  const foreign=normalizeAffixes(lumen,grade(2),[{key:'damage',value:3,main:true},{key:'rockDamage',value:20}]);
  assert.equal(foreign.affixes.length,1);
  const roll=hardwareInstance(gradeOf(lumen,3),'drop-seeded');
  assert.deepEqual(hardwareInstance(gradeOf(lumen,3),'drop-seeded',{affixes:roll.affixes}),roll);
});

test('every boost at its extreme keeps a valid weapon profile and a fittable outfit',()=>{
  for(const base of bases){
    const pool=poolOf(base.id);
    for(const kind of ['rare','unique']){
      for(const edge of [0,1]){
        const spec=kind==='rare'?grade(3):grade(4),take=kind==='rare'?pool.slice(0,2):pool;
        const main={key:base.quality.property,value:kind==='rare'?base.quality.rareBonuses[2]:base.quality.uniqueBonus*(edge?1.05:.95),main:true};
        const affixes=[main,...take.map(entry=>({key:entry.key,value:entry[kind][edge]}))];
        const outfit=affixedOutfit(base.id,spec,affixes);
        assert.ok(outfit,base.id+' '+kind+' '+edge+' did not register');
        assert.ok(getFittingOutfit(outfit.id));
        if(outfit.weapon){
          const w=weapons[outfit.weapon];
          assert.ok(w.cooldown>0&&w.range>0&&w.endDamage>0&&w.endDamage<=1&&(w.fullRange<w.range||w.endDamage===1&&w.fullRange===w.range),base.id);
        }
      }
    }
  }
});

test('power: a typical Unique beats a typical Rare, and a maximal Rare stays within 5 percent of a minimal Unique',()=>{
  const margin=affixContract.marginMaxRareOverMinUnique,report=[];
  for(const base of bases){
    const weapon=weaponOf(base),pool=poolOf(base.id),q=base.quality;
    const ratio=value=>mainRatio(base,weapon,value);
    const typicalRare=ratio(q.rareBonuses[1]);
    const typicalUnique=q.fixedUnique?ratio(q.uniqueBonus):ratio(q.uniqueBonus)*pool.reduce((product,e)=>product*(1+e.weight*(e.unique[0]+e.unique[1])/2/100),1);
    assert.ok(typicalUnique>typicalRare,base.id+' typical Unique '+typicalUnique.toFixed(3)+' vs Rare '+typicalRare.toFixed(3));
    const best=pool.map(e=>1+e.weight*e.rare[1]/100).sort((a,b)=>b-a).slice(0,2).reduce((product,f)=>product*f,1);
    const maxRare=ratio(q.rareBonuses[2])*best;
    const minUnique=q.fixedUnique?typicalUnique:ratio(q.uniqueBonus*.95)*pool.reduce((product,e)=>product*(1+e.weight*e.unique[0]/100),1);
    assert.ok(maxRare<=margin*minUnique,base.id+' max Rare '+maxRare.toFixed(3)+' exceeds min Unique '+minUnique.toFixed(3)+' by more than 5 %');
    const maxUnique=q.fixedUnique?typicalUnique:ratio(q.uniqueBonus*1.05)*pool.reduce((product,e)=>product*(1+e.weight*e.unique[1]/100),1);
    report.push(base.id+': Rare max '+maxRare.toFixed(2)+', Unique min '+minUnique.toFixed(2)+', typical '+typicalUnique.toFixed(2)+', max '+maxUnique.toFixed(2));
    assert.ok(maxUnique<=3.2,base.id+' Unique ceiling '+maxUnique.toFixed(2)+' of the regular item');
    // Rolled, not just bounding: every roll of a Rare scores inside the Rare bounds.
    for(let i=0;i<50;i++){
      const affixes=rollAffixes(base,{...grade(3),bytes:affixBytes(base.id+'/'+i)});
      assert.ok(ratio(affixes[0].value)*secondaryFactor(pool,affixes)<=maxRare+1e-9);
    }
  }
  console.log('# '+report.join('\n# '));
});

test('prices: Rare consignment 1.6 / 2.2 / 3.5 times base, buyback grows 15 percent per extra boost',()=>{
  assert.deepEqual([1,2,3].map(rareMultiplier),[1.6,2.2,3.5]);
  assert.equal(consignmentPrice(100,1),160);assert.equal(consignmentPrice(55,2),121);assert.equal(consignmentPrice(60,3),210);
  assert.equal(buybackBasis(100,1),100);assert.ok(Math.abs(buybackBasis(100,3)-130)<1e-9);
});
