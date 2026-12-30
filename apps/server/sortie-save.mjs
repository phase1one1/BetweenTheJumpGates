import {savedShipBlasts,restoreShipBlasts} from '../../packages/sim/ship-blast.mjs';
import {clampCapacitor,trainingCapacitorMax,trainingShieldMax} from '../../packages/sim/pilot-training-power.mjs';
import {currentGateLayout,gatePoint} from '../../packages/sim/gate-frame.mjs';
import {boardingTargets} from '../../packages/sim/boarding.mjs';
import {migrateSave,migrateRegion} from './save-migrations.mjs';
import {checkpointText} from './checkpoint-text.mjs';
import {releaseEscrow} from './exchange.mjs';
import {applySignature} from '../../packages/sim/loot-items.mjs';
import {gradeOfOutfit,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {gradeIdOf} from '../../packages/sim/affixed-outfits.mjs';
import {attachCustomsCheckpoint} from '../../packages/sim/customs-checkpoint.mjs';
import {restorePrizeRunners} from '../../packages/sim/boarding.mjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { addPilot, removePilot, systemNames } from '../../packages/sim/flight.mjs';
import { exportMember, exportRegionHyper, recoverDeparted, restoreRegionHyper, worldsOf } from '../../packages/sim/hyperspace.mjs';
import {absentParticipants} from '../../packages/sim/encounter-outcomes.mjs';
import { describeLoadout,resolvePilotLoadout,hasRetrofitLoadoutMarker,repairRemovedMounts,retireNavMountId,baseLoadoutId,retrofitRecordPositions,retrofitOptions,addRetrofitLoadoutId } from '../../packages/sim/flight-content.mjs';
import { ACK_WAIT_MS } from './sortie-postgres.mjs';
import { createCommitTracker, storageFatalError } from './commit-tracker.mjs';

// Saves stay at version 7: a weapon fitted on a mount a hull no longer has goes back to the ship locker on load
// (the item stays in the account; only its mount binding and the mount entry in the fit id are dropped).
export function returnRemovedMountWeapons(seat) {
  const account=seat?.account;
  const fix=(holder,retrofit,bindings)=>{
    const {loadoutId,removed}=repairRemovedMounts(holder.loadoutId,account.training?.ranks);
    if(!removed.length)return;
    if(retrofit?.fitId===holder.loadoutId)retrofit.fitId=loadoutId;
    holder.loadoutId=loadoutId;
    for(const mountId of removed)delete bindings?.[mountId];
  };
  if(!account)return;
  fix(seat,account.activeRetrofit,account.hardwareMounts);
  for(const ship of account.parkedShips??[])fix(ship,ship.retrofit,ship.hardwareMounts);
}
// Owner 2026-12-05: the nav launcher mount is gone and the beacon launcher fits the scanner slot. A launcher in the old mount moves into
// an empty scanner slot (the binding follows), otherwise it returns to the ship locker (its binding is dropped, the item stays owned).
// Beacons are ammunition in account.ammoReserve and stay as they are. Runs on the active ship and every parked ship; idempotent.
export function retireNavLauncherMount(seat) {
  const account=seat?.account;
  const fix=(holder,records,bindings)=>{
    if(typeof holder?.loadoutId!=='string')return;
    const before=holder.loadoutId,{loadoutId,toScanner}=retireNavMountId(before,account.training?.ranks);
    if(loadoutId===before){
      if(bindings?.nav)delete bindings.nav; // a stray binding of the retired mount
      return;
    }
    for(const record of records)if(record?.fitId===before)record.fitId=loadoutId;
    holder.loadoutId=loadoutId;
    const binding=bindings?.nav;
    if(bindings)delete bindings.nav;
    if(toScanner&&binding)bindings.scanner={...binding,mount:'scanner'};
  };
  if(!account)return;
  fix(seat,[account.activeRetrofit],account.hardwareMounts);
  for(const ship of account.parkedShips??[])fix(ship,[ship.retrofit,ship.activeRetrofit],ship.hardwareMounts);
}
// A fit id that lost a paid retrofit position entry (an old unfit-and-sell dropped it) no longer matches its record. The record is the
// paid purchase, so the missing position is put back as an empty frame; nothing paid for is dropped. Only repairs when the result resolves.
export function repairRetrofitRecord(seat) {
  const account=seat?.account;
  if(!account)return;
  const fix=(holder,record,bindings,shipId)=>{
    if(!record||record.version!==1||typeof holder.loadoutId!=='string')return;
    const ranks=account.training?.ranks;
    const hullId=describeLoadout(holder.loadoutId,ranks)?.hullId??describeLoadout(baseLoadoutId(holder.loadoutId),ranks)?.hullId;
    const probe=(id,mounts=bindings)=>resolvePilotLoadout({loadoutId:id,hullId,account:{...account,activeShipId:shipId,activeRetrofit:{...record,fitId:id},hardwareMounts:mounts}});
    if(probe(holder.loadoutId))return;
    const at=holder.loadoutId.indexOf('@'),has=new Set(at<0?[]:holder.loadoutId.slice(at+1).split(',').map(entry=>entry.split('=')[0]));
    let id=holder.loadoutId;
    // A missing position can still hold a weapon binding (owner save 2026-11-28: the position-2 railgun). The binding is released, so the
    // weapon item returns to the ship locker, and the position comes back as an empty frame.
    const release=[];
    for(const position of retrofitRecordPositions(record,{hardwareMounts:bindings})){
      if(has.has(position.mountId))continue;
      if(bindings?.[position.mountId])release.push(position.mountId);
      const option=retrofitOptions(record.hullId).find(entry=>entry.id===position.optionId&&entry.mountId===position.mountId);
      if(option)id=addRetrofitLoadoutId(id,option.fitMarker,option.id,option.mountId);
    }
    const kept=release.length?Object.fromEntries(Object.entries(bindings).filter(([mount])=>!release.includes(mount))):bindings;
    if(id===holder.loadoutId||!probe(id,kept))return;
    for(const mount of release)delete bindings[mount];
    holder.loadoutId=id;record.fitId=id;record.revision=(record.revision??0)+1;
  };
  fix(seat,account.activeRetrofit,account.hardwareMounts,account.activeShipId);
  for(const ship of account.parkedShips??[])fix(ship,ship.retrofit,ship.hardwareMounts,ship.id);
}
// Saves stay at version 7: the fitted auxiliary belongs to one hull. Older saves kept a single account-wide installedItemId, so on
// load an id naming no owned item is dropped, and an item claimed by the active ship and a parked ship stays with the active one
// (the other claim is dropped, the item stays in the account as a locker item).
export function settleInstalledAuxiliaries(seat) {
  const account=seat?.account;
  if(!account)return;
  const owned=id=>account.items?.some(item=>item.id===id);
  if(account.installedItemId&&!owned(account.installedItemId))delete account.installedItemId;
  const claimed=new Set(account.installedItemId?[account.installedItemId]:[]);
  for(const ship of account.parkedShips??[]){
    if(!ship.installedItemId)continue;
    if(!owned(ship.installedItemId)||claimed.has(ship.installedItemId))delete ship.installedItemId;
    else claimed.add(ship.installedItemId);
  }
}
// Owner 2026-11-28: navy grudges and the contract side are not saved. A stored pilot loads with neither; no format change.
export function settleTransientSides(seat) {
  const account=seat?.account;
  if(!account)return;
  delete account.attackedFactions;
  delete account.contractSide;
  delete account.missionSide;
  delete account.grudge;
  delete account.raiderStandingToday;// the daily raider-kill standing counter is tied to the world clock, which restarts with the host
}
import { authorizedLocation, locate, createRegion } from '../../packages/sim/regional.mjs';
import { applyCampaignZones } from '../../packages/sim/campaign-era.mjs';
import { createWingGifts } from './wing-gifts.mjs';
import {normalizeSharedRewardItem} from '../../packages/sim/mission-shared-rewards.mjs';
import {ELITE_RARITY} from '../../packages/sim/elite-uniques.mjs';
import {refreshEliteInstance} from '../../packages/sim/elite-instances.mjs';

const directory = fileURLToPath(new URL('../../.toolchain/dev-sessions/',import.meta.url));
const namePattern = /^[a-z0-9][a-z0-9_-]{0,39}$/;
// Save format 2: the legacy offer desks (station jobs, commissions, patron services, career jobs, bar offers, Kilo and bonded runs,
// tender escort, relief charter, personal subplot, sealed container, passenger booking) were removed and older saves are refused.
// Save format 4 (mission plan phase P1): accounts carry pull {order, ambition}; format 3 saves are refused (no migration, owner decision 2026-11-27).
// Save format 5 (2026-11-27, plan P4): the account drops debts, boons and lean discovery; the world drops its per-system consequence container. Older saves are refused.
// Save format 6 (2026-11-27, fleets plan): waves carry formation stance state and the system keeps standing station patrols (fleetWaves
// with `standing`, respawn timers, orbit), so format 5 saves are refused (no migration). New saves keep the clash with its waves.
// Save format 7 (2026-11-27, universal weapon mounts): every weapon mount takes every weapon, so a ship's fit ID names mounts, not mount types
// (extra mounts and emptied factory mounts appear as mount=outfit entries, and a head mount may hold either trigger's weapon). Format 6 saves are refused.
const version = 7;
export const saveFormatVersion = version;
export const oldSaveMessage = 'This save was made by an older version of the game. Start a new save with --save <new-name>.';
export const newSaveMessage = 'This save was made by a newer version of the game. Update the game, or start a new save with --save <new-name>.';
const condition = ['shield','armor','hull','ammo','mountAmmo','hullScars','capacitor','trainingRecoverySeconds','shieldDelay','disabled','disableSeconds','driveDamaged'];
const position = ['x','y','z','yaw','pitch','roll','docked','portId'];

export const MAX_PILOTS_PER_OWNER = 12, MAX_PILOTS_PER_CAMPAIGN = 64;
// A stored counter above this is garbage (order ids and trade sequence numbers step by one); it is reset on load (review SRV-6).
export const MAX_SANE_COUNTER = 10_000_000;
const numericSeatFields = ['x','y','z','yaw','pitch','roll','shield','armor','hull','capacitor','trainingRecoverySeconds','shieldDelay','disableSeconds'];
const dropNullEntries = value => {
  if (value && typeof value === 'object' && !Array.isArray(value)) for (const [key,entry] of Object.entries(value)) if (entry === null || (typeof entry === 'number' && !Number.isFinite(entry))) delete value[key];
};
/**
 * Load-time repair (review SRV-3, SRV-6). JSON turns NaN and Infinity into null, so a stored seat can hold null where a number belongs.
 * A non-finite condition value is dropped so the ship keeps its default (full hull, shield, armour...). A seat whose position is not
 * finite is dropped back to the default berth. Non-finite credits, ore and crates become 0 and absurd order counters reset to 0.
 */
export function sanitizeSeat(seat) {
  if (!seat || typeof seat !== 'object') return seat;
  let badPosition = false;
  for (const field of numericSeatFields) {
    if (Object.hasOwn(seat,field) && !Number.isFinite(seat[field])) {
      delete seat[field];
      if (['x','y','z'].includes(field)) badPosition = true;
    }
  }
  if (badPosition) for (const field of ['x','y','z','yaw','pitch','roll','docked','portId']) delete seat[field];
  for (const field of ['ammo','mountAmmo']) {
    if (Object.hasOwn(seat,field) && seat[field] === null) delete seat[field];
    else dropNullEntries(seat[field]);
  }
  const account = seat.account;
  if (account && typeof account === 'object') {
    for (const field of ['credits','ore','crates']) if (Object.hasOwn(account,field) && !Number.isFinite(account[field])) account[field] = 0;
    for (const field of ['lastOrder','tradeSeq']) {
      if (Object.hasOwn(account,field) && !(Number.isSafeInteger(account[field]) && account[field] >= 0 && account[field] <= MAX_SANE_COUNTER)) account[field] = 0;
    }
  }
  return seat;
}

export function saveSeatKey(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) return null;
  return 'seat:'+createHash('sha256').update(value).digest('hex');
}

export function pilotName(value) {
  const raw = typeof value === 'string' ? value : '';
  return Array.from(raw.normalize('NFC').replace(/[\p{C}]/gu,'').trim()).slice(0,24).join('');
}

/** Where a named save lives as a SQLite file. `folder` is for tests. */
export function savePath(name,folder=directory) {
  if (typeof name !== 'string' || !namePattern.test(name)) throw new Error('Use 1 to 40 lowercase letters, digits, underscores or hyphens for a save name.');
  return join(folder,'sortie-'+name+'.sqlite');
}

function validateSave(saved) {
  if (saved?.version !== version) throw new Error(Number.isInteger(saved?.version) && saved.version > version ? newSaveMessage : oldSaveMessage);
  if (!saved.worlds || !saved.seats) throw new Error('Invalid sortie save data.');
  return saved;
}

export function openSortieSave(name) {
  const path = savePath(name);
  mkdirSync(directory,{recursive:true,mode:0o700});
  const database = new DatabaseSync(path,{timeout:0});
  let saved,record;
  try {
    // Exclusive locking keeps the OS lock for the life of this host. SQLite releases it on crash.
    database.exec(`PRAGMA locking_mode=EXCLUSIVE;
      PRAGMA synchronous=FULL;
      BEGIN EXCLUSIVE;
      CREATE TABLE IF NOT EXISTS sortie (id INTEGER PRIMARY KEY CHECK(id = 1), payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sortie_backup (id INTEGER PRIMARY KEY AUTOINCREMENT, taken_at TEXT NOT NULL, payload TEXT NOT NULL);
      COMMIT;`);
    record = database.prepare('SELECT payload FROM sortie WHERE id = 1').get();
    if (record) saved = validateSave(JSON.parse(record.payload));
  } catch (error) {
    database.close();
    if (error.errcode === 5) throw new Error('This sortie save is already open in another host.',{cause:error});
    throw error;
  }
  const write = database.prepare('INSERT OR REPLACE INTO sortie (id,payload) VALUES (1,?)');
  // Rotating backups (review SRV-3): the stored checkpoint is copied at open and then every 10 minutes; the newest 6 are kept in sortie_backup.
  let lastBackup = 0;
  const backup = () => {
    const now = Date.now();
    if (now-lastBackup < 10*60*1000) return;
    lastBackup = now;
    try {
      database.exec("INSERT INTO sortie_backup (taken_at,payload) SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now'),payload FROM sortie WHERE id=1;"+
        "DELETE FROM sortie_backup WHERE id NOT IN (SELECT id FROM sortie_backup ORDER BY id DESC LIMIT 6)");
    } catch { /* a failed backup never affects saving */ }
  };
  if (record) backup();
  // Write-behind for timer and progress checkpoints (review SRV-5): the payload is stored after the current tick, newest payload wins.
  // SQLite runs in this process, so this only moves the write between ticks; PostgreSQL (below) writes on a worker thread.
  // A transactional write drops any deferred payload it supersedes, so an older payload never lands after a newer commit.
  // Commits are deferred the same way (async commit): confirmed once stored, fatal after ACK_WAIT_MS unconfirmed, like PostgreSQL.
  let deferred, deferredGeneration = 0, deferredTimer, deferredError, deferredRetry = false, storedListener, pendingSince;
  const store = payload => { write.run(payload); backup(); };
  const storeDeferred = () => {
    const next = deferred, generation = deferredGeneration; deferred = undefined;
    if (next === undefined) return;
    try { store(next); } catch (error) { deferredError = error; deferredRetry = true; return; }
    pendingSince = undefined;
    try { storedListener?.(generation); } catch { /* a listener never breaks saving */ }
  };
  const behind = {
    writeBehind(payload,generation=0) {
      if (deferredError) { const error = deferredError; deferredError = undefined; throw error; }
      deferredRetry = false;
      deferred = payload; deferredGeneration = generation;
      deferredTimer ??= setImmediate(()=>{ deferredTimer = undefined; storeDeferred(); });
    },
    commit(payload,generation) {
      this.writeBehind(payload,generation);
      pendingSince ??= performance.now();
    },
    onStored(listener) { storedListener = listener; },
    assertHealthy() {
      if (pendingSince !== undefined && performance.now()-pendingSince > ACK_WAIT_MS) throw storageFatalError();
    },
    get commitPending() { return pendingSince !== undefined; },
    needsRetry: ()=>deferredRetry,
    flush() {
      clearImmediate(deferredTimer); deferredTimer = undefined;
      try { storeDeferred(); } catch { /* closing anyway */ }
    },
  };
  return sortieSave(name,saved,payload=>{deferred = undefined;store(payload);},()=>database.close(),false,undefined,behind);
}

export async function openPilotCampaign(name,connectionString,importSQLite) {
  const path = savePath(name);
  const {openPostgresSortie} = await import('./sortie-postgres.mjs');
  const storage = await openPostgresSortie(connectionString,name);
  try {
    let saved = storage.saved === undefined ? undefined : validateSave(storage.saved);
    if (!saved && existsSync(path)) {
      if (!importSQLite) throw new Error('A SQLite campaign with this name exists. Stop its host and enable the explicit SQLite import before opening PostgreSQL.');
      const backup = path+'.pre-postgres-'+randomUUID()+'.bak';
      const source = new DatabaseSync(path,{readOnly:true,timeout:0});
      try {
        // An active SQLite host holds an exclusive lock. VACUUM INTO takes a
        // consistent snapshot and leaves the original campaign untouched.
        source.prepare('VACUUM INTO ?').run(backup);
      } finally {
        source.close();
      }
      const snapshot = new DatabaseSync(backup,{readOnly:true});
      try {
        const record = snapshot.prepare('SELECT payload FROM sortie WHERE id = 1').get();
        if (!record) throw new Error('The SQLite campaign has no checkpoint to import.');
        saved = validateSave(JSON.parse(record.payload));
        const stat = statSync(path);
        const lastPlayed = stat.mtime.toISOString();
        for (const seat of Object.values(saved.seats)) seat.lastPlayed ??= lastPlayed;
      } finally {
        snapshot.close();
      }
      const fd = openSync(backup,'r+');
      try { fsyncSync(fd); } finally { closeSync(fd); }
      storage.write(JSON.stringify(saved));
    }
    return sortieSave(name,saved,storage.write,storage.close,true,undefined,storage.behind);
  } catch (error) {
    await storage.close();
    throw error;
  }
}

// A temporary room has session IDs instead of durable seats. Take a checkpoint
// on one simulation turn, including ownership and membership inside story data.
export function snapshotTemporarySortie(region) {
  const identities = new Map();
  const recoveries = [];
  for (const world of region.values()) {
    for (const pilot of world.pilots.values()) {
      const key = 'seat:'+randomBytes(32).toString('hex');
      const recoveryKey = randomBytes(32).toString('hex');
      identities.set(pilot.id,key);
      recoveries.push({name:pilot.name,key,recoveryKey});
    }
  }
  if (!recoveries.length) throw new Error('No pilot is currently present in the temporary campaign.');
  let checkpoint;
  sortieSave('temporary-export',undefined,payload=>{ checkpoint=JSON.parse(payload); },()=>{},false,identities).commit(region);
  // Only replace exact temporary identities. Callsigns and narrative text stay intact.
  function translate(value) {
    if (Array.isArray(value)) return value.map(translate);
    if (value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([id,child])=>[identities.get(id) ?? id,translate(child)]));
    return identities.get(value) ?? value;
  }
  checkpoint=translate(checkpoint);
  for (const {key,recoveryKey} of recoveries) {
    Object.assign(checkpoint.seats[key],{owner:saveSeatKey(recoveryKey),publicHandle:randomUUID()});
  }
  return {checkpoint,recoveries};
}

/** Timer checkpoint interval: 450 frames = 15 s at 30 Hz. */
export const CHECKPOINT_TIMER_FRAMES=450;
/** The progress marker is rebuilt every 15 ticks (0.5 s), and a progress change saves at most once per 30 ticks (1 s). */
export const MARKER_FRAMES=15,PROGRESS_DEBOUNCE_FRAMES=30;
/**
 * Join repair for saves refreshed before renameFittedOutfits existed: a mount entry (mount=outfit or mount=option:outfit) that names a
 * different roll of the same grade as the item bound to that mount is renamed to the bound item's outfit id.
 */
export function repairFittedOutfitIds(seat){
  const account=seat?.account,id=seat?.loadoutId;
  if(!account||typeof id!=='string'||!id.includes('@'))return;
  const at=id.indexOf('@');
  for(const [mountId,binding] of Object.entries(account.hardwareMounts??{})){
    const item=(account.items??[]).find(row=>row.id===binding?.itemId);
    const entry=id.slice(at+1).split(',').find(part=>part.startsWith(mountId+'='));
    if(!item?.outfitId||!entry)continue;
    const named=entry.slice(entry.lastIndexOf(':')>entry.indexOf('=')?entry.lastIndexOf(':')+1:entry.indexOf('=')+1);
    if(named===item.outfitId||gradeIdOf(named)!==gradeIdOf(item.outfitId))continue;
    renameFittedOutfits(seat,new Map([[item.id,named]]));
  }
}
/** `id` with every whole outfit token `from` (bounded by ~ @ = : , or the ends) replaced by `to`. */
export function renameOutfitToken(id,from,to){
  if(typeof id!=='string'||!from||from===to)return id;
  return id.split(/([~@=:,])/).map(part=>part===from?to:part).join('');
}
/**
 * A load-time refresh can change a fitted item's outfit id (a rebalance clamps its boosts, owner 2026-11-29: The Long Night went
 * heavyLauncher_u_m964… to …_u_m950… and the ship that named the old id refused to launch). Rename the old id in every fit that names it:
 * the active ship, its retrofit record and parked ships. `before`: item id -> outfit id before the refresh.
 */
export function renameFittedOutfits(seat,before){
  const account=seat?.account;
  if(!account)return;
  for(const item of account.items||[]){
    const from=before.get(item.id),to=item.outfitId;
    if(!from||from===to)continue;
    seat.loadoutId=renameOutfitToken(seat.loadoutId,from,to);
    if(account.activeRetrofit?.fitId)account.activeRetrofit.fitId=renameOutfitToken(account.activeRetrofit.fitId,from,to);
    for(const ship of account.parkedShips??[]){
      if(ship.loadoutId)ship.loadoutId=renameOutfitToken(ship.loadoutId,from,to);
      for(const record of [ship.activeRetrofit,ship.retrofit])if(record?.fitId)record.fitId=renameOutfitToken(record.fitId,from,to);
    }
  }
}
// Item boosts (spec 19.1): a stored boost list is kept as saved. A Rare without one is a one-boost Rare. A Unique without one gets its boosts
// rolled from its id (deterministic), except while it is fitted: its ship id names the old outfit, so it stays main-only until unfitted.
export function refreshItemStats(item,mounted){
  if(item?.rarity===ELITE_RARITY){
    const refreshed=refreshEliteInstance(item);
    if(refreshed)Object.assign(item,refreshed);
    else Object.assign(item,{template:'unavailable-elite',tradeable:false});
    if(!refreshed || !Number.isFinite(item.eliteCooldownSeconds))delete item.eliteCooldownSeconds;
    return;
  }
  if(item?.sharedRewardRoll){Object.assign(item,normalizeSharedRewardItem(item));return;}
  const grade=item?.template==='hardware' && gradeOfOutfit(item.outfitId);
  if(grade)Object.assign(item,hardwareInstance(grade,item.id,item.affixes?{affixes:item.affixes}:{mode:grade.rarity==='Rare'||mounted?.has(item.id)?'legacy':'roll'}));
  else applySignature(item);
}
/** Refresh every item a seat holds (inventory, bonded storage, pending reward claims, escrow) and rename fit ids a refresh changed. */
export function refreshSeatItems(seat) {
  const bindings=[seat.account?.hardwareMounts,...(seat.account?.parkedShips??[]).map(ship=>ship.hardwareMounts)].flatMap(mounts=>Object.values(mounts??{}));
  const mounted=new Set(bindings.map(binding=>binding.itemId));
  const before=new Map((seat.account?.items||[]).filter(item=>mounted.has(item.id)).map(item=>[item.id,item.outfitId]));
  for(const item of seat.account?.items || []) refreshItemStats(item,mounted);
  renameFittedOutfits(seat,before);
  if(seat.account?.bondedStorage?.version===1)for(const item of seat.account.bondedStorage.items || []) refreshItemStats(item);
  for(const claim of seat.account?.rewardLedger?.pending || []) refreshItemStats(claim.item);
  refreshItemStats(seat.account?.tradeEscrow?.item);
}
let checkpointObserver;
/**
 * Install a function that receives the duration in ms of every save checkpoint, and its phases (diagnostic log only; no saved state):
 * {path:'behind'|'commit', payloadKB, buildMs, serializeMs, writeMs}. `writeMs` is the hand-off to the write-behind path, or for a commit
 * the wait until the database acknowledged it.
 */
export function observeCheckpoints(observer) {checkpointObserver=observer;}
export {observeCommits} from './commit-tracker.mjs';

/**
 * `write(payload,generation)` is the transactional write: it returns only once the payload is durable (callers roll back when it throws).
 * `behind` (optional) is the write-behind path for timer and progress checkpoints: { writeBehind(payload,generation), assertHealthy(),
 * needsRetry(), flush() }. Without it every checkpoint is written transactionally.
 *
 * Crash guarantee (review SRV-5): a settled trade, retrofit, replay, join, leave or seat change is stored before its caller sees success
 * and is never lost. Timer and progress checkpoints are written behind, at most one per second, so a crash loses at most a second or two
 * of non-transactional progress (pickups, mining, positions). Generation numbers grow with every checkpoint, so an older write-behind
 * payload can never overwrite a newer one.
 */
function sortieSave(name,saved,write,close,owned=false,active=new Map(),behind) {
  let closed = false;
  let restoredRegion;
  // Every load-time repair runs here, in order, over the whole payload (all seats, offline ones too): see save-migrations.mjs.
  const appliedMigrations = saved ? migrateSave(saved) : [];
  const memberships = new Map(Object.entries(saved?.memberships ?? {}));
  const seats = new Map(Object.entries(saved?.seats || {}));
  for (const seat of seats.values()) seat.publicHandle ??= randomUUID();
  const giftRows = new Map(Object.entries(saved?.gifts || {}));
  const gifts = createWingGifts(active,seats,giftRows,checkpoint);
  let lastMarker,lastProgressFrame=-Infinity,tickRetryFrame=0,membershipDirty=false,membershipTimer;
  function progressMarker(region) {
    return JSON.stringify([
      ...Array.from(region.values(),world => [world.objective.stage,world.objective.choice,
        world.objective.remaining,world.mining?.saveRevision,
        boardingTargets(world).map(target=>[target.id,target.boardingState]),
        savedShipBlasts(world).map(event=>event.id)]),
      ...Array.from(active.keys(),id => {
        const world = locate(region,id);
        const pilot = world?.pilots.get(id);
        return [id,world?.systemId,pilot?.portId,pilot?.loadoutId,pilot?.account?.portIntelRevision,pilot?.account?.tradeSeq,pilot?.account?.lastOrder,pilot?.account?.rewardLedger?.sequence,pilot?.account?.rewardLedger?.pending.length,pilot?.account?.credits,pilot?.account?.ore,
          // Progress that the 15 s timer no longer covers: item pickups/loot, storage, parked ships, escrow and pull.
          pilot?.account?.items?.length,pilot?.account?.bondedStorage?.items?.length,pilot?.account?.parkedShips?.length,
          pilot?.account?.tradeEscrow?.item?.id,pilot?.account?.pull?.order,pilot?.account?.pull?.ambition];
      }),
    ]);
  }
  // A plain 'remember' is saved with the next checkpoint or within a couple of seconds, not with its own full write (review SRV-7).
  function flushMembership() {
    clearTimeout(membershipTimer);membershipTimer=undefined;
    if (!membershipDirty || closed || !restoredRegion) return;
    try {checkpoint(restoredRegion);} catch (error) {membershipTimer=setTimeout(flushMembership,5000);membershipTimer.unref?.();}
  }

  function checkpointSeat(region,id,key) {
    const world = locate(region,id);
    if (!world) return;
    const pilot = world.pilots.get(id);
    seats.set(key,{
      ...seats.get(key),name:pilot.name,
      systemId:world.systemId,loadoutId:pilot.loadoutId,account:{...pilot.account},
      hireHold:!!(pilot.hireHold && pilot.account.hires?.length),
      miningCooldownTicks:Math.max(0,(pilot.miningReadyTick ?? 0)-world.tick),
      // A pilot on a hyperspace lane: the transit as it stands, so the same events follow on the same ticks.
      hyper:exportMember(region,pilot),
      lastPlayed:new Date().toISOString(),
      ...Object.fromEntries([...position,...condition].map(field => [field,pilot[field]])),
      // A pilot in a hyperspace ambush fight is flying in lane coordinates inside a temporary world: the saved position is the
      // gate pose the transit began from, and the fight is saved as an escape (exportMember).
      ...(pilot.hyper?.fight && pilot.hyper.fight.home),
      gateLayout:currentGateLayout,
    });
  }

  let latestSnapshot=saved,generation=0,checkpointCount=0,heldDue=false;
  // Async commit (commit-tracker.mjs): pending until a stored payload confirms it; a failed write is re-sent, never rewound live.
  const commits=createCommitTracker({behind,region:()=>restoredRegion,resend:region=>checkpoint(region),closed:()=>closed});
  // Diagnostic watchdog: every checkpoint's duration on the tick thread goes to the observer the host installed (diag-log.mjs), if any,
  // with its phases. `later` sends the payload to the write-behind path instead of waiting for the database.
  function checkpoint(region,later=false) {
    const start=performance.now(),phases={};
    checkpointCount++;
    try {return writeCheckpoint(region,later && behind,phases,start);}
    finally {try{checkpointObserver?.(performance.now()-start,phases);}catch{}}
  }
  function writeCheckpoint(region,deferTo,phases,start) {
    if (closed) return;
    for (const [id,key] of active) checkpointSeat(region,id,key);
    const worlds = Object.fromEntries(Array.from(region,([id,world]) => [id,{
      objective:world.objective,sites:world.sites,gateLayout:world.gateLayout??currentGateLayout,traffic:world.traffic,ambientTraffic:world.ambientTraffic,mining:world.mining,
      beltTickOffset:(world.beltTickOffset ?? 0)+world.tick,
      pendingBlasts:savedShipBlasts(world),
      raiders:world.raiders?.filter(ship=>!ship.destroyed),
      bountySequence:world.bountySequence,
      frontierEncounter:world.frontierEncounter,frontierSequence:world.frontierSequence,frontierClock:world.frontierClock,
      clash:world.clash,watchGrace:world.watchGrace,
      fleetWaves:world.fleetWaves?.map(wave=>({...wave,members:wave.members.map(craft=>({...craft,aggressor:null,alertSeconds:0}))})),
      marketRecovery:world.marketRecovery,marketRelief:world.marketRelief,
      soldConsignments:world.soldConsignments,marketStock:world.marketStock,missionPrices:world.missionPrices,missionStock:world.missionStock,customsBusySeconds:world.customsBusySeconds,civilianBulletin:world.civilianBulletin,
      targets:world.targets.map(target => ({...target,aggressor:null,responseDelay:0})),
    }]));
    const payload={version,appliedMigrations,worlds,hyper:exportRegionHyper(region),missionGraph:region.missionGraph,...(owned && {memberships:Object.fromEntries(memberships)}),seats:Object.fromEntries(seats),gifts:Object.fromEntries(giftRows),fullMomentum:region.fullMomentum===true,aimAssist:region.aimAssist!==false,testMode:region.testMode===true};
    const built=performance.now();
    try{
      const text=checkpointText(payload);
      const serialized=performance.now();
      const async=!deferTo && typeof behind?.commit==='function';
      const retry=commits.isRetry();
      Object.assign(phases,{path:deferTo?'behind':'commit',payloadKB:Math.round(text.length/1024),buildMs:built-start,serializeMs:serialized-built});
      try{
        if(deferTo)deferTo.writeBehind(text,++generation);
        else if(async){behind.commit(text,++generation);commits.committedAsync(generation);}
        else {write(text,++generation);commits.storedNow(generation);}
        if(retry)commits.retried(generation,deferTo?'behind':'commit');
      }
      finally{phases.writeMs=performance.now()-serialized;}
    }catch(error){if(error?.storageFatal)region.storageFatal=true;throw error;}
    latestSnapshot=payload;membershipDirty=false;
  }

  function summary(seat) {
    const world = restoredRegion?.get(seat.systemId);
    const berth = seat.portId && (world?.privatePort?.id===seat.portId ? world.privatePort : world?.sites.find(site=>site.id===seat.portId));
    return {
      id:seat.publicHandle,name:seat.name,loadoutId:seat.loadoutId,
      shipName:describeLoadout(seat.loadoutId,seat.account?.training?.ranks)?.hull.name,systemId:seat.systemId,portId:seat.portId ?? null,
      locationName:berth?.name ?? world?.name ?? systemNames[seat.systemId] ?? seat.systemId,lastPlayed:seat.lastPlayed ?? null,
    };
  }

  function legacy(sortieKey) {
    const seat = seats.get(saveSeatKey(sortieKey));
    return seat && !seat.owner ? seat : null;
  }
  // A pilot made for a playtest (tools/admin/playtest-save.mjs): `handover` and no owner. The first player who asks takes it over, and the mark goes.
  const handedOver = () => [...seats].find(([,seat])=>seat.handover===true && !seat.owner);

  function storeSeat(key,seat) {
    const before = seats.get(key);
    seats.set(key,seat);
    try {
      checkpoint(restoredRegion);
    } catch (error) {
      if (before) seats.set(key,before);
      else seats.delete(key);
      throw error;
    }
    return summary(seat);
  }

  return {
    name,
    roster:owned ? {
      remembers(device,now=Date.now()) {
        return (memberships.get(device)?.expires ?? 0) > now;
      },
      remembersHost(device,now=Date.now()) {
        const record=memberships.get(device);
        return record?.host===true && record.expires>now;
      },
      updateMembership(device,action,now=Date.now()) {
        const before = new Map(memberships);
        const coalesce = action === 'remember' || action === 'rememberHost';
        for (const [key,record] of memberships) {
          if (record.expires <= now || action === 'clear') memberships.delete(key);
        }
        if (action === 'forget') memberships.delete(device);
        if (action === 'remember' || action === 'rememberHost') {
          memberships.set(device,{expires:now + 30*24*60*60*1000,host:action==='rememberHost'});
        }
        if (coalesce) {
          membershipDirty = true;
          if (!membershipTimer) {membershipTimer = setTimeout(flushMembership,2000);membershipTimer.unref?.();}
          return;
        }
        try {
          checkpoint(restoredRegion);
        } catch (error) {
          memberships.clear();
          for (const [key,expires] of before) memberships.set(key,expires);
          throw error;
        }
      },
      list(owner,sortieKey) {
        const pilots = Array.from(seats.values()).filter(seat=>seat.owner===owner).map(summary);
        pilots.sort((left,right)=>(right.lastPlayed ?? '').localeCompare(left.lastPlayed ?? '') || left.name.localeCompare(right.name));
        const ready = !legacy(sortieKey) && handedOver();
        return {pilots,legacyAvailable:Boolean(legacy(sortieKey) || ready),...(ready && {readyPilot:ready[1].name})};
      },
      create(owner,name,loadoutId) {
        if ([...seats.values()].some(seat=>seat.owner===owner && seat.name.toLowerCase()===name.toLowerCase())) return null;
        if ([...seats.values()].filter(seat=>seat.owner===owner).length >= MAX_PILOTS_PER_OWNER) return {limit:'owner'};
        if (seats.size >= MAX_PILOTS_PER_CAMPAIGN) return {limit:'campaign'};
        const key = 'seat:'+randomBytes(32).toString('hex');
        return storeSeat(key,{owner,name,loadoutId,systemId:'epsilon',publicHandle:randomUUID(),gateLayout:currentGateLayout});
      },
      claim(owner,sortieKey) {
        const ready = !legacy(sortieKey) && handedOver();
        if (ready) {
          const {handover,...seat} = ready[1];
          return storeSeat(ready[0],{...seat,owner});
        }
        const key = saveSeatKey(sortieKey);
        const seat = seats.get(key);
        if (!seat || (seat.owner && seat.owner!==owner)) return null;
        if (seat.owner===owner) return summary(seat);
        return storeSeat(key,{...seat,owner});
      },
      authorize(owner,id) {
        for (const [seatKey,seat] of seats) {
          if (seat.owner===owner && seat.publicHandle===id) {
            return {seatKey,name:seat.name,loadoutId:seat.loadoutId};
          }
        }
        return null;
      },
    } : undefined,
    restore(region) {
      restoredRegion = region;
      absentParticipants.set(region,key=>{
        for(const world of worldsOf(region))for(const pilot of world.pilots.values()){
          if((pilot.legalId??pilot.id)===key)return pilot;
        }
        return seats.get(key);
      });
      if (!saved) return;
      for (const [id,world] of region) {
        if (!Object.hasOwn(saved.worlds,id)) continue;
        const stored = saved.worlds[id];
        if (!stored?.objective || !Array.isArray(stored.sites) || !Array.isArray(stored.traffic) || !Array.isArray(stored.targets)) {
          throw new Error('Invalid sortie world data.');
        }
        const targets=restorePrizeRunners(world.targets,stored.targets);
        // Gate locations belong to the current system layout. Saved mission sites remain available.
        const {pendingBlasts,...savedWorld}=stored;
        Object.assign(world,savedWorld,{targets,sites:[...stored.sites.filter(site=>site.kind!=='gate'),world.gate]});
        restoreShipBlasts(world,pendingBlasts);
        world.beltTickOffset=(stored.beltTickOffset ?? world.tick)-world.tick;
      }
      attachCustomsCheckpoint(region);
      region.missionGraph=structuredClone(saved.missionGraph);
      // The id counter survives a restart; ships rejoin their lanes from their seats.
      restoreRegionHyper(region,saved.hyper);
      region.fullMomentum=saved.fullMomentum===true;
      region.aimAssist=saved.aimAssist!==false;
      region.testMode=saved.testMode===true;
      applyCampaignZones(region);
    },
    join(region,id,key,name,loadoutId) {
      if ([...active.values()].includes(key)) return false;
      const stored = seats.get(key);
      const location = stored?.account && region.get(stored.systemId);
      const restorePosition = location && authorizedLocation(stored.account,location.permit);
      const world = restorePosition ? location : region.get('epsilon');
      if(stored){repairFittedOutfitIds(stored);retireNavLauncherMount(stored);returnRemovedMountWeapons(stored);repairRetrofitRecord(stored);settleInstalledAuxiliaries(stored);settleTransientSides(stored);}
      const fitId = stored ? stored.loadoutId : loadoutId;
      const savedRanks=stored?.account?.training?.ranks;
      const storedFit=describeLoadout(fitId,savedRanks);
      if (!world || !storedFit || (stored && !stored.account && !owned)) throw new Error('Invalid sortie pilot data.');
      if(stored){
        const activeRecord=stored.account?.activeRetrofit;
        const activePilot={loadoutId:fitId,hullId:storedFit.hullId,account:{...stored.account,hardwareMounts:stored.account?.hardwareMounts}};
        if(activeRecord ? !resolvePilotLoadout(activePilot) : hasRetrofitLoadoutMarker(fitId))
          throw new Error('Saved active retrofit state is inconsistent; the ship and equipment were left unchanged for recovery.');
        for(const ship of stored.account?.parkedShips??[]){
          const parkedFit=describeLoadout(ship.loadoutId,savedRanks);
          const parkedPilot={loadoutId:ship.loadoutId,hullId:parkedFit?.hullId,
            account:{...stored.account,activeShipId:ship.id,activeRetrofit:ship.retrofit,hardwareMounts:ship.hardwareMounts}};
          if(!parkedFit|| (ship.retrofit ? !resolvePilotLoadout(parkedPilot) : hasRetrofitLoadoutMarker(ship.loadoutId)))
            throw new Error('Saved parked retrofit state is inconsistent; the ship and equipment were left unchanged for recovery.');
        }
      }
      addPilot(world,id,name,fitId,savedRanks);
      const pilot = world.pilots.get(id);
      pilot.legalId=key;
      if (stored?.account) {
        const fields=restorePosition ? [...position,...condition] : condition;
        for (const field of fields) if (Object.hasOwn(stored,field)) pilot[field]=stored[field];
        pilot.miningReadyTick=world.tick+(stored.miningCooldownTicks ?? 0);
        pilot.hireHold=!!(stored.hireHold && stored.account.hires?.length);
        pilot.account = structuredClone(stored.account);
        const trainingRanks=pilot.account.training?.ranks;
        pilot.maxCapacitor=trainingCapacitorMax(pilot.account,storedFit);
        pilot.capacitor=clampCapacitor(pilot.capacitor,pilot.maxCapacitor);
        if(trainingRanks?.['shield-1']){
          const shieldMax=trainingShieldMax(storedFit,pilot.account);
          pilot.maxShield=shieldMax;
          pilot.shield=Math.max(0,Math.min(shieldMax,stored.shield??shieldMax));
        }
        pilot.account.activeShipId??='ship-'+key;
        pilot.account.activeShipGeneration??=0;
        // Keep the local ledger shared with rounds the previous seat already launched.
        if(stored.account.combatRecord)pilot.account.combatRecord=stored.account.combatRecord;
        if(stored.account.localHeat)pilot.account.localHeat=stored.account.localHeat;
        releaseEscrow(pilot.account);
      }else {pilot.account.activeShipId='ship-'+key;pilot.account.activeShipGeneration=0;}
      // A seat saved mid-transit goes back onto its lane. If the saved lane no longer validates the ship simply
      // stays at the gate it left from: a load never loses a pilot.
      // Hyperspace trips are not saved (owner 2026-12-04): a seat saved on the lane, by this version (a marker) or an older one (the whole
      // trip), loads parked at the gate of the system it left from.
      if(stored?.hyper && restorePosition)recoverDeparted(world,pilot);
      if(pilot.docked&&world.sites.find(site=>site.id===pilot.portId)?.destroyed){
        const safe=world.sites.find(site=>site.kind==='port'&&!site.destroyed);
        Object.assign(pilot,safe?{portId:safe.id,x:safe.x,y:safe.y,z:safe.z}:{docked:false,portId:null,...gatePoint(world.gate,0,0,-650)});
        pilot.account.receipt='Your previous berth was lost while you were away. '+(safe?'Recovery crews moved your ship to '+safe.name+'.':'Your ship is holding safely near the jumpgate.');
      }
      const previous=seats.get(key);
      seats.set(key,{...previous,name,publicHandle:previous?.publicHandle || randomUUID(),
        known:Array.from(new Set([...(previous?.known || []),...active.values()]))});
      for(const other of active.values()) {
        const entry=seats.get(other);
        if (!entry.known?.includes(key)) entry.known=[...(entry.known || []),key];
      }
      active.set(id,key);
      try {
        checkpoint(region);
      } catch (error) {
        active.delete(id);
        removePilot(world,id);
        throw error;
      }
      return true;
    },
    leave(region,id) {
      const key = active.get(id);
      if (!key) return;
      checkpointSeat(region,id,key);
      active.delete(id);
      checkpoint(region);
    },
    /**
     * `hold`: the host asks to keep this frame free of checkpoint work (it sent no snapshot this frame, or this tick already ran a
     * checkpoint). A due write-behind checkpoint then waits for the next call without `hold`, so a tick serializes the campaign at most
     * once and the host can place that work right after a snapshot has gone out (server tick stalls, diag 2026-12-02).
     */
    tick(region,frame,{hold=false}={}) {
      if (!active.size) return;
      // A payload that failed for good, or a commit unconfirmed past the limit, makes the storage fatal (checked every tick: flag reads).
      try {behind?.assertHealthy();} catch (error) {region.storageFatal=true;commits.fail(error);throw error;}
      if (frame < tickRetryFrame) return;
      // Progress is noticed by comparing a marker, which is built every MARKER_FRAMES ticks (it is an allocation-heavy JSON string).
      // A change saves at most once per PROGRESS_DEBOUNCE_FRAMES, on the write-behind path; the timer saves every 15 s.
      const timer = frame % CHECKPOINT_TIMER_FRAMES === 0;
      let marker, changed = false;
      if (timer || lastMarker === undefined || frame % MARKER_FRAMES === 0) {
        marker = progressMarker(region);
        changed = marker !== lastMarker && frame - lastProgressFrame >= PROGRESS_DEBOUNCE_FRAMES;
      }
      // Marker changes save soon (progress). The timer only refreshes positions and slow-moving world state: a 2.8 MB write every
      // second stalled the host 80-95 ms (owner 2026-11-28), so it runs every 15 s. Leaving and joining still save immediately.
      if (!(timer || changed || heldDue || (behind?.needsRetry() ?? false))) return;
      if (hold) {heldDue = true;return;}
      heldDue = false;
      // A failed (non-fatal) write is retried every 5 seconds, not every tick; the error still reaches the host's log.
      try {checkpoint(region,true);} catch (error) {if (!error?.storageFatal) tickRetryFrame = frame+150;throw error;}
      // A held checkpoint runs on a frame that did not read the marker: read it now, so the saved state is what it is compared with.
      lastMarker = marker ?? progressMarker(region);
      lastProgressFrame = frame;
    },
    /** How many checkpoints have run (the host compares it across a tick to keep a tick to one checkpoint). */
    get checkpointCount() {return checkpointCount;},
    /** True while a commit waits for the database to confirm it (the client shows the action as saving). */
    get commitPending() {return commits.pending;},
    /** How long the oldest unconfirmed commit has waited, in ms (0 when none). */
    get commitWaitMs() {return commits.waitMs;},
    /** The generation of the newest commit; pass it to settled() to wait for that commit. */
    get committedGeneration() {return commits.committed;},
    /**
     * Resolves once the newest commit so far (or `upTo`) is stored; rejects with the storage-fatal error if it never will be. For async
     * callers that must answer only after the write (the HTTP pilot roster). The tick never awaits it.
     */
    settled(upTo) {return commits.settled(upTo);},
    /** Region-phase migrations (they need live entities and the mission catalog). Call after restore() once the catalog is known. */
    migrateRegion(region,definitions) {
      for (const id of migrateRegion(region,definitions)) if (!appliedMigrations.includes(id)) appliedMigrations.push(id);
    },
    snapshot(region){checkpoint(region);return structuredClone(latestSnapshot);},
    commit:checkpoint,
    gifts,
    close() {
      if (closed) return;
      if (membershipDirty) {try {flushMembership();} catch {}}
      clearTimeout(membershipTimer);
      commits.stop();
      // Everything handed to the write-behind path is stored before the storage closes.
      try {behind?.flush();} catch {}
      closed = true;
      return close();
    },
  };
}

/**
 * A campaign over caller-supplied storage: `write` (blocking), `behind` (write-behind and async commit, see sortieSave) and `close`.
 * For tests that stand in a slow or failing database.
 */
export function openStorageCampaign(name,{saved,write,behind,close=()=>{},owned=false}) {
  return sortieSave(name,saved,write,close,owned,undefined,behind);
}

/** An owned (pilot roster) campaign over a caller-supplied write function, with no database. For tests of roster behaviour. */
export function openMemoryPilotCampaign(name,saved,write) {
  return sortieSave(name,saved,write,()=>{},true);
}

export function freshWorldSnapshot(testMode=false){
  let payload;
  const save=sortieSave('new-world',undefined,text=>{payload=JSON.parse(text);},()=>{},true);
  const region=createRegion();region.testMode=testMode;
  save.restore(region);save.commit(region);save.close();
  return payload;
}
