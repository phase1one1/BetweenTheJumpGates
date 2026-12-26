import {pointerFor} from './mission-beat-queue.mjs';

const cueMs=30000; // a report stays up long enough to be read and followed; a tracked battle has no limit
const radarMs=2800;
const rangeText=metres=>metres<1000?`${Math.round(metres)} m`:`${(metres/1000).toFixed(1)} km`;

export function createBattleCueView(element,{now=()=>performance.now(),storyFocus,allowsMotion,inputBlocked}){
  const arrow=element.querySelector('i'),label=element.querySelector('span'),hint=element.querySelector('small');
  const seen=new Set();
  let cue,pilot,members,opened=-Infinity,held=false,turn=0;
  let tracking=false;
  const showing=()=>!!cue && (tracking||now()-opened<cueMs) && !storyFocus();
  const canLook=()=>showing() && allowsMotion() && !inputBlocked();
  const hide=()=>{if(!element.hidden)element.hidden=true;};

  function open(){
    opened=now();held=false;turn=0;
  }
  function clear(){
    cue=pilot=members=undefined;
    opened=-Infinity;held=false;turn=0;hide();
  }
  return {
    update(next,own,persistent=false){
      tracking=persistent;
      if(!own || ![own.x,own.y,own.z].every(Number.isFinite)){clear();return;}
      if(!next?.id || ![next.x,next.y,next.z].every(Number.isFinite)){
        cue=pilot=members=undefined;held=false;hide();return;
      }
      if(next.id!==cue?.id){
        opened=-Infinity;held=false;turn=0;hide();
        if(!seen.has(next.id)){
          seen.add(next.id);
          if(seen.size>16)seen.delete(seen.values().next().value);
          open();
        }
      }
      cue=next;pilot=own;members=new Set(next.members);
    },
    active:()=>cue,
    locate(id){
      if(cue?.id!==id)return false;
      open();return true;
    },
    lookAvailable:canLook,
    setLookHeld(value){held=value;},
    reset(){clear();seen.clear();},
    presentation(dt){
      if(!cue && !turn)return null;
      const age=now()-opened,story=storyFocus(),motion=allowsMotion() && !story;
      if(held && ((!tracking&&age>=cueMs) || !motion || inputBlocked()))held=false;
      if(!motion)turn=0;
      else turn=held?Math.min(1,turn+dt/.3):Math.max(0,turn-dt/.3);
      const radar=!story && age<radarMs?members:null;
      return turn || radar?{focus:cue,weight:turn*turn*(3-2*turn),radar:radar??null}:null;
    },
    draw(project,width,height){
      if(!showing()){hide();return;}
      const point=project(cue);
      // Scene projection keeps the camera-relative x/y behind the pilot. The shared pointer expects those coordinates flipped.
      const p=pointerFor(point?.behind?{x:width-point.x,y:height-point.y,behind:true}:point,width,height,Math.min(120,width*.2,height*.2));
      if(!p.visible){hide();return;}
      if(element.hidden)element.hidden=false;
      element.classList.toggle('on-screen',!!p.onScreen);
      // Place the cue below the upper HUD when the contact is under a panel.
      const above=p.onScreen && p.y<Math.min(335,height*.47);
      const y=above?Math.min(335,height*.47):p.y-(p.onScreen?22:0);
      element.classList.toggle('label-left',p.onScreen&&p.x>width-170);
      element.style.translate=`${Math.round(p.x)}px ${Math.round(y)}px`;
      arrow.style.rotate=p.onScreen?(above?'-90deg':'90deg'):`${p.angle}rad`;
      const text=`Battle${point.behind?' behind':''} · ${rangeText(Math.hypot(cue.x-pilot.x,cue.y-pilot.y,cue.z-pilot.z))}`;
      if(label.textContent!==text)label.textContent=text;
      const hideHint=held||!allowsMotion();
      if(hint.hidden!==hideHint)hint.hidden=hideHint;
    },
  };
}
