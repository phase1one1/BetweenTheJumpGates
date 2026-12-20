// The simulation steps at a fixed rate (the server calls tickRegion at 30 Hz). Game timers that
// must follow simulated time, not the wall clock, derive from the world tick with these helpers.
export const TICK_HZ=30;
// Milliseconds of simulated time for a world (tests may build worlds without a tick counter).
export const worldClockMs=world=>Math.round((world?.tick??0)*1000/TICK_HZ);
