// Proposed deterministic inventory digest for review only, not a content compiler.
import { createHash } from 'node:crypto';

export function inventoryDigest(entries) {
  if (!Array.isArray(entries) || entries.length > 10000) throw new Error('invalid inventory');
  for (let i=0; i<entries.length; i++) {
    if (!Object.hasOwn(entries,i)) throw new Error('sparse inventory');
  }
  const seen = new Set();
  const rows = entries.map(entry => {
    if (!entry || Object.keys(entry).sort().join(',') !== 'path,sha256') throw new Error('invalid entry');
    const {path,sha256} = entry;
    if (typeof path !== 'string' || path.length > 512 || !/^[a-z0-9._/-]+$/.test(path) ||
        path.split('/').length > 64 || path.split('/').some(part => !part || part.length > 255 || part === '.' || part === '..' || part.endsWith('.') ||
          /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/.test(part))) throw new Error('invalid path');
    if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error('invalid hash');
    if (seen.has(path)) throw new Error('duplicate path');
    seen.add(path);
    return `${path}\t${sha256}\n`;
  }).sort();
  // A single inventory cannot describe both a file and a descendant file.
  for (const path of seen) {
    const parts = path.split('/');
    for (let i=1; i<parts.length; i++) {
      if (seen.has(parts.slice(0,i).join('/'))) throw new Error('file and descendant conflict');
    }
  }
  return createHash('sha256').update('b5-pack-inventory-v0\n','utf8').update(rows.join(''),'utf8').digest('hex');
}
