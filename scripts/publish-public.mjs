// Write the public copy of the project: the files of one commit, without its history,
// private working notes, personal details or the unlicensed soundtrack.
//
// Usage: node scripts/publish-public.mjs <empty-or-existing-public-checkout> [revision]
//
// It replaces every file in that folder except .git, then checks the result and exits
// non-zero if anything private is left. It never commits or uploads: review the folder first.
// Personal details are read from this PC when it runs, so none are written in this file.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [folder, revision = 'main'] = process.argv.slice(2);
if (!folder) { console.error('Usage: node scripts/publish-public.mjs <public-folder> [revision]'); process.exit(2); }
const target = resolve(folder);
if (!relative(root, target).startsWith('..') || !relative(target, root).startsWith('..')) {
  console.error('Choose a folder outside this project.'); process.exit(2);
}
if (existsSync(target) && readdirSync(target).length && !existsSync(join(target, '.git'))) {
  console.error('That folder has files but is not a git checkout; nothing was changed.'); process.exit(2);
}
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 2 ** 30 });

// Two files under docs/reviews are read by the game's tests, and the sound library by the game itself.
const keep = /^docs\/reviews\/(quest-guide\.html$|evidence\/(sound-library\/|sound-inventory\/sound-levels\.json$))/;
const leaveOut = [
  /^docs\/(reviews|plans)\//,
  /^docs\/(progress-report\.html|status-archive\.md)$/,
  /^docs\/(agent-handoff|claude-code-handoff|agent-playtest)/,
  /^assets\/source\/(ports|cockpits|planets)\/.*\.png$/, // masters; the game loads the versions in apps/client
  /^tools\/validation\/archive\//,
  /^apps\/client\/music\/recorded\/.*\.ogg$/, // no licence to share; the game plays its Original music instead
];
const files = git('ls-tree', '-r', '-z', '--name-only', revision).toString().split('\0').filter(Boolean)
  .filter(path => keep.test(path) || !leaveOut.some(rule => rule.test(path)));

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const user = userInfo().username;
const clean = text => text
  .replace(new RegExp(`([\\\\/]Users[\\\\/]+)${escape(user)}\\b`, 'gi'), '$1<you>')
  .replace(/\b192\.168\.50\.\d{1,3}\b/g, '<your-PC-LAN-IP>')
  .replace(/^(\*\*Updated:\*\* [\d-]+), America\/\w+/gm, '$1');

// PNG files may carry a signing record (caBX) and text notes; neither affects the picture.
function cleanPng(bytes) {
  const parts = [bytes.subarray(0, 8)];
  for (let at = 8; at < bytes.length;) {
    const end = at + 12 + bytes.readUInt32BE(at), type = bytes.toString('latin1', at + 4, at + 8);
    if (!['caBX', 'tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type)) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return Buffer.concat(parts);
}

mkdirSync(target, { recursive: true });
for (const name of readdirSync(target)) if (name !== '.git') rmSync(join(target, name), { recursive: true });

const author = git('config', 'user.email').toString().trim();
const emails = new Set(git('log', '--format=%ae%n%ce', revision).toString().split('\n').filter(Boolean));
emails.add(author); emails.delete('noreply@anthropic.com');
const secret = [
  ['account path', new RegExp(`Users[\\\\/]+${escape(user)}\\b|C--Users-${escape(user)}\\b`, 'i')],
  ['PC name', new RegExp(`\\b${escape(hostname())}\\b`, 'i')],
  ['email', new RegExp([...emails].map(escape).join('|'), 'i')],
  ['home network address', /\b192\.168\.50\.\d/],
  ['private chat link', /claude\.ai\/(?:code|chat|artifact|public)\//],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API token', /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16})\b/],
];
const problems = [];
let total = 0;
for (const path of files) {
  let bytes = git('show', `${revision}:${path}`);
  const binary = bytes.subarray(0, 8000).includes(0);
  if (path.endsWith('.png')) bytes = cleanPng(bytes);
  else if (!binary) {
    const text = bytes.toString('utf8');
    // Leave files that are not valid UTF-8 exactly as they are.
    if (Buffer.from(text).equals(bytes)) bytes = Buffer.from(clean(text));
  }
  const text = bytes.toString('latin1');
  for (const [label, pattern] of secret) if (pattern.test(text)) problems.push(`${label}: ${path}`);
  const out = join(target, path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
  total += bytes.length;
}
console.log(`${files.length} files, ${(total / 1e6).toFixed(0)} MB written to ${target}`);
if (problems.length) {
  console.error(`Private details remain; do not upload:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('No private details found.');
