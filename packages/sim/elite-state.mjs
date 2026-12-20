import {eliteDesign,eliteDesignOfItem} from './elite-uniques.mjs';
import {TICK_HZ} from './tick-rate.mjs';

const worlds = new WeakMap();
const clocks = new WeakMap();
const maxMounted = 32;
const liveClock = (world) => clocks.get(world) ?? world.tick/TICK_HZ;
export function advanceEliteClock(world,dt) {
  clocks.set(world,(clocks.get(world) ?? (world.tick-1)/TICK_HZ)+dt);
}
const seconds = (value,maximum) => Number.isFinite(value) && value>0 ? Math.min(value,maximum ?? 0) : 0;
const exactDesign = (id) => {
  const design = eliteDesign(id);
  return design?.id===id ? design : undefined;
};

/** Optional v7 additions. Legacy inventories and accounts require no default allocation. */
export function sanitizeEliteState(account) {
  if (!account || typeof account!=='object') return account;
  if (account.eliteCooldowns!==undefined) {
    const safe = {};
    for (const [id,value] of Object.entries(account.eliteCooldowns ?? {})) {
      const maximum = exactDesign(id)?.signature.cooldownSeconds;
      const kept = seconds(value,maximum);
      if (kept) safe[id]=kept;
    }
    if (Object.keys(safe).length) account.eliteCooldowns=safe;
    else delete account.eliteCooldowns;
  }
  if (Array.isArray(account.items)) for (const item of account.items) sanitizeEliteItem(item);
  return account;
}

export function sanitizeEliteItem(item) {
  if (item?.eliteCooldownSeconds!==undefined) {
    const maximum = eliteDesignOfItem(item)?.signature.cooldownSeconds;
    const kept = seconds(item.eliteCooldownSeconds,maximum);
    if (kept) item.eliteCooldownSeconds=kept;
    else delete item.eliteCooldownSeconds;
  }
  return item;
}

function stepItemCooldown(item,dt) {
  if (!item || item.eliteCooldownSeconds===undefined) return;
  if (item.eliteCooldownSeconds>dt) item.eliteCooldownSeconds-=dt;
  else delete item.eliteCooldownSeconds;
}

export function stepEliteCooldowns(craft,dt) {
  const account=craft.account;
  if (!account || !Number.isFinite(dt) || !(dt>0)) return;
  const cooldowns=account.eliteCooldowns;
  if (cooldowns) {
    for (const [id,value] of Object.entries(cooldowns)) {
      if (value>dt) cooldowns[id]=value-dt;
      else delete cooldowns[id];
    }
    if (!Object.keys(cooldowns).length) delete account.eliteCooldowns;
  }
  const items=account.items;
  if (!Array.isArray(items) || !items.length) return;
  const auxiliaryId=account.installedItemId;
  // Every Elite hardware mount is encoded in the live fit ID, including retrofits.
  // Ordinary fits do not need a mount Set or a scan of their locker each tick.
  if (!craft.loadoutId?.includes('_e')) {
    if (auxiliaryId) stepItemCooldown(items.find((item)=>item.id===auxiliaryId),dt);
    return;
  }
  const active=new Set(Object.values(account.hardwareMounts ?? {}).map((binding)=>binding?.itemId).filter(Boolean));
  if (auxiliaryId) active.add(auxiliaryId);
  if (active.size) for (const item of items) if (active.has(item.id)) stepItemCooldown(item,dt);
}

export function eliteItemAt(craft,mountId,designId) {
  const account=craft.account;
  const itemId=mountId==='auxiliary' ? account?.installedItemId : account?.hardwareMounts?.[mountId]?.itemId;
  const item=itemId && Array.isArray(account.items) && account.items.find((entry)=>entry.id===itemId);
  return eliteDesignOfItem(item)?.id===designId ? item : undefined;
}

function actorState(world,craft) {
  let actors=worlds.get(world);
  if (!actors) {actors=new WeakMap();worlds.set(world,actors);}
  const tag=[craft.loadoutId,craft.account?.shipGeneration ?? 0,craft.disabled===true,craft.docked===true,craft.jump?.id ?? ''].join('|');
  let actor=actors.get(craft);
  if (!actor || actor.tag!==tag) {
    actor={tag,mounts:new Map(),ready:new Map()};
    actors.set(craft,actor);
  }
  return actor;
}

/** Small per-world, per-craft transient state. Weapon windows never transfer with a saved item. */
export function eliteWindow(world,craft,designId,mountId) {
  const actor=actorState(world,craft);
  const key=designId+'|'+mountId;
  const ownership=eliteItemAt(craft,mountId,designId)?.id;
  let state=actor.mounts.get(key);
  if (!state || state.ownership!==ownership) {
    if (actor.mounts.size>=maxMounted) actor.mounts.delete(actor.mounts.keys().next().value);
    state={ownership,createdAt:liveClock(world)};
    actor.mounts.set(key,state);
  }
  return state;
}

export function eliteReady(world,craft,designId,mountId) {
  if (!exactDesign(designId)) return false;
  const account=craft.account;
  if (account) return !(account.eliteCooldowns?.[designId]>0 || eliteItemAt(craft,mountId,designId)?.eliteCooldownSeconds>0);
  return liveClock(world)>=(actorState(world,craft).ready.get(designId) ?? 0);
}

/** Consume the shared ship cooldown before exposing the effect. */
export function startEliteCooldown(world,craft,designId,mountId) {
  const design=exactDesign(designId);
  const duration=design?.signature.cooldownSeconds;
  if (!(duration>0) || !eliteReady(world,craft,designId,mountId)) return false;
  const account=craft.account;
  if (account) {
    (account.eliteCooldowns ??= {})[designId]=duration;
    const item=eliteItemAt(craft,mountId,designId);
    if (item) item.eliteCooldownSeconds=duration;
    const seq=Math.max(craft.traits?.seq ?? 0,craft.traitCue?.seq ?? 0)+1;
    if (craft.traits) craft.traits.seq=seq;
    craft.traitCue={seq,id:designId,text:design.name,tone:'gold'};
  } else actorState(world,craft).ready.set(designId,liveClock(world)+duration);
  return true;
}

export const eliteNow = liveClock;
