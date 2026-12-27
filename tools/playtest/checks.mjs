// The checks that run on every look. Each counts its chances: a check that never had one is "not evaluated", never a pass.
// A finding says what the player saw, and carries the last ten screen changes before it.
import {instructionIn,panelText} from './instruction.mjs';
import {markRange} from './hands.mjs';
import {inTransit} from './screen.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';

const NEAR=2500;           // metres: this close to a mark, it may go because the player has arrived
const SETTLE=2;            // seconds a mark may flicker
const round=value=>Math.round(value*10)/10;
const live=target=>Number.isFinite(target?.x);
// The job's own marker, or the marks on the ships it is about.
const marked=screen=>!!screen.marks.mission||/Objective: |Protect · |Drive off · /.test(screen.all)||/^Target · /.test(screen.marks.target?.label??'');
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function check(id,title,run){
  const row={id,title,chances:0,findings:[],numbers:{},
    find(look,saw,detail={}){row.findings.push({check:id,at:round(look.time),saw,...detail,before:look.recent?.(10)??[]});}};
  return Object.assign(row,run(row));
}
const shipsNear=(state,at,reach=6000)=>[...(state.traffic??[]),...(state.targets??[])].filter(ship=>!ship.destroyed&&(ship.hull??1)>0&&apart(ship,at)<reach);

// 1. A mark the player follows does not vanish while its target exists, unless the screen says why.
export const markStays=()=>check('mark-stays','A mark you follow stays until you arrive or the screen says why',row=>{
  let held=null;
  const reason=/ended|over\b|reward|collected|withdr|broke off|lost|won|retreat|complete|failed|destroyed|gone|cancel|stood down|too late|finished|victory/i;
  return {
    look(look){
      const {screen,player,truth,time}=look,following=player.following;
      // A jump under way explains itself.
      if(screen.view!=='flight'||inTransit(screen)){held=null;return;}
      for(const mark of ['battle','mission']){
        const at=screen.marks[mark];
        if(at&&following?.mark===mark){
          if(held?.mark!==mark){row.chances++;held={mark,since:time};}
          const cue=mark==='battle'?truth.state.battleCue??truth.state.pilots.find(p=>p.id===truth.pilotId)?.interceptStage?.target:null;
          Object.assign(held,{last:time,range:markRange(at),label:at.label,target:cue??held.target,system:truth.state.systemId});
        }
      }
      // The ship the mark stood on is now the selected one: the target bracket has taken the mark's place.
      const called=label=>label.replace(/ · [\d.]+ k?m\b.*/,'').split(' · ').at(-1);
      if(held&&screen.marks[held.mark]&&called(screen.marks[held.mark].label)!==called(held.label??''))held=null; // it stands on something else now
      if(held&&screen.marks.target&&called(screen.marks.target.label)===called(held.label??''))held.last=time;
      if(!held||screen.marks[held.mark]||time-held.last<SETTLE)return;
      const gone=held;held=null;
      if(gone.system!==truth.state.systemId||gone.range<NEAR)return;
      if(gone.mark==='mission'&&look.recent(14).some(change=>change.at>=gone.last-3&&/objective|dispatch/.test(change.area)))return;
      if(look.recent(12).some(change=>change.at>=gone.last-3&&reason.test(change.now)&&!/mark$/.test(change.area)))return;
      const there=live(gone.target)?shipsNear(truth.state,gone.target).length:null;
      const world=truth.region.get(truth.state.systemId),fighting=!!world?.clash&&world.clash.phase!=='ended'&&!world.clash.endedAt;
      if(gone.mark==='battle'&&!fighting&&!there)return;
      row.find(look,`The ${gone.mark} marker went away ${Math.round(gone.range/100)/10} km from its target after ${round(gone.last-gone.since)} s of following it. The target was still there and nothing on the screen said why.`,
        {label:gone.label,ships:there,phase:world?.clash?.phase});
    },
  };
});

// 2. An order the screen offered is not refused.
const refusal=/\b(declined|refused|unavailable|not available|no longer|cannot|can’t|can't|not enough|unable|no room|too heavy|requires)\b/i;
export const offerHolds=()=>check('offer-holds','A button that can be pressed does what it says',row=>{
  let pressed=null;
  return {
    pressed(label,time){pressed={label,time};row.chances++;},
    look(look){
      if(!pressed)return;
      const line=look.changes.find(change=>refusal.test(change.now)&&!refusal.test(change.was)&&/^(receipt|status|targetStatus|radioReply|playerTradeStatus)$/.test(change.area));
      if(line){row.find(look,`“${pressed.label}” could be pressed and was refused: “${line.now.slice(0,160)}”`);pressed=null;}
      else if(look.time-pressed.time>1)pressed=null;
    },
  };
});

// 3. A stated time is true: it runs evenly, starts when it says, and does not run while the screen says it is held.
const clockSeconds=text=>{const m=/(\d+):(\d\d)\b/.exec(text);return m?+m[1]*60+ +m[2]:null;};
export const clocksTrue=()=>check('clocks-true','A clock on the screen tells the truth',row=>{
  let last=null,promise=null;
  return {look(look){
    const {screen,time}=look,step=screen.line('objective')+'|'+screen.line('dispatch').replace(/\d+/g,'#');
    const said=/\b(\d+) minutes? of flight time/i.exec(screen.all);
    if(said)promise={text:said[0],at:time};
    const area=['missionClock','missionDock'].map(id=>screen.line(id)).find(text=>clockSeconds(text)!==null);
    const left=area&&clockSeconds(area),heldNow=/starts when you arrive/i.test(area??'');
    if(left===null||left===undefined){last=null;return;}
    if(last&&last.step===step&&last.held===heldNow){
      row.chances++;
      const passed=last.left-left,real=time-last.time;
      const docked=screen.view==='port';
      if(heldNow&&passed>0)row.find(look,`The clock says it starts when you arrive, and it is already running: “${area}”`);
      else if(!heldNow&&(passed<real-2||passed>real+2)&&real<10)row.find(look,`The clock moved ${passed} s in ${round(real)} s: “${area}”`);
      else if(docked&&passed>0&&promise&&time-promise.at<1800&&!row.told){row.told=true;row.find(look,`The screen promised “${promise.text}”, and the clock runs while docked: “${area}”`);}
      if(real<1)return; // compare over at least a second
    }
    last={left,time,step,held:heldNow};
  }};
});

// 4. At every step the screen holds an action, a place, the deadline if one runs, and the goods it needs; and the place can be found from here.
export const stepClear=()=>check('step-clear','Each mission step shows what to do, where, by when and with what',row=>{
  let since=null;const done=new Set();
  return {look(look){
    const {screen,truth,time}=look,run=truth.state.missionSystem?.active;
    if(screen.view!=='flight'||!run||['success','failure'].includes(run.status)||inTransit(screen)){since=null;return;}
    const key=run.runId+'|'+(run.nodeTitle??run.next);
    if(since?.key!==key){since={key,time};return;}
    if(time-since.time<5||done.has(key))return;
    done.add(key);row.chances++;
    const all=screen.all,job=screen.line('dispatch'),missing=[];
    const waits=['wait','choice'].includes(run.objectiveType),away=run.systemId&&run.systemId!==truth.state.systemId;
    // A question is answered with the buttons under it.
    if(run.objectiveType!=='choice'&&!instructionIn(panelText(screen,[run.title,run.nodeTitle]))&&!instructionIn(run.nodeTitle))missing.push('what to do');
    const names=[systemNames[run.systemId],portById.get(run.siteId)?.name].filter(Boolean);
    if(!waits&&!marked(screen)&&!names.some(name=>all.includes(name)))missing.push('where it is');
    else if(!waits&&!marked(screen)&&(away||run.targetId||run.siteId||run.position))missing.push('a marker for the place it names');
    if(Number.isFinite(run.timeLeft)&&!/\d:\d\d/.test(screen.line('missionClock')+screen.line('chargingPlatforms')))missing.push('the deadline that is running');
    for(const item of run.objectives??[]){
      const goods=/\bunits? of ([\p{L} -]+)/u.exec([item.line,item.text].join(' '))?.[1]?.trim();
      if(goods&&item.status!=='complete'&&!all.toLowerCase().includes(goods.toLowerCase()))missing.push('the goods it needs ('+goods+')');
    }
    if(missing.length)row.find(look,`“${run.title}”, step “${run.nodeTitle??run.next}”: the screen does not show ${missing.join(', ')}. The panel says: “${job.slice(0,140)}”`,{mission:run.definitionId,step:run.nodeTitle});
  }};
});

// 5. A battle the player is sent to is there to be seen before the player is on top of it.
export const battleSeen=()=>check('battle-seen','A marked battle has ships in it well before you arrive',row=>{
  let trip=null;row.numbers.firstSeenKm=[];
  return {look(look){
    const {screen,player,truth}=look,at=screen.marks.battle;
    if(!at||player.following?.mark!=='battle'){if(!at)trip=null;return;}
    const range=markRange(at),cue=truth.state.battleCue??truth.state.pilots.find(p=>p.id===truth.pilotId)?.interceptStage?.target;
    if(!live(cue))return;
    if(!trip){if(range<9000)return;trip={seen:null};}
    if(trip.seen===null&&shipsNear(truth.state,cue).length){trip.seen=range;row.numbers.firstSeenKm.push(round(range/1000));if(range>=8000)row.chances++;}
    if(trip.seen===null&&range<8000&&!trip.told){trip.told=true;row.chances++;row.find(look,`${round(range/1000)} km from the marked battle there is not one ship to see.`,{label:at.label});}
  }};
});

// 6. After a wrong turn, the screen still leads back to the job, or says that it is lost.
export const wayBack=()=>check('way-back','After a wrong turn the screen leads back to the job',row=>{
  let open=null,known=0;
  return {look(look){
    const {screen,truth,player,time}=look,run=truth.state.missionSystem?.active,strays=player.strays??[];
    if(strays.length>known){known=strays.length;const stray=strays.at(-1);if(run)open={...stray,run:run.runId,title:run.title,until:time+100,flown:0};}
    if(!open||screen.view!=='flight'||inTransit(screen))return;
    if(run?.runId!==open.run||['success','failure'].includes(run?.status)){open=null;return;} // the job's end has its own words
    const place=[systemNames[run.systemId],portById.get(run.siteId)?.name].filter(Boolean);
    if(marked(screen)||place.some(name=>screen.all.includes(name))||['wait','choice'].includes(run.objectiveType)){open.flown=0;if(time>open.until){row.chances++;open=null;}return;}
    if((open.flown+=.2)<15)return;
    row.chances++;row.find(look,`After a wrong turn (${open.kind}) nothing on the screen led back to “${open.title}” for 15 s. The panel says: “${screen.line('dispatch').slice(0,120)}”`,{mission:run.definitionId});open=null;
  }};
});

// 8. Nothing on the screen is a raw id, `undefined` or an empty name.
const raw=/\bundefined\b|\bNaN\b|\[object|\bnull\b|\b[a-z]+_[a-z_]+\b|\b[A-Z][a-z]+(?:[A-Z][a-z]+)+(?=\s·|$)|· ·|“”/;
const realNames=/\b(McC|MacC|DeV|EarthForce|EarthGov|BabCom|MedLab|PsiCop|NewsNet)/;
export const plainWords=()=>check('plain-words','No raw ids or broken text on the screen',row=>{
  const read=new Set();
  return {look(look){
    for(const {area,now} of look.changes){
      const words=now.replace(/[\d.,:]+/g,'#');if(!now||read.has(words)||/mark$/.test(area))continue;
      read.add(words);row.chances++;
      const found=raw.exec(now);
      if(found&&!realNames.test(found[0]))row.find(look,`#${area} shows “${found[0]}” in “${now.slice(Math.max(0,found.index-50),found.index+60)}”`);
    }
  }};
});

// 9. No errors in the client or the server room.
export const noErrors=()=>check('no-errors','The client and the server throw nothing',row=>{
  let seen=0,rooms=0;
  return {look(look){
    row.chances++;
    for(;seen<look.seat.errors.length;seen++){const {error}=look.seat.errors[seen];row.find(look,'Client error: '+(error.stack??error).toString().split('\n').slice(0,3).join(' ').slice(0,300));}
    for(;rooms<look.seat.room.errors.length;rooms++)row.find(look,'Server error: '+String(look.seat.room.errors[rooms].stack).split('\n').slice(0,3).join(' ').slice(0,300));
  }};
});

export const allChecks=()=>[markStays(),offerHolds(),clocksTrue(),stepClear(),battleSeen(),wayBack(),plainWords(),noErrors()];
