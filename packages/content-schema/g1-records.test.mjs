import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(await read('./content-id.v1.schema.json'));
const validate = ajv.compile(await read('./g1-records.v0.schema.json'));
const provenance = () => ({ tier: 'inspired', note: 'Original draft fixture', sourceRecordIds: [] });
const records = () => ({
  hull: { recordType: 'hull', schemaVersion: 0, contentVersion: 'fixture.0', id: 'ship.human.meridian_light_freighter', displayName: 'Meridian light freighter', provenance: provenance(), factionId: 'faction.earth', role: 'light_freighter', dryMassKg: 60000, cargo: { maxMassKg: 50000, maxVolumeM3: 80 }, hull: { integrity: 1200, armorRating: 20 }, powerBusMaxW: 50000000, driveEnvelopeMaxMps: 1100, slots: [{ id: 'reactor', kind: 'reactor', maxSize: 2 }, { id: 'drive', kind: 'drive', maxSize: 2 }], mounts: [], assetId: 'asset.ship.human.meridian', collisionId: 'collision.ship.human.meridian', defaultLoadoutId: 'loadout.human.meridian_trader', acquisition: { minimumStanding: 0, licenseIds: ['license.civilian_pilot'] } },
  reactor: { recordType: 'reactor', schemaVersion: 0, contentVersion: 'fixture.0', id: 'outfit.human.fusion_reactor_mk1', provenance: provenance(), kind: 'reactor', massKg: 5000, size: 2, outputW: 30000000, essentialReserveW: 5000000, capacitorJ: 40000000, capacitorChargeMaxW: 5000000, capacitorDischargeMaxW: 10000000, thermal: { heatPerSecond: 4, maxHeat: 100 }, assetId: 'asset.outfit.human.reactor_mk1' },
  drive: { recordType: 'drive', schemaVersion: 0, contentVersion: 'fixture.0', id: 'outfit.human.drive_mk1', provenance: provenance(), kind: 'drive', massKg: 5000, size: 2, ratedInputW: 20000000, ratedForwardThrustN: 2000000, reverseThrustFraction: 0.6, lateralThrustFraction: 0.35, supportedSpeedMps: 900, thrustCurve: { kind: 'power', exponent: 1 }, speedCurve: { kind: 'power', exponent: 0.5 }, angularAccelerationRadS2: 0.8, maxAngularSpeedRadS: 1.2, thermal: { heatPerSecondAtRated: 10, maxHeat: 100 }, assetId: 'asset.outfit.human.drive_mk1' },
  loadout: { recordType: 'loadout', schemaVersion: 0, contentVersion: 'fixture.0', id: 'loadout.human.meridian_trader', provenance: provenance(), hullId: 'ship.human.meridian_light_freighter', installed: [{ slotId: 'reactor', outfitId: 'outfit.human.fusion_reactor_mk1' }, { slotId: 'drive', outfitId: 'outfit.human.drive_mk1' }], powerAllocation: { engines: 0.5, defenses: 0.2, weapons: 0.3 }, weaponGroups: [], ammo: [] }
});

// Test-only relationship oracle: these checks are NOT an authorizing compiler.
function illustrativeRelationships(r, registry) {
  const { hull, reactor, drive, loadout } = r;
  const all = Object.values(r);
  if (all.some((x) => !validate(x))) return false;
  if (new Set(all.map((x) => x.id)).size !== all.length) return false;
  const externals = [hull.factionId, hull.assetId, hull.collisionId, ...hull.acquisition.licenseIds, reactor.assetId, drive.assetId];
  if (externals.some((id) => !registry.has(id))) return false;
  if (loadout.hullId !== hull.id || hull.defaultLoadoutId !== loadout.id) return false;
  const slots = new Map(hull.slots.map((s) => [s.id, s]));
  const mounts = new Map(hull.mounts.map((m) => [m.id, m]));
  if (slots.size !== hull.slots.length || mounts.size !== hull.mounts.length) return false;
  const outfits = new Map([reactor, drive].map((item) => [item.id, item]));
  const used = new Set();
  for (const assignment of loadout.installed) {
    const location = assignment.slotId !== undefined ? `slot:${assignment.slotId}` : `mount:${assignment.mountId}`;
    if (used.has(location)) return false;
    used.add(location);
    const outfit = outfits.get(assignment.outfitId);
    if (!outfit || assignment.slotId === undefined) return false; // Other outfits and mounted weapons are out of scope.
    const slot = slots.get(assignment.slotId);
    if (!slot || slot.kind !== outfit.kind || outfit.size > slot.maxSize) return false;
  }
  if (!used.has('slot:reactor') || !used.has('slot:drive')) return false;
  if (drive.ratedInputW > hull.powerBusMaxW || drive.supportedSpeedMps > hull.driveEnvelopeMaxMps) return false; // Draft fixture policy only.
  if (Math.abs(Object.values(loadout.powerAllocation).reduce((a, b) => a + b, 0) - 1) > 1e-12) return false;
  if (loadout.weaponGroups.some((group) => group.mountIds.some((id) => !mounts.has(id)))) return false;
  return true;
}
const externalIds = () => new Set(['faction.earth', 'asset.ship.human.meridian', 'collision.ship.human.meridian', 'license.civilian_pilot', 'asset.outfit.human.reactor_mk1', 'asset.outfit.human.drive_mk1']);

test('four deliberately adapted G1 draft record shapes validate', () => {
  for (const record of Object.values(records())) assert.equal(validate(record), true, JSON.stringify(validate.errors));
  assert.equal(illustrativeRelationships(records(), externalIds()), true);
});

test('verbatim-style incomplete spec snippets do not pass draft record requirements', () => {
  for (const record of Object.values(records())) {
    delete record.recordType; delete record.contentVersion;
    assert.equal(validate(record), false);
  }
  const reactor = records().reactor; delete reactor.provenance;
  assert.equal(validate(reactor), false);
});

test('record shapes reject unknown fields, bad units/ranges, curves and assignment shape', () => {
  const cases = [
    (r) => { r.hull.extra = true; },
    (r) => { r.hull.dryMassKg = -1; },
    (r) => { r.drive.ratedInputW = 0; },
    (r) => { r.drive.lateralThrustFraction = 2; },
    (r) => { r.drive.speedCurve.exponent = 0; },
    (r) => { r.reactor.outputW = Number.NaN; },
    (r) => { r.loadout.installed[0].mountId = 'nose_a'; },
    (r) => { r.loadout.weaponGroups = [{ group: 0, mountIds: ['nose_a'] }]; },
    (r) => { r.hull.provenance.tier = 'wiki'; },
    (r) => { r.hull.provenance.tier = 'screen'; },
    (r) => { r.drive.supportedSpeedMps = 1000000001; }
  ];
  for (const mutate of cases) { const r = records(); mutate(r); assert.equal(Object.values(r).every((x) => validate(x)), false); }
});

test('independent draft relationship examples catch shape-valid incomplete or incompatible references', () => {
  const cases = [
    (r, registry) => { registry.delete(r.hull.assetId); },
    (r) => { r.loadout.hullId = 'ship.unknown'; },
    (r) => { r.loadout.installed[0].outfitId = 'outfit.unknown'; },
    (r) => { r.drive.size = 3; },
    (r) => { r.drive.ratedInputW = 60000000; },
    (r) => { r.loadout.installed.push({ slotId: 'drive', outfitId: r.drive.id }); },
    (r) => { r.loadout.powerAllocation.engines = 1; },
    (r) => { r.loadout.weaponGroups = [{ group: 1, mountIds: ['missing'] }]; }
  ];
  for (const mutate of cases) { const r = records(); const registry = externalIds(); mutate(r, registry); assert.equal(illustrativeRelationships(r, registry), false); }
});

test('shape-only records do not purport to be a complete playable pack', () => {
  const r = records();
  assert.equal(r.loadout.weaponGroups.length, 0);
  assert.equal(r.hull.mounts.length, 0);
  assert.equal('weapons' in r || 'ammoDefinitions' in r || 'assetManifest' in r, false);
});
