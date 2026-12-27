// The players. Each looks at the screen five times a second, wants one thing at a time, and uses the seat's hands.
// They read only readScreen(); nothing here may touch seat.truth.
import {alert,createHands,markRange} from './hands.mjs';
import {inTransit} from './screen.mjs';

// Habits. `fidget`: chance a minute of dropping what one is doing. `wrong`: chance that a choice is the plausible wrong one.
// `patience`: seconds of nothing new before trying something else. `wander` and `lag`: see hands.mjs.
export const HABITS={
  newcomer:{fidget:0,wrong:0,patience:45,wander:4,lag:.3,takesHelm:0},
  wanderer:{fidget:.5,wrong:.3,patience:25,wander:3,lag:.25,takesHelm:.7},
  passenger:{fidget:0,wrong:0,patience:45,wander:3,lag:.25,takesHelm:0,likes:'battles'}, // the same, and lets the course fly
  battler:{fidget:0,wrong:0,patience:45,wander:3,lag:.25,takesHelm:.7,likes:'battles'}, // opens the chart for a battle, and flies to it by hand
};

export function createPlayer(kind,random){
  const habit=HABITS[kind];if(!habit)throw Error('unknown player '+kind);
  const chance=p=>random()<p,pick=list=>list[Math.floor(random()*list.length)];
  const me={kind,goal:null,following:null,log:[],strays:[]};
  const hands=createHands(random,habit);
  let goalAt=0,portAt=null,portSteps=0,sinceNews=0,lastWords='',ignored=new Set(),flipAt=0,called=false;
  const want=(time,goal,why)=>{me.goal=goal;goalAt=time;me.log.push({at:time,want:goal?.kind??'nothing',why});};

  // What to do next, from what the screen offers.
  function choose(seat,screen,time){
    if(screen.marks.battle)return want(time,{kind:'follow',mark:'battle'},'a battle is marked');
    if(habit.likes==='battles')return want(time,!me.tried||time-me.tried>=12?{kind:'chart'}:{kind:'drift',for:12,still:true},'looking for a battle');
    if(screen.marks.mission&&!chance(habit.wrong))return want(time,{kind:'follow',mark:'mission'},'the mission marker');
    // The wrong but plausible thing, with a job in hand: another marker, another system, another berth, or no hurry at all.
    if(screen.marks.mission){
      const other=['battle','waypoint','target'].find(name=>screen.marks[name]),kinds=[other&&'wrong marker','other system','other berth','late'].filter(Boolean),stray=pick(kinds);
      me.strays.push({at:time,kind:stray});
      return want(time,{'wrong marker':{kind:'follow',mark:other},'other system':{kind:'chart'},'other berth':{kind:'dock'},late:{kind:'drift',for:90}}[stray],'strays: '+stray);
    }
    const roll=random();
    if(roll<.55)return want(time,{kind:'chart'},'look for something to do');
    if(roll<.85)return want(time,{kind:'dock'},'go and talk to people');
    want(time,{kind:'drift',for:15+random()*30},'look around');
  }
  function chart(seat,screen,time){
    if(screen.view!=='dialog:atlas'){if(me.goal.opened)return want(time,null,'the chart closed');me.goal.opened=true;seat.hold();seat.trigger(false);seat.press('KeyM');return;}
    if(time-goalAt<3)return; // reading
    const rows=screen.buttons.filter(row=>(habit.likes==='battles'?/Plot intercept$/:/Plot intercept$|Mark location$/).test(row.text));
    if(rows.length&&!me.goal.chose){const row=pick(rows);seat.click(row);me.goal.chose=row.text;return want(time,{kind:'travel',to:row.text},'chose '+row.text);}
    me.tried=time;seat.press('Escape');want(time,habit.likes?null:{kind:'dock'},'nothing on the chart');
  }
  // The course flies itself until the pilot steers.
  function travel(seat,screen,time){
    if(screen.marks.battle&&!me.goal.marked){me.goal.marked=time;if(chance(habit.takesHelm)){want(time,{kind:'follow',mark:'battle'},'takes the helm');return;}}
    if(/You have the helm/.test(screen.line('routeStripText')))return want(time,{kind:'follow',mark:'battle'},'the screen says the helm is mine');
    if(!screen.line('routeStripText')&&!inTransit(screen)&&time-goalAt>8)return want(time,null,'the course is gone');
    if(time-goalAt>600)want(time,null,'gave up travelling');
    const battle=screen.marks.battle;me.following=battle?{mark:'battle',label:battle.label,range:markRange(battle)}:null;
    seat.hold();
  }
  function follow(seat,screen,time){
    const {mark}=me.goal,at=screen.marks[mark];
    if(at){me.following={mark,label:at.label,range:markRange(at)};me.goal.lost=null;hands.point(seat,at);seat.hold('KeyW');
      if(mark==='mission'){
        // The panel names a jump, or the marker is a berth: the keys on the screen do that better than the stick.
        if(/Next jump|Gate to/.test(screen.line('dispatch')+at.label)&&!screen.line('routeStripText')){seat.press('KeyX',true);return want(time,{kind:'travel',to:'the next jump'},'the panel names a jump');}
        if(/Request docking|Land at|Brake to/.test(screen.line('dock')))return want(time,{kind:'dock'},'the job is at this berth');
      }
      if(markRange(at)<900)want(time,{kind:'stay',mark,for:12},'arrived');return;}
    // The mark is gone. A person keeps going for a few seconds and then wonders.
    me.goal.lost??=time;
    if(time-me.goal.lost>6){me.following=null;want(time,null,'the marker is gone');}
  }
  // At the place: slow down, keep the marker in sight, and see what happens.
  function stay(seat,screen,time){
    const at=screen.marks[me.goal.mark];me.following=null;
    if(at)hands.point(seat,at);
    if(me.goal.mark==='mission'&&/Request docking|Land at/.test(screen.line('dock')))return want(time,{kind:'dock'},'the job is at this berth');
    seat.hold(...(markRange(at)>1500?['KeyW']:['KeyB']));
    if(time-goalAt>me.goal.for)want(time,at&&!chance(habit.wrong)?{...me.goal}:null,at?'still waiting here':'nothing more here');
  }
  function dock(seat,screen,time){
    me.following=screen.marks.waypoint?{mark:'waypoint',label:screen.marks.waypoint.label,range:markRange(screen.marks.waypoint)}:null;
    if(/Request docking|Land at/.test(screen.line('dock'))){seat.hold();seat.press('KeyX');return;}
    seat.hold(...(/Brake to/.test(screen.line('dock'))?['KeyB']:['KeyG','KeyW']));
    if(time-goalAt>240)want(time,null,'gave up docking');
  }
  function port(seat,screen,time){
    if(portAt===null){portAt=time;portSteps=0;seat.hold();seat.trigger(false);me.following=null;}
    const stay=kind==='newcomer'?40:20;
    if(time-portAt>portSteps*4&&time-portAt<stay){
      portSteps++;
      // Looks in, tries what is on offer, and answers whoever is talking.
      const rows=screen.buttons.filter(row=>!row.node.closest('header')&&!/undock|depart|launch|switch|sell|journal|settings/i.test(row.text+row.id));
      const talk=rows.filter(row=>row.node.closest('.mission-actions,.venue,#missionDock'));
      if(called){const scene=screen.buttons.find(row=>/^Scene$/.test(row.text)&&row.node.dataset.service);if(!talk.length&&scene){seat.click(scene);return;}}
      if(rows.length)seat.click(pick(talk.length&&!chance(habit.wrong)?talk:rows));
    }
    if(time-portAt>=stay){called=false;seat.click('undock');portAt=time-stay+3;}
  }

  me.track=seat=>{const now=seat.glance();hands.see(now,seat.time);if(me.engaged)hands.track(seat,now);};
  me.step=(seat,screen)=>{
    me.engaged=false;
    hands.see(screen,seat.time);
    const time=seat.time,words=screen.line('objective')+screen.line('dispatch')+screen.line('flightRadio');
    if(words!==lastWords){lastWords=words;sinceNews=time;}
    if(screen.view.startsWith('dialog:')&&me.goal?.kind!=='chart'){
      me.following=null;seat.hold();seat.trigger(false);
      if(screen.view==='dialog:recoveryReceipt'){seat.click('confirmRecovery');want(time,null,'shot down');return;}
      if((flipAt+=.2)<2)return; // reads it first
      // Someone here is waiting. Going to them starts the visit again, and they come first.
      if(screen.view==='dialog:departureCatch'){flipAt=0;const stays=!chance(habit.wrong);portAt=null;called=stays;seat.click(screen.buttons.find(row=>stays===/open the scene|stay/i.test(row.text))??screen.buttons[0]);return;}
      flipAt=0;const out=screen.buttons.findLast(row=>/continue|close|not now|cancel|done|×|ok/i.test(row.text))??screen.buttons[0];
      if(out)seat.click(out);return;
    }
    flipAt=0;
    if(screen.view==='port'){me.goal=null;return port(seat,screen,time);}
    portAt=null;
    const answers=screen.buttons.filter(row=>row.node.closest('#flightRadio .radio-actions'));
    if(answers.length&&!ignored.has(answers[0].text)){
      if(chance(habit.wrong/2)){ignored.add(answers[0].text);me.strays.push({at:time,kind:'no answer'});return;}
      if(chance(.05)){seat.click(pick(answers));}// about four seconds to read a call
    }
    if(alert(screen)&&me.goal?.kind!=='chart'){me.fighting=true;return void (me.engaged=hands.fight(seat,screen));}
    if(me.fighting){me.fighting=false;hands.cease(seat);}
    if(me.goal&&chance(habit.fidget/300))want(time,null,'changed their mind');
    if(!me.goal){me.following=null;choose(seat,screen,time);}
    if(!me.goal)return;
    ({chart,travel,follow,dock,stay,drift(){me.following=null;seat.hold(...(me.goal.still?[]:['KeyW']));seat.steer(0,0);if(time-goalAt>me.goal.for)want(time,null,'had a look');}})[me.goal.kind](seat,screen,time);
    if(time-Math.max(sinceNews,goalAt)>habit.patience*6)want(time,null,'nothing is happening');
  };
  return me;
}
