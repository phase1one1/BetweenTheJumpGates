// Worker-side write queue for the campaign save (review SRV-5). The host's tick thread posts full checkpoints here.
//
// Two kinds of write arrive, each carrying a generation number that only grows:
//  - transactional: has a `signal` (a SharedArrayBuffer). The host blocks on it until the write is durable.
//  - write-behind: no signal. The host does not wait; the result comes back as a message {ack:generation,result}.
//
// Ordering rules:
//  - Every checkpoint is the whole campaign, so only the newest matters. A queued (not yet started) write-behind payload is replaced
//    by any newer payload (latest wins). A transactional payload also drops every queued write-behind payload, which it supersedes.
//  - A payload older than the newest generation already written is never written (an old payload must not overwrite a newer one).
//  - A barrier message completes after everything queued before it, then acknowledges (used before closing).
// Result codes: 1 saved; 2 failed for certain (nothing was written); 3 uncertain (the write may or may not have landed).
export const RESULT_SAVED = 1, RESULT_FAILED = 2, RESULT_UNCERTAIN = 3;

export function createWriteQueue({perform,after,reply}) {
  let items = [], running = false, newest = 0;
  const acknowledge = (item,result) => {
    if (item.signal) {
      const status = new Int32Array(item.signal);
      Atomics.store(status,0,result);
      Atomics.notify(status,0);
    } else reply({ack:item.generation,result});
  };
  async function run() {
    if (running) return;
    running = true;
    try {
      while (items.length) {
        const item = items.shift();
        if (item.kind === 'barrier') { acknowledge(item,RESULT_SAVED); continue; }
        if (item.generation < newest) { acknowledge(item,RESULT_SAVED); continue; }   // superseded by a newer write already stored
        let result = RESULT_FAILED;
        try { result = await perform(item.payload); } catch { result = RESULT_UNCERTAIN; }
        if (result === RESULT_SAVED) newest = Math.max(newest,item.generation);
        acknowledge(item,result);
        if (result === RESULT_SAVED) { try { await after?.(); } catch { /* housekeeping never affects saving */ } }
      }
    } finally { running = false; }
  }
  return {
    push(message) {
      if (message.kind === 'write') {
        // The write-behind payloads still waiting are older than this one: drop them.
        items = items.filter(item => item.kind !== 'write' || item.signal);
      }
      items.push(message);
      run();
    },
    get newestGeneration() { return newest; },
  };
}
