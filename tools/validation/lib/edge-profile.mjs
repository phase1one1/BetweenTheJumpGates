// A fresh Edge profile that does not count as a failed Windows sign-in.
// Shortly after the start, Edge checks whether the Windows password is blank by signing in with an empty one, and keeps the answer in the
// profile. With a new profile for every launch each run cost one failed sign-in, and ten of them within ten minutes locked the owner's
// account. The answer holds until the password changes, so a new profile gets it beforehand: "not blank", with the date the password was set.
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const EPOCH_1601_S = 11644473600;// Edge counts microseconds from 1601
let passwordSet;// microseconds, or null when Windows does not say

function readPasswordSet() {
  if (process.platform !== 'win32') return null;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "([ADSI]\"WinNT://./$env:USERNAME,user\").PasswordAge.Value"], {encoding: 'utf8', windowsHide: true, timeout: 15000});
  const age = Number.parseFloat(r.stdout);
  return Number.isFinite(age) && age >= 0 ? String(Math.round((Date.now() / 1000 - age + EPOCH_1601_S) * 1e6)) : null;
}

/** Put the answer into the profile folder (created if missing) before Edge first starts with it. Returns the folder. */
export function seedEdgeProfile(dir) {
  mkdirSync(dir, {recursive: true});
  passwordSet ??= readPasswordSet();
  if (passwordSet) {
    // `wx`: a profile that has been used already keeps its own state.
    try { writeFileSync(join(dir, 'Local State'), JSON.stringify({password_manager: {os_password_blank: false, os_password_last_changed: passwordSet}}), {flag: 'wx'}); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  return dir;
}

/** A new temporary profile folder, ready for --user-data-dir. */
export const newEdgeProfile = (prefix) => seedEdgeProfile(mkdtempSync(join(tmpdir(), prefix)));
