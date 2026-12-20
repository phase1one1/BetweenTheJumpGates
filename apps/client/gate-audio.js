import {gatePulseTime,gateDiameterRatio} from '../../packages/sim/jump-timing.mjs';

// Original synthesized thunder. Short leaders race down the pylons, followed by
// a pressure front and delayed rolls from the four rails as the mouth opens.
export function renderGateCue(samples,rate,openAt) {
  const tau=2*Math.PI;
  const strokes=Array.from({length:10},(_,i)=>({time:openAt*gatePulseTime(i/10),pitch:270/(1+(gateDiameterRatio-1)*i/10)}));
  const echoes=[[0,1],[.105,.48],[.29,.34],[.56,.22],[.91,.14]];
  let seed=497, bass=0,body=0,mid=0;
  const pole=hz=>1-Math.exp(-tau*hz/rate);
  const low=pole(74),warm=pole(260),edge=pole(1200);
  for(let i=0;i<samples.length;i++){
    const t=i/rate;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    bass+=low*(noise-bass);
    body+=warm*(noise-body);
    mid+=edge*(noise-mid);
    let signal=0;
    for(const {time,pitch} of strokes){
      const age=t-time;
      if(age>=0 && age<.22)
        signal+=((.62*mid+.15*Math.sin(tau*pitch*age))*Math.exp(-age*73)+1.5*body*Math.exp(-age*22))*(.45+.55*time/openAt);
    }
    for(const [delay,strength] of echoes){
      const age=t-openAt-delay;
      if(age<0)continue;
      const pressure=Math.sin(tau*(48*age+.94*(1-Math.exp(-age*12))));
      signal+=strength*(1-Math.exp(-age*145))*(.9*mid*Math.exp(-age*33)
        + (4*bass+1.9*body+.29*pressure)*Math.exp(-age*2.2));
    }
    samples[i]=.89*Math.tanh(signal)*Math.min(1,t*160,(samples.length-i)/rate*7);
  }
}
