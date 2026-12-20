// Flight-side scene rules (owner 2026-12-03): a pilot in flight is never asked to retry, and an ending card is a debrief at the mission giver's berth.
// Pure helpers so the client and its tests share one rule. Retrying a failed step lives in the Journal only.

// The rows that may open as a non-modal hail panel in flight: comms scenes only. A landing scene (a debrief included) waits for the berth.
export const hailedRows=scenes=>scenes.filter(row=>row.scene?.kind==='comms');

// The actions the flight panel draws for the active mission: never the answers (those are cards) and never a retry.
const NOT_IN_FLIGHT=new Set(['abandon','leave','accept','choose','retryStep']);
export const flightPanelActions=row=>(row?.actions||[]).filter(action=>!NOT_IN_FLIGHT.has(action.action));

// A scene card draws the answers only; "Try again" is in the Journal.
export const sceneCardAnswers=row=>(row?.actions||[]).filter(action=>action.action==='choose');

// A debrief for a failed step the pilot can still retry says where (owner 2026-12-03): answering settles the failure for good.
export const debriefRetryHint=row=>row?.scene?.debrief&&(row.actions||[]).some(action=>action.action==='retryStep'&&action.enabled!==false)
  ?'Not ready to accept this? Try again from the Journal (N) before you answer.':'';
