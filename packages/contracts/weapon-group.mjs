// Checked representation mapping only; does not authorize a weapon action.
export function weaponGroupToIndex(group) {
  if (group === null) return null;
  if (!Number.isInteger(group) || group < 1 || group > 4) throw new RangeError('Invalid wire weapon group');
  return group - 1;
}

export function indexToWeaponGroup(index) {
  if (index === null) return null;
  if (!Number.isInteger(index) || index < 0 || index > 3) throw new RangeError('Invalid weapon group index');
  return index + 1;
}
