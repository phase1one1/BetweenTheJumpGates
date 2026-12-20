// Async commit tracking (owner 2026-12-02: the tick never waits on PostgreSQL), used by sortie-save.mjs.
// A commit is applied at once and stays pending until a stored payload at or after its generation confirms it (that payload holds its
// state, whether it was the commit itself or a later write-behind payload). Nothing is rewound while the host runs: a write that fails
// for certain is sent again after the failure gate's backoff; the third failure in a row, an unknown outcome or ACK_WAIT_MS without
// confirmation is storage fatal, and the last stored payload, which has none of the unconfirmed actions, is what the restart loads.

/** At most this many unconfirmed commit times are kept (a pending commit is fatal after ACK_WAIT_MS anyway). */
export const MAX_TRACKED_COMMITS = 600;
const WATCH_MS = 250;

export const storageFatalError = () => Object.assign(new Error('The pilot campaign could not be saved. Restart the host to reopen it.'),{storageFatal:true});

let commitObserver;
/**
 * Install a function that receives async-commit events (diagnostic log only): {event:'retry'|'confirmed'|'fatal', path, generation,
 * commits, attempts, ms}. `retry`: a failed write's state was sent again; `confirmed`: a stored payload (path 'commit' or 'behind')
 * confirmed `commits` pending commits, the oldest after `ms`; `fatal`: a commit will never be confirmed. `attempts` counts the sends.
 */
export function observeCommits(observer) {commitObserver=observer;}
const notify=record=>{try{commitObserver?.(record);}catch{/* diagnostics never break saving */}};

/**
 * behind: the storage ({commit, onStored, assertHealthy, needsRetry}); region(): the live region (storageFatal is set on it);
 * resend(region): checkpoint again (re-sends a failed write); closed(): true once the save closed.
 */
export function createCommitTracker({behind,region,resend,closed,now=()=>performance.now()}) {
  let committed=0,confirmed=0,waiters=[],times=[],attempts=0,fatalLogged=false,watch;
  const oldestMs=()=>times.length?now()-times[0].at:0;
  const stop=()=>{clearInterval(watch);watch=undefined;};
  function confirm(stored) {
    confirmed=Math.max(confirmed,stored);
    const done=times.filter(entry=>entry.generation<=confirmed);
    if(done.length)notify({event:'confirmed',path:done.some(entry=>entry.generation===stored)?'commit':'behind',generation:stored,
      commits:done.length,attempts:attempts+1,ms:now()-done[0].at});
    times=times.filter(entry=>entry.generation>confirmed);
    if(confirmed>=committed){attempts=0;stop();}
    const ready=waiters.filter(waiter=>waiter.generation<=confirmed);
    waiters=waiters.filter(waiter=>waiter.generation>confirmed);
    for(const waiter of ready)try{waiter.resolve();}catch{}
  }
  /** The storage is fatal: waiting callers are told, and the unconfirmed commits are logged once. */
  function fail(error) {
    stop();
    if(committed>confirmed&&!fatalLogged){
      fatalLogged=true;
      notify({event:'fatal',path:'commit',generation:committed,commits:times.length,attempts:attempts+1,ms:oldestMs()});
    }
    const all=waiters;waiters=[];for(const waiter of all)try{waiter.reject(error);}catch{}
  }
  const failLive=error=>{const live=region();if(live)live.storageFatal=true;fail(error);};
  // While a commit is pending, a light timer (not the tick: an empty room stops ticking) re-sends a failed write once the backoff allows
  // and turns a commit unconfirmed past ACK_WAIT_MS into storage fatal.
  function watchPending() {
    if(watch||closed())return;
    watch=setInterval(()=>{
      if(closed()||confirmed>=committed){stop();return;}
      try{behind.assertHealthy();}catch(error){failLive(error);return;}
      const live=region();
      if(behind.needsRetry?.()&&live)try{resend(live);}catch(error){if(error?.storageFatal)failLive(error);}
    },WATCH_MS);
    watch.unref?.();
  }
  behind?.onStored?.(confirm);
  return {
    /** Ask before sending a payload: true when it re-sends the state of a failed write while commits wait (it holds them). */
    isRetry:()=>committed>confirmed && !!behind?.needsRetry?.(),
    /** An async commit of `generation` was sent. */
    committedAsync(generation) {
      committed=generation;watchPending();
      times.push({generation,at:now()});if(times.length>MAX_TRACKED_COMMITS)times.splice(0,times.length-MAX_TRACKED_COMMITS);
    },
    /** A blocking write of `generation` returned: it is stored. */
    storedNow(generation) {committed=generation;confirm(generation);},
    /** A payload that re-sent a failed write went out (path 'commit' or 'behind'). */
    retried(generation,path) {attempts++;notify({event:'retry',path,generation,commits:times.length,attempts:attempts+1,ms:oldestMs()});},
    fail,
    stop,
    get pending() {return committed>confirmed;},
    get waitMs() {return committed>confirmed?oldestMs():0;},
    get committed() {return committed;},
    settled(upTo=committed) {
      if (upTo<=confirmed) return Promise.resolve();
      if (region()?.storageFatal) return Promise.reject(storageFatalError());
      return new Promise((resolve,reject)=>waiters.push({generation:upTo,resolve,reject}));
    },
  };
}
