import {open} from 'node:fs/promises';

// Draft pre-parser helper. It limits bytes read, not path trust, filesystem
// authorization, read time, file stability, symlink behavior or aggregate pack size.
// Keep in sync with strict-json-draft's provisional byte cap until W0 is frozen.
export const DRAFT_MAX_FILE_BYTES = 1_048_576;
const CHUNK = 65_536;

// Does not close the caller-owned handle. Reads from its current position.
export async function readBoundedHandle(handle, maxBytes = DRAFT_MAX_FILE_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > DRAFT_MAX_FILE_BYTES) throw new RangeError('Invalid provisional byte limit');
  const buffer = Buffer.allocUnsafe(maxBytes + 1);
  let used = 0;
  while (used < buffer.length) {
    const requested = Math.min(CHUNK,buffer.length - used);
    const result = await handle.read(buffer,used,requested,null);
    if (!Number.isInteger(result?.bytesRead) || result.bytesRead < 0 || result.bytesRead > requested) throw new Error('Invalid read result');
    if (result.bytesRead === 0) break;
    used += result.bytesRead;
  }
  if (used > maxBytes) throw new RangeError('File exceeds byte limit');
  return Buffer.from(buffer.subarray(0,used));
}

// Opens read-only and closes on success or failure. No path security claim.
export async function readBoundedFile(path, maxBytes = DRAFT_MAX_FILE_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > DRAFT_MAX_FILE_BYTES) throw new RangeError('Invalid provisional byte limit');
  const handle = await open(path,'r');
  try { return await readBoundedHandle(handle,maxBytes); }
  finally { await handle.close(); }
}
