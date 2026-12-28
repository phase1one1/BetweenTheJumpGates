// Presents mission beats (state.missionBeats; queue rules in mission-beat-queue.mjs). All cosmetic: the sim never pauses and the pilot keeps
// flying. While a beat is live: letterbox bars, the HUD target labels fade (body.beat-live, --beat), the camera turns toward the focus (scene.js
// setBeatCamera), and the canon line appears in flight comms. For LOOK_AFTER_MS after the
// beat an arrow points to the focus and holding the look key (LOOK_KEY) turns the view to it; releasing returns. Story shots off in Settings:
// bars, label fade and pointer only, no camera move. Main handles the skip key for each beat; the words of a skipped shot go on.
// A held quiet view (`view.quiet`) fades the whole HUD and every label (body.beat-quiet); hails stay readable. Without story shots it is one
// plain cut instead: bars, HUD and the watch framing change in a single frame, and change back in one when it ends. So is the shot of a ship
// that is lost (`impact`): it is what the scene is about, and the pilot may be facing away.
// While a shot has the camera the HUD and the gate's sign are gone (body.beat-shot): only the radio line and the names of its ships are left.
// A framed shot (`frame`, frame-shot.mjs) cuts to its picture and back and never touches the pilot's target. A beat with `label` writes the names of
// its ships beside them, also while its words go on after the shot.
// The lower bar says which key gives the view back, for as long as the mission has the camera.
// DOM is built once; per frame only styles change, text is set when the beat changes. dispose() removes everything.
import {createMissionBeatQueue,cameraWeight,pointerFor} from './mission-beat-queue.mjs';
import {createBeatTargetView} from './beat-target-view.mjs';

export const LOOK_KEY='Semicolon';
export const LOOK_KEY_LABEL=';';
// The middle of the picture, where a pilot looks anyway: within a fifth of the height of its centre.
const inSight=(p,shot)=>Math.hypot(p.x-(shot?.width||1280)/2,p.y-(shot?.height||720)/2)<(shot?.height||720)*.2;

export function createMissionBeatView({renderer,motionAllowed=()=>true,onDialogue,now=()=>Date.now(),raf=globalThis.requestAnimationFrame?.bind(globalThis),caf=globalThis.cancelAnimationFrame?.bind(globalThis),storage,doc=globalThis.document}={}){
  const queue=createMissionBeatQueue({now,storage});
  // Target view on the beat's focus ship (beat-target-view.mjs); present only when the renderer offers the hooks, else the chase turn alone.
  const targetView=renderer?.targetViewOps?createBeatTargetView(renderer.targetViewOps):null;let canShowNow=true;
  let root,top,bottom,exit,names=[],pointer,arrow,hint,frameId=0,lookHeld=false,dialogueKey='',disposed=false,letGo=null;

  function build(){
    if(root || !doc)return;
    root=doc.createElement('div');root.id='beatLayer';root.setAttribute('aria-hidden','true');
    top=doc.createElement('div');top.className='beat-bar top';bottom=doc.createElement('div');bottom.className='beat-bar bottom';
    exit=doc.createElement('p');exit.className='beat-exit';exit.hidden=true;
    const key=doc.createElement('kbd');key.textContent='C';const words=doc.createElement('span');words.textContent='Back to your ship';exit.append(key,words);bottom.append(exit);
    pointer=doc.createElement('div');pointer.id='beatPointer';pointer.hidden=true;
    arrow=doc.createElement('i');hint=doc.createElement('span');pointer.append(arrow,hint);
    names=Array.from({length:4},()=>{const tag=doc.createElement('b');tag.className='beat-name';tag.hidden=true;return tag;});
    root.append(top,bottom,...names,pointer);doc.body.append(root);
  }
  function showNames(ids){
    if(!root)return;
    const rows=ids?.length?renderer?.beatNames?.(ids)??[]:[];
    // A name that would lie under the radio box is written just below the box.
    const card=rows.length?doc.getElementById?.('flightRadio'):null,box=card&&!card.hidden?card.getBoundingClientRect():null;
    names.forEach((tag,index)=>{
      const row=rows[index];
      if(tag.hidden!==!row)tag.hidden=!row;
      if(!row)return;
      if(tag.textContent!==row.name)tag.textContent=row.name;
      tag.style.transform='translate('+row.x.toFixed(0)+'px,'+(box&&row.x>box.left-60&&row.x<box.right+60&&row.y>box.top&&row.y<box.bottom+24?box.bottom+24:row.y).toFixed(0)+'px) translate(-50%,-100%)';
    });
  }
  function clear(){
    showNames();
    doc?.body.classList.remove('beat-live','beat-speaking','beat-cinematic','beat-shot','beat-quiet');doc?.body.style.removeProperty('--beat');
    if(root){top.style.transform=bottom.style.transform='';pointer.hidden=true;exit.hidden=true;}
    if(dialogueKey){dialogueKey='';onDialogue?.();}
    renderer?.setBeatCamera(null);
    targetView?.tick(null,canShowNow);
  }
  function frame(){
    frameId=0;if(disposed)return;
    const view=queue.view();
    if(!view.live && !view.look && !view.dialogue){clear();return;}
    build();
    const allowed=motionAllowed(),still=view.live && !allowed && (!!view.quiet || view.camera==='impact');
    // C gives the view back for the rest of the beat, with a cut as with a camera move.
    if(!still)letGo=null;
    const cut=still && letGo!==view.shotId;
    const w=view.live?(cut?1:view.weight):0;
    doc.body.classList.toggle('beat-live',view.live);doc.body.style.setProperty('--beat',w.toFixed(3));
    doc.body.classList.toggle('beat-speaking',view.live && !!view.dialogue);
    top.style.transform='translateY('+((w-1)*100).toFixed(1)+'%)';bottom.style.transform='translateY('+((1-w)*100).toFixed(1)+'%)';
    const nextDialogue=view.dialogue?view.id+(view.line?':line':':pause'):'';
    if(nextDialogue!==dialogueKey){dialogueKey=nextDialogue;onDialogue?.(view);}
    targetView?.tick(view.live && view.camera!=='frame'?{id:view.shotId,focus:view.focus}:null,canShowNow,allowed);
    const released=view.live && targetView?.released();
    const held=lookHeld && !!view.look;
    const turn=cut?1:cameraWeight({view,lookHeld:held,motionAllowed:allowed && (!released || held)});
    const shot=(allowed||cut) && view.live && !released?view.camera:null;
    const clean=allowed && view.live && !released,cinematic=clean && !!(shot==='impact'||shot==='frame'||view.dialogue);
    doc.body.classList.toggle('beat-cinematic',cinematic);doc.body.classList.toggle('beat-shot',clean && !view.quiet);doc.body.classList.toggle('beat-quiet',view.live && !!view.quiet);
    const taken=!!shot && canShowNow;if(exit.hidden===taken)exit.hidden=!taken;
    renderer?.setBeatCamera(view.look?{weight:turn,focus:view.look.focus,camera:shot,cinematic:clean,...(shot==='frame'&&{id:view.shotId,frame:view.frame,talk:!!view.dialogue,joined:!!view.joined})}:null);
    showNames(view.label);
    // Pointer and look hint: during the beat and the short window after it.
    if(view.look && canShowNow){
      const shot=renderer?.beatFocusScreen?.();
      const p=pointerFor(shot,shot?.width||1280,shot?.height||720);
      // Not on a ship the view is on already: the look key would change nothing.
      pointer.hidden=!p.visible || (p.onScreen && (turn>.85 || clean || inSight(p,shot))) || !!view.quiet;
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
      if(!canShow && (queue.live() || queue.speaking())){queue.skip({forget:true});}
      if(!canShow)lookHeld=false;
      return result;
    },
    skip(){if(queue.live()){queue.skip();ensure();return true;}return false;},
    releaseCamera(){targetView?.release();if(queue.live())letGo=queue.view().shotId??null;},
    live(){return queue.live();},
    // The look key is available while a beat is live or in the window after it.
    setLookHeld(held){lookHeld=!!held;if(held)ensure();},
    lookAvailable(){return canShowNow && !!queue.view().look;},
    reset(){queue.reset();lookHeld=false;clear();targetView?.reset();},
    view(){return queue.view();},
    dispose(){disposed=true;if(frameId&&caf)caf(frameId);frameId=0;clear();root?.remove();root=undefined;},
  };
}
