// Original jump-point Foley. All excitation comes from seeded turbulence
// and a brief pressure pulse. No recording, audio context or sim state.
const tau=Math.PI*2;
function ramp(a,b,t){
  const x=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return x*x*(3-2*x);
}
const burst=(age,attack,decay)=>age<=0?0:ramp(0,attack,age)*Math.exp(-age/decay);

// A damped pair of rotating states. Narrow sweeps make the turbine and
// broad, overlapping bands make the air displaced by the opening.
function resonance(rate){
  let x=0,y=0,c=0,s=0,gain=0;
  return {
    tune(hz,width){
      const angle=tau*Math.min(rate*.42,hz)/rate,r=Math.exp(-Math.PI*width/rate);
      c=r*Math.cos(angle);s=r*Math.sin(angle);
      gain=Math.sqrt(2*(1-r*r));
    },
    excite(noise){
      const next=c*x-s*y+gain*noise;
      y=s*x+c*y;x=next;
      return y;
    }
  };
}

// Unequal paths through a damped cavity smear the pressure front and leave
// an airy afterimage. Each return loses high frequencies on every bounce.
function reflection(rate,seconds){
  const line=new Float32Array(Math.round(rate*seconds)),damp=1-Math.exp(-tau*2700/rate);
  let i=0,low=0;
  return sample=>{
    low+=damp*(line[i]-low);
    line[i]=sample+low*.58;
    if(++i===line.length)i=0;
    return low;
  };
}

export function renderVortexSound(rate=24000,kind='arrive'){
  if(!Number.isInteger(rate)||rate<8000||rate>192000)throw RangeError('Unsupported vortex sample rate');
  if(kind!=='arrive'&&kind!=='depart')throw RangeError('Unknown vortex direction');
  const inward=kind==='depart',pcm=new Float32Array(4*rate);
  let seed=inward?0x2d18cc6b:0x634a97e1;
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
  const ground=resonance(rate),throat=resonance(rate),wind=resonance(rate),spray=resonance(rate);
  const rotor=resonance(rate),rim=resonance(rate),glass=resonance(rate),mist=resonance(rate);
  const left=reflection(rate,.0437),right=reflection(rate,.0613),far=reflection(rate,.0971);
  const dcCut=1-Math.exp(-tau*23/rate),block=Math.round(rate/800);
  let peak=0,dc=0,phase=0,frequency=0;
  let air=0,spin=0,rumble=0,hit=0,edge=0,ring=0,halo=0;
  for(let i=0;i<pcm.length;i++){
    const t=i/rate;
    if(i%block===0){
      // Opening, passage through the rim, and final collapse have separate
      // transients. The outgoing mouth pulls tight just before the crossing.
      const open=t-(inward?1.01:.82),cross=t-(inward?2.13:2.055),close=t-2.97;
      const rise=ramp(0,2.15,t),fall=ramp(2.04,3.83,t);
      const sweep=rise*(1-fall),flutter=Math.sin(tau*(1.1*t+1.65*t*t)+.65*Math.sin(t*10.8));
      const draw=inward?1-.78*ramp(1.96,2.10,t)*(1-ramp(2.13,2.17,t)):1;
      const spool=ramp(0,.75,t)*(1-ramp(2.01,inward?2.57:3.19,t))*draw;
      const rush=ramp(.43,2.07,t)*(1-ramp(2.10,inward?2.44:2.94,t))*draw;
      const wash=burst(cross,.11,.68)+(inward ? .84 : .24)*burst(close,.035,.31);
      const flare=(inward ? .31 : .78)*burst(open,.013,.18);
      const suction=inward?ramp(2.53,2.969,t)*(1-ramp(2.97,3.02,t)):0;
      hit=flare+1.48*burst(cross,.009,.155)+(inward?1.02:.26)*burst(close,.008,.14);
      edge=flare+burst(cross,.003,.059)+(inward ? .86 : .28)*burst(close,.003,.063);
      air=.19*spool+(.49+.064*flutter)*rush+.44*wash+.59*edge+.19*suction;
      spin=spool*(.17+.19*sweep+.034*flutter)+.21*wash;
      ring=.084*spool+.23*wash+.11*edge+.16*suction;
      halo=(inward ? .14 : .32)*burst(open,.021,.24)+.18*wash+.18*suction;
      rumble=.21*spool+.53*rush+.48*wash+.61*hit;

      const rotorHz=(inward?195:143)+(inward?820*rise:495)*sweep+17*flutter;
      rotor.tune(rotorHz,rotorHz*.055);
      rim.tune(rotorHz*(1.67+.14*Math.sin(t*7.7)),rotorHz*.095);
      glass.tune(910+2170*sweep+127*Math.sin(t*14)+910*suction,152);
      mist.tune(3410+1310*Math.sin(3.6*t)+620*flutter,470);
      ground.tune(62+24*sweep,56);
      throat.tune(128+154*sweep+23*flutter,120);
      wind.tune(431+596*sweep+97*flutter,810);
      spray.tune(2070+2470*sweep,2900);
      const age=close>=0?close:cross>=0?cross:open;
      frequency=39+85*Math.exp(-Math.max(0,age)*22)+3*flutter;
    }
    const a=noise(),b=noise(),c=noise();
    const bass=ground.excite(a),growl=throat.excite(b);
    phase+=tau*frequency/rate;
    const pulse=Math.sin(phase+.21*growl);
    const body=hit*(pulse+.43*pulse*Math.abs(pulse)+.29*growl);
    const vortex=spin*(rotor.excite(a)+.55*rim.excite(b))+ring*glass.excite(c)+halo*mist.excite(a);
    const gust=air*(wind.excite(b)+.46*spray.excite(c))+.18*edge*a;
    const dry=body+rumble*(.79*bass+.58*growl)+vortex+gust;
    const space=.23*left(dry)+.19*right(dry)-.17*far(dry);
    const sample=Math.tanh(.65*(dry+space));
    dc+=dcCut*(sample-dc);
    pcm[i]=(sample-dc)*ramp(0,.03,t)*(1-ramp(3.31,3.997,t));
    peak=Math.max(peak,Math.abs(pcm[i]));
  }
  for(let i=0;i<pcm.length;i++)pcm[i]*=.9/peak;
  return pcm;
}
