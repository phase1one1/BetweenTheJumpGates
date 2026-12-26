// Silences the game while nobody is at the controls (spec 15, "Control"): a minute without keyboard, mouse, touch or gamepad.
// It never touches the player's own mute box or volumes. The caller combines `idle` with them.
export const idleMuteSeconds=60;
const padInUse=pad=>!!pad?.connected&&(pad.buttons.some(button=>button.pressed)||pad.axes.some(axis=>Math.abs(axis)>.3));

export function createIdleMute({target=window,pads=()=>navigator.getGamepads?.()??[],now=()=>performance.now(),onChange,seconds=idleMuteSeconds}){
  // A held key or button is somebody at the controls, even when it sends no further events.
  const down=new Set();let last=now(),idle=false,at=null;
  const set=value=>{if(value===idle)return;idle=value;onChange(idle);};
  const active=()=>{last=now();set(false);};
  const press=event=>{down.add(event.code??'pointer');active();},release=event=>{down.delete(event.code??'pointer');active();};
  // Browsers also send a move when the page changes under a pointer that is lying still.
  const move=event=>{
    const place=event.screenX+','+event.screenY,moved=event.movementX||event.movementY||at!==null&&place!==at;at=place;
    if(moved)active();
  };
  const lose=()=>down.clear();
  const events={keydown:press,keyup:release,pointerdown:press,pointerup:release,pointercancel:release,pointermove:move,wheel:active};
  for(const [name,handler] of Object.entries(events))target.addEventListener(name,handler,{capture:true,passive:true});
  target.addEventListener('blur',lose);
  function tick(){
    let pad=false;try{pad=Array.from(pads()).some(padInUse);}catch{/* a browser may refuse gamepad access */}
    if(pad||down.size)active();
    else if(now()-last>=seconds*1000)set(true);
  }
  const timer=setInterval(tick,250);timer.unref?.();
  return {get idle(){return idle;},tick,dispose(){
    clearInterval(timer);for(const [name,handler] of Object.entries(events))target.removeEventListener(name,handler,{capture:true});
    target.removeEventListener('blur',lose);
  }};
}
