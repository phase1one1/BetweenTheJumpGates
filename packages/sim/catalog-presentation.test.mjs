import test from 'node:test';
import assert from 'node:assert/strict';
import {describeCatalogItem, describeWeapon, inventoryDisplayName} from './catalog-presentation.mjs';
import {allItems} from './systems-stock.mjs';
import {systemGrades} from './system-variants.mjs';
import {armoryGrades} from './armory-variants.mjs';
import {weapons} from './flight-content.mjs';

const values = card => Object.fromEntries(card.stats.map(({label,value}) => [label,value]));

test('all stocked items and fitted grades have usable inspection records', () => {
  for (const item of [...allItems, ...armoryGrades, ...systemGrades]) {
    const card = describeCatalogItem(item.id);
    assert.ok(card.name && card.description && card.category && card.stats.length, item.id);
    assert.ok(card.stats.every(({label,value}) => label && typeof value === 'string' && !/undefined|NaN/.test(value)), item.id);
  }
  assert.equal(describeCatalogItem('missing-item'), undefined);
  assert.equal(values(describeCatalogItem('sabot')).Mass, '2 kg');
  assert.equal(Object.hasOwn(values(describeCatalogItem('sabot')),'Volume'),false);
});

test('inspection uses live weapon and shield grades and each auxiliary roll', () => {
  const item = armoryGrades.find(g => g.baseOutfitId === 'laserHead' && g.rarity === 'Unique');
  const card = describeCatalogItem(item.id);
  assert.equal(card.description,item.uniqueDescription);
  assert.equal(values(card)['Base damage'], weapons[item.weapon].damage + ' HP');
  assert.equal(values(card)['Beam travel'], 'Instant');
  assert.equal(values(describeCatalogItem('compactScreen_u'))['Shield capacity'], systemGrades.find(g=>g.id==='compactScreen_u').shield+' HP');
  const roll = describeCatalogItem({id:'salvage:1', template:'focus', category:'weapon', stat:9});
  assert.equal(values(roll)['Weapon damage increase'],'9%');
});

test('intercepts, charged shots and missiles expose their actual firing mechanics', () => {
  const pd = values(describeCatalogItem('defenseMinigun'));
  assert.equal(pd['Intercept strength'],'1');
  assert.equal(pd['Base damage'],undefined);
  assert.match(pd['Nominal fire rate'], /bursts\/s$/);
  assert.equal(pd['Burst size'], '1 ammunition burst per intercept');
  const missile = values(describeCatalogItem('mediumLauncher'));
  assert.match(missile['Target lock'], / s$/);
  assert.equal(missile['Maximum range'],weapons.mediumGuided.range.toLocaleString('en-US')+' m');
  const rail = values(describeWeapon('tungstenRail'));
  assert.equal(rail['Charge time'],'1.5 s');
});

test('historic shield names resolve through stable IDs without rewriting saved rolls', () => {
  const old = Object.freeze({id:'saved',template:'screen',name:'Screen charge relay',stat:13});
  assert.equal(inventoryDisplayName(old),'Shield recharge regulator');
  assert.equal(describeCatalogItem(old).name,'Shield recharge regulator');
  assert.equal(values(describeCatalogItem(old))['Shield recharge increase'],'13%');
  assert.equal(inventoryDisplayName({...old,namedId:'spur-ghostscreen-relay'}),'Spur Ghostshield recharge regulator');
  assert.equal(inventoryDisplayName({outfitId:'compactScreen_u',name:'Orion Breakwater'}),'Orion Breakwater shield generator');
});
