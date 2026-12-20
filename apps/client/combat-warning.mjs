function* personalThreats(state,pilot){
  if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return;
  if(state.duel?.status==='active')yield [state.duel.opponentId,state.duel.opponentName];
  for(const contacts of [state.traffic,state.targets]){
    for(const ship of contacts ?? []){
      if(ship.aggressor===pilot.id && ship.armed!==false && !ship.disabled && !ship.destroyed &&
          ship.hp!==0 && ship.hull!==0 && !ship.withdrawal)yield [ship.id,ship.name,ship.hostileReason];
    }
  }
  for(const shot of state.shots ?? []){
    if(shot.lockId===pilot.id)yield [shot.ownerId ?? 'incoming-missile','Incoming missile'];
  }
  for(const r of state.law?.relationships ?? []){
    if(!r.incoming)continue;
    const peer=state.pilots?.find(p=>p.id===r.id && !p.docked && !p.jump && !p.disabled && !p.trainingRecoverySeconds);
    if(peer)yield [peer.id,peer.name];
  }
}

// How many distinct threats are engaging the pilot right now (the music director's threat level).
export function personalThreatCount(state,pilot){
  const ids=new Set();
  for(const [id] of personalThreats(state,pilot))ids.add(id);
  return ids.size;
}

export function incomingThreat(state,pilot){
  const [,name,reason]=personalThreats(state,pilot).next().value ?? [];
  // A navy that turned on the pilot says why: "Combat alert · Frazi · Narn Regime hostile: you're working for the Centauri".
  return name && reason?name+' · '+reason:name;
}

export function nearestIncomingMissile(state,pilot){
  if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return;
  let nearest,closest=Infinity;
  for(const shot of state?.shots ?? []){
    if(shot.kind!=='missile' || shot.lockId!==pilot.id)continue;
    const meters=Math.hypot(shot.x-pilot.x,shot.y-pilot.y,shot.z-pilot.z);
    if(meters<closest){closest=meters;nearest=shot;}
  }
  return nearest;
}

export function createHostileContactAlarm(play){
  const announced=new Set();
  let system,seat,nextCue=0;
  return (state,pilot,at)=>{
    if(system!==state?.systemId || seat!==pilot?.id){
      announced.clear();nextCue=0;system=state?.systemId;seat=pilot?.id;
    }
    const active=new Set();
    for(const [id] of personalThreats(state,pilot))active.add(id);
    for(const id of announced)if(!active.has(id))announced.delete(id);
    if(at<nextCue || active.size===announced.size)return;
    // A simultaneous wave makes one callout. Retry an unloaded clip only while
    // that threat is still active, then wait for another hostility transition.
    if(play('alarm.hostile')){
      for(const id of active)announced.add(id);
      nextCue=at+1.05;
    }
  };
}
