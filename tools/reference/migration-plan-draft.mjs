// Draft/reference compiler only. Not connected to the migration CLI or DB.
import { createHash } from 'node:crypto';

const NAME = /^[a-z][a-z0-9_]{0,47}$/;
const TYPES = new Map([['text', 'text'], ['integer', 'integer'], ['boolean', 'boolean']]);
const SYSTEM_COLUMNS = new Set(['ctid','tableoid','xmin','cmin','xmax','cmax']);

function record(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError('Expected plain record');
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || own.some(key => typeof key !== 'string' || !keys.includes(key))) throw new TypeError('Unexpected or missing field');
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) throw new TypeError('Accessors are not supported');
  }
}

function identifier(value) {
  if (typeof value !== 'string' || !NAME.test(value) || value.startsWith('pg_') || value === 'b5_schema_migrations') throw new TypeError('Invalid identifier');
  return `"${value}"`;
}

// Input must be JSON-derived; this does not parse JSON or detect duplicate keys.
// Array order is significant. Output SQL is illustrative and must not be executed.
export function compileMigrationPlanDraft(document) {
  record(document, ['version', 'operations']);
  if (document.version !== 1 || !Array.isArray(document.operations) || document.operations.length < 1 || document.operations.length > 32) throw new TypeError('Invalid plan');
  const tableNames = new Set();
  const statements = [];
  for (const operation of document.operations) {
    record(operation, ['kind', 'table', 'columns']);
    if (operation.kind !== 'create_table' || !Array.isArray(operation.columns) || operation.columns.length < 1 || operation.columns.length > 32) throw new TypeError('Unsupported operation');
    const table = identifier(operation.table);
    if (tableNames.has(operation.table)) throw new TypeError('Duplicate table');
    tableNames.add(operation.table);
    const columnNames = new Set();
    const columns = [];
    for (const column of operation.columns) {
      record(column, ['name', 'type', 'nullable']);
      const name = identifier(column.name);
      if (SYSTEM_COLUMNS.has(column.name)) throw new TypeError('System column name is reserved');
      const type = TYPES.get(column.type);
      if (!type || typeof column.nullable !== 'boolean' || columnNames.has(column.name)) throw new TypeError('Invalid or duplicate column');
      columnNames.add(column.name);
      columns.push(`${name} ${type}${column.nullable ? '' : ' NOT NULL'}`);
    }
    statements.push(`CREATE TABLE "public".${table} (${columns.join(', ')});`);
  }
  const bytes = JSON.stringify({ format: 'b5-migration-plan-draft-v1', statements });
  return { statements, sha256: createHash('sha256').update(bytes, 'utf8').digest('hex') };
}
