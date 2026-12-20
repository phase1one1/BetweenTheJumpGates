// End-to-end CLI fixture with a fake pg package; no database connection is made.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const source = dirname(fileURLToPath(import.meta.url));

test('CLI blocks nonempty migrations before importing or connecting the driver', async () => {
  const root = await mkdtemp(join(tmpdir(), 'b5-migration-cli-test-'));
  const db = join(root, 'scripts', 'db');
  const migrations = join(db, 'migrations');
  const pg = join(root, 'node_modules', 'pg');
  await mkdir(migrations, { recursive: true });
  await mkdir(pg, { recursive: true });
  for (const file of ['cli.mjs', 'core.mjs']) await copyFile(join(source, file), join(db, file));
  await writeFile(join(pg, 'package.json'), JSON.stringify({ type: 'module', exports: './index.mjs' }));
  await writeFile(join(pg, 'index.mjs'), `import { appendFileSync } from 'node:fs';
appendFileSync(process.env.B5_CLI_TEST_MARKER, 'import\\n');
export class Client { async connect() { appendFileSync(process.env.B5_CLI_TEST_MARKER, 'connect\\n'); throw new Error('mock connection stopped'); } async end() {} }
`);
  const marker = join(root, 'driver.log');
  const env = { ...process.env, DATABASE_URL: 'postgresql://u:secret@127.0.0.1/b5_dev', B5_TEST_DATABASE_URL: 'postgresql://u:secret@127.0.0.1/b5_test_fixture', B5_CLI_TEST_MARKER: marker };
  const run = command => spawnSync(process.execPath, [join(db, 'cli.mjs'), command], { cwd: root, env, encoding: 'utf8', timeout: 10000 });

  await writeFile(join(migrations, '0001_unsafe.sql'), 'CREATE TABLE fixture (id integer); COMMIT;');
  for (const command of ['migrate:dev', 'migrate:test']) {
    const result = run(command);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Nonempty migrations are disabled/);
    assert.doesNotMatch(result.stderr, /secret/);
  }
  await assert.rejects(readFile(marker), { code: 'ENOENT' });

  // Filename and symlink errors must also stop before importing the driver.
  await rename(join(migrations, '0001_unsafe.sql'), join(root, 'retained-unsafe-fixture'));
  const invalid = join(migrations, 'invalid.sql');
  await writeFile(invalid, 'SELECT 1');
  const invalidResult = run('migrate:dev');
  assert.equal(invalidResult.status, 1);
  assert.match(invalidResult.stderr, /Invalid migration filename/);
  await assert.rejects(readFile(marker), { code: 'ENOENT' });
  await rename(invalid, join(root, 'retained-invalid-fixture'));
  if (process.platform !== 'win32') {
    await symlink(join(root, 'retained-unsafe-fixture'), join(migrations, '0001_symlink.sql'));
    const symlinkResult = run('migrate:dev');
    assert.equal(symlinkResult.status, 1);
    assert.match(symlinkResult.stderr, /regular non-symlink/);
    await assert.rejects(readFile(marker), { code: 'ENOENT' });
  }

  // An empty migration list is also a no-op before import and connection.
  const emptyRoot = await mkdtemp(join(tmpdir(), 'b5-migration-cli-empty-test-'));
  const emptyDb = join(emptyRoot, 'scripts', 'db');
  const emptyPg = join(emptyRoot, 'node_modules', 'pg');
  await mkdir(join(emptyDb, 'migrations'), { recursive: true });
  await mkdir(emptyPg, { recursive: true });
  for (const file of ['cli.mjs', 'core.mjs']) await copyFile(join(source, file), join(emptyDb, file));
  for (const file of ['package.json', 'index.mjs']) await copyFile(join(pg, file), join(emptyPg, file));
  for (const command of ['migrate:dev', 'migrate:test']) {
    const empty = spawnSync(process.execPath, [join(emptyDb, 'cli.mjs'), command], { cwd: emptyRoot, env, encoding: 'utf8', timeout: 10000 });
    assert.equal(empty.status, 0, empty.stderr);
    assert.match(empty.stdout, /database was not contacted/);
  }
  await assert.rejects(readFile(marker), { code: 'ENOENT' });

  // create:test remains distinct; its fake driver proves import/connection
  // would have been recorded. The mock never opens a network socket.
  const create = spawnSync(process.execPath, [join(emptyDb, 'cli.mjs'), 'create:test'], { cwd: emptyRoot, env, encoding: 'utf8', timeout: 10000 });
  assert.equal(create.status, 1);
  assert.match(create.stderr, /mock connection stopped/);
  assert.equal(await readFile(marker, 'utf8'), 'import\nconnect\n');
});
