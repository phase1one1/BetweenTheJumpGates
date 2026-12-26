// Live glue between the flight audio and the score: runs the director on every snapshot and drives the score engine
// through the stage's music bus. The engine is created only once the AudioContext runs (after the first user gesture)
// and never in a silent (automation) stage, so test runs spend no CPU on music; the director still runs there and its
// decisions are visible through diagnostics() and globalThis.b5Music() for checks.
import {createMusicDirector,musicView} from './music-director.mjs';
import {createEncounterTracker} from './encounters.mjs';
import {createScoreEngine} from './score-engine.js';
import {createRecordedPlayer} from './recorded-player.js';
import {quietOpening,recordedScores} from './recorded-score.mjs';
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
  // The scored cue that is on (`scene`), and the campaign record's closing music (`closed`), during which nothing else plays.
  let scene,closed=false,prepared;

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

  // The four-note call is a moment after the press; the bed has gone by then.
  const BREATH=1.6;
  const writtenPeak=cue=>{const row=cues['score.'+cue];return (row?.peakBeat??0)*60/(row?.tempo??60);};// seconds into the Original cue
  const ownPeak=cue=>soundtrack==='cinematic'&&recordedScores[cue]?.peak||writtenPeak(cue);
  const scoreStart=(cue,age,peak)=>peak===undefined?BREATH-age:peak-age-ownPeak(cue);
  // Play a scored cue so that its beat zero falls `startIn` seconds from now (less than zero for a late joiner).
  function playScore(cue,startIn){
    const zero=context.currentTime+startIn,arrangement=soundtrack==='cinematic'?recordedScores[cue]:undefined;
    // The Original cue has its peak at another second: as a stand-in it still lands on the same moment.
    const own=()=>original(true).scored(cues['score.'+cue]?'score.'+cue:'stinger.'+cue,arrangement?.peak===undefined?zero:zero+arrangement.peak-writtenPeak(cue));
    if(arrangement)recordings().score(arrangement,zero,own);else own();
    return zero;
  }
  function endScene(seconds){
    if(!scene)return;
    scene=undefined;recorded?.endScore(seconds);engine?.endScored(seconds);
    // The Cinematic set only borrowed the orchestra for this.
    if(soundtrack==='cinematic' && engine && !fallback){clearTimeout(retiring);retiring=setTimeout(endOriginal,(seconds+6)*1000);}
  }
  function follow(next,view){
    if(silent || context.state!=='running')return;
    if(view.scoredNext && prepared!==view.scoredNext){
      prepared=view.scoredNext;// one node ahead, so nothing has to load when the cue is due
      if(soundtrack==='cinematic' && recordedScores[prepared])recordings().prepareScore(recordedScores[prepared]);else original(true);
    }
    const cue=next.scored;
    if(!cue)return;
    if(scene?.id===cue.id){
      // The picture runs on the server's clock and the music on the sound card's: keep the difference where the checks can read it.
      scene.drift=Math.round(1000*(scene.zero-context.currentTime-scoreStart(cue.cue,cue.age,cue.peak)))/1000;return;
    }
    const zero=playScore(cue.cue,scoreStart(cue.cue,cue.age,cue.peak));
    scene={id:cue.id,cue:cue.cue,zero,drift:0};
  }
  function apply(next,opening){
    if(silent || (!engine && !recorded && context.state!=='running'))return;
    if(next.changed || opening){
      if(!next.cue){const fade=next.scored?1.5:3;if(next.changed && !scene){recorded?.stop(fade);engine?.stop(fade);}return;}
      if(scene && !closed)endScene(1.5);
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
      soundtrack=value;scene=prepared=undefined;
      recorded?.dispose();recorded=fallback=undefined;
      endOriginal();
      // Do not replay the result or encounter on a settings change.
      if(decision.cue)apply({...decision,changed:true,stinger:undefined});
    },
    update(state,localId,presentation){
      if(disposed)return;
      const view=musicView(state,localId,presentation,encounters),next=director.update(view,now());
      if(closed){decision=next;previousView=view;return;}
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
      apply(next,opening);follow(next,view);
      if(!next.changed)engine?.setExploration(exploring);
    },
    // The campaign record after the last flight: the bed stops, the closing piece plays once, and the score waits until the record is closed.
    closing(on){
      if(disposed || on===closed)return;
      closed=on;
      if(on){
        endScene(.8);recorded?.stop(.8);engine?.stop(.8);
        if(!silent && context.state==='running')playScore('coda',1);
        scene={id:'closing',cue:'coda'};
      }else{endScene(1.2);if(decision.cue)apply({...decision,changed:true,stinger:undefined});}
    },
    // Dip the score under a hail or comms voice. A scored scene only leans back a little: it is meant to be heard with the words.
    duck(seconds=2.6){
      duckUntil=context.currentTime+seconds;
      if(scene){recorded?.duck(seconds,.8);engine?.duck(seconds,-2);return;}
      recorded?.duck(seconds);engine?.duck(seconds,-6);
    },
    diagnostics(){
      const k=kit&&{ready:kit.ready,instruments:Object.keys(kit.instruments),failed:kit.failed,error:kitError??null,fetchedMB:Math.round(kit.bytes/1e5)/10,decodedMB:Math.round(kit.decodedBytes/1e5)/10};
      return {cue:decision.cue,intensity:decision.intensity,silent,soundtrack,scene:scene?{...scene}:null,fallback:fallback??null,recorded:recorded?.stats??null,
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
