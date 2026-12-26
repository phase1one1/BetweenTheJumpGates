// Presents mission beats (state.missionBeats; queue rules in mission-beat-queue.mjs). All cosmetic: the sim never pauses and the pilot keeps
// flying. While a beat is live: letterbox bars, the HUD target labels fade (body.beat-live, --beat), the camera turns toward the focus (scene.js
// setBeatCamera), and the canon line appears in flight comms. For LOOK_AFTER_MS after the
// beat an arrow points to the focus and holding the look key (LOOK_KEY) turns the view to it; releasing returns. Camera motion off or prefers-
// reduced-motion: bars, label fade and pointer only, no camera move. Main handles the skip key for each beat.
// A held quiet view (`view.quiet`) fades the whole HUD and every label (body.beat-quiet); hails stay readable. Without camera motion it is one
// plain cut instead: bars, HUD and the watch framing change in a single frame, and change back in one when it ends.
// DOM is built once; per frame only styles change, text is set when the beat changes. dispose() removes everything.
import {createMissionBeatQueue,cameraWeight,pointerFor} from './mission-beat-queue.mjs';
import {createBeatTargetView} from './beat-target-view.mjs';

export const LOOK_KEY='Semicolon';
export const LOOK_KEY_LABEL=';';

export function createMissionBeatView({renderer,motionAllowed=()=>true,onDialogue,now=()=>Date.now(),raf=globalThis.requestAnimationFrame?.bind(globalThis),caf=globalThis.cancelAnimationFrame?.bind(globalThis),storage,doc=globalThis.document}={}){
  const queue=createMissionBeatQueue({now,storage});
  // Target view on the beat's focus ship (beat-target-view.mjs); present only when the renderer offers the hooks, else the chase turn alone.
  const targetView=renderer?.targetViewOps?createBeatTargetView(renderer.targetViewOps):null;let canShowNow=true;
  let root,top,bottom,pointer,arrow,hint,frameId=0,lookHeld=false,dialogueKey='',disposed=false;

  function build(){
    if(root || !doc)return;
    root=doc.createElement('div');root.id='beatLayer';root.setAttribute('aria-hidden','true');
    top=doc.createElement('div');top.className='beat-bar top';bottom=doc.createElement('div');bottom.className='beat-bar bottom';
    pointer=doc.createElement('div');pointer.id='beatPointer';pointer.hidden=true;
    arrow=doc.createElement('i');hint=doc.createElement('span');pointer.append(arrow,hint);
    root.append(top,bottom,pointer);doc.body.append(root);
  }
  function clear(){
    doc?.body.classList.remove('beat-live','beat-speaking','beat-cinematic','beat-quiet');doc?.body.style.removeProperty('--beat');
    if(root){top.style.transform=bottom.style.transform='';pointer.hidden=true;}
    if(dialogueKey){dialogueKey='';onDialogue?.();}
    renderer?.setBeatCamera(null);
    targetView?.tick(null,canShowNow);
  }
  function frame(){
    frameId=0;if(disposed)return;
    const view=queue.view();
    if(!view.live && !view.look){clear();return;}
    build();
    const allowed=motionAllowed(),cut=view.live && !!view.quiet && !allowed;
    const w=view.live?(cut?1:view.weight):0;
    doc.body.classList.toggle('beat-live',view.live);doc.body.style.setProperty('--beat',w.toFixed(3));
    doc.body.classList.toggle('beat-speaking',!!view.dialogue);
    top.style.transform='translateY('+((w-1)*100).toFixed(1)+'%)';bottom.style.transform='translateY('+((1-w)*100).toFixed(1)+'%)';
    const nextDialogue=view.dialogue?view.id+(view.line?':line':':pause'):'';
    if(nextDialogue!==dialogueKey){dialogueKey=nextDialogue;onDialogue?.(view);}
    targetView?.tick(view.live?{id:view.shotId,focus:view.focus}:null,canShowNow,allowed);
    const released=view.live && targetView?.released();
    const held=lookHeld && !!view.look;
    const turn=cut?1:cameraWeight({view,lookHeld:held,motionAllowed:allowed && (!released || held)});
    const shot=(allowed||cut) && view.live && !released?view.camera:null;
    const cinematic=allowed && view.live && !released && !!(shot==='impact'||view.dialogue);
    doc.body.classList.toggle('beat-cinematic',cinematic);doc.body.classList.toggle('beat-quiet',view.live && !!view.quiet);
    renderer?.setBeatCamera(view.look?{weight:turn,focus:view.look.focus,camera:shot,cinematic}:null);
    // Pointer and look hint: during the beat and the short window after it.
    if(view.look){
      const shot=renderer?.beatFocusScreen?.();
      const p=pointerFor(shot,shot?.width||1280,shot?.height||720);
      pointer.hidden=!p.visible || (turn>.85 && p.onScreen && !view.live) || !!view.quiet;
      if(!pointer.hidden){
        pointer.style.transform='translate('+p.x.toFixed(0)+'px,'+p.y.toFixed(0)+'px)';
        pointer.classList.toggle('on-screen',!!p.onScreen);
        arrow.style.transform=p.onScreen?'none':'rotate('+p.angle.toFixed(3)+'rad)';
        const label=allowed?'hold '+LOOK_KEY_LABEL+' to look':'';
        if(hint.textContent!==label)hint.textContent=label;
      }
    }else pointer.hidden=true;
    frameId=raf?raf(frame):0;
  }
  function ensure(){if(!frameId && raf && !disposed)frameId=raf(frame);}
  return {
    setIdentity(identity){queue.setIdentity(identity);},
    // From each snapshot: beats = state.missionBeats, canShow = normal flight (not docked, jumping, on a lane, in recovery).
    update(beats,canShow){
      if(disposed)return undefined;
      canShowNow=!!canShow;
      const result=queue.update(beats,canShow);
      if(result.started)ensure();
      if(!canShow && queue.live()){queue.skip({forget:true});}
      if(!canShow)lookHeld=false;
      return result;
    },
    skip(){if(queue.live()){queue.skip();ensure();return true;}return false;},
    releaseCamera(){targetView?.release();},
    live(){return queue.live();},
    // The look key is available while a beat is live or in the window after it.
    setLookHeld(held){lookHeld=!!held;if(held)ensure();},
    lookAvailable(){return !!queue.view().look;},
    reset(){queue.reset();lookHeld=false;clear();targetView?.reset();},
    view(){return queue.view();},
    dispose(){disposed=true;if(frameId&&caf)caf(frameId);frameId=0;clear();root?.remove();root=undefined;},
  };
}
