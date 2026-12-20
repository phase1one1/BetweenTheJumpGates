// One contact per crew. A new order or lost visual contact costs time across
// every offensive mount. Point defence runs independently. Experienced crews
// also revise their estimate of a crossing ship's velocity more often.
const attention={
  green:{reaction:.48,observe:.30},
  standard:{reaction:.34,observe:.20},
  veteran:{reaction:.25,observe:.14},
  elite:{reaction:.18,observe:.10},
  champion:{reaction:.14,observe:.08}
};
const finite=value=>Number.isFinite(value)?value:0;

export function crewHasContact(craft,target,tick,dt){
  const policy=attention[craft.captainTier]??(craft.championKey?attention.champion:null);
  if(!policy||!(dt>0)||!Number.isSafeInteger(tick))return true;
  let track=craft.npcTrack;
  if(!track||track.id!==target.id||!Number.isFinite(track.ready)||!(track.tick>=tick-1&&track.tick<=tick)){
    // An already-ready initial order (including a v7 ship in mid-pass)
    // honours that readiness. Reacquisition never inherits it.
    const delay=!track&&craft.responseDelay===0?0:Math.ceil(policy.reaction/Math.max(dt,.001));
    track=craft.npcTrack={id:target.id,tick,ready:tick+delay};
  }
  track.tick=tick;
  if(!Number.isFinite(track.sample)||tick<track.sample||(tick-track.sample)*dt>=policy.observe){
    track.sample=tick;
    track.vx=finite(target.vx);track.vy=finite(target.vy);track.vz=finite(target.vz);
  }
  return tick>=track.ready;
}
