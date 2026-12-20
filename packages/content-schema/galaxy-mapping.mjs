// Draft review mapping; explicitly not a content compiler or authorization.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateGalaxy } from '../../tools/validation/launch40.mjs';

const ajv = new Ajv2020({strict:true});
const readSchema = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const checkSource = ajv.compile(readSchema('./galaxy-source.v1.schema.json'));
const checkRegistry = ajv.compile(readSchema('./galaxy-registry.v1.schema.json'));

export function mapGalaxySource(source) {
  if (!checkSource(source)) throw new Error(`Invalid source shape: ${ajv.errorsText(checkSource.errors)}`);
  const semanticErrors = validateGalaxy(source);
  if (semanticErrors.length) throw new Error(`Invalid source semantics: ${semanticErrors.join('; ')}`);
  const byKey = new Map(source.systems.map(system => [system.key, `system.${system.id}`]));
  if (byKey.size !== source.systems.length) throw new Error('Duplicate system map key');
  const registry = {
    schemaVersion: 1,
    galaxyId: source.id,
    systems: source.systems.map(s => ({
      id: byKey.get(s.key), mapKey: s.key, label: s.name, sourceClass: s.source,
      role: s.role, entryRequirement: source.entryRequirements[String(s.key)] ?? null
    })),
    routes: source.edges.map(([from,to]) => {
      if (!byKey.has(from) || !byKey.has(to)) throw new Error('Unknown route endpoint');
      return {from:byKey.get(from), to:byKey.get(to)};
    })
  };
  if (!checkRegistry(registry)) throw new Error(`Invalid mapped registry: ${ajv.errorsText(checkRegistry.errors)}`);
  return registry;
}
