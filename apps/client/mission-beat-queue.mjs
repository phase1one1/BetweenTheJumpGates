// Mission beats (chapter-finale showcase moments) as ephemeral, session-scoped events, handled like the hail queue (mission-hail-queue.mjs):
// - a beat starts the moment it arrives (if the pilot is in normal flight); a heard id never replays, also after a page reload (session storage);
// - it lasts `seconds`, never past its server `expiresAt`; the pilot can skip it at once: that ends the camera shot, not the words, and the
//   rest of the exchange goes on over the radio while the pilot flies; a beat that cannot start (docked, jumping) waits only
//   while it is still live; beats that arrive during another beat queue behind it (at most MAX_QUEUED, newest kept);
// - a held beat (`hold`, a node's quiet view) lasts while the server keeps sending it and eases out slowly after the last packet. Flight keys
//   leave it alone, C or Escape ends it, and it comes back after a page reload unless it was ended that way;
// - a shot with a camera of its own ends with C or Escape, not with a flight key: a pilot who is steering when it starts would never see it. The rest
//   of an exchange in the same picture then goes on over the radio too: the next line does not take the view again;
// - shots that follow each other are one scene (`joined`): the view goes straight from one picture to the next, and a pilot who took it back keeps it;
// - the sim never pauses: this only describes what the client shows (bars, label fade, camera turn, canon line, look arrow).
// view(now) is the whole presentation state for one frame: ease weight 0..1 for the bars and the camera, the focus, the line, and the look
// window (the arrow and the look key stay available for LOOK_AFTER_MS after the beat ends).
export const MAX_QUEUED=3;
export const EASE_MS=900;
export const HOLD_EASE_MS=2600;
// Keep the shot (never an expired subtitle) across one late network packet.
const REPLY_GRACE_MS=600;
export const LOOK_AFTER_MS=6000;
const smooth=t=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x);};

// A shot with a camera of its own has its two keys, which do nothing else then; ordinary beats keep their flight-key shortcut.
export function beatKeyAction({live,camera,code,repeat,flightKey,validFlight}){
  if(!live || repeat)return null;
  if(camera)return validFlight && (code==='Escape'||code==='KeyC')?'skip-consume':null;
  return code==='Escape' || flightKey?'skip':null;
}

const FRAME_SHIPS=24;
const place=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?value:null;
const ids=(value,most)=>Array.isArray(value)?value.filter(id=>typeof id==='string').slice(0,most):[];
function normalizeFrame(frame){
  const at=place(frame?.place),from=typeof frame?.from==='string'?frame.from:place(frame?.from);
  const company=ids(frame?.company,FRAME_SHIPS);
  return {...(company.length&&{company}),...(from&&{from}),...(at&&{place:{x:at[0],y:at[1],z:at[2]},radius:Number.isFinite(frame.radius)?Math.max(10,Math.min(5000,frame.radius)):200}),...(frame?.withPilot===true&&{withPilot:true})};
}

export function normalizeBeat(row,now){
  if(!row || typeof row.id!=='string' || !row.id)return null;
  if(!Number.isFinite(row.expiresAt) || row.expiresAt<=now)return null;
  const f=row.focus;if(!f || ![f.x,f.y,f.z].every(Number.isFinite))return null;
  const seconds=Number.isFinite(row.seconds)?Math.max(.5,Math.min(30,row.seconds)):4;
  const line=row.line && typeof row.line.speaker==='string' && typeof row.line.text==='string'?{speaker:row.line.speaker.slice(0,60),text:row.line.text.slice(0,300)}:null;
  const framed=row.camera==='frame',label=ids(row.label,4);
  return {id:row.id,focus:{entityIds:ids(f.entityIds,framed?FRAME_SHIPS:8),x:f.x,y:f.y,z:f.z},seconds,...(framed&&{frame:normalizeFrame(row.frame)}),...(label.length&&{label}),
    ...(typeof row.sequence==='string'&&row.sequence&&{sequence:row.sequence}),
    cue:row.cue==='critical' || row.cue==='triumph'?row.cue:null,camera:['impact','watch','frame'].includes(row.camera)?row.camera:null,...(row.arrival===true&&{arrival:true}),...(row.hold===true&&{hold:true}),line,continues:row.continues===true,expiresAt:row.expiresAt};
}

const pictureOf=beat=>beat.frame?JSON.stringify([beat.frame.from,beat.frame.place,beat.frame.radius,beat.frame.company?.[0]]):'';
function sameShot(a,b){
  // The same picture stays as it is, with or without words; an ordinary beat holds its shot only through an exchange.
  if(!a || !b || a.camera!=='frame' && (!a.line || !b.line) || a.camera!==b.camera || pictureOf(a)!==pictureOf(b))return false;
  const left=a.focus,right=b.focus;
  if(left.entityIds.length || right.entityIds.length)return left.entityIds[0]===right.entityIds[0];
  return left.x===right.x && left.y===right.y && left.z===right.z;
}

const joins=(a,b)=>!!a?.camera&&!!b?.camera&&!a.hold&&!b.hold;

export function createMissionBeatQueue({now=()=>Date.now(),storage}={}){
  if(storage===undefined)try{storage=globalThis.sessionStorage;}catch{}
  const heard=new Set();let scope,key,current,queued=[],look,canPresent=false,scoreWindow,scoreEnd;
  function cancelScore(){
    const id=scoreWindow?.id ?? scoreEnd?.id;
    scoreWindow=undefined;scoreEnd=id?{id,reason:'invalid'}:undefined;
  }
  function remember(id,until){
    heard.add(id);if(heard.size>256)heard.delete(heard.values().next().value);
    if(!key)return;
    try{const rows=JSON.parse(storage?.getItem(key)??'[]');const valid=Array.isArray(rows)?rows.filter(r=>r && typeof r.id==='string' && r.until>now()):[];valid.push({id,until});storage?.setItem(key,JSON.stringify(valid.slice(-64)));}catch{}
  }
  const voiced=sequence=>!!sequence&&heard.has('voice:'+sequence);
  function start(beat,previous){
    const at=now(),close=previous && at<=previous.endsAt+REPLY_GRACE_MS,continuous=close && sameShot(previous.beat,beat),joined=close && joins(previous.beat,beat),voice=voiced(beat.sequence)||!!((continuous||joined)&&previous.voice);
    current={beat,...(voice&&{voice}),...(joined&&{joined}),shotId:continuous?previous.shotId:beat.id,startedAt:at,endsAt:Math.min(at+beat.seconds*1000,beat.expiresAt)};
    // The encounter continues on its authored clock even if its camera is skipped.
    if(beat.arrival && beat.cue==='critical')scoreWindow={id:beat.id,cue:beat.cue,endsAt:current.endsAt};
    else if(beat.cue)scoreWindow=undefined;
    if(beat.cue)scoreEnd=undefined;
    if(!voice)look={beat,until:current.endsAt+(beat.hold?0:LOOK_AFTER_MS)};
  }
  function advance(canShow){
    const at=now();
    if(scoreWindow && at>=scoreWindow.endsAt){scoreEnd={id:scoreWindow.id,reason:'natural',endedAt:scoreWindow.endsAt};scoreWindow=undefined;}
    if(look && at>=look.until)look=undefined;
    queued=queued.filter(beat=>beat.expiresAt>at);
    const previous=current;
    if(current && at>=current.endsAt){
      if(canShow && !queued.length && current.beat.continues && at<current.endsAt+REPLY_GRACE_MS)return false;
      if(current.beat.hold){heard.delete(current.beat.id);look=undefined;}// over because the server stopped: it may begin again
      current=undefined;
    }
    if(!current && canShow && queued.length){start(queued.shift(),previous);return true;}
    return false;
  }
  return {
    setIdentity({worldId,pilotId}={}){
      const next=typeof worldId==='string'&&typeof pilotId==='string'&&worldId&&pilotId?JSON.stringify([worldId,pilotId]):null;
      if(next===scope)return;scope=next;key=scope?'epsilon.mission-beats.v1:'+scope:undefined;heard.clear();current=undefined;queued=[];look=undefined;scoreWindow=scoreEnd=undefined;
      try{const rows=JSON.parse(storage?.getItem(key)??'[]');if(Array.isArray(rows))for(const row of rows.slice(-64))if(typeof row?.id==='string'&&row.until>now())heard.add(row.id);}catch{}
    },
    // beats: state.missionBeats; canShow: normal flight (not docked, jumping, on a lane). Returns {started: beat|undefined}.
    update(beats,canShow=true){
      const at=now();
      canPresent=canShow;
      if(!canShow)cancelScore();
      for(const row of Array.isArray(beats)?beats:[]){
        const beat=normalizeBeat(row,at);
        if(!beat||beat.sequence&&heard.has(beat.sequence))continue;
        if(heard.has(beat.id)){
          // A focus is a live projection. Its entities may appear after the first packet.
          const pending=current?.beat.id===beat.id?current.beat:queued.find(entry=>entry.id===beat.id);
          if(pending){pending.focus=beat.focus;if(beat.label)pending.label=beat.label;if(beat.frame)pending.frame=beat.frame;pending.continues=beat.continues;if(beat.hold){pending.expiresAt=beat.expiresAt;if(pending===current?.beat){current.endsAt=Math.min(at+beat.seconds*1000,beat.expiresAt);if(look)look.until=current.endsAt;}}}
          // Left with Escape: the arrow keeps pointing to the place for as long as there is something to watch.
          else if(beat.hold && !current && look?.beat.id===beat.id)look={beat,until:Math.min(at+beat.seconds*1000,beat.expiresAt)};
          continue;
        }
        // A held beat is only marked as heard for as long as it is here, so a reload finds it again.
        if(beat.hold)heard.add(beat.id);else remember(beat.id,beat.expiresAt);
        queued.push(beat);
      }
      const before=current;
      advance(canShow);
      if(queued.length>MAX_QUEUED)queued=queued.slice(-MAX_QUEUED);
      return {started:current && current!==before?current.beat:undefined};
    },
    // The shot ends at once; the look arrow stays for its short window. The words go on: the pilot has taken the view back, not left the talk.
    // `forget`: something else took the view (a jump, a berth). A held beat may then return, and the rest of an exchange is over.
    skip({forget=false}={}){
      if(!current)return;
      if(current.beat.hold){if(forget)heard.delete(current.beat.id);else remember(current.beat.id,now()+600000);}
      // This exchange only, including after a reload.
      const sequence=current.beat.sequence;
      if(sequence)remember(forget?sequence:'voice:'+sequence,now()+120000);
      if(sequence&&forget)queued=queued.filter(beat=>beat.sequence!==sequence);
      if(!forget&&!current.beat.hold&&(sequence||current.beat.line||current.beat.continues||joins(current.beat,queued[0])))current.voice=true;
      else current=undefined;
      if(look)look.until=Math.min(look.until,now()+LOOK_AFTER_MS);
    },
    reset(){current=undefined;queued=[];look=undefined;cancelScore();},
    // A shot has the view. `speaking`: words without one, after the pilot took the view back.
    speaking(){return !!current?.voice;},
    live(){return !!current && !current.voice && now()<current.endsAt+(current.beat.continues?REPLY_GRACE_MS:0);},
    // Everything one frame needs. weight eases in and out over EASE_MS, and is 0 outside a beat.
    view(){
      const at=now();
      if((current && at>=current.endsAt) || (scoreWindow && at>=scoreWindow.endsAt))advance(canPresent);
      if(look && at>=look.until)look=undefined;
      const score=scoreWindow?{id:scoreWindow.id,cue:scoreWindow.cue}:undefined;
      const end=scoreEnd?{id:scoreEnd.id,reason:scoreEnd.reason,elapsed:scoreEnd.endedAt===undefined?0:Math.max(0,(at-scoreEnd.endedAt)/1000)}:undefined;
      if(!current && !look)return {live:false,weight:0,score,scoreEnd:end};
      if(current?.voice)return {live:false,weight:0,score,scoreEnd:end,id:current.beat.id,dialogue:!!current.beat.line,line:at<current.endsAt?current.beat.line:null,...(current.beat.label&&{label:current.beat.label}),
        ...(look&&{look:{focus:look.beat.focus,id:look.beat.id,remaining:look.until-at}})};
      if(!current)return {live:false,weight:0,score,scoreEnd:end,look:{focus:look.beat.focus,id:look.beat.id,remaining:look.until-at}};
      const span=current.endsAt-current.startedAt,ease=Math.min(current.beat.hold?HOLD_EASE_MS:EASE_MS,span/2);
      const entering=current.shotId===current.beat.id&&!current.joined?smooth((at-current.startedAt)/ease):1;
      const ongoing=current.beat.continues || sameShot(current.beat,queued[0]) || joins(current.beat,queued[0]);
      const weight=ongoing?entering:Math.min(entering,smooth((current.endsAt-at)/ease));
      return {live:true,weight,...(current.joined&&{joined:true}),id:current.beat.id,shotId:current.shotId,focus:current.beat.focus,dialogue:!!current.beat.line,...(current.beat.hold&&{quiet:true}),
        line:at<current.endsAt?current.beat.line:null,cue:at<current.endsAt?current.beat.cue:null,camera:current.beat.camera,...(current.beat.arrival&&{arrival:true}),...(current.beat.frame&&{frame:current.beat.frame}),...(current.beat.label&&{label:current.beat.label}),score,scoreEnd:end,
        look:{focus:current.beat.focus,id:current.beat.id,remaining:(look?.until??at)-at}};
    },
  };
}

// The camera turn for one frame: how far to rotate the view toward the focus. Zero when the pilot disabled camera motion or prefers reduced
// motion, and while the look key is held the beat's own weight is replaced by a full turn.
export function cameraWeight({view,lookHeld=false,motionAllowed=true}){
  if(!motionAllowed || !view)return 0;
  const beatTurn=view.live?view.weight:0;
  const lookTurn=lookHeld && view.look?1:0;
  return Math.max(beatTurn,lookTurn);
}

// Screen pointer for the look arrow: given the focus projected to the screen ({x,y,behind}) and the viewport, returns
// {visible, x, y, angle} where x,y are the arrow position (clamped to a margin) and angle is the direction to the focus in radians.
// The projection keeps the side of a focus behind the pilot (target-view.mjs screenProjection), so x and y are taken as they are.
export function pointerFor(point,width,height,margin=64){
  if(!point || !Number.isFinite(point.x) || !Number.isFinite(point.y))return {visible:false,x:width/2,y:height/2,angle:0};
  const cx=width/2,cy=height/2;
  let dx=point.x-cx,dy=point.y-cy;
  const inside=!point.behind && point.x>=margin && point.x<=width-margin && point.y>=margin && point.y<=height-margin;
  if(inside)return {visible:true,x:point.x,y:point.y,angle:0,onScreen:true};
  if(Math.abs(dx)<1e-6 && Math.abs(dy)<1e-6)dy=1;
  const hx=cx-margin,hy=cy-margin,k=Math.min(hx/Math.max(Math.abs(dx),1e-6),hy/Math.max(Math.abs(dy),1e-6));
  return {visible:true,x:cx+dx*k,y:cy+dy*k,angle:Math.atan2(dy,dx),onScreen:false};
}
