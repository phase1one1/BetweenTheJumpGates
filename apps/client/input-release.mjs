// Window lost focus or the page was hidden: every key the pilot may still be holding is released, and the host is told straight away.
// Before 2026-12-01 only `physical` was cleared, so `held` kept feeding thrust from the 90 ms input timer until the pilot pressed the key again (CLI-1).
export function releaseInput({physical,clearHeld,release,send}) {
  physical.clear();
  release();
  clearHeld();
  send();
}
