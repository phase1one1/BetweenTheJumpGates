/** Drive the pinned Colyseus clock and its elapsed-time timers from a monotonic source. */
export function useMonotonicRoomClock(clock) {
  const wallOrigin = Date.now();
  const monotonicOrigin = performance.now();
  // Preserve the epoch-shaped currentTime that Colyseus uses for message throttling.
  clock.now = () => wallOrigin + (performance.now() - monotonicOrigin);
  // Switch the baseline without resetting elapsed time or disturbing delayed events.
  clock.currentTime = clock.now();
}
