import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

export const FATAL_AFTER_FAILURES = 3;
export const ACK_WAIT_MS = 9000;
const fatalError = () => Object.assign(new Error('The pilot campaign could not be saved to PostgreSQL. Restart the host to reopen it.'),{storageFatal:true});

// Failure accounting for the write path (review SRV-2). A write that failed for certain (nothing was stored) is retried with backoff:
// the caller gets an ordinary error, rolls its change back and the host keeps running. After FATAL_AFTER_FAILURES consecutive failures
// the storage is declared fatal. Calls made while backing off are refused at once without touching the database.
export function createFailureGate({now=()=>Date.now(),baseMs=1000,maxMs=15000}={}) {
  let failures = 0, retryAt = 0;
  return {
    /** Throws a retryable error while the backoff window is open. */
    check() {
      if (now() < retryAt) throw Object.assign(new Error('The pilot campaign could not be saved yet; the host is retrying.'),{storageRetry:true});
    },
    /** A certain failure: throws the fatal error on the third in a row, otherwise a retryable one. */
    failed() {
      failures++;
      if (failures >= FATAL_AFTER_FAILURES) throw fatalError();
      retryAt = now() + Math.min(baseMs * 2 ** (failures-1),maxMs);
      throw Object.assign(new Error('The pilot campaign could not be saved yet; the host will retry.'),{storageRetry:true});
    },
    saved() { failures = 0; retryAt = 0; },
    get failures() { return failures; },
  };
}

/**
 * The host side of a save worker (review SRV-5). Two ways to write, both full checkpoints carrying a generation number that only grows:
 *  - write(payload,generation): transactional. Blocks the caller until the worker has stored it (retrofit commits, exchange settlement,
 *    replay, join, leave, seat creation). A settled trade or retrofit is therefore never lost.
 *  - writeBehind(payload,generation): timer and progress checkpoints. Posts the payload and returns at once; the worker stores it
 *    later. Only the newest waiting payload is kept (latest wins), and a payload older than one already stored is never written, so a
 *    transactional commit can never be overwritten by an older write-behind payload.
 * Crash safety: a crash loses at most the write-behind progress since the last stored checkpoint (a second or two), never a
 * transactional commit. Failures of a write-behind payload come back as an ack: the same failure gate counts them (backoff, fatal after
 * FATAL_AFTER_FAILURES in a row, or at once when the outcome is unknown) and the host re-sends the state after the backoff.
 * `worker` needs only postMessage, on('message'), on('error'), on('exit') and terminate().
 */
export function createWriteChannel(worker,{gate=createFailureGate(),ackWaitMs=ACK_WAIT_MS,now=()=>performance.now()}={}) {
  let closed = false, failed = false, fatal = false, retryWanted = false, unflushed = false, termination, savedGeneration = 0, counter = 0;
  // Committed payloads not yet confirmed (async commit): generation and when it was sent. A stored payload confirms every commit at or
  // below its generation (it holds their state). The oldest unconfirmed commit past ackWaitMs makes the storage fatal, as the blocking
  // write did.
  let pending = [], storedListener;
  const stored = generation => {
    pending = pending.filter(item => item.generation > generation);
    try { storedListener?.(generation); } catch { /* a listener never breaks the channel */ }
  };
  worker.on('error',()=>{ failed = true; });
  worker.on('exit',()=>{ failed = true; });
  const close = () => {
    if (!closed) {
      closed = true;
      termination = worker.terminate();
    }
    return termination;
  };
  const die = () => { fatal = true; close(); return fatalError(); };
  const settle = signal => {
    const status = new Int32Array(signal);
    return Atomics.wait(status,0,0,ackWaitMs) === 'timed-out' ? 0 : Atomics.load(status,0);
  };
  // Results of write-behind payloads.
  const onMessage = message => {
    if (!message || message.ack === undefined) return;
    if (message.result === 1) { savedGeneration = Math.max(savedGeneration,message.ack); gate.saved(); stored(savedGeneration); return; }
    if (message.ack < savedGeneration) return;               // an older payload that a newer stored checkpoint already replaced
    if (message.result === 2) {
      retryWanted = true;
      try { gate.failed(); } catch (error) { if (error.storageFatal) die(); }
    } else die();                                             // outcome unknown
  };
  return {
    attach() { worker.on('message',onMessage); },
    /** Transactional write; blocks until the database acknowledges it. */
    write(payload,generation=Math.max(savedGeneration,counter)+1) {
      counter = Math.max(counter,generation);
      if (!failed && !closed && !fatal) {
        gate.check();
        const signal = new SharedArrayBuffer(4);
        worker.postMessage({kind:'write',payload,generation,signal});
        const result = settle(signal);
        if (result === 1) { savedGeneration = Math.max(savedGeneration,generation); gate.saved(); stored(savedGeneration); return; }
        // Nothing was stored: retry later, fatal only on the third failure in a row.
        if (result === 2) { try { gate.failed(); } catch (error) { if (error.storageFatal) die(); throw error; } }
      }
      // The worker died, or the write's outcome is unknown (no acknowledgement, or a connection lost mid-write).
      throw die();
    },
    /** Write-behind: returns without waiting. Throws when the storage is already fatal or backing off. */
    writeBehind(payload,generation) {
      this.assertHealthy();
      gate.check();
      counter = Math.max(counter,generation);
      unflushed = true;
      retryWanted = false;
      worker.postMessage({kind:'write',payload,generation});
    },
    /**
     * Async commit: posts the payload and returns at once; the tick never waits for the database. The commit is confirmed when a payload
     * at or after its generation is stored (onStored). Throws at once when the storage is fatal or backing off (the caller rolls back).
     */
    commit(payload,generation) {
      this.assertHealthy();
      gate.check();
      counter = Math.max(counter,generation);
      unflushed = true;
      retryWanted = false;
      pending.push({generation,at:now()});
      worker.postMessage({kind:'write',payload,generation});
    },
    /** Receives the newest stored generation after every successful write. */
    onStored(listener) { storedListener = listener; },
    /** Throws the fatal error if an earlier payload failed for good, or a commit has waited past the acknowledgement limit. */
    assertHealthy() {
      if (fatal || failed || closed) throw die();
      if (pending.length && now()-pending[0].at > ackWaitMs) throw die();
    },
    /** True while a commit waits for its confirmation. */
    get commitPending() { return pending.length > 0; },
    /** True after a write-behind payload failed (not fatally) and has not been sent again. */
    needsRetry() { return retryWanted; },
    /** Waits until every queued write has finished (before closing). Never throws. */
    flush() {
      if (!unflushed || failed || closed || fatal) return;
      unflushed = false;
      const signal = new SharedArrayBuffer(4);
      try { worker.postMessage({kind:'barrier',signal}); settle(signal); } catch { /* closing anyway */ }
    },
    close,
  };
}

export async function openPostgresSortie(connectionString,campaign) {
  const worker = new Worker(new URL('./sortie-postgres-worker.mjs',import.meta.url),{
    workerData:{connectionString,campaign},execArgv:[],
  });
  const channel = createWriteChannel(worker);
  try {
    const [response] = await once(worker,'message',{signal:AbortSignal.timeout(15000)});
    if (response.error) throw new Error(response.error);
    channel.attach();
    return {
      saved:response.saved,
      write:channel.write,
      behind:channel,
      close:()=>{ channel.flush(); return channel.close(); },
    };
  } catch (error) {
    await channel.close();
    if (error.message?.startsWith('This pilot campaign') || error.message?.startsWith('Could not open the PostgreSQL')) throw error;
    throw new Error('Could not start the PostgreSQL pilot save worker.');
  }
}
