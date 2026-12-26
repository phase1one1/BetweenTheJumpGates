// The sound of demolition charges heard through a hull: one low thud for each, in time with the picture (the timetable is in
// packages/sim/station-charges.mjs). No alarm and no combat explosion. They sit well under the music.
import {chargeSchedule} from '../../packages/sim/station-charges.mjs';

const LATE=.4;// seconds: a charge missed by more than this (a late joiner, a slept tab) stays silent

// A soft falling thump with a little rubble on it. The second harmonic keeps it audible on a small speaker.
export function renderThud(rate,heavy=false){
  const seconds=heavy?3.4:1.3,wave=new Float32Array(Math.round(rate*seconds)),drop=heavy?.5:.16,tail=heavy?1.05:.34;
  let seed=20260,low=0,phase=0;
  for(let i=0;i<wave.length;i++){
    const t=i/rate,hz=(heavy?31:42)+(heavy?34:46)*Math.exp(-t/drop);phase+=2*Math.PI*hz/rate;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;low+=.045*((seed/2147483648-1)-low);
    const body=Math.exp(-t/tail),start=1-Math.exp(-t/.006);
    wave[i]=start*(body*(Math.sin(phase)+.34*Math.sin(2*phase))*.62+low*1.6*Math.exp(-t/(tail*1.35)));
  }
  const fade=Math.round(rate*.1);for(let i=0;i<fade;i++)wave[wave.length-1-i]*=i/fade;
  return wave;
}
// How loud: the first end of the station is the far one, so the thuds come nearer as the charges do.
export const thudGainDb=(charge,levels)=>charge.kind==='last'?0:-8*(1-charge.along/levels)-(charge.kind==='spine'?3:0);

export function createDemolitionAudio(play){
  let id,schedule,next=0;
  return {
    update(state){
      const row=state?.stationBreakups?.find(entry=>entry.charges);
      if(!row){id=schedule=undefined;return;}
      if(row.id!==id){id=row.id;schedule=chargeSchedule(row);next=schedule.charges.findIndex(charge=>charge.at>=row.age-.1);if(next<0)next=schedule.charges.length;}
      while(next<schedule.charges.length&&schedule.charges[next].at<=row.age){
        const charge=schedule.charges[next++];
        if(row.age-charge.at<=LATE)play(charge.kind==='last'?'station.lastCharge':'station.charge',{gainDb:thudGainDb(charge,row.levels),pitch:.92+.05*(charge.angle*7%4)});
      }
    },
  };
}
