import assert from 'node:assert/strict';
import test from 'node:test';
import {migrations,migrateSave} from './save-migrations.mjs';
import {eliteInstanceForBase} from '../../packages/sim/elite-instances.mjs';
import {gradeOfOutfit,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';

const ids=['2026-12-10-elite-cooldowns','2026-12-10-elite-cooldown-gifts'];
const withCooldown=(id,value)=>({...eliteInstanceForBase('laserHead',id),eliteCooldownSeconds:value});
test('v7 Elite cooldowns are canonical, bounded across storage and sealed transfers, and idempotent',()=>{
  const old=hardwareInstance(gradeOfOutfit('laserHead_u'),'existing');
  const oldBefore=structuredClone(old);
  const active=withCooldown('active',2),bonded=withCooldown('bonded',100),pending=withCooldown('pending',Infinity);
  const escrow=withCooldown('escrow','4'),container=withCooldown('container',6),gift=withCooldown('gift',3);
  const sealed=withCooldown('shared',600);
  const account={eliteCooldowns:{laserHead_e:50,notElite:1,coilgun_e:NaN},items:[active,old],
    bondedStorage:{items:[bonded]},rewardLedger:{pending:[{item:pending}]},tradeEscrow:{item:escrow},lastContainer:{item:container}};
  const payload={version:7,seats:{one:{account}},
    gifts:{one:{item:gift}},missionGraph:{runs:[{rewardV2:{slots:{one:{item:sealed}}}}]},
    appliedMigrations:migrations.map(({id})=>id).filter((id)=>!ids.includes(id))};
  migrateSave(payload);
  assert.deepEqual(account.eliteCooldowns,{laserHead_e:10});
  assert.equal(active.eliteCooldownSeconds,2);assert.equal(bonded.eliteCooldownSeconds,10);
  assert.equal(pending.eliteCooldownSeconds,undefined);assert.equal(escrow.eliteCooldownSeconds,undefined);
  assert.equal(container.eliteCooldownSeconds,6);assert.equal(gift.eliteCooldownSeconds,3);
  assert.equal(sealed.eliteCooldownSeconds,10);
  assert.deepEqual(old,oldBefore);
  const saved=JSON.stringify(payload);
  migrateSave(payload);
  assert.equal(JSON.stringify(payload),saved);
});
