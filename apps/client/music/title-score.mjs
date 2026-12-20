import {createOutputStage} from '../audio-stage.js';
import {volumeStore} from '../audio-volume.mjs';
import {musicKitFiles} from '../music-kit-files.js';
import {title} from './cues/signatures.mjs';
import {createKit,fillKit} from './sample-kit.mjs';
import {createScoreEngine} from './score-engine.js';

// The server menu has no flight stage. Decode only the actual parts of the
// overture and let the normal HTTP cache provide the files again in flight.
// One layer and take. The title coverage test keeps every note within the
// kit's six-semitone ceiling when the score or sample manifest changes.
const roots={horn:{sus:[53,60],short:[60]},violin:{sus:[72,83],short:[72,79]},
  cello:{sus:[43,53],short:[50]},harp:{hit:[59,69,83]}};
export const titleSamples=samples=>samples.filter(s=>s.rr===1 && s.layer==='loud' && roots[s.inst]?.[s.art]?.includes(s.midi));

export async function playTitle(context,signal){
  const samples=titleSamples(musicKitFiles.samples);
  const kit=await fillKit(createKit(),context,{samples},{
    cancelled:()=>signal.aborted,fetchFn:url=>fetch(url,{signal}),
  });
  if(signal.aborted || context.state!=='running')return;
  const stage=createOutputStage(context);
  stage.setVolumes(volumeStore.get());
  const engine=createScoreEngine(context,{output:stage.bus('music'),cues:{[title.id]:title},kit,timers:false});
  const unsubscribe=volumeStore.subscribe(volumes=>stage.setVolumes(volumes));
  signal.addEventListener('abort',()=>{unsubscribe();engine.dispose();stage.dispose();},{once:true});
  engine.stinger(title.id);
  return title.loopBars*title.meter*60/title.tempo+1.5;
}
