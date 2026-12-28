// Faction consequences P8: the dark-contact spawner (contract Sections 2 and 4, spec 3.3): civilians see missing ships
// and dark contacts from 2258. It is the smallest hook that makes P4's `darkContactWindow` real.
//   * A window opens every `darkWindowSeconds` of simulated time (no wall clock). Each window asks `darkContactWindow` (seeded by
//     system, year and window index) whether to spawn. At most one dark contact exists per system; a window with one present never spawns.
//   * A contact holds at the edge of the radar (6000 m) relative to one pilot who is flying, then vanishes after `darkLingerSeconds`. It backs
//     off slower than a ship can chase, and it stays while a pilot is close to it. It never starts a fight, but it hunts whoever fires on it
//     (shadow-passers.mjs: strength, hunt, prize).
//   * Every spawning window also posts a rumour line in the port bulletins ("overdue freighter" where the Shadow lean is low,
//     "unlisted contact" where it is notable). Low-lean systems get the rumour only, no craft.
//   * Pure functions of (graph, world tick clock); no Math.random, no clock. Worlds without a mission graph are inert.
import {worldGraph} from './consequences.mjs';
import {darkContactWindow,seededDraw} from './consequence-lean.mjs';
import {attackerOf,darkHull,darkRules,keepWatch,rouse,stepHunter} from './shadow-passers.mjs';

export const darkWindowSeconds=60;
export const darkLingerSeconds=45;
export const darkContactRange=5400; // inside the 6000 m radar edge (apps/client/cockpit-radar.mjs radarRange)
const maxWindowsPerTick=8;

export const darkRumors=Object.freeze({
  rumor:[
    ['Another freighter overdue','Port watch has posted another freighter overdue on the lane. The official word is a drive fault. Crews at the bar say it more quietly.'],
    ['Hauler missing, no beacon','A hauler due in this shift never docked. Nobody on the lane heard a beacon. Her berth fee is still paid up.'],
    ['Crews running in company','More crews are asking to fly in pairs this week. Ask them why and they change the subject.'],
  ],
  'dark-contact':[
    ['Unlisted contact on long scan','Two crews logged a contact at the edge of scan. It never answered a hail and left no wake. Port control has no hull on file.'],
    ['Dark return off the lanes','A survey tug got a return at the limit of its scan. No transponder. Gone before the operator could take a second fix.'],
    ['Contact that will not answer','An outbound pilot swears something kept station with her at the edge of scan, then wasn’t there. Port control logged it as a ghost return.'],
  ],
});
const inFlight=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
const pick=(list,key)=>list[Math.floor(seededDraw(key)*list.length)];

export function advanceDarkContact(world,dt,move=()=>{}){
  const graph=worldGraph(world);
  if(!graph||!(dt>0)||!world.pilots?.size)return null;
  const state=world.darkState??={clock:0,window:0},contacts=world.darkContacts??=[];
  const flyers=[...world.pilots.values()].filter(inFlight).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const anchor=flyers[0];
  // Upkeep: hold the contact at the radar edge, then retire it. One that was fired on hunts instead.
  for(const contact of contacts){
    if(contact.destroyed)continue;
    const attacker=!contact.roused&&attackerOf(contact,flyers);
    if(attacker)rouse(contact,attacker);
    if(contact.roused){if(!stepHunter(world,contact,flyers,dt,move))contact.destroyed=true;continue;}
    const chased=flyers.some(pilot=>Math.hypot(contact.x-pilot.x,contact.y-pilot.y,contact.z-pilot.z)<darkRules.watch.nearM);
    if(!anchor||contact.age>=darkLingerSeconds&&!chased){contact.destroyed=true;continue;}
    keepWatch(contact,anchor,darkContactRange,dt);
  }
  if(contacts.some(contact=>contact.destroyed))world.darkContacts=contacts.filter(contact=>!contact.destroyed);
  state.clock+=dt;
  let opened=0;
  while(state.clock>=darkWindowSeconds){
    state.clock-=darkWindowSeconds;
    if(++opened>maxWindowsPerTick){state.clock=0;break;}
    const index=state.window++,roll=darkContactWindow(graph,world.systemId,index,{active:world.darkContacts.length,seed:'world'});
    if(!roll.spawn)continue;
    const year=graph.year??2258,[headline,body]=pick(darkRumors[roll.kind],'dark-line|'+world.systemId+'|'+year+'|'+index);
    world.darkBulletin={source:'Port watch',headline,body,kind:roll.kind};
    if(roll.kind!=='dark-contact'||!anchor)continue; // a low-lean system only has rumours; a craft needs someone to see it
    const angle=seededDraw('dark-angle|'+world.systemId+'|'+year+'|'+index)*Math.PI*2,lift=(seededDraw('dark-lift|'+world.systemId+'|'+year+'|'+index)-.5)*600;
    const contact=darkHull({id:'dark-contact-'+world.systemId+'-'+index,kind:'dark-contact',darkContact:true,name:'Unidentified contact',
      status:'Unidentified contact',angle,lift,age:0,x:0,y:0,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0},'scout');
    contact.x=anchor.x+Math.sin(angle)*darkContactRange;contact.z=anchor.z+Math.cos(angle)*darkContactRange;contact.y=anchor.y+lift;
    world.darkContacts.push(contact);
  }
  return world.darkContacts;
}
