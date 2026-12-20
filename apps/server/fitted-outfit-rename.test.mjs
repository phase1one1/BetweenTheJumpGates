import assert from 'node:assert/strict';
import test from 'node:test';
import {renameOutfitToken,renameFittedOutfits,repairFittedOutfitIds} from './sortie-save.mjs';

// Owner 2026-11-29: the Anvil rebalance refreshed a fitted Unique launcher's id (…_u_m964… to …_u_m950…) on load; the ship and its retrofit
// record still named the old id, so the pilot could not launch ("Saved active retrofit state is inconsistent").
const OLD='heavyLauncher_u_m964_fr80_mg135_ms110_lt130_tr180',NEW='heavyLauncher_u_m950_fr80_mg135_ms110_lt130_tr180';
const OTHER='heavyLauncher_u_m950_fr60_mg95_ms155_lt120_tr110';
const fitWith=launcher=>'white-star-ranger~rangerNeutronHead@retrofit-white-star-port=gun:'+launcher+',retrofit-white-star-2=gun-2:'+OTHER;
const seat=launcher=>({loadoutId:fitWith(launcher),account:{
  activeRetrofit:{fitId:fitWith(launcher)},
  hardwareMounts:{'retrofit-white-star-port':{itemId:'i110',mount:'retrofit-white-star-port'},'retrofit-white-star-2':{itemId:'i111',mount:'retrofit-white-star-2'}},
  items:[{id:'i110',outfitId:NEW},{id:'i111',outfitId:OTHER}],
  parkedShips:[{loadoutId:'gql~'+OLD}]}});

test('only whole outfit tokens are renamed',()=>{
  assert.equal(renameOutfitToken('a~'+OLD+'@m=gun:'+OLD+',n=x',OLD,NEW),'a~'+NEW+'@m=gun:'+NEW+',n=x');
  assert.equal(renameOutfitToken('a~'+OLD+'x',OLD,NEW),'a~'+OLD+'x');
});

test('a load refresh renames the fitted id in the ship, its retrofit record and parked ships',()=>{
  const s=seat(OLD);
  renameFittedOutfits(s,new Map([['i110',OLD],['i111',OTHER]]));
  assert.equal(s.loadoutId,fitWith(NEW));assert.equal(s.account.activeRetrofit.fitId,fitWith(NEW));
  assert.equal(s.account.parkedShips[0].loadoutId,'gql~'+NEW);
});

test('join repair: a mount naming another roll of the bound item is renamed to the bound item',()=>{
  const s=seat(OLD);
  repairFittedOutfitIds(s);
  assert.equal(s.loadoutId,fitWith(NEW));assert.equal(s.account.activeRetrofit.fitId,fitWith(NEW));
  const fine=seat(NEW);repairFittedOutfitIds(fine);assert.equal(fine.loadoutId,fitWith(NEW));
  const foreign=seat(OLD);foreign.account.items[0].outfitId='pulseHead_u_m1034';repairFittedOutfitIds(foreign);
  assert.equal(foreign.loadoutId,fitWith(OLD),'a different item grade is left for the other repairs');
});
