// Limited review helper for recognized G1 reference fields, not a content compiler.
import { fileURLToPath } from 'node:url';
import { parseStrictJsonDraft } from '../../packages/content-schema/strict-json-draft.mjs';
import { readBoundedFile } from '../../packages/content-schema/bounded-read.mjs';
import { isContentId } from '../../packages/contracts/content-id.mjs';

const fields = new Set(['factionId', 'assetId', 'collisionId', 'defaultLoadoutId', 'hullId', 'outfitId', 'weaponId', 'ammoId']);
const pluralFields = new Set(['licenseIds']);
export function reviewReferences(documents) {
  const ids = new Set(), refs = new Set();
  for (const doc of documents) {
    if (!isContentId(doc?.id) || ids.has(doc.id)) throw new Error('Invalid or duplicate document ID');
    ids.add(doc.id);
    const stack = [doc];
    while (stack.length) {
      const value = stack.pop();
      if (!value || typeof value !== 'object') continue;
      if (Array.isArray(value)) { stack.push(...value); continue; }
      for (const [key, child] of Object.entries(value)) {
        if (fields.has(key)) { if (!isContentId(child)) throw new Error(`Invalid reference ${key}`); refs.add(child); }
        else if (pluralFields.has(key)) {
          if (!Array.isArray(child) || child.some(id => !isContentId(id))) throw new Error(`Invalid references ${key}`);
          child.forEach(id => refs.add(id));
        } else if (child && typeof child === 'object') stack.push(child);
      }
    }
  }
  return [...refs].filter(id => !ids.has(id)).sort();
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = new URL('../../content/fixtures/g1/', import.meta.url);
  const names = ['ship.meridian.json', 'outfit.reactor.json', 'outfit.drive.json', 'loadout.meridian.json'];
  const documents = await Promise.all(names.map(async name => parseStrictJsonDraft(await readBoundedFile(new URL(name, base)))));
  const unresolved = reviewReferences(documents);
  if (unresolved.length) { console.error(`Incomplete draft; unresolved recognized references:\n${unresolved.join('\n')}`); process.exitCode = 1; }
  else console.log('Recognized references resolved; schema, sockets, fit and pack acceptance still require separate validation.');
}
