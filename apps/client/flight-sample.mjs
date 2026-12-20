// Intervals reflect what this browser presented and received, including stalls.
// The renderer and the server's delivery cadence have different target rates.
export function createFlightSample(duration=20000) {
  let sample;
  function mark(series,now) {
    if(series.last!==undefined) series.intervals.push(now-series.last);
    series.last=now;
  }
  function statistics({intervals}) {
    if(!intervals.length)return 'insufficient data';
    const sorted=intervals.sort((a,b)=>a-b);
    const percentile=p=>sorted[Math.ceil(sorted.length*p)-1].toFixed(1);
    return 'median '+percentile(.5)+' ms · p95 '+percentile(.95)+' ms · p99 '+percentile(.99)+' ms';
  }
  return {
    get active(){return !!sample;},
    start(now){sample={start:now,frames:{intervals:[]},updates:{intervals:[]}};},
    cancel(){sample=undefined;},
    update(now){if(sample)mark(sample.updates,now);},
    frame(now){
      if(!sample)return;
      mark(sample.frames,now);
      if(now-sample.start<duration)return;
      const result={frames:statistics(sample.frames),updates:statistics(sample.updates)};
      sample=undefined;
      return result;
    },
  };
}
