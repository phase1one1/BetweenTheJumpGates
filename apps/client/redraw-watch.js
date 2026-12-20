// Any screen that rebuilds its DOM calls noteRedraw('screen-name') once per rebuild. main.js points the sink at the diagnostic
// watchdog (diag-watchdog.js), which records a "churn" line when one screen rebuilds more than 5 times a second for 2 s.
// A screen with no sink (tests, the server build) does nothing. Never throws.
let sink=null;
export function setRedrawSink(fn){sink=typeof fn==='function'?fn:null;}
export function noteRedraw(screen,detail){try{sink?.(screen,detail);}catch{}}
