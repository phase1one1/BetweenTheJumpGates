import {createStick} from './flight-stick.js';
// Pointer lock needs a fresh user gesture on some LAN browsers. The initial
// launch and unsupported browsers use a hidden in-window virtual stick.
// The stick itself (hold or spring-back) lives in flight-stick.js.
export function createFlightPointer(canvas, resetControls, onNativeRelease) {
  const hint=document.getElementById('flightPointerHint');
  const marker=document.getElementById('stickMarker');
  const stick=createStick({hold:true});
  let flying=false, airborne=false, locked=false,requested=false;
  let shown='';
  // The marker is one persistent element: only its CSS variables change, so nothing is rebuilt.
  function paintMarker(now=performance.now()){
    if(!marker)return;
    const [sx,sy]=flying?stick.deflection(now):[0,0];
    const key=sx.toFixed(3)+','+sy.toFixed(3);
    if(key===shown)return;
    shown=key;
    marker.dataset.active=(sx||sy)?'on':'off';
    marker.dataset.full=(Math.abs(sx)>=.995||Math.abs(sy)>=.995)?'true':'false';
    marker.style.setProperty('--sx',sx.toFixed(3));
    marker.style.setProperty('--sy',sy.toFixed(3));
    marker.style.setProperty('--len',Math.hypot(sx,sy).toFixed(3));
    marker.style.setProperty('--ang',Math.atan2(-sy,sx).toFixed(4)+'rad');
  }
  function center(){stick.center();paintMarker();}
  function mode(value){
    flying=value;
    document.body.classList.toggle('flying-pointer',flying);
    hint.hidden=!airborne;
    hint.textContent=flying?'Esc · use cursor':'Click space or press L for mouse steering';
    center();requested=false;
  }
  function release(){
    // A requested unlock can arrive after the pilot has already resumed steering.
    // Only an unsolicited loss of a currently held lock should end that flight.
    locked=false;
    if(flying){mode(false);resetControls();}
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  function engage(lock=navigator.userActivation?.isActive){
    if(!airborne || document.querySelector('dialog:modal'))return;
    mode(true);
    canvas.focus({preventScroll:true});
    if(lock)capture();
  }
  function capture(){
    if(requested || !flying)return;
    requested=true;
    try{canvas.requestPointerLock?.()?.catch(()=>{requested=false;});}catch{requested=false;}
  }
  document.addEventListener('pointerlockchange',()=>{
    const captured=document.pointerLockElement===canvas;
    if(captured && !flying)document.exitPointerLock();
    else if(locked && !captured && flying){release();onNativeRelease?.();}
    locked=captured && flying;
  });
  new MutationObserver(()=>{
    if(document.querySelector('dialog:modal'))release();
  }).observe(document.body,{subtree:true,attributeFilter:['open']});
  return {
    get flying(){return flying;},
    release,engage,capture,center,
    // 'hold' (default) keeps the deflection where the mouse left it; 'spring' fades it back to centre.
    setSteering(value){stick.setMode(value);shown='';paintMarker();},
    get steering(){return stick.mode;},
    airborne(value){
      if(airborne===value)return;
      airborne=value;
      if(value)engage();
      else{release();mode(false);}
    },
    move(event,now=performance.now()){
      if(!event.movementX && !event.movementY)return;
      const width=canvas.clientWidth,height=canvas.clientHeight;
      // Without native lock the cursor physically runs out of screen. Spring-back keeps the edge
      // deflection until the mouse moves inward; hold mode simply keeps the deflection.
      const pinned=locked?{}:{left:event.clientX<=2,right:event.clientX>=width-3,top:event.clientY<=2,bottom:event.clientY>=height-3};
      stick.move(event.movementX,event.movementY,width,height,now,pinned);
      paintMarker(now);
    },
    axes(now=performance.now()){
      paintMarker(now);
      return stick.axes(now);
    }
  };
}
