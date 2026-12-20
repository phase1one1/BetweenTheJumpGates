// Live glue between the flight audio and the score: runs the director on every snapshot and drives the score engine
// through the stage's music bus. The engine is created only once the AudioContext runs (after the first user gesture)
// and never in a silent (automation) stage, so test runs spend no CPU on music; the director still runs there and its
// decisions are visible through diagnostics() and globalThis.b5Music() for checks.
import {createMusicDirector,musicView} from './music-director.mjs';
import {createEncounterTracker} from './encounters.mjs';
import {createScoreEngine} from './score-engine.js';
import {createRecordedPlayer} from './recorded-player.js';
import {quietOpening} from './recorded-score.mjs';
import {cues,stingerIds,rotations} from './cues/index.mjs';
import {createKit,fillKit} from './sample-kit.mjs';

// Test-only switch: ?music=1 starts the engine under automation (the stage stays silent, so nothing is heard; checks
// can measure the live engine's cost and behaviour).
export const musicForced=(search=globalThis.location?.search??'')=>/[?&]music=1(&|$)/.test(search);
// Read when the module loads: the client tidies its address bar (dropping the query) before audio exists.
const forcedAtLoad=musicForced((globalThis.location?.search??'')+'&'+(globalThis.location?.hash??'').replace(/^#/,''));

// The original orchestra: the kit's sample table is a separate module, imported only for its bed
// (after the first gesture), a few files at a time. Until an instrument has decoded, its notes stay synthesised.
const loadKitFiles=()=>import('../music-kit-files.js').then(m=>m.musicKitFiles);

export function createMusicPlayer(context,output,{silent:stageSilent=false,now=()=>globalThis.performance?.now?.()/1000,
  kitFiles=loadKitFiles,engineFactory=createScoreEngine,soundtrack=engineFactory===createScoreEngine?'cinematic':'original'}={}){
  const silent=stageSilent && !forcedAtLoad;
  const director=createMusicDirector();
  const encounters=createEncounterTracker();
  const history=[];
  let previousView;
  let engine,decision={cue:null,intensity:0},disposed=false,changes=0,kit,kitError;
  let recorded,fallback,exploring=false,retiring,duckUntil=0;

  function endOriginal(){
    clearTimeout(retiring);retiring=undefined;
    engine?.dispose();engine=kit=kitError=undefined;
  }
  // A short, unrecorded accent may use the sequencer without pulling down the
  // entire orchestra. Only an original bed (selected or fallback) needs the kit.
  function original(withKit){
    if(retiring)endOriginal();
    if(!engine){
      engine=engineFactory(context,{output,cues,rotations});
      if(duckUntil>context.currentTime)engine.duck(duckUntil-context.currentTime,-6);
    }
    if(withKit && kitFiles && !kit){
      const batch=kit=createKit();
      engine.setKit(batch);
      Promise.resolve().then(kitFiles).then(files=>fillKit(batch,context,files,{cancelled:()=>kit!==batch,log:m=>console.warn(m)}))
        .catch(error=>{
          if(kit!==batch)return;
          kitError=String(error?.message??error);console.warn('music kit unavailable, synth only: '+kitError);
        });
    }
    return engine;
  }
  function playOriginal(){
    original(true).play(decision.cue,{intensity:decision.intensity,align:decision.align,fadeIn:fallback ? .35 : undefined});
    engine.setExploration(exploring);
  }
  function recordings(){
    if(!recorded){
      recorded=createRecordedPlayer(context,output,{
        fallback(reason){fallback=reason;playOriginal();},
        started(){
          if(!fallback)return;
          fallback=undefined;
          engine.stop(.5);retiring=setTimeout(endOriginal,550);
        },
        synthetic(id){
          original(false).stinger(id);
          // Release the sequencer's pump and reverb after this accent's tail.
          if(!fallback)retiring=setTimeout(endOriginal,12000);
        },
      });
      if(duckUntil>context.currentTime)recorded.duck(duckUntil-context.currentTime);
    }
    return recorded;
  }

  function apply(next,opening){
    if(silent || (!engine && !recorded && context.state!=='running'))return;
    if(next.changed || opening){
      if(!next.cue){recorded?.stop();engine?.stop(3);return;}
      if(soundtrack==='original')playOriginal();
      else {
        if(retiring && (next.align==='arrival' || next.cue==='battle'))endOriginal();
        recordings().play(next,opening);
      }
    }
    if(next.stinger)(fallback?engine:recorded??engine)?.stinger(stingerIds[next.stinger]);
  }
  const api={
    setSoundtrack(value){
      if(disposed || value===soundtrack || !['original','cinematic'].includes(value))return;
      soundtrack=value;
      recorded?.dispose();recorded=fallback=undefined;
      endOriginal();
      // Do not replay the result or encounter on a settings change.
      if(decision.cue)apply({...decision,changed:true,stinger:undefined});
    },
    update(state,localId,presentation){
      if(disposed)return;
      const view=musicView(state,localId,presentation,encounters),next=director.update(view,now());
      encounters.accepted(next.stinger);
      const opening=soundtrack==='cinematic'?quietOpening(view,previousView,next):undefined;
      previousView=view;
      if(next.changed || next.stinger){
        changes++;
        history.push({at:Math.round(now()*10)/10,cue:next.cue,intensity:next.intensity,align:next.align,stinger:next.stinger});
        if(history.length>24)history.shift();
      }
      if(!engine && !recorded && !silent && context.state==='running' && next.cue)next.changed=true;
      decision=next;
      // A mission or a jump can begin while the director still requests the local theme.
      exploring=!!next.cue?.startsWith('quiet.') && !view.runHere && !view.missionMusic &&
        !view.jumping && !view.beat && !next.stinger;
      apply(next,opening);
      if(!next.changed)engine?.setExploration(exploring);
    },
    // Dip the score under a hail or comms voice.
    duck(seconds=2.6){
      duckUntil=context.currentTime+seconds;
      recorded?.duck(seconds);engine?.duck(seconds,-6);
    },
    diagnostics(){
      const k=kit&&{ready:kit.ready,instruments:Object.keys(kit.instruments),failed:kit.failed,error:kitError??null,fetchedMB:Math.round(kit.bytes/1e5)/10,decodedMB:Math.round(kit.decodedBytes/1e5)/10};
      return {cue:decision.cue,intensity:decision.intensity,silent,soundtrack,fallback:fallback??null,recorded:recorded?.stats??null,
        engine:engine?.stats??recorded?.stats??null,kit:k??null,changes,history:history.slice(-8)};
    },
    dispose(){
      if(disposed)return;
      disposed=true;recorded?.dispose();recorded=undefined;endOriginal();
      if(globalThis.b5Music===debug)delete globalThis.b5Music;
    },
  };
  const debug=()=>api.diagnostics();
  globalThis.b5Music=debug;
  return api;
}
