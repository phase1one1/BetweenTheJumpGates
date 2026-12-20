// Starts, steers and stops the living system behind the pilot menu (home-view-worker.mjs). The page never runs the simulation.
// Every worker message carries the session and the request (which pilot and hull) it belongs to; anything older is ignored.
// Nothing here touches the HUD, audio or comms: it only hands filtered snapshots to renderer.update.
// The canvas alone fades: it is hidden until the first view and while another pilot's system is prepared, and dips to black for each
// change of shot. With reduced motion it only cuts. If no view comes within GIVE_UP_MS the still view is shown. The menu is plain DOM.
export const STILL_VIEW = Object.freeze({pilots: [], shots: [], sites: [], targets: [], objective: {}});
export const GIVE_UP_MS = 5500, FADE_IN_MS = 600, FADE_OUT_MS = 400; // FADE_OUT_MS fits inside FADE_SECONDS (home-shots.mjs)

export function createHomeMenu({
  renderer, canvas, onError = () => {}, now = () => performance.now(),
  makeWorker = () => new Worker(new URL('./home-view-worker.mjs', import.meta.url), {type: 'module'}),
  doc = globalThis.document, setTimer = setTimeout, clearTimer = clearTimeout,
  reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
}) {
  let worker, session = 0, request = 0, choice = null, failed = false, frames = 0, stats = null, startedAt = 0, firstViewMs = null, giveUp = 0;
  let shotId = null, hidden = false, systemId = null, shots = 0;
  const still = () => renderer.update({...STILL_VIEW}, null);
  const onVisibility = () => worker?.postMessage({type: doc.hidden ? 'pause' : 'resume'});

  function setOpacity(value, ms) {
    hidden = value === '0';
    if (!canvas) return;
    canvas.style.transition = ms && !reducedMotion() ? `opacity ${ms}ms ease` : 'none';
    canvas.style.opacity = value;
  }
  function hideCanvas() {
    setOpacity('0', 0);
    clearTimer(giveUp);
    giveUp = setTimer(() => reveal(0), GIVE_UP_MS);
  }
  function reveal(ms) {
    clearTimer(giveUp);
    setOpacity('', ms);
  }

  function stop() {
    session++;
    doc.removeEventListener('visibilitychange', onVisibility);
    reveal(0);
    shotId = null;
    if (!worker) return;
    worker.onmessage = worker.onerror = null;
    try { worker.postMessage({type: 'stop'}); } catch { /* already gone */ }
    worker.terminate();
    worker = undefined;
    still(); // clear the menu traffic before anything else is drawn
  }

  function fail(error) {
    const had = !!worker;
    stop();
    if (!had) still();
    failed = true;
    onError(error);
  }

  function show(view) {
    const shot = view.menuView;
    frames++; systemId = view.systemId;
    renderer.update(view, null);
    if (firstViewMs === null) firstViewMs = now() - startedAt;
    const id = shot?.shot.id ?? 0;
    if (id !== shotId) { shotId = id; shots++; reveal(FADE_IN_MS); }
    else if (shot?.ending && !hidden && !reducedMotion()) setOpacity('0', FADE_OUT_MS);
  }

  /** Show the system for this roster row (null for a new pilot) behind this hull. With no row at all it only warms the simulation up. */
  function start(row, hullId = choice?.hullId) {
    const next = {row: row ?? null, hullId, key: row === undefined ? '' : [row?.id, row?.systemId, row?.portId, hullId].join('|')};
    if (worker && next.key === choice?.key) return;
    const type = worker ? 'pilot' : 'start';
    choice = next;
    if (failed || !renderer) return;
    try {
      if (!worker) {
        const mine = ++session;
        worker = makeWorker();
        worker.onmessage = event => {
          const message = event.data;
          if (mine !== session || !worker || message?.session !== mine) return;
          if (message.type === 'error') { fail(new Error('Menu simulation stopped: ' + message.message)); return; }
          if (message.type !== 'view' || message.request !== request || !choice.key) return;
          stats = message.stats;
          show(message.view);
        };
        worker.onerror = event => { if (mine === session) fail(new Error('Menu simulation worker failed: ' + (event?.message || 'unknown'))); };
        startedAt = now(); firstViewMs = null;
        doc.addEventListener('visibilitychange', onVisibility);
      }
      shotId = null;
      hideCanvas();
      worker.postMessage({type, session, request: ++request, row: next.row, hullId, reduced: reducedMotion()});
      if (type === 'start' && doc.hidden) worker.postMessage({type: 'pause'});
    } catch (error) { fail(error); }
  }

  return {
    start,
    stop,
    /** Diagnostics: is a worker alive, views drawn, shots shown, the system on screen, its last tick cost, ms from start to the first view. */
    info: () => ({running: !!worker, session, frames, shots, shotId, systemId, stats, failed, firstViewMs}),
  };
}
