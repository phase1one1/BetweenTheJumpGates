// Decision logic for a mission beat's target view (driven each frame by mission-beat-view.js). While a beat with a focus is live the view goes
// to the third-person target view (target-view.mjs, the C key) on the focus ship, and that ship becomes the pilot's selected target. When the
// beat ends the previous view and target return, each only if the pilot has not changed it. C pressed during the beat releases the camera for
// good: that beat never takes it again. A beat whose focus is not a selectable ship leaves the chase-view turn (beat-camera.js) as it was.
// ops: {find(entityIds)->key|undefined, selectedKey(), select(key|undefined), viewActive(), setView(on)}. No DOM and no Babylon here.
const MAX_HANDLED=64;
export function createBeatTargetView(ops){
  let session=null;const handled=new Set();
  function follow(key){
    if(ops.selectedKey()!==key)ops.select(key);
    if(!ops.viewActive())ops.setView(true);
    return ops.viewActive();
  }
  function remember(id){
    handled.add(id);if(handled.size>MAX_HANDLED)handled.delete(handled.values().next().value);
  }
  function end(canShow){
    if(!session)return;
    const s=session;session=null;
    const current=ops.selectedKey();
    if(current===s.key || (s.waiting && current===undefined))ops.select(s.prevKey);
    if(!s.released && ops.viewActive() && !s.prevView)ops.setView(false);
    else if(!s.released && !ops.viewActive() && s.prevView && canShow)ops.setView(true);
  }
  return {
    // beat: queue view while live ({id,focus}) or null; canShow: normal flight; allowed: camera motion allowed.
    tick(beat,canShow=true,allowed=true){
      const id=beat?.id;
      const key=id && canShow && allowed?ops.find(beat.focus?.entityIds??[]):undefined;
      // Consecutive lines about the same ship keep one camera and target lock.
      if(session && session.id!==id && key===session.key && !handled.has(id) && !session.released &&
         ops.selectedKey()===key && ops.viewActive()){
        session.id=id;remember(id);
      }
      if(session && (session.id!==id || !canShow || !allowed)){end(canShow);}
      if(!id || !canShow || !allowed || session?.released)return;
      if(session){
        if(!key){session.waiting=true;return;}
        if(session.waiting || session.key!==key || !ops.viewActive()){
          const selected=ops.selectedKey();
          if(selected!==undefined && selected!==session.key && selected!==key){session.released=true;return;}
          session.key=key;
          session.waiting=!follow(key);
        }
        return;
      }
      if(handled.has(id))return;
      if(!key)return; // not resolvable yet: retry next frame; the chase turn covers it meanwhile
      const prevKey=ops.selectedKey(),prevView=ops.viewActive();
      // Selection and scene availability can change independently. If the renderer refused the view,
      // restore our selection and retry on the next frame instead of consuming this beat.
      if(!follow(key)){
        if(ops.selectedKey()===key)ops.select(prevKey);
        return;
      }
      remember(id);
      session={id,key,prevKey,prevView,released:false,waiting:false};
    },
    release(){if(session)session.released=true;},
    released(){return !!session?.released;},
    reset(canShow=false){end(canShow);handled.clear();},
  };
}
