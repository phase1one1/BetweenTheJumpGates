// One play session: a seat, a player and the checks, for so many game seconds. Everything a finding needs is recorded on the way.
import {screenChanges} from './screen.mjs';

export const LOOK=.2; // seconds between two looks: five a second
export function randomFrom(seed){let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}

// The last screen changes, without the ones that only flicker: at most two of any one area.
function latest(history,count=10){
  const rows=[],seen=new Map();
  for(let i=history.length-1;i>=0&&rows.length<count;i--){const n=(seen.get(history[i].area)??0)+1;seen.set(history[i].area,n);if(n<=2)rows.unshift(history[i]);}
  return rows;
}
/** Plays `seconds` with `player` and `checks`. `tape` is the list the seat's acts go to: [[step,act,argument]...]. */
export async function playSession({seat,player,checks,seconds,onLook}){
  const history=[],until=seat.time+seconds;
  let before=seat.screen();
  while(seat.time<until){
    // In a fight the eyes stay on the enemy: the marks are read fifteen times a second.
    await seat.wait(LOOK,player.fighting?15:5,player.track&&player.fighting?()=>player.track(seat):undefined);
    const screen=seat.screen(),changes=screenChanges(before,screen),time=seat.time;
    for(const change of changes)history.push({at:time,...change});
    if(history.length>400)history.splice(0,200);
    const look={time,screen,before,changes,player,seat,truth:seat.truth,recent:count=>latest(history,count)};
    for(const check of checks)check.look(look);
    onLook?.(look);
    before=screen;
    player.step(seat,screen);
  }
  for(const check of checks)check.end?.({time:seat.time,player,seat});
  return {seconds,history};
}

/** Plays a tape back: the same acts at the same steps, with nobody deciding anything. */
export async function playTape({seat,tape,seconds,onLook}){
  let next=0,rate=5,before=seat.screen();const until=seconds??tape.at(-1)[0]/30+1,history=[];
  const act={down:code=>seat.document.activeElement&&(seat.keys.add(code),seat.hold(...seat.keys)),up:code=>{seat.keys.delete(code);seat.hold(...seat.keys);},
    press:code=>seat.press(code.replace('Shift+',''),code.startsWith('Shift+')),steer:([turn,look])=>seat.steer(turn,look),fire:button=>seat.trigger(true,button),cease:button=>seat.trigger(false,button),
    click:what=>seat.clickAt(what),type:what=>seat.type(what),looks:value=>{rate=value;}};
  const upTo=step=>{for(;next<tape.length&&tape[next][0]<=step;next++)act[tape[next][1]](tape[next][2]);};
  seat.keys=new Set();
  while(seat.time<until){
    if(tape[next]?.[1]==='looks'&&tape[next][0]<=seat.room.steps)rate=tape[next++][2]; // recorded as the wait begins
    await seat.wait(LOOK,rate,()=>upTo(seat.room.steps));
    const screen=seat.screen(),changes=screenChanges(before,screen);
    for(const change of changes)history.push({at:seat.time,...change});
    onLook?.({time:seat.time,screen,changes,seat,truth:seat.truth,recent:count=>latest(history,count)});
    before=screen;
    while(next<tape.length&&tape[next][0]<=seat.room.steps&&tape[next][1]!=='looks'){act[tape[next][1]](tape[next][2]);next++;}
  }
  return {history};
}
