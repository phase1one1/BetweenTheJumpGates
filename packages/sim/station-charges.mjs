// The demolition charges of a station break-up (station-breakup.mjs): one timetable, worked out from the row alone. The picture
// (station-charges-view.js), the thuds (demolition-audio.mjs) and the tests all read it, so every viewer sees the same charge at the same age.
// Order: a ring of charges runs round the first cut, one after another, then two or three run along the hull to the next cut. Each cut takes
// less time than the one before. After the last ring there is a beat of silence, then one heavy charge inside the last section.
export const SILENCE=1.8;          // the beat before the last charge
export const MAX_CHARGES=90;
const QUICKEN=.92,RING_SHARE=.72,ALONG=2,TURN=2.4;
const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

// '' when `charges:{perSeam, still}` is well formed for this many levels. `still`: seconds between the last window and the first charge.
export function chargesProblem(charges,{levels,breakSeconds}){
  if(!charges||typeof charges!=='object'||Object.keys(charges).some(key=>!['perSeam','still'].includes(key)))return 'invalid station charges';
  if(!Number.isInteger(charges.perSeam)||!bounded(charges.perSeam,4,12))return 'station charges need 4-12 per seam';
  if(!bounded(charges.still,0,10))return 'invalid stillness before the station charges';
  if((levels-1)*(charges.perSeam+ALONG)+1>MAX_CHARGES)return 'too many station charges';
  return breakSeconds>=(levels-1)*1.5+SILENCE?'':'station charges need at least 1.5 seconds a seam';// no more than one section flash in that time
}

// `row` is the wire row {levels, dark, seconds, charges:{perSeam, still}}. Ages are seconds since the row began.
// charges [{at, kind:'ring'|'spine'|'last', seam, angle, along}]: `along` is the place on the hull in sections (1 = the first cut).
// parts [age at which each section comes free], first section first; the last section goes with the last charge.
export function chargeSchedule({levels,dark,seconds,charges}){
  const seams=levels-1,first=dark+charges.still,last=first+seconds,run=seconds-SILENCE;
  const weights=Array.from({length:seams},(_,i)=>QUICKEN**i),total=weights.reduce((sum,w)=>sum+w,0),rows=[],parts=[];
  let start=first;
  for(let seam=0;seam<seams;seam++){
    const length=run*weights[seam]/total,ring=length*RING_SHARE,from=.63+seam*TURN;// .63: the first charge of all shows over the hull, not behind it
    // The ring's last charge falls at the end of its share; the first falls on its start.
    for(let i=0;i<charges.perSeam;i++)rows.push({at:start+ring*i/(charges.perSeam-1),kind:'ring',seam,angle:from+i/charges.perSeam*Math.PI*2,along:seam+1});
    if(seam<seams-1)for(let i=0;i<ALONG;i++)rows.push({at:start+ring+(length-ring)*(i+1)/(ALONG+1),kind:'spine',seam,angle:from+(TURN-Math.PI*2)*(i+1)/(ALONG+1)*.5,along:seam+1+(i+1)/(ALONG+1)});
    parts.push(start+ring+.12);
    start+=length;
  }
  rows.push({at:last,kind:'last',seam:seams-1,angle:0,along:levels-.5});
  parts.push(last+.1);
  return {first,last,charges:rows,parts};
}
