// A player with one mission in mind, from the berth to the result screen. Works from readScreen() alone, like the players in players.mjs.
import {alert,around,createHands,markRange,sightRange,spentShip} from './hands.mjs';
import {VIEW} from './browser.mjs';
import {carried,inTransit} from './screen.mjs';
import {createErrand,onRock} from './errands.mjs';
import {ABILITIES,FOR_MISSIONS,createSenses} from './senses.mjs';
import {holdsFire,isPartOf,partIn} from './orders.mjs';

// `wander`: aim error in degrees. `lag`: seconds between seeing and acting. `read`: the least seconds before answering a scene.
// `fires` false never pulls a trigger. `detour`: what goes wrong once under way.
export const MISSION_HABITS={
  newcomer:{wander:4,lag:.3,read:6},
  fighter:{wander:2,lag:.2,read:3},          // the stronger setting: a practised player's aim and reactions, the same screen
  follower:{wander:4,lag:.3,read:6,holdsFire:true}, // follows the marker and never fights back
  idle:{wander:4,lag:.3,read:6,holdsFire:true,idles:true}, // takes the job, reaches what it is about, then does nothing at all
  pauser:{wander:2,lag:.2,read:3,pauses:60},  // the fighter, but at the start of every step in flight it touches nothing for a minute
  reader:{wander:2,lag:.2,read:3,reads:true}, // the fighter, who reads every scene to its end and never uses the overdrive on the way
  late:{wander:3,lag:.25,read:6,detour:'late'},
  lost:{wander:3,lag:.25,read:6,detour:'wrong place'},
  fickle:{wander:3,lag:.25,read:6,detour:'changed mind'},
};
const answersIn=screen=>screen.buttons.filter(row=>row.node.closest('.mission-actions,.mission-hail-answer,.dock-answers')&&!row.node.closest('.dock-ask,.locked')&&!/abandon|not now|end this|navigate|track|open journal|payment and|^acknowledge\W*$/i.test(row.text));
const wordsOf=row=>row.node.querySelector?.('.mission-choice-label')?.textContent?.trim()||row.text;
const same=(a,b)=>a.replace(/\W+/g,'').toLowerCase()===b.replace(/\W+/g,'').toLowerCase();

/** `apart`: a flight that stands apart from the campaign: the Journal has it. `title`: the mission wanted, as the game names it. `by`: who offers it. `prefer`: answers to give when they are offered; otherwise the first.
 * `underWay`: in flight already, with a job in hand (parity/stage.mjs). `onlyFight`: that job is the fight at hand, and the screen shows no other. `able`: the abilities of senses.mjs it has. */
/** The buttons of the boarding panel that send the team over (apps/client/space-law.js). */
const BOARDS=/^(Board & Loot|Board and seize|Recover shipment|Send your team across)/;
/** The job names this ship: on its mark (“Target · Shadow flight leader · 3.8 km”) or in a line of the checklist. */
export function namedByJob(ship,screen){
  const name=(ship.label??'').replace(/^(?:Target|Objective: \w+|Drive off)[ ·]*/,'').replace(/ · .*$/,'').trim();
  if(name.length<4||/^[\d.]+ k?m/.test(name))return false;
  return (screen?.marks.mission?.label??'').includes(name)||(screen?.line('missionChecklist')??'').includes(name);
}
/** How long a person stays in a scene with so many words on the page, in seconds. Fitted to 74 scenes that people answered and whose page is on record
 * (2026-12-26, the work part of tools/calibrate/split.json; the held-out flights were not used). Their median is 20 s. A single stay differs from
 * this by a factor of 2.5 on average, from a flat 20 s by 2.9: some read every word, some had read it the day before. */
export const readingTime=words=>Math.min(45,2+words/7);
const count=text=>text.split(/\s+/).filter(Boolean).length;
/** `skims`: answers a scene after `read` seconds, however long it is. For flights in which nobody looks at the scenes. */
/** He is inside the place he has to hold, by the readout, and nothing is marked to fly to. `look`: the ship with its name on the screen, the nearest first. */
export function heldPlace(screen){
  if(screen.marks.mission||!/^Holding position · .*[\d.]+ k?m to the edge/.test(screen.line('scanReadout')))return null;
  return {look:screen.ships.filter(ship=>ship.role==='named').sort((a,b)=>markRange(a)-markRange(b))[0]};
}
export function createMissionPlayer(kind,random,{title,by,apart=false,prefer=[],underWay=false,onlyFight=false,skims=false,able=onlyFight?ABILITIES:[...ABILITIES,...FOR_MISSIONS],skill=null}){ // `skill`: whose hands (skill.mjs)
  if(!MISSION_HABITS[kind])throw Error('unknown player '+kind);const habit={...MISSION_HABITS[kind],...skill?.habit};
  const can=new Set(able.filter(name=>!skill?.lacks.includes(name))),senses=createSenses(random,can,skill?.sure),aims=()=>can.has('parts')?jobPart:null,hands=createHands(random,{...habit,senses,wanted:(ship,ships,time)=>isPartOf(ship,aims())?2:can.has('job')&&namedByJob(ship,me.screen)?1:0,part:time=>aims(time)?.part??null}),pick=list=>list[Math.floor(random()*list.length)];
  const me={kind,following:null,log:[],strays:[],choices:[],result:null,accepted:underWay,launched:underWay,fights:0,goal:null,skills:[...can],holdsFire:!!habit.holdsFire};
  let jobPart=null,jobLine='',viewAt=0,view='',tries=0,last=0,talked=new Set(),askedOf=new Set(),jumpAt=-99,pressAt=-99,strayUntil=0,strayed=0,legAt=0,leg='',courseAt=0;
  const note=(time,what)=>{if(me.log.at(-1)?.what!==what)me.log.push({at:Math.round(time*10)/10,what});};
  const errand=createErrand(hands,note);
  const every=(time,seconds)=>{if(time-last<seconds)return false;last=time;return true;};

  function answer(seat,screen,rows){
    const wanted=rows.find(row=>prefer.some(label=>same(label,wordsOf(row))))??rows[0],label=wordsOf(wanted);
    const shown=wanted.node.closest('.dock-answer,.mission-hail-answer,.mission-offer,.dock-answers,.mission-actions')?.textContent?.replace(/\s+/g,' ').trim()??'';
    me.choices.push({at:Math.round(seat.time),label,offered:rows.map(wordsOf),shown:shown.slice(0,600)});
    note(seat.time,`answers “${label}”`);seat.click(wanted);
  }
  function dialogue(seat,screen,time){
    seat.hold();hands.cease(seat);me.following=null;
    if(screen.view==='dialog:missionResult'){
      me.result={at:Math.round(time),text:screen.all,title:screen.line('missionResult')};note(time,'reads the result');
      if(time-viewAt>(habit.reads?12:3))me.done='result screen';return;
    }
    if(time-viewAt<2)return;
    if(errand.dialog(seat,screen,time))return;
    if(screen.view==='dialog:recoveryReceipt'){me.deaths=(me.deaths??0)+1;me.diedOf=screen.all.replace(/\s+/g,' ').slice(0,500);note(time,'was shot down');viewAt=time;if(me.deaths>=8){me.done='gave up: shot down eight times';return;}seat.click('confirmRecovery');return;}
    if(!every(time,1.4))return;
    if(apart&&!me.accepted&&screen.view==='dialog:campaignJournal'){
      const tab=screen.buttons.find(row=>row.node.dataset?.journalTab==='campaign'),fly=screen.buttons.find(row=>/^Fly it/.test(row.text)&&row.node.closest('article')?.textContent.includes(title));
      if(fly){me.accepted=true;me.offer=fly.node.closest('article').textContent.replace(/\s+/g,' ').trim();answer(seat,screen,[fly]);}
      else if(tab&&tab.node.getAttribute('aria-selected')!=='true')seat.click(tab);
      else if(tries++>16)me.done='never found the offer';
      return;
    }
    if(screen.view==='dialog:departureCatch'){
      const open=screen.buttons.find(row=>/open the scene/i.test(row.text));
      if(open){seat.click(open);return;}
      const rows=answersIn(screen).filter(row=>!row.node.closest('.departure-catch-later'));if(rows.length){if(time-viewAt>patience(screen))answer(seat,screen,rows);return;}
    }
    const team=screen.buttons.find(row=>/send boarding team|recover/i.test(row.text));
    if(team){seat.click(team);note(time,'sends the boarding team');return;}
    const out=screen.buttons.findLast(row=>/continue|close|not now|cancel|done|leave remaining|×|ok/i.test(row.text));
    if(out)seat.click(out);else seat.press('Escape');
  }
  // Time to read what stands on the screen: as long as people take, or as the pace of this step says (mission-run.mjs `pace`). The reader takes four words a second.
  const page=screen=>screen.line('missionDock')||screen.line('social-dialogue')||screen.line('departureCatch')||(screen.view==='flight'?screen.line('flightRadio'):'');
  const patience=screen=>me.slow?.read??(habit.reads?Math.min(60,Math.max(habit.read,count(page(screen))/4)):skims?habit.read:Math.max(habit.read,readingTime(count(page(screen)))));
  const service=(screen,name)=>screen.buttons.find(row=>row.node.dataset?.service===name);
  function port(seat,screen,time){
    seat.hold();me.following=null;
    if(!every(time,1.2))return;
    if(me.over){const aftermath=screen.line('missionDock');if(time-viewAt>25){me.done='no result screen';me.aftermath=aftermath;}return;}
    if(apart&&!me.accepted){if(seat.click('openStory'))note(time,'opens the Journal');else if(tries++>16)me.done='never found the Journal';return;}
    if(!me.accepted){
      const offer=screen.buttons.filter(row=>row.node.closest('.mission-offer')&&row.node.classList.contains('has-consequence')||/^Accept/.test(row.text));
      const here=offer.filter(row=>(row.node.closest('.contract-detail,.mission-offer,.contract-card,article,li,section')?.textContent??'').includes(title));
      if(here.length&&habit.reads){me.offerAt??=time;if(time-me.offerAt<Math.min(60,screen.line('serviceDesk').split(' ').length/4))return;}
      if(here.length){me.accepted=true;me.offer=here[0].node.closest('.contract-detail,.mission-offer,.contract-card,article,li,section').textContent.replace(/\s+/g,' ').trim().slice(0,2500);answer(seat,screen,here);viewAt=time;return;}
      // Whoever the job usually comes from; where that person is not in, the one whose row names the job, or says there is work.
      const people=screen.buttons.filter(row=>row.node.closest('#serviceDesk')&&!talked.has(row.text)),worker=row=>/has work|wants a word/.test(row.text);
      const person=by&&people.find(row=>row.text.startsWith(by))||people.find(row=>worker(row)&&row.text.includes(title))||people.find(row=>worker(row)&&!askedOf.has(row.text));
      if(person&&!(by&&person.text.startsWith(by))&&!screen.text.has('social-dialogue'))askedOf.add(person.text);// asked once: the next one, also after the room was left
      if(person&&!screen.text.has('social-dialogue')){talked.add(person.text);seat.click(person);note(time,'talks to '+person.text);return;}
      // Some offers are a talk: the person asks at once, and the answers stand under what they say.
      const talk=screen.buttons.filter(row=>row.node.closest('.social-conversation')&&row.node.closest('.mission-actions'));
      if(talk.length){me.accepted=me.talk=true;me.offer=screen.line('social-dialogue')||screen.line('serviceDesk').slice(0,1500);viewAt=time;return;}
      const act=screen.buttons.find(row=>row.node.closest('.social-topic-actions')&&!/^Your /.test(row.text)&&!talked.has(row.text));if(act){talked.add(act.text);seat.click(act);note(time,'presses “'+act.text+'”');return;}
      const topic=screen.buttons.find(row=>/about the compact/i.test(row.text));if(topic&&(!by||screen.all.includes(by))){seat.click(topic);note(time,'asks: '+topic.text);return;}
      const listen=screen.buttons.find(row=>/^listen/i.test(row.text));if(listen){seat.click(listen);return;}
      const post=screen.buttons.find(row=>row.node.dataset?.contractItem&&row.text.includes(title));
      if(post&&post.node.getAttribute('aria-pressed')!=='true'){seat.click(post);note(time,'reads the contract “'+title+'”');return;}
      const order=['bar','missions','bar','missions'][Math.floor(tries++/2)%4];
      if(tries>16){me.done='never found the offer';return;}
      const door=service(screen,order);if(door){if(order==='bar')talked.clear();seat.click(door);note(time,'opens '+door.text);}
      return;
    }
    // A scene here comes first.
    const rows=answersIn(screen).filter(row=>!row.node.closest('.mission-offer'));
    if(rows.length){if(time-viewAt>patience(screen)){viewAt=time;answer(seat,screen,rows);}return;}
    if(me.talk){if(time-viewAt>10)me.done='the talk is over';return;}
    const scene=screen.buttons.find(row=>row.node.closest('#portServices')&&(row.node.classList.contains('waiting')||/^Scene/.test(row.text)));
    if(scene&&tries<40){tries++;seat.click(scene);return;}
    // Goods the checklist asked for in flight, or the offer names, are bought at the trading post.
    const asked=/Buy (\d+) (?:units? of )?([A-Z][\p{L}’' -]+?)(?: and | \(|[.,;])/u.exec(me.offer??'');if(asked&&!me.need)me.need={name:asked[2],count:+asked[1]};
    if(me.need&&!me.need.done&&!me.need.missing?.has(screen.line('berthName'))){
      const goods=row=>/^Buy/.test(row.text)&&row.node.closest('tr')&&row.node.closest('tr').textContent.toLowerCase().includes(me.need.name.toLowerCase());
      const field=screen.fields.find(row=>row.label.toLowerCase()===me.need.name.toLowerCase()+' to buy'),row=screen.buttons.find(goods)??field;
      const aboard=+(/(\d+) \/ \d+ hold units/.exec(screen.line('portAccount'))?.[1]??0);me.need.from??=aboard;
      if(row&&aboard-me.need.from<me.need.count&&(me.need.tries=(me.need.tries??0)+1)<8&&!me.need.missing?.has(screen.line('berthName'))){
        if(field&&+field.node.value!==me.need.count)seat.type([field.label,String(me.need.count)]);else if(seat.click(row))note(time,'buys '+me.need.count+' '+me.need.name);
        return;
      }
      if(row){me.need.done=true;viewAt=time;return;}
      if(/Costs here|Your cargo/.test(screen.line('serviceDesk'))){
        // This berth sells none: the errand looks elsewhere.
        me.need.looks=(me.need.looks??0)+1;(me.need.missing??=new Set()).add(screen.line('berthName'));note(time,'finds no '+me.need.name+' for sale at '+screen.line('berthName'));return;}
      const door=service(screen,'market');if(door){seat.click(door);return;}
    }
    if(me.need?.missing?.size&&!me.need.done&&errand.failed){me.done='gave up: found no '+me.need.name+' at '+[...me.need.missing].join(', ');return;}
    // A person pays for the damage before the next leg.
    if(can.has('repair')&&me.launched&&time-viewAt>4&&(me.repairs??0)<4){
      const pay=screen.buttons.find(row=>/^Repair ship · /.test(row.text)),shop=service(screen,'outfitter');
      if(pay){seat.click(pay);note(time,'pays for repairs');me.repairs=4;return;}
      if(shop&&me.damaged){me.repairs=(me.repairs??0)+1;seat.click(shop);return;}
    }
    if(time-viewAt>8+(me.slow?.berth??0)){me.launched=true;if(me.slow)me.slow.berth=0;note(time,'requests departure');seat.click('undock');viewAt=time-4;}
  }
  // One thing goes wrong, once, a while after launch: the player is late, goes somewhere else, or drops the job and comes back to it.
  function detour(seat,screen,time){
    if(!habit.detour||me.strays.length>=3||!me.launched)return false;
    if(strayUntil>time){
      me.following=null;hands.cease(seat);
      if(habit.detour==='late'){seat.hold('KeyB');return true;}
      const other=screen.marks.waypoint;
      if(habit.detour==='wrong place'){if(other&&!other.edge)hands.point(seat,other);else seat.steer(.35,0);seat.hold('KeyW','ShiftLeft');return true;}
      if(strayed===0){strayed=1;seat.press('KeyV');}
      seat.hold('KeyG','KeyW');return true;
    }
    if(strayUntil){strayUntil=0;legAt=time;note(time,'turns back to the job');}
    if(time-legAt>25&&!alert(screen)&&!screen.line('routeStripText')&&!inTransit(screen)&&screen.line('dispatch')&&leg!==screen.line('dispatch').replace(/[\d.]+/g,'#')){
      leg=screen.line('dispatch').replace(/[\d.]+/g,'#');legAt=time;strayed=0;
      strayUntil=time+(habit.detour==='late'?120:60);me.strays.push({at:time,kind:habit.detour});note(time,'detour: '+habit.detour);return true;
    }
    return false;
  }
  // Hands off for the first minute of each step, except while a jump or the autopilot carries it and beside a berth it is to land at.
  function pausing(seat,screen,time){
    // A flight sent to see what follows when a step goes wrong: it lets that step go wrong (mission-run.mjs `letFail`), for four minutes at most.
    if(me.letFail?.includes(me.at)&&!me.over&&!inTransit(screen)){if(me.letting!==me.at){me.letting=me.at;me.letAt=time;note(time,'lets this step go wrong');}if(time-me.letAt<240){me.following=null;hands.cease(seat);seat.hold();seat.steer(0,0);return true;}}
    if(!habit.pauses||me.over||me.noPause?.includes(me.at))return false;
    const job=[screen.line('objective'),screen.line('dispatch'),screen.line('missionChecklist'),screen.line('assignment')].join('|').replace(/[\d.:]+/g,'#');
    if(carried(screen))return false;
    if(job!==me.pausedJob&&!me.pauses?.some(row=>row.job===job)){me.pausedJob=job;(me.pauses??=[]).push({at:Math.round(time*10)/10,to:Math.round((time+habit.pauses)*10)/10,job});note(time,'touches nothing for a while');}
    const now=me.pauses?.at(-1);if(!now||time>now.to)return false;
    me.following=null;hands.cease(seat);seat.hold();seat.steer(0,0);return true;
  }
  function flight(seat,screen,time){
    if(!me.accepted){seat.press('KeyX');return;}
    const finished=!onlyFight&&/SELECTED OUTCOME/i.test(screen.line('opsLabel'))||!onlyFight&&/^Find work/.test(screen.line('objective'));
    if(finished&&me.launched&&!me.over){me.over=time;me.ending=screen.line('objective')+' · '+screen.line('dispatch')+' · '+screen.line('page').slice(-400);note(time,'the job is over: '+screen.line('dispatch').slice(0,120));}
    const answers=answersIn(screen);
    if(answers.length&&!me.over){if(me.reading!==answers[0].text){me.reading=answers[0].text;me.readAt=time;}else if(time-me.readAt>patience(screen)){me.reading=null;answer(seat,screen,answers);}}
    // What the job is about: a ship it marks, or a place reached that does not finish the step by itself.
    const stays=habit.idles&&!me.idle&&markRange(screen.marks.mission)<600?screen.line('dispatch').replace(/[\d.:]+/g,'#'):null;if(stays!==me.staysAt?.job)me.staysAt=stays&&{job:stays,at:time};
    if(habit.idles&&!me.idle&&(me.staysAt&&time-me.staysAt.at>12&&!/Land at|Request docking/.test(screen.line('dock')+stays)||[...screen.ships,screen.marks.mission].some(ship=>/^(Protect|Objective|Target|Drive off)/.test(ship?.label??'')&&markRange(ship)<3000))){me.idle=true;me.idleFrom=Math.round(time*10)/10;note(time,'does nothing from here on');}
    if(pausing(seat,screen,time)){me.handsOff=true;return;}
    if(me.idle){me.handsOff=true;me.following=null;hands.cease(seat);seat.hold();seat.steer(0,0);return;}
    const observe=screen.buttons.find(row=>row.node.closest('#flightObserve'));
    if(observe&&time-pressAt>3){pressAt=time;seat.click(observe);note(time,'presses “'+observe.text+'”');}
    if(detour(seat,screen,time)){me.handsOff=true;return;}
    const need=/([\p{L}’' -]+) aboard: (\d+) \/ (\d+)/u.exec(screen.line('missionChecklist'));
    if(need&&+need[2]<+need[3])me.need={missing:me.need?.missing,looks:me.need?.looks,docks:me.need?.docks,name:need[1].trim(),count:need[3]-need[2]};
    if(me.need&&need)me.need.done=+need[2]>=+need[3];
    const foe=screen.ships.find(ship=>ship.role==='target'&&/Objective: (Destroy|Disable|Board)|Drive off|^Target/.test(ship.label)&&!spentShip(ship)&&sightRange(ship)<7000);
    const board=screen.ships.find(ship=>/Objective: Board/.test(ship.label));
    // The ship keeps its “Objective: Board” words after the boarding is done; the job panel says when it is over.
    if(board?.disabled&&!alert(screen)&&(me.boardFor??=screen.line('dispatch'))===screen.line('dispatch'))return boarding(seat,screen,time,board);
    // A crippled ship of his own side that the job marks: selected, its boarding panel says whether it hands something over. The mark goes when it is selected.
    const lame=/^(Protect|Recover shipment)\b/.test(screen.marks.mission?.label??'')&&screen.marks.mission.disabled?screen.marks.mission.label.split(' · ')[1]:null;
    if(me.lame?.job!==screen.line('dispatch'))me.lame=null;if(lame)me.lame??={job:screen.line('dispatch'),name:lame};
    if(me.lame&&!alert(screen)&&!me.lame.shut){
      const chosen=(screen.marks.target?.label??'').includes(me.lame.name),opens=chosen&&screen.buttons.some(row=>row.text==='Plot boarding approach'||BOARDS.test(row.text));
      if(opens||chosen!==me.lame.chosen||time-me.lame.seen>2)Object.assign(me.lame,{chosen,asked:time});me.lame.seen=time; // a fight in between starts the count again
      if(time-me.lame.asked>(chosen?5:30))me.lame.shut=true; // it takes nobody aboard, or it cannot be selected
      return boarding(seat,screen,time,screen.marks.mission??screen.marks.target,me.lame.name);
    }
    // The hands are off the stick (a panel took the mouse): takes it again, with the key the hint names.
    if(/press L for mouse steering/.test(screen.line('flightPointerHint'))&&time-pressAt>1){pressAt=time;seat.press('KeyL');}
    if(alert(screen)||foe||onlyFight)me.foeAt=time;
    if(time-(me.foeAt??-99)<8){
      if(!me.fighting){hands.pickNew();me.foughtFrom=time;me.fighting=true;me.fights++;note(time,'fights: '+(screen.line('combatWarning')||(foe?.label??'whoever is out there')));}
      // Nothing here belongs to the job: the way on matters more than this fight.
      // Nor when the job is to hold out: every enemy here is part of it.
      // “The flagship’s screen broke · Report to …” is no order to hold a screen.
      const holds=can.has('clock')&&!/Land at|Report to/i.test(screen.line('dispatch'))&&/\b(defend|hold|guard|protect|keep|cover|screen|stay|wait)\b/i.test(screen.line('dispatch'));
      const elsewhere=!onlyFight&&!holds&&(/Land at|Dock at|Return to|Home/i.test(screen.line('dispatch'))||!screen.ships.some(ship=>/^(Objective|Target|Protect|Drive off)/.test(ship.label))&&!/Objective|Protect/.test(screen.marks.mission?.label??''));
      // With a clock running and a place to reach, it runs from the start.
      // Not when the job is to hold out: that clock says how long.
      const race=/Time left [01]:/.test(screen.line('missionClock'))&&!holds&&!/^(Objective|Target|Protect|Drive off)/.test(screen.marks.mission?.label??'Target');
      // The panel says when to hold fire; a pilot who is being hit fires all the same.
      if(holdsFire(jobLine)&&time-senses.hurtAt>5){hands.cease(seat);note(time,'holds fire, as the panel says');return travel(seat,screen,time);}
      // The ship to be protected has been left far behind, and nobody is close enough to matter.
      // Only the ship the job itself marks; once turned back, all the way.
      const ward=/^Protect/.test(screen.marks.mission?.label??'')?screen.marks.mission:null;
      if(can.has('ward')&&ward){
        if(!me.back&&markRange(ward)>3000&&markRange(screen.marks.target)>1200&&time-(me.wasBack??-99)>10){me.back=time;note(time,'turns back to '+ward.label.replace(/ · [\d.]+ k?m.*/,''));}
        if(me.back&&(markRange(ward)<1000||time-me.back>25)){me.back=null;me.wasBack=time;}
        if(me.back){hands.cease(seat);return travel(seat,screen,time);}
      }else me.back=null;
      // The job panel says that nothing counts out here. A few seconds to read it, then back well inside, whoever follows.
      if(can.has('area')&&screen.marks.mission){
        const out=/Return to the marked area/i.test(screen.line('missionChecklist'));
        if(!out)me.outSince=null;else me.outSince??=time;
        if(out&&time-me.outSince>3&&!me.inward){me.inward=time;note(time,'goes back to the marked area');}
        if(me.inward&&(!out&&markRange(screen.marks.mission)<1500||time-me.inward>60)){me.inward=null;me.outSince=null;}
        if(me.inward){hands.cease(seat);return travel(seat,screen,time);}
      }
      if(race||elsewhere&&time-me.foughtFrom>75&&time-me.foughtFrom<195){hands.cease(seat);note(time,'breaks off and runs for it');return travel(seat,screen,time);}
      // Nobody takes on a battleship in a small ship for a job that is about something else.
      if(elsewhere&&/battleship|dreadnought|cruiser/i.test(screen.line('combatWarning'))){hands.cease(seat);note(time,'keeps away from '+screen.line('combatWarning'));errand.wants(me.need,time);if(errand.fly(seat,screen,time))return;return travel(seat,screen,time);}
      if(time-me.foughtFrom>195)me.foughtFrom=time;
      const weaves=senses.weaves(time);if(weaves&&weaves!==me.weaves)note(time,weaves);me.weaves=weaves;
      if(senses.breaksOff(screen,time)){me.following=null;note(time,'breaks off to let the shield recover');return void hands.flee(seat,screen);}
      const spot=screen.parts.find(row=>row.chosen)?.kind;if(spot&&spot!==me.spot)note(time,'aims at the '+spot);me.spot=spot;
      if(!habit.holdsFire){me.following=null;return void (me.engaged=hands.fight(seat,screen));}
      if(alert(screen))hands.cease(seat);
    }else if(me.fighting){me.fighting=false;hands.cease(seat);note(time,'the fight is over');}
    errand.wants(me.need,time,onRock(screen));if(errand.fly(seat,screen,time))return;
    travel(seat,screen,time);
  }
  // Selects the ship, lets the approach key (the hint names it: G + W) bring it alongside and keep it there, and sends the team when the
  // boarding panel allows it. The panel takes the mouse, so the hands go back to the stick after each click.
  function boarding(seat,screen,time,ship,name='Objective: Board'){
    me.following=null;hands.cease(seat);
    if(!me.boards){me.boards=true;note(time,'goes alongside: '+(ship?.label??name));}
    const send=screen.buttons.find(row=>BOARDS.test(row.text)),range=markRange(screen.marks.target);
    if(send&&time-courseAt>2){courseAt=time;seat.click(send);note(time,send.text);return;}
    if(/press L for mouse steering/.test(screen.line('flightPointerHint'))){if(time-pressAt>1){pressAt=time;seat.press('KeyL');}return;}
    if(!(screen.marks.target?.label??'').includes(name)){if(time-pressAt>.8){pressAt=time;seat.press('Tab');}return;}
    if(/Cease fire and send|In position/.test(screen.all)&&!screen.line('flightLaw')&&time-courseAt>3){courseAt=time;seat.hold();seat.press('KeyX');return;}
    if(screen.line('routeStripText')||inTransit(screen)){seat.hold();return;}
    seat.steer(0,0);seat.hold(...(range<60?['KeyB']:['KeyG','KeyW']));
  }
  // Hides beneath or beside a ship that goes its own way: does what the scan line says (“keep to 22 m/s beneath the freighter (you: 40)”).
  // The mark is the sheltered spot. Behind it, he catches up; ahead of it, he slows and lets the ship come to him.
  function hide(seat,screen,time,at){
    const line=screen.line('scanReadout'),said=/(?:keep to|slow to|speed up to|flies at) (\d+) m\/s/.exec(line),mine=+(/([\d.]+) m\/s/.exec(screen.line('speed'))?.[1]??0),range=markRange(at),ahead=!at.edge||!/Behind/.test(at.label)&&at.y<VIEW.height*.3;
    if(said)me.pace=+said[1];
    // Until the line names her speed he judges it by the distance: it hardly falls, so she is faster than he thought.
    else if(me.trail&&time-me.trail.at>=1){if(ahead&&me.trail.ahead&&range>60&&(me.trail.range-range)/(time-me.trail.at)<15)me.pace=Math.min(200,(me.pace??20)+20);me.trail=null;}
    me.trail??={at:time,range,ahead};
    const pace=me.pace??20,near=range<60;
    if(/^HIDDEN/.test(line)&&!me.hidden){me.hidden=true;note(time,'hides: '+line);}
    if(/^SEEN/.test(line)&&me.hidden){me.hidden=false;note(time,'is seen: '+line);}
    // The hull is in the way from above: comes in low, and sinks past its side when the line says so.
    const low=/drop below/.test(line);
    if(near||low||!ahead&&range<400)seat.steer(0,0);else hands.point(seat,ahead&&/beneath/.test(line)&&range>200?{...at,y:at.y+Math.min(160,150/range*765)}:at);
    const want=near?pace:ahead?pace+Math.min(120,(range-50)*.3):range<400?Math.max(0,pace-range*.25):25;
    if(low){seat.hold('KeyF',...(mine>pace+3?['KeyB']:mine<pace-3?['KeyW']:[]));return;}
    seat.hold(...(mine<want-3?['KeyW']:mine>want+3?['KeyB']:[]));
  }
  // In a place that has to be held, with no mark left to fly to: he brakes, and looks at the ship whose name stands on the screen, for that is
  // who the wait is about. When he drifts out of the place its mark is back, and he flies to it as to any other.
  function holds(seat,screen,time){
    const place=me.over?null:heldPlace(screen);if(!place)return false;
    const named=place.look,name=named?.label.split(' · ')[0];
    me.following=null;seat.hold('KeyB');
    if(!named||hands.point(seat,named))seat.steer(0,0);
    if(named&&me.looksAt!==name){me.looksAt=name;note(time,'turns to look at '+name);}
    return true;
  }
  function travel(seat,screen,time){
    const strip=screen.line('routeStripText');
    // Off the beam in hyperspace: flies back to it by the words of the panel, “Beam 59° left · 36° down”.
    const beam=/([\d,]+) m from the beam/.exec(screen.line('hyperOverlay')),turn=/Beam (?:(\d+)° (left|right))?(?: · )?(?:(\d+)° (up|down))?/.exec(screen.line('hyperOverlay'));
    if(beam&&+beam[1].replace(',','')>140&&turn){
      const right=(+turn[1]||0)*(turn[2]==='left'?-1:1),up=(+turn[3]||0)*(turn[4]==='down'?-1:1),limit=value=>Math.max(-1,Math.min(1,value/30));
      if(!me.offBeam){me.offBeam=true;note(time,'flies back to the beam');}
      seat.steer(limit(right),limit(up));seat.hold(Math.hypot(right,up)<50?'KeyW':'KeyB');return;
    }
    me.offBeam=false;
    if(strip&&!/You have the helm/.test(strip)){
      me.following=null;seat.hold();seat.steer(0,0);
      // A course that is set but not being flown: asks for the jump again, as the hint on the screen says.
      const stands=screen.line('transitNotice')+screen.line('routeStripStatus');
      if(/Course paused/.test(stands)||/Course set/.test(stands)&&!/HYPERSPACE/.test(screen.line('page'))){me.idleCourse??=time;if(time-me.idleCourse>8&&time-jumpAt>15){jumpAt=time;me.idleCourse=null;seat.press('KeyX',true);note(time,'asks again for the jump: '+strip);}}
      else me.idleCourse=null;
      return;
    }
    if(inTransit(screen)){me.waits=null;seat.hold();return;}
    if(holds(seat,screen,time))return;
    const dock=screen.line('dock'),job=screen.line('dispatch'),at=me.over?null:screen.marks.mission??screen.ships.find(ship=>/^Protect/.test(ship.label));
    // The berth on the dock line is the marked one, or the one the panel names.
    const berth=/(?:docking at|Land at|less for|to land)\s*([^·]*)/.exec(dock)?.[1]?.trim(),goesTo=me.over||!!berth&&(at?at.label:job).includes(berth);
    if(/Request docking|Land at/.test(dock)&&goesTo&&time-pressAt>2){pressAt=time;seat.hold();seat.press('KeyX');note(time,dock.split('·')[0].trim());return;}
    if(/Brake to/.test(dock)&&goesTo){seat.hold('KeyB');return;}
    // A green mark that is no gate lies in this system: the words “jump to …” in the job are done with.
    const leaves=at&&!/Gate to/.test(at.label)?/Next jump:/.test(job):/Next jump:|Gate to|^Jump|jump to/i.test(job+' '+(at?.label??''));
    if(!me.over&&leaves&&time-jumpAt>20){jumpAt=time;hands.cease(seat);seat.hold();seat.press('KeyX',true);note(time,'asks for the jump: '+(/Next jump: [^·]+/.exec(job)?.[0]??at?.label??''));return;}
    // The jump is asked for: hands off until the ship has turned to it. Any flight key now would take the helm back.
    if(time-jumpAt<6){seat.steer(0,0);seat.hold();return;}
    if(!at){
      me.following=null;
      // Nothing marked: with the job over, the nearest berth; otherwise wait and read.
      if(me.over)seat.hold('KeyG','KeyW');else seat.hold('KeyB');
      return;
    }
    me.following={mark:'mission',label:at.label,range:markRange(at)};
    if(/^(HIDDEN|SEEN|IN THE OPEN) · /.test(screen.line('scanReadout'))&&markRange(at)<1500)return hide(seat,screen,time,at);
    // “Avoid” ships: stays outside the ring drawn round them. Its size is the ship's distance less what the scan line gives to its edge.
    const range=markRange(at),avoid=screen.ships.filter(ship=>/^Avoid/.test(ship.label)),nearest=Math.min(...avoid.map(markRange));
    const edge=/scan edge (-?[\d.]+) (k?m)/.exec(screen.line('scanReadout')),clear=edge?edge[1]*(edge[2]==='km'?1000:1):null;
    if(clear!==null&&avoid.length)me.ring=Math.max(me.ring??0,Math.min(3000,nearest-clear));
    const inside=/SCANNING/.test(screen.line('scanReadout')),near=avoid.filter(ship=>!ship.edge).sort((a,b)=>markRange(a)-markRange(b)),ring=(me.ring??700)+250;
    if((inside||clear!==null&&clear<120)&&near[0]){
      if(!me.scanned){me.scanned=true;note(time,'turns away from the scan: '+screen.line('scanReadout'));}
      const dx=near[0].x-640||1,dy=near[0].y-360,size=Math.hypot(dx,dy);seat.steer(-dx/size,dy/size);seat.hold(size>330?'KeyW':'KeyB');return;
    }
    if(inside){seat.steer(0,0);seat.hold('KeyW','ShiftLeft');return;}
    if(hands.turnsOff(seat,screen,range)){if(!me.offHull){me.offHull=true;note(time,'turns off the hull it lies against');}return;}me.offHull=false;
    const centred=hands.point(seat,at.edge?at:near.filter(ship=>markRange(ship)<range+ring).reduceRight((to,ship)=>around(to,ship,ring),at));
    // Cannot bring the nose round by hand for a while: lets the approach key do it, as the hint under the mark says (G + W).
    if(centred||!at.edge)me.lostAt=null;else me.lostAt??=time;
    if(me.lostAt&&time-me.lostAt>9){seat.steer(0,0);seat.hold('KeyG','KeyW');return;}
    if(range<700&&!me.arrived&&me.launched){me.arrived=true;note(time,'arrives: '+at.label);}
    const ward=/^Protect/.test(at.label);
    // The ward has come to rest beside the gate and the dock line offers the jump: it waits for the pilot to go first.
    if(ward&&/^Jump to/.test(dock)&&range<900){
      if(Math.abs(range-(me.waits?.range??-99))>25)me.waits={range,at:time};
      else if(time-me.waits.at>5){me.waits=null;jumpAt=time;hands.cease(seat);seat.hold();seat.press('KeyX',true);note(time,'jumps first: '+dock);return;}
    }else me.waits=null;
    const stop=/Brake now/.test(screen.line('brakingAdvice'));
    if(stop&&range>60||range<(ward?500:120)&&!goesTo)seat.hold('KeyB');
    // The time a person took over this step and this pilot does not need: he goes on towards the mark, slowly. He never stops for it: a pause of
    // his own would look like a mission in which nothing happens.
    else if(me.slow?.look&&centred&&range>1500&&time<(me.slow.until??=time+me.slow.look)){const now=+(/([\d.]+) m\/s/.exec(screen.line('speed'))?.[1]??0);seat.hold(...(now>90?['KeyB']:now<60?['KeyW']:[]));}
    // No faster than this step's pace: lets go of the throttle and coasts.
    else if(habit.reads&&centred&&+(/([\d.]+) m\/s/.exec(screen.line('speed'))?.[1]??0)>(+(/([\d.]+) m\/s/.exec(screen.line('speedLimit'))?.[1]??0)||400)*(me.slow?.share??.85))seat.hold();
    else seat.hold(...(at.edge?['KeyB']:centred||range>1500||Math.abs(at.x-640)<260&&Math.abs(at.y-360)<260?['KeyW']:['KeyB']),...(range>5000&&centred&&!habit.reads?['ShiftLeft']:[]));
  }
  me.track=seat=>{const now=seat.glance();hands.see(now,seat.time);if(me.engaged)hands.track(seat,now);};
  me.step=(seat,screen)=>{
    me.engaged=me.handsOff=false;me.screen=screen;// `handsOff`: what he does now, or leaves, he was told to
    hands.see(screen,seat.time);const time=seat.time;senses.see(screen,time);
    const task=screen.line('assignment');if(task!==jobLine){jobLine=task;jobPart=partIn(task.split(' · ').slice(2).join(' · '));}
    if(screen.own)me.damaged=screen.own.hull<95||screen.own.armor<80;
    // A person gives up when nothing they see or do has changed for ten minutes.
    const words=(screen.view+screen.line('dispatch')+screen.line('missionDock')+screen.line('objective')+me.log.length).replace(/[\d.]+/g,'#');
    if(words!==me.words){me.words=words;me.newsAt=time;}else if(time-me.newsAt>600){me.done='gave up: nothing changed for ten minutes';return;}
    if(screen.view!==view){view=screen.view;viewAt=time;if(view==='port'){tries=0;legAt=time;me.repairs=0;}}
    if(screen.view.startsWith('dialog:'))return dialogue(seat,screen,time);
    if(screen.view==='port'){hands.cease(seat);return port(seat,screen,time);}
    if(screen.view==='flight')return flight(seat,screen,time);
  };
  void pick;return me;
}
