// One player's seat: the real client on the real room, with hands. Hands press keys, move the mouse and click what is on the screen.
import {openPage,clock,page,settle,VIEW} from './browser.mjs';
import {Event} from './dom.mjs';
import {readMarks,readScreen} from './screen.mjs';
import {DEAD_ZONE,FULL_DEFLECTION} from '../../apps/client/flight-stick.js';

const {document}=openPage();
const byId=id=>document.getElementById(id);
const quiet=console.error;

// The stick position that gives a command, the inverse of flight-stick.js's curve.
function deflection(command){
  const c=Math.min(1,Math.abs(command));if(c<.004)return 0;
  const travel=(-.3+Math.sqrt(.09+2.8*c))/1.4;
  return Math.sign(command)*(DEAD_ZONE+travel*(FULL_DEFLECTION-DEAD_ZONE));
}

/** Opens a campaign and joins it through the launch form. `tape` gets every act the hands do, `sent` every order the client sends, `heard` every message it is sent.
 * `board` may put a fitted pilot in the region before the client joins it. `save`: see room.mjs. */
export async function openSeat({seed=1,callsign='Newcomer',loadout,board,save,tape=()=>{},sent=()=>{},heard=()=>{}}={}){
  const {openRoom}=await import('./room.mjs');
  const room=await openRoom({seed,clock,save}),errors=[],held=new Set();let rate=5,asked=-Infinity;
  let link,snapshot;
  const connection=enter=>{
    const listeners=new Map(),made=enter((type,message)=>{
      if(type==='state')snapshot=message;
      // A film has one room. Of a change of rooms it is told only that there was one: the client then shuts every window (clearRoomView, apps/client/main.js).
      if(type!=='campaignReplay')heard(room.steps/30,type,message);else if(message.action==='returned'||message.action==='start'&&message.ok)heard(room.steps/30,'act',['room']);
      try{listeners.get(type)?.(structuredClone(message));}catch(error){errors.push({at:room.steps/30,error});}
    });
    return {made,shown:{...made,send(type,message){sent(type,message);return made.send(type,message);},onMessage:(type,run)=>listeners.set(type,run),onDrop(){},onReconnect(){},onLeave(){}}};
  };
  page.connect=async options=>{
    board?.(room.region,callsign.toLowerCase().replace(/\W+/g,'-'),callsign);
    const {made,shown}=connection(receive=>room.connect(options,receive));link=made;return shown;
  };
  page.join=async()=>connection(receive=>room.join(link,receive)).shown;
  console.error=(...args)=>{if(!/ExperimentalWarning/.test(String(args[0]?.message??args[0])))errors.push({at:room.steps/30,error:args.find(item=>item instanceof Error)??Error(args.join(' '))});};
  await import('../../apps/client/main.js');
  for(let i=0;i<10;i++){clock.advance(20);await settle();}
  byId('callsign').value=callsign;
  if(loadout)byId('loadout').value=loadout;
  // The page fetches the campaign first; on a busy PC that takes a while, and until then the button does nothing.
  const launch=byId('launchButton'),began=process.hrtime.bigint();
  for(let pressed=false;!link;){
    if(!pressed&&!launch.disabled){pressed=true;launch.click();}
    if(process.hrtime.bigint()-began>120_000_000_000n)throw Error((pressed?'':'The launch button never woke. ')+'The room did not let the pilot in. '+[byId('connectionStatus')?.textContent,...errors.slice(0,3).map(row=>row.error.stack)].filter(Boolean).join(' | '));
    clock.advance(20);await settle();
  }
  await settle();

  const key=(type,code,shift)=>(document.activeElement??document.body).dispatchEvent(new Event(type,{bubbles:true,code,key:code.replace(/^Key|^Digit/,'').toLowerCase(),shiftKey:!!shift,repeat:false}));
  let zero=0,stick=[0,0];
  const seat={
    room,errors,document,
    get time(){return (room.steps-zero)/30;},
    /** Time counts from now on: a flight that begins at one step of a mission (scene.mjs). */
    startClock(){zero=room.steps;},
    /** For checks and the report only. A player never reads it. */
    get truth(){return {state:snapshot,region:room.region,pilotId:link.sessionId,flown:room.flown};},
    screen:()=>readScreen(document),glance:()=>readMarks(document),
    /** What the hands do now: the keys held, how far over the stick is (0 to 1), whether a trigger is pulled, and when they last pressed X (dock, jump) or a button. */
    get hands(){return {asked,keys:[...held],turn:Math.max(...stick.map(Math.abs)),fires:!!(seat.Mouse0||seat.Mouse2)};},
    /** Holds exactly these keys. */
    hold(...codes){
      const want=new Set(codes);
      for(const code of [...held])if(!want.has(code)){held.delete(code);key('keyup',code);tape('up',code);}
      for(const code of want)if(!held.has(code)){held.add(code);key('keydown',code);tape('down',code);}
    },
    press(code,shift){
      if(code==='KeyX')asked=seat.time;
      tape('press',shift?'Shift+'+code:code);key('keydown',code,shift);key('keyup',code,shift);
      // The browser itself closes the top dialog on Escape, unless the page objects.
      const top=code==='Escape'&&document.querySelectorAll('dialog:modal').at(-1);
      if(top&&top.dispatchEvent(new Event('cancel')))top.close();
    },
    /** Moves the mouse until the stick stands at this command, -1..1 per axis (right and up on the screen are positive). */
    steer(turn,look){
      turn=+turn.toFixed(3);look=+look.toFixed(3); // the tape holds exactly what the hands did
      stick=[turn,look];
      const marker=byId('stickMarker'),at=name=>(parseFloat(marker?.style.getPropertyValue(name))||0)*FULL_DEFLECTION;
      const dx=(deflection(turn)-at('--sx'))*VIEW.width/2,dy=-(deflection(byId('invertPitch').checked?-look:look)-at('--sy'))*VIEW.height/2;
      if(Math.abs(dx)<.5&&Math.abs(dy)<.5)return;
      document.dispatchEvent(new Event('pointermove',{bubbles:true,target:byId('space'),pointerType:'mouse',button:-1,buttons:0,movementX:dx,movementY:dy,clientX:VIEW.width/2,clientY:VIEW.height/2}));
      tape('steer',[turn,look]);
    },
    /** Fires with the mouse button while `on`. */
    trigger(on,button=0){
      const name='Mouse'+button;if(on===!!seat[name])return;
      seat[name]=on;byId('space').dispatchEvent(new Event(on?'pointerdown':'pointerup',{bubbles:true,pointerType:'mouse',button,buttons:on?1:0}));tape(on?'fire':'cease',button);
    },
    /** Clicks a visible, enabled control by its words, its id or the control itself. False if it is not there. */
    click(what){
      const {buttons}=seat.screen();
      const at=buttons.findIndex(item=>what?.node?item.node===what.node:what instanceof RegExp?what.test(item.text):item.id===what||item.text===what);
      if(at<0)return false;
      asked=seat.time;tape('click',[at,buttons[at].text||buttons[at].id]);buttons[at].node.click();return true;
    },
    /** Types into a visible field, or picks from a visible list, by its label. */
    type([label,value]){
      const now=seat.screen(),field=[...now.fields,...now.lists].find(row=>row.label===label);if(!field)return false;
      tape('type',[label,value]);field.node.value=value;field.node.dispatchEvent(new Event(field.options?'change':'input',{bubbles:true}));return true;
    },
    /** Clicks what a tape clicked. It stops the replay if the screen is not the one on the tape. */
    clickAt([at,label]){const row=seat.screen().buttons[at];if((row?.text||row?.id)!==label)throw Error(`replay: button ${at} is “${row?.text}”, the tape says “${label}”`);tape('click',[at,label]);row.node.click();},
    /** Runs the game for `seconds`, showing the client `looks` snapshots a second. */
    async wait(seconds,looks=5,onLook){
      const every=Math.round(30/looks);if(looks!==rate)tape('looks',rate=looks);
      for(let i=0,steps=Math.max(1,Math.round(seconds*30));i<steps;i++){
        const look=room.steps%every===0;room.tick(look);
        if(look){page.scene.frame();await settle();if(i<steps-1)onLook?.();}
      }
      for(const error of clock.errors.splice(0))errors.push({at:seat.time,error});
    },
    close(){console.error=quiet;link.leave();},
  };
  await seat.wait(.2);
  return seat;
}
