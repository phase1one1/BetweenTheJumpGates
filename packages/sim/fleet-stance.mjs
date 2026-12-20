// Formation state machine, one mechanism for traffic waves, standing patrols and staged clashes.
//   cruise   -> the group flies its route in formation.
//   engaged  -> on being fired upon, a hostile in range or a faction clash: every ship flies its own NPC combat AI and target.
//   reforming-> after `reformDelaySeconds` with no hostile in range: ships fly back to their slots and the route clock resumes.
//   cruise   -> once every ship is back in its slot (or `reformTimeoutSeconds` has passed).
export const reformDelaySeconds=20;
export const reformTimeoutSeconds=45;
export const stances=Object.freeze(['cruise','engaged','reforming']);

// `signals.contact`: a hostile is in range or any member has a target. `signals.formed`: every living member is back in its slot.
// `signals.suspended`: the group is in gate transit and holds its stance. Returns the stance after the step.
export function stepStance(group,dt,signals){
  group.stance??='cruise';
  group.stanceSeconds=(group.stanceSeconds ?? 0)+dt;
  if(signals.suspended)return group.stance;
  const before=group.stance;
  if(signals.contact){
    group.calmSeconds=0;
    if(group.stance!=='engaged')group.stance='engaged';
  }else if(group.stance==='engaged'){
    group.calmSeconds=(group.calmSeconds ?? 0)+dt;
    if(group.calmSeconds>=reformDelaySeconds)group.stance='reforming';
  }else if(group.stance==='reforming' && (signals.formed || group.stanceSeconds>=reformTimeoutSeconds)){
    group.stance='cruise';
  }
  if(group.stance!==before){group.stanceSeconds=0;if(group.stance!=='engaged')group.calmSeconds=0;}
  return group.stance;
}
