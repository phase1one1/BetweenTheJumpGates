// Keep package metadata diagnostics independent of services and installations.
export function describePackageManagerPin(text) {
  let value;
  try { value = JSON.parse(text); } catch { return 'unavailable (invalid package.json)'; }
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      (value.packageManager !== undefined && typeof value.packageManager !== 'string')) {
    return 'unavailable (invalid package.json)';
  }
  if (value.packageManager === undefined) return 'not declared';
  // Only print a bounded, structured version; never echo arbitrary metadata.
  const match = /^(npm|pnpm|yarn)@(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-([0-9A-Za-z.-]{1,64}))?(?:\+sha(224|256|384|512)\.([0-9a-fA-F]{1,128}))?$/.exec(value.packageManager);
  const digestLength = {224:56, 256:64, 384:96, 512:128};
  if (!match || (match[6] && match[7].length !== digestLength[match[6]])) return 'unavailable (invalid packageManager)';
  return `${match[1]}@${match[2]}.${match[3]}.${match[4]}${match[5] ? ' (prerelease)' : ''}${match[6] ? ' (integrity declared)' : ''}`;
}
