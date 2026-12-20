// Draft compatibility-diagnostic helper only; not a production importer contract.
// The caller supplies the specific import result, never a scene-global lookup.
export function findImportedNode(imported, name) {
  if (!imported || typeof imported !== 'object' || typeof name !== 'string' || name.length === 0) throw new TypeError('Import result and nonempty node name required');
  const meshes = imported.meshes, transforms = imported.transformNodes;
  if (!Array.isArray(meshes) || !Array.isArray(transforms)) throw new TypeError('Import result must include node arrays');
  // A loader may expose the same object through both lists; count identity once.
  const matches = [...new Set([...meshes, ...transforms])].filter(node => node && typeof node === 'object' && node.name === name);
  if (matches.length !== 1) throw new Error(`Expected one imported node named ${name}; found ${matches.length}`);
  return matches[0];
}
