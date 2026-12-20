// Owner rule (spec 19.1): every Unique always carries its full set of boosts plus one signature capability. This sweep covers every
// way an item can be Unique, from the real catalog and grade tables: a rolled Unique grade (<id>_u), a catalog outfit whose own tier
// is Unique (the compact exclusives), and named auxiliary gear. Each must have an implemented signature with sim behaviour.
import assert from 'node:assert/strict';
import test from 'node:test';
import catalog from './outfit-catalog.json' with {type:'json'};
import {getFittingOutfit} from './flight-content.mjs';
import {hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {affixContract,poolOf,signatureLine} from './item-affixes.mjs';
import {gearTemplates} from './loot-items.mjs';
import {traitOfBase} from './signature-fx.mjs';
import {NON_WEAPON_TRAITS,uniqueBaseOf} from './unique-traits.mjs';

// [how, item id, signature key, is a weapon]
function uniqueSources(){
  const rows=[];
  for(const grade of hardwareGrades())if(grade.qualityIndex===4)rows.push(['rolled grade',grade.id,grade.baseOutfitId,Boolean(grade.weapon)]);
  for(const [id,entry] of Object.entries(catalog))
    if(String(entry.tier).toLowerCase()==='unique')rows.push(['catalog tier',id,id,entry.category==='weapon'||Boolean(getFittingOutfit(id)?.weapon)]);
  for(const design of gearTemplates)if(design.quality?.uniqueName)rows.push(['named auxiliary',design.namedId,design.template,false]);
  return rows;
}

test('every item that is or can be rolled Unique has an implemented signature with sim behaviour',()=>{
  const rows=uniqueSources(),gaps=[];
  assert.ok(rows.length>=41,'the sweep sees the whole catalog: '+rows.length);
  for(const [how,id,key,weapon] of rows){
    const signature=affixContract.signatures[key];
    if(!signature?.name||!signature.text){gaps.push(how+' '+id+': no signature');continue;}
    if(!signature.implemented||signatureLine(signature).includes('arrives soon'))gaps.push(how+' '+id+': signature not implemented');
    const behaviour=weapon?traitOfBase(key):NON_WEAPON_TRAITS.includes(key);
    if(!behaviour)gaps.push(how+' '+id+': no trait behaviour for '+key);
  }
  assert.deepEqual(gaps,[]);
});

test('a fitted Unique resolves to its signature base, whatever made it Unique',()=>{
  for(const [how,id,key] of uniqueSources()){
    if(how==='named auxiliary')continue;
    assert.equal(uniqueBaseOf(id),key,how+' '+id);
  }
  assert.equal(uniqueBaseOf('laserHead'),undefined,'a Regular is not Unique');
  assert.equal(uniqueBaseOf('laserHead_r2'),undefined,'a Rare is not Unique');
});

test('every Unique carries its full boost set: a rolled Unique has its main boost and every pool boost; a tier Unique has no pool',()=>{
  for(const [how,id,key] of uniqueSources()){
    const pool=(poolOf(key)??[]).map(entry=>entry.key);
    if(how==='rolled grade'){
      const grade=hardwareGrades().find(entry=>entry.id===id);
      for(const itemId of ['drop-sweep-a','drop-sweep-b']){
        const keys=(hardwareInstance(grade,itemId).affixes??[]).map(entry=>entry.key);
        if(grade.quality.fixedUnique){
          assert.deepEqual(keys,[grade.quality.property]);
          continue;
        }
        assert.ok(keys.length===pool.length+1,id+' has '+keys.length+' boosts, pool '+pool.length);
        for(const boost of pool)assert.ok(keys.includes(boost),id+' lacks '+boost);
      }
    }else if(how==='catalog tier'){
      // Fixed Unique designs (item-affix-design 2.2) are sold under their own id and carry no rolled boosts, so they must have no pool.
      assert.deepEqual(pool,[],id+' has a boost pool but is sold without boosts');
    }
  }
});
