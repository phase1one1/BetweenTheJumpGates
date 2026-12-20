import {engineThrustExponent} from './audio-mix.mjs';

// Follow throttle on the existing loop voices. A slow load follower lets a
// rising drive open up and a winding-down drive settle at the same throttle.
export function driveResponse(){
  let previous,active,load=0,lastThrust=0;
  const mix={gain:0,rate:1,cutoff:22000};
  return function update(loop,thrust,now){
    if(!loop || loop!==active){
      active=loop;
      previous=undefined;
      lastThrust=load=0;
      if(!loop)return;
    }
    const dt=previous===undefined?0:now-previous;
    if(dt>1 || dt<0)load=thrust;
    else load+=(thrust-load)*Math.min(1,dt/(.36+dt));
    const change=thrust-load;
    // Let Web Audio smooth between meaningful changes. Do not enqueue
    // three more automation events every frame at a steady throttle.
    const rate=.93+.07*thrust+.088*change;
    if(previous===undefined || thrust!==lastThrust || Math.abs(rate-mix.rate)>.002){
      mix.gain=thrust**engineThrustExponent;
      mix.rate=rate;
      mix.cutoff=Math.min(22000,4100+16400*thrust+3200*change);
      loop.set(mix,.08);
    }
    previous=now;
    lastThrust=thrust;
  };
}
