// Input must be a bounded ordinary JSON loadout, already validated against
// the schema/version declaring these fields, and unchanged since validation.
// This does not validate or resolve references.
export function g1LoadoutReferenceFields(loadout) {
  const fields = [{path:'/hullId', id:loadout.hullId, field:'hullId'}];
  loadout.installed.forEach((entry, index) => {
    fields.push({path:`/installed/${index}/outfitId`, id:entry.outfitId, field:'outfitId'});
  });
  loadout.ammo.forEach((entry, index) => {
    fields.push({path:`/ammo/${index}/ammoId`, id:entry.ammoId, field:'ammoId'});
  });
  return fields;
}
