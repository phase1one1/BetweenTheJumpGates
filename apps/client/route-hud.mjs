// Pure text for the route strip, the gate label and the staging notice. No DOM, so it can be tested.

const jumpsText=count=>count+' '+(count===1?'jump':'jumps');

// "Next: Tau Ceti · 4 jumps to Narn". Nothing when there is no course.
export function routeStripText(course) {
  if(!course?.destinationName)return '';
  const next=course.next?.name;
  if(!next)return 'Course: '+course.destinationName;
  return 'Next: '+next+' · '+jumpsText(Math.max(1,course.jumpsRemaining ?? 1))+' to '+course.destinationName;
}

// What the autopilot is doing, in one short line. `pilot` is this ship's snapshot entry.
export function routeStatusText(course,pilot,jumping) {
  if(jumping)return '';
  const stage=pilot?.gateStage;
  if(!stage)return course?(pilot?.docked?'Course set · launch to begin':course.auto===false?'Course paused · Shift+X to jump':'Course set'):'';
  // Every hop is automatic once a course is set: nothing to confirm.
  const assist=autopilotAssistNote(pilot);
  if(stage.staged)return 'Staged · jumping'+(assist?' · '+assist:'');
  return 'Flying to the gate to jump · steer to take the helm'+(assist?' · '+assist:'');
}

// The helm flies assisted while the autopilot holds it, even when the pilot is in drift mode; the pilot's own
// setting comes back the moment the helm is released.
export function autopilotAssistNote(pilot) {
  return pilot?.gateStage && pilot.flightAssist===false && !pilot.fullMomentum?'Autopilot: flight assist engaged':'';
}

// The label on or beside the gate: where this gate leads for this pilot. The course wins over the dropdown.
export function gateLabelText({course,selectedName,stage}) {
  if(stage?.destinationName)return 'To '+stage.destinationName;
  if(course?.next?.name)return 'To '+course.next.name+(course.destinationName && course.destinationName!==course.next.name?' · on to '+course.destinationName:'');
  if(selectedName)return 'To '+selectedName;
  return '';
}

// The highlighted approach lane shows for the pilot whose route (or current staging) uses this gate.
export function gateLaneActive({course,stage}) {
  return !!(stage || course?.next);
}

// Reports reached only when cancelling is meaningful.
export function canCancelCourse(course,pilot) {
  return !!course || !!pilot?.gateStage;
}
