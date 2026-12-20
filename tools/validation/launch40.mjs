import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Review fixture, not a runtime authorization or content schema.
const expectedEdges = '1-2 2-3 3-4 2-9 8-9 6-8 5-6 6-7 9-10 1-13 13-14 11-14 11-12 14-15 15-16 3-20 20-21 17-21 17-18 18-19 4-26 25-26 24-25 22-24 22-23 3-31 30-31 27-30 27-28 29-30 1-35 32-35 32-33 32-34 23-36 36-37 19-38 10-39 39-40 2-35 9-13 3-14 20-31 25-30 9-41 28-41'.split(' ').sort();
const requirements = {37:'personal_vorlon_main_story',38:'personal_shadow_main_story',39:'personal_technomage_token',40:'personal_technomage_token'};
// Ordered key, ID, map label and source tier from specification 32.2.
const roster = [
  ['epsilon','Epsilon','R'], ['new_harbor','Ross 128','I'], ['wayfarer','Tau Ceti','I'], ['riftwatch','Sector 14','R'],
  ['sol','Sol','R'], ['proxima','Proxima','R'], ['arcturus','Deneb','R'], ['carthage_reach','Orion','R'],
  ['meridian_spur','Vega','R'], ['farpoint_relay','Procyon','I'], ['centauri_prime','Centauri Prime','R'], ['ragesh','Ragesh','R'],
  ['vesari_gate','Beta Hydri','I'], ['selari_crossing','Delta Pavonis','I'], ['crestfall_estate','Gamma Pavonis','I'], ['silaris_foundry','Capella','I'],
  ['narn','Narn','R'], ['gorash','Gorash','R'], ['sigma_957','Sigma 957','R'], ['kar_desh_belt','Ventari','R'],
  ['gthar_approach','Quadrant 14','R'], ['minbar','Minbar','R'], ['valens_passage',"Valen's Passage",'I'], ['luminous_reach','Sigma Draconis','I'],
  ['teshar_gate','Psi Draconis','I'], ['silent_spire','Sector 83','R'], ['zhabar','Zhabar','R'], ['zagros','Zagros','R'],
  ['green_anvil','Fendamir','R'], ['split_crest','Krindar','R'], ['thorn_pass',"D'Grn",'R'], ['brakir','Brakir','R'],
  ['markab','Markab','R'], ['vreetan','Vreetan','R'], ['copper_exchange','Mokafa','R'], ['vorlon_approach','Vorlon Approach','I'],
  ['vorlon_homeworld','Vorlon Homeworld','R'], ['zhadum',"Z'ha'dum",'R'], ['outer_veil','The Rim','R'], ['silent_archive','Ikarra','R'],
  ['coriana','Coriana','R']
];
const edgeKey = (a,b) => [a,b].sort((x,y) => x-y).join('-');

// Small model of node-gated travel; not server access control or discovery logic.
export function reachableWithPermissions(data, permissions = []) {
  const permitted = new Set(permissions), seen = new Set([1]), queue = [1];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of data.edges) {
      if (!Array.isArray(edge) || edge.length !== 2 || !edge.every(Number.isInteger)) continue;
      const [a,b] = edge;
      const next = a === queue[i] ? b : b === queue[i] ? a : null;
      const required = data.entryRequirements?.[next];
      if (next !== null && !seen.has(next) && (!required || permitted.has(required))) {
        seen.add(next); queue.push(next);
      }
    }
  }
  return seen;
}

// Verify the fixture's policy declarations and reachable branches. This is a
// content review model, not an implementation of runtime authorization.
export function validateAccessGates(data) {
  const errors = [];
  const gates = data?.entryRequirements;
  if (!gates || typeof gates !== 'object' || Array.isArray(gates)) return ['Missing entry requirements'];
  for (const [key,value] of Object.entries(requirements)) {
    if (gates[key] !== value) errors.push(`Missing access requirement for ${key}`);
  }
  for (const key of Object.keys(gates)) {
    if (!Object.hasOwn(requirements, key)) errors.push(`Unexpected access requirement for ${key}`);
  }
  if (!Array.isArray(data.edges)) return [...errors, 'Missing edges'];
  const ordinary = reachableWithPermissions(data);
  if ([37,38,39,40].some(k => ordinary.has(k)) || ordinary.size !== 37) errors.push('Unpermitted or unreachable ordinary route');
  const mage = reachableWithPermissions(data, ['personal_technomage_token']);
  if (!mage.has(39) || !mage.has(40) || mage.has(37) || mage.has(38)) errors.push('Technomage branch access is inconsistent');
  const vorlon = reachableWithPermissions(data, ['personal_vorlon_main_story']);
  const shadow = reachableWithPermissions(data, ['personal_shadow_main_story']);
  if (!vorlon.has(37) || vorlon.has(38) || !shadow.has(38) || shadow.has(37)) errors.push('Patron access is inconsistent');
  return errors;
}

export function validateGalaxy(data) {
  const errors = [];
  const fail = message => errors.push(message);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['Invalid fixture'];
  if (data.id !== 'galaxy.free_captain.launch40' || data.schemaVersion !== 1) fail('Invalid fixture identity/version');
  if (!Array.isArray(data.systems) || data.systems.length !== 41) return ['Expected 41 systems'];
  const keys = new Set(), ids = new Set();
  for (const s of data.systems) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) { fail('Invalid system record'); continue; }
    if (!Number.isInteger(s.key) || s.key < 1 || s.key > 41 || keys.has(s.key)) fail(`Invalid or duplicate key ${s.key}`);
    if (typeof s.id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(s.id) || ids.has(s.id)) fail(`Invalid or duplicate id ${s.id}`);
    if (typeof s.name !== 'string' || !s.name.trim() || typeof s.role !== 'string' || !s.role.trim()) fail(`Missing name or role: ${s.key}`);
    if (!['R','I'].includes(s.source)) fail(`Invalid source tier: ${s.key}`);
    const expected = roster[s.key - 1];
    if (expected && (s.id !== expected[0] || s.name !== expected[1] || s.source !== expected[2])) fail(`Roster mapping differs at ${s.key}`);
    keys.add(s.key); ids.add(s.id);
  }
  if (data.systems.filter(s => s?.source === 'R').length !== 30) fail('Expected 30 reference anchors');
  errors.push(...validateAccessGates(data));
  if (!Array.isArray(data.edges)) return [...errors, 'Missing edges'];
  const edges = new Set(), adjacency = new Map([...keys].map(k => [k, []]));
  for (const edge of data.edges) {
    if (!Array.isArray(edge) || edge.length !== 2 || !keys.has(edge[0]) || !keys.has(edge[1]) || edge[0] === edge[1]) { fail(`Invalid edge ${JSON.stringify(edge)}`); continue; }
    const [a,b] = edge, k = edgeKey(a,b);
    if (edges.has(k)) fail(`Duplicate edge ${k}`);
    edges.add(k); adjacency.get(a).push(b); adjacency.get(b).push(a);
  }
  if (JSON.stringify([...edges].sort()) !== JSON.stringify(expectedEdges)) fail('Edges differ from the specified baseline');
  function distances(start, blocked = new Set()) {
    const result = new Map([[start,0]]), queue = [start];
    for (let i = 0; i < queue.length; i++) for (const next of adjacency.get(queue[i]) ?? []) {
      if (!blocked.has(next) && !result.has(next)) { result.set(next, result.get(queue[i])+1); queue.push(next); }
    }
    return result;
  }
  if (distances(1).size !== 41) fail('Baseline graph is disconnected');
  if ((distances(37).get(38) ?? 0) < 12) fail('Ancient homeworlds are fewer than 12 hops apart');
  if (distances(39).get(40) !== 1) fail('Archive must be adjacent to the haven branch');
  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const fixture = JSON.parse(await readFile(new URL('../../content/systems/launch40.json', import.meta.url), 'utf8'));
  const errors = validateGalaxy(fixture);
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log('Launch galaxy fixture: 41 nodes, 46 exact edges, connected, restricted nodes declared.');
}
