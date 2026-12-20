// Synthetic fixture helpers; no I/O or database access.
const PHASES = new Set(['input', 'scratch', 'client_versions', 'source_identity', 'restore_identity', 'backup', 'manifest', 'post_backup_identity', 'restore', 'restored_rows', 'corrupt_control']);
export function fixturePhase(phase) { return PHASES.has(phase) ? phase : 'unclassified'; }
export function fixtureRestoreArgs(database, archive) {
  if (typeof database !== 'string' || !/^b5_test_restore_[a-f0-9]{16}(?![\s\S])/.test(database) || typeof archive !== 'string' || !archive) throw new TypeError('Invalid synthetic restore target');
  return ['--no-owner', '--no-privileges', '--exit-on-error', '--dbname', database, archive];
}
