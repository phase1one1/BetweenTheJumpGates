// Draft source/registry review check; does not grant travel permissions.
import { mapGalaxySource } from '../../packages/content-schema/galaxy-mapping.mjs';
import { parseStrictJsonDraft } from '../../packages/content-schema/strict-json-draft.mjs';
import { readBoundedFile } from '../../packages/content-schema/bounded-read.mjs';
try {
  const source = parseStrictJsonDraft(await readBoundedFile(new URL('../../content/systems/launch40.json', import.meta.url)));
  const registry = mapGalaxySource(source);
  console.log(`Draft registry validated: ${registry.systems.length} systems and ${registry.routes.length} routes; runtime access not verified.`);
} catch (error) {
  console.error(`Draft registry invalid: ${error.message}`);
  process.exitCode = 1;
}
