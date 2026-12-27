// A person's hands on the stick and the trigger. They work from marks on the screen, a reaction time late, with an aim that wanders.
// The numbers are those of the project's human model (packages/sim/aim-assist-eval.mjs): 200 ms, a wander of 2 to 4 degrees, 4 degrees to fire.
import {VIEW} from './browser.mjs';
import {againstTime} from './senses.mjs';
import {CYCLE_SECONDARY_KEY} from '../../apps/client/secondary-readout.mjs';

const DEGREE=VIEW.height/2/Math.tan(VIEW.fov/2)*Math.PI/180; // pixels
const metres=label=>{const m=/([\d.]+) (km|m)\b/.exec(label);return m?+m[1]*(m[2]==='km'?1000:1):Infinity;};
export const markRange=mark=>mark?metres(mark.label):Infinity;
// In a fight the marks of ships that are not selected show no distance. One he can see in front of him is worth turning to; selected, it says how far it is.
export const sightRange=mark=>{const range=markRange(mark);return range===Infinity&&mark&&!mark.edge?4000:range;};
export const alert=screen=>/combat alert/i.test(screen.line('combatWarning'));
const name=mark=>mark.label.replace(/[\d.]+/g,'#').replace(/ (k?m|· Behind)\b/g,'');
/** The ship is wanted alive, by the words on its mark. */
// Out of action, and nobody asks for more: a disabled ship marked "Objective: Destroy" is still to be shot.
export const spentShip=mark=>!!mark?.disabled&&!/Objective: Destroy/.test(mark.label??'');
export const wantedAlive=mark=>/Objective: (Board|Disable)/.test(mark?.label??'');
/** How big a fighter looks from there, in degrees from its middle to its edge: a mark on the ship is on target, however near it is. */
const looksAs=range=>Math.min(3,Math.atan(12/Math.max(range,50))*180/Math.PI);
/** The second trigger is a light gun: it names a pulse or a small gun and counts no rounds. Missiles and beams hit too hard for a ship wanted alive. */
export const lightGun=words=>/pulse|cannon|gun/i.test(words)&&!/heavy|beam|×/i.test(words);
const FOCAL=VIEW.height/2/Math.tan(VIEW.fov/2);
/** Where to point so that the way passes outside a ring. `ring`: metres round the ship that must stay clear. */
export function around(at,ship,ring){
  const range=Math.max(1,markRange(ship)),turn=Math.min(1.05,Math.asin(Math.min(1,ring/range))),room=FOCAL*Math.tan(turn),dx=at.x-ship.x,dy=at.y-ship.y,size=Math.hypot(dx,dy);
  if(size>=room)return at;
  return {...at,edge:false,x:ship.x+(size<2?1:dx/size)*room,y:ship.y+(size<2?0:dy/size)*room};
}
const clamp=(value,most)=>Math.max(-most,Math.min(most,value));
// What a person feels of the ship under the hands: a turn builds up over a fifth of a second and eases off with the stick.
const RISE=.22;
/** From a share `from` of the full turn, `time` seconds with the stick at `stick`: the share reached, and how much was turned on the way. */
export function follows(from,stick,time){
  const start=Math.sign(from)===Math.sign(stick)?Math.min(Math.abs(from),Math.abs(stick)):0,rise=Math.min(time,(Math.abs(stick)-start)*RISE),end=start+rise/RISE;
  return {share:Math.sign(stick)*end,turned:Math.sign(stick)*(end*time-(end-start)*rise/2)};
}

/** The hull, in percent, at which a ship that is wanted alive gets the light gun alone. */
const EASE_OFF=45;
/** A chase that comes no nearer: beyond so many metres, for so many seconds, and how near is near enough. */
const TAIL_FROM=1800,TAIL_SECONDS=6,TAIL_END=1300;
/** `wander`: how far the aim strays, in degrees. `lag`: seconds between seeing and acting. */
/** Seconds of full stick that turn a fighter well past a right angle, away from the hull in front of it. */
const TURN_OFF=2;
export function createHands(random,{wander=4,lag=.2,spare=[.12,.4],senses=null,wanted:asked_=()=>0,part=()=>null}={}){
  // The ship under the job's own marker comes before the others the job lists. Its name is kept, for the marker goes away while it is selected.
  let job=null;
  const nameOf=mark=>/^(?:Objective: \w+|Target|Drive off|Mission) · ([^·]+?) · /.exec(mark?.label??'')?.[1]??null;
  const wanted=(ship,ships,time)=>asked_(ship,ships,time)||(job&&(ship?.label??'').split(' · ').includes(job)?.5:0);
  const hold=(seat,...keys)=>seat.hold(...(senses?senses.keys(keys,seat.time,true):keys));
  const line={bars:'',at:0,until:-9,key:'',tries:0}; // the line of fire: since when the enemy has not been hurt, and the sidestep out of a blocked one
  const around_={name:'',seen:0,out:-9}; // since when the enemy close by has been out of view, and the way out of a circle beside it
  let tail=null; // the chase of the selected ship: how near he has been, since when he has come no nearer, and whether he has opened up
  const past=[],sticks=[],gauss=()=>Math.sqrt(-2*Math.log(random()||1e-9))*Math.cos(2*Math.PI*random());
  // A hull between the pilot and the enemy: since when the ship has been pushing against it, and the way round that is being tried.
  let pushing=null,touched=0,detour=null,tries=0,going='';
  // Each way twice: a second turn the same way points him back where he came from, and that way was open.
  const WAYS=[[0,-1],[0,-1],[1,0],[1,0],[0,1],[0,1],[-1,0],[-1,0]];// `going`: the marked ship the pilot is turning to
  let partAt=-9,aim={x:0,y:0},round=null,cycled=0,asked=-9,fresh=false,missed=0,resting=false;
  // A person who flies a ship knows where the picture will be when the hand's move arrives. `learned` is how many pixels a second the
  // picture moves at full stick, `drift` how fast the other ship slides across it.
  let learned=450,seen=null,drift={x:0,y:0};
  const shown=()=>past.findLast(row=>row.at<=past.at(-1).at-lag+.01)??past[0];
  function ahead(mark,at){
    // How much of a full turn the hands gave between two moments.
    const gave=(axis,from,to)=>sticks.reduce((sum,row,i)=>{
      const a=Math.max(row.at,from),b=Math.min(sticks[i+1]?.at??to,to);if(b<=a)return sum;
      if(!senses?.sure)return sum+(b-a)*row[axis];
      const start=follows(row.share[axis],row[axis],a-row.at).share;return sum+follows(start,row[axis],b-a).turned;},0);
    const moved=axis=>gave(axis,at,past.at(-1).at)*learned;
    if(seen&&seen.name===name(mark)&&at>seen.at&&at-seen.at<.5){
      const time=at-seen.at,sure=senses?.sure,stick=sticks.findLast(row=>row.at<=seen.at)??{x:0,y:0};
      for(const axis of ['x','y']){
        const speed=clamp((mark[axis]-seen[axis])/time,1500);
        const turn=sure?gave(axis,seen.at,at)/time:stick[axis];
        drift[axis]+=(clamp(speed+turn*learned,500)-drift[axis])*Math.min(1,time*(sure?4:2.5));
        // Who knows the ship also learns from small moves, and that a nimble one turns the picture by twice its height in a second.
        const [least,middle,room]=senses?.sure?[.15,1000,850]:[.4,700,550];
        if(Math.abs(turn)>least)learned+=(clamp((drift[axis]-speed)/turn-middle,room)+middle-learned)*time*(sure?.6:.3);
      }
    }else if(seen?.name!==name(mark))drift={x:0,y:0};
    if(at!==seen?.at||seen.name!==name(mark))seen={x:mark.x,y:mark.y,at,name:name(mark)};
    return {x:mark.x+drift.x*lag-moved('x'),y:mark.y+drift.y*lag-moved('y')};
  }
  // Screen axes: x right, y down. The stick's own y is up.
  const steer=(seat,x,y)=>{
    const last=sticks.at(-1),share=axis=>last?follows(last.share[axis],last[axis],seat.time-last.at).share:0;
    sticks.push({x,y,at:seat.time,share:{x:share('x'),y:share('y')}});if(sticks.length>40)sticks.shift();seat.steer(x,-y);};
  const hands={
    /** Call with every picture, before anything else. */
    see(screen,at){
      const time=past.length?at-past.at(-1).at:0;past.push({at,marks:screen.marks,pip:screen.pip,part:screen.part});if(past.length>30)past.shift();
      for(const axis of ['x','y'])aim[axis]+=-aim[axis]*time+wander*DEGREE*Math.sqrt(2*time)*gauss()*.7;
    },
    /** Points the nose at a place on the screen. True when it is under the sight. `calm`: how much of the wander shows; little when nobody shoots. */
    point(seat,mark,at=shown().at,calm=.15){
      if(mark.edge){
        // Right behind, the arrow flips from side to side. A person picks one way round and keeps turning.
        const dx=mark.x-VIEW.width/2,dy=mark.y-VIEW.height/2,size=Math.hypot(dx,dy)||1,way={x:dx/size,y:dy/size};
        round=/behind/i.test(mark.label)?round??way:way;
        seen=null;steer(seat,(round??way).x,(round??way).y);return false;
      }
      round=null;
      const to=ahead(mark,at),dx=to.x-VIEW.width/2,dy=to.y-VIEW.height/2;
      const soon=senses?.sure?.45:.35;
      steer(seat,clamp(((dx+aim.x*calm)/soon+drift.x)/learned,1),clamp(((dy+aim.y*calm)/soon+drift.y)/learned,1));
      hands.off=Math.hypot(dx,dy)/DEGREE;return hands.off<4;
    },
    /** The next look of a fight chooses its target anew. */
    pickNew(){fresh=true;},
    cease(seat){seat.trigger(false);seat.trigger(false,2);},
    // The second trigger, as its own line on the screen explains it: wind up and let go, hold for a lock, or just hold.
    second(seat,screen,on){
      const ready=/Release to fire|discharged/.test(screen.line('coilCharge'));
      seat.trigger(on&&!ready,2);
      if(screen.text.has('cycleNext')&&seat.time-cycled>12){cycled=seat.time;seat.trigger(false,2);seat.press(CYCLE_SECONDARY_KEY);}
    },
    /** The lead mark has been seen to sit in the middle of the sight, within so many pixels, for a quarter of a second. */
    still(most){const now=shown(),seen=past.filter(row=>row.at<=now.at&&row.at>now.at-.25);return seen.length>1&&seen.every(row=>row.pip&&Math.hypot(row.pip.x-VIEW.width/2,row.pip.y-VIEW.height/2)<=most);},
    /** Between two looks: keeps the sight on the enemy and the finger on the trigger. */
    track(seat,screen){
      const {at,marks,pip,part:spot}=shown(),mark=marks.target;if(!mark)return false;
      // The bracket shows that the ship is out of action: lets go at once, a reaction time later.
      if(spentShip(mark)){hands.cease(seat);return false;}
      const range=markRange(mark),sure=wantedAlive(mark)?null:senses?.sure,winds=sure&&screen.winds&&range>sure.windFrom,reach=winds?sure.wind:sure?.far??2500,lead=spot&&!mark.edge&&range<reach?{...mark,x:spot.x,y:spot.y}:pip&&!mark.edge&&range<reach?{...mark,x:pip.x,y:pip.y}:mark,near=hands.point(seat,lead,at,sure?sure.wander/wander:1),on=near&&(!sure||hands.off<Math.max(sure.fire,looksAs(range)));
      // Lets the guns fill up again once they run dry.
      if(screen.weaponCharge<spare[0])resting=true;else if(!(screen.weaponCharge<spare[1]))resting=false;
      // A ship that is wanted alive: everything he has until it is well hurt, for others may be shooting at it and mean to break it up.
      // From there on the light gun alone. With heavy guns only, short bursts from close by once its armor is nearly gone, with time to see what
      // each one did.
      const wanted=wantedAlive(mark),light=wanted&&lightGun(screen.second),alive=wanted&&(light?screen.targetArmor<=0&&screen.targetHull<=EASE_OFF:screen.targetArmor<=25),gentle=light&&alive;
      if(wanted)seat.trigger(light&&on&&range<1200,2);
      if(gentle){seat.trigger(false);return on&&range<2500;}
      // A gun that is wound up first reaches much further: winds it while turning in, and lets go when the mark is right in the middle.
      if(sure&&hands.off<6&&range<reach)senses.linesUp(seat.time);
      if(sure&&screen.winds&&!winds)seat.trigger(false,2);
      if(winds)seat.trigger(range<sure.wind&&!mark.edge&&hands.off<8&&!/discharged/.test(screen.coil)&&!(/Release to fire/.test(screen.coil)&&hands.still(sure.still)),2);
      // The lead mark belongs to the gun that is winding up: the other guns would miss by it.
      seat.trigger(!winds&&on&&range<(alive?700:sure&&pip?sure.far:2000)&&!resting&&!(alive&&seat.time%1.6>.5));
      return on&&range<reach;
    },
    /** Something large is in the way and the ship lies against it: turns off to one side, flies clear and comes back from there. When that
     *  way is shut too, turns on until he faces the way he came; the next time another side. True while it does. `near`: metres to what he is after; right beside that he pushes on for a while, for it may be what he touches. */
    turnsOff(seat,screen,near=Infinity){
      const time=seat.time,off=()=>{detour={turn:time+TURN_OFF,until:time+7,way:WAYS[tries++%WAYS.length]};};
      // The notice takes turns between the hull he touches and the station that his shots land on: a moment without either is not yet clear. Shots
      // that land on it are no contact by themselves.
      const notice=screen.line('combatNotice'),contact=/Hull contact/.test(notice),speed=+(/([\d.]+) m\/s/.exec(screen.line('speed'))?.[1]??99);
      if(contact||pushing!==null&&/^Hit · .*structure/.test(notice)){pushing??=time;touched=time;if(!detour&&time-pushing>(near<=150?4:1.5)){tries+=tries%2;off();}}else if(time-touched>1)pushing=null;
      // Clear of it and moving: back to the job.
      if(detour&&(time>=detour.until||time-detour.turn>1&&time-touched>1&&speed>100))detour=null;
      if(!detour)return false;
      // Straight on and still not moving: this way is shut as well.
      if(time-detour.turn>1.2&&speed<25)off();
      // Turns away once and then flies straight out. Turning on and on with the engine lit only spins him against the hull. He touches it already,
      // so he does not brake for the collision line either: that would keep him there.
      hands.cease(seat);const turning=time<detour.turn;steer(seat,...(turning?detour.way:[0,0]));seat.hold(...(turning?[]:['KeyW','ShiftLeft']));return true;
    },
    /** One look of a dogfight against the selected ship. */
    fight(seat,screen){
      // While the ship the job names is selected, its marker goes on to the next one on the list. That is no new order: he finishes this one first.
      const mine=screen.marks.target,busy=job&&mine&&!mine.disabled&&(mine.label??'').split(' · ').includes(job);
      if(screen.marks.mission&&!busy)job=nameOf(screen.marks.mission);
      const target=shown().marks.target,now=screen.marks.target;
      // This comes before the choice of a target: he also lies against a hull while he looks for the next enemy.
      // False: between two looks nothing may pull the nose back to the enemy (`track`), or he never gets away from the hull.
      if(hands.turnsOff(seat,screen,markRange(target)))return false;
      const doomed=/Objective: Destroy/.test(now?.label??'')||screen.ships.some(ship=>/Objective: Destroy/.test(ship.label)&&now&&Math.hypot(ship.x-now.x,ship.y-now.y)<30),spent=!doomed&&(now&&!wantedAlive(now)&&!(job&&(now.label??'').includes(job))&&/Unprovoked fire is a crime/.test(screen.line('targetRegistry'))||now?.disabled||screen.ships.some(ship=>ship.disabled&&now&&Math.hypot(ship.x-now.x,ship.y-now.y)<30))||(doomed?/surrender|destroyed|friendly|ally|civilian|protect|neutral/i:/disabled|surrender|destroyed|friendly|ally|civilian|protect|neutral/i).test(screen.line('targetDisposition')+(now?.label??''));
      // Another enemy is much nearer than the one selected, or shoots from behind: take that one. Not away from the ship the job names: the choice
      // below would only come back to it, and the guns would be silent meanwhile.
      const near=Math.min(...screen.ships.filter(ship=>ship.role==='target').map(markRange)),other=now&&!wantedAlive(now)&&(near<markRange(now)*.5&&!wanted(now,screen.ships,seat.time)||senses?.stalked&&!wanted(now,screen.ships,seat.time)&&senses.behind.range<markRange(now)*.7||screen.ships.some(ship=>wantedAlive(ship)&&!ship.disabled)||!wanted(now,screen.ships,seat.time)&&screen.ships.some(ship=>ship.role==='target'&&!ship.disabled&&wanted(ship,screen.ships,seat.time)))&&seat.time-asked>(againstTime(screen)?1.5:5);
      if(!now||!target||spent||other||fresh){
        hands.cease(seat);
        // The ship the job is about comes first, then the nearest one it marks: turn to it, and select what is in the sight. With none
        // marked, the closest hostile.
        const open=screen.ships.filter(ship=>ship.role==='target'&&!spentShip(ship)&&sightRange(ship)<8000).sort((a,b)=>wantedAlive(b)-wantedAlive(a)||wanted(b,screen.ships,seat.time)-wanted(a,screen.ships,seat.time)||sightRange(a)-sightRange(b)),best=open[0],kept=best&&open.find(ship=>nameOf(ship)===going);
        // Two marks at like distances took turns being the nearest one, and the pilot turned to neither: stays with the first until another matters more or is half as far.
        const marked=kept&&!wantedAlive(best)&&wanted(best,screen.ships,seat.time)<=wanted(kept,screen.ships,seat.time)&&markRange(best)>markRange(kept)*.5?kept:best;const to=marked&&nameOf(marked)||'';if(to!==going)missed=0;going=to;
        const lined=marked&&hands.point(seat,marked,seat.time,1);
        if((!marked||lined)&&seat.time-asked>.6){fresh=false;asked=seat.time;seat.press(!marked?'KeyT':missed++%3?'Tab':'KeyY');}// Y takes the ship in the sight. Tab goes through all of them in turn: only when a friend beside it was taken
        // Brakes while it is out of view: a turn at full speed is a circle around it.
        hold(seat,...(marked&&markRange(marked)<2600&&!wantedAlive(marked)&&senses?.throttle(markRange(marked),marked.edge)||[marked?.edge&&markRange(marked)<8000?'KeyB':'KeyW']));return false;
      }
      // Another one than he turned to was selected: the next try goes on where this one stopped, or the same wrong one comes up for ever.
      if(!going||(now.label??'').split(' · ').includes(going))missed=0;
      const range=markRange(target);
      // Full stick for long and the enemy, close by, never comes round: he circles beside it. Stops turning, flies straight out and turns again.
      if(!now.edge||range>600||around_.name!==name(now)){around_.name=name(now);around_.seen=seat.time;}else if(seat.time-around_.seen>8){around_.out=seat.time+3;around_.seen=seat.time;}
      if(seat.time<around_.out){hands.cease(seat);steer(seat,0,0);seat.hold('KeyW');return false;}
      const on=hands.track(seat,screen),aims=part(seat.time),here=aims&&screen.parts.find(row=>row.kind.startsWith(aims.slice(0,4)));
      if(here&&!here.chosen&&seat.time-partAt>.7){partAt=seat.time;seat.press('Quote');}
      if(!wantedAlive(now)&&!(senses?.sure&&screen.winds))hands.second(seat,screen,on);
      // Closes in to a few hundred metres and does not ram. No sidestep: it spoils the aim, and few people manage both.
      // With the enemy out of view the brake makes the turn tight; full thrust would only draw a wide circle around it.
      // The instruments give the distance to stop. A big ship that brakes too late rams what it was sent to catch.
      const stop=+(/Stop ([\d.]+) m/.exec(screen.line('flightVector'))?.[1]??0),room=range-stop*1.3;
      const slow=['KeyB'],steady=wantedAlive(now)?null:senses?.throttle(range,now.edge&&range<2600);
      // Too close to keep pointing at it while moving on: goes past its side, and turns once it is behind. A ship that stands still, such as one
      // clamped to a hull, is shot from where he is.
      if(senses?.keepsMoving&&range<300&&!now.edge&&!/Stationary/.test(screen.line('targetMotion'))){seat.trigger(false);hands.point(seat,around(now,now,280),seat.time,1);}
      // One that flies as fast as he likes to fly stays as far ahead for ever, and the range on its mark says so: opens up until he is on it.
      if(tail?.name!==name(now)||range<tail.least*.93)tail={name:name(now),least:range,at:seat.time,on:tail?.name===name(now)&&tail.on};
      if(now.edge||range<TAIL_END)tail.on=false;else if(range>TAIL_FROM&&seat.time-tail.at>TAIL_SECONDS)tail.on=true;
      const far=(tail.on||range>(senses?.longWay??2600))&&!now.edge;
      // His shots land on the station and the enemy's bars don't move: something is in the line. Slides to one side and shoots from there, each time another.
      const bars=screen.line('targetDefenses');if(bars!==line.bars||now.edge){line.bars=bars;line.at=seat.time;}
      if(/^Hit · .*structure/.test(screen.line('combatNotice'))&&seat.time-line.at>4&&seat.time>line.until+2){line.until=seat.time+2.5;line.key=['KeyR','KeyD','KeyF','KeyA'][line.tries++%4];}
      if(seat.time<line.until){seat.hold(line.key);return true;}
      // One that stands still, such as a craft clamped to a hull, is shot from a stop in front of it: flying on at any speed ends against that hull.
      if(steady&&room<250&&/Stationary/.test(screen.line('targetMotion')))hold(seat,...slow);
      else if(steady)hold(seat,...(far?['KeyW','ShiftLeft']:steady));
      else hold(seat,...(now.edge&&range<2600||room<350?slow:room>500?['KeyW']:[]),...(far?['ShiftLeft']:[]));
      return true;
    },
    /** Turns away from the enemies in view and runs, with the boost. */
    flee(seat,screen,keys=null){
      hands.cease(seat);const foe=screen.marks.target,edge=!foe||foe.edge;
      // Off the screen already: straight on. In the picture: turns so that it slides out of it.
      if(edge)seat.steer(0,0);else{const dx=foe.x-VIEW.width/2,dy=foe.y-VIEW.height/2,size=Math.hypot(dx,dy)||1;steer(seat,-dx/size,-dy/size);}
      hold(seat,...(keys??['KeyW',...(edge?['ShiftLeft']:[])]));
    },
  };
  return hands;
}
