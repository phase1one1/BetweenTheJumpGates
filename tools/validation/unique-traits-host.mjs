// Staging host for unique-traits-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Commands put the joined pilot in a real starting state through the real fit order and the real sim; they never fake a result:
//   equip {grade}   fit the Unique `grade` (for example latticeShield_u) at the Epsilon port, then undock 3 km out
//   hitShield       one real applyHit on the pilot (the Aegis absorb, a collapse, ...)  {damage}
//   darkContact     a dark contact 3 km ahead (what the Choir of Nine marks)
//   enter {destination}   plot a real course and stage the pilot at the gate slot (hud-notice-layout-edge.mjs: the beam lane)
//   prize           move to New Harbor beside the disabled Salt Jackal prize runner; the next breach fails (world.randomPrize)
import {serveStaging} from './lib/host.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {hardwareGrades,hardwareInstalled,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {applyHit} from '../../packages/sim/flight-combat.mjs';
import {getFittingOutfit,weapons} from '../../packages/sim/flight-content.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';

let order=0;
await serveStaging({
  commands: {
    equip(cmd, h) {
      const pilot=h.pilotOf();
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      const world=h.worldOf(pilot);
      pilot.account.credits=9000;pilot.account.items??=[];
      const item=hardwareInstance(hardwareGrades().find(entry=>entry.id===cmd.grade),'stage-'+cmd.grade);
      pilot.account.items.push(item);
      serviceOrder(pilot,{id:++order,action:'fitItem',itemId:item.id},world);
      if(!hardwareInstalled(pilot.account,item.id))throw new Error('fit refused: '+pilot.account.receipt);
      h.place(pilot,'epsilon',[2400,300,-4200]);
      return 'fitted '+item.outfitId;
    },
    hitShield(cmd, h) {
      const pilot=h.pilotOf(),world=h.worldOf(pilot),gun=weapons[getFittingOutfit('laserHead').weapon];
      pilot.shield=cmd.fill?pilot.maxShield:pilot.shield;
      const layer=applyHit(pilot,{...gun,damage:cmd.damage??30,fullRange:0},0,null,{world,attackerId:'staged-enemy'});
      return 'hit '+layer+' shield '+Math.round(pilot.shield);
    },
    darkContact(cmd, h) {
      const pilot=h.pilotOf(),world=h.worldOf(pilot);
      // The same fields the real spawner (dark-contact.mjs) gives a contact; its upkeep holds it 5.4 km out for 45 s.
      world.darkContacts=[{id:'dark-staged',kind:'dark-contact',darkContact:true,name:'Unidentified contact',hullId:'shadow-scout',status:'Unidentified contact',
        angle:.4,lift:60,age:0,x:pilot.x,y:pilot.y,z:pilot.z,yaw:0,pitch:0,vx:0,vy:0,vz:0,
        hull:100,maxHull:100,shield:0,maxShield:0,armor:0,maxArmor:0,invulnerable:true,boardable:false,disabled:false,destroyed:false,aggressor:null,alertSeconds:0}];
      return 'contact placed';
    },
    enter(cmd, h) {
      const pilot=h.pilotOf();
      if(cmd.from)h.place(pilot,cmd.from,[0,0,0]);
      const world=h.worldOf(pilot);
      if(!plotCourse(world,pilot.id,{destination:cmd.destination??'gorash'}))return 'no course';
      placeAtSlot(world,pilot);pilot.gateStage.staged=true;
      return 'entering';
    },
    where(cmd, h) { const p = h.pilotOf(), s = p?.gateStage; return p && {sys: h.worldOf(p)?.systemId, pos: [p.x, p.y, p.z].map(Math.round), speed: Math.round(p.speed), docked: !!p.docked, course: p.course, stage: s && {staged: s.staged, armed: s.armed}, jump: p.jump?.phase ?? null, hyper: !!p.hyper, message: p.jumpMessage}; },
    prize(cmd, h) {
      const pilot=h.pilotOf();
      h.place(pilot,'new_harbor',[0,0,0]);
      const world=h.worldOf(pilot),target=world.targets.find(item=>item.boardable);
      world.randomPrize=()=>.99;
      target.hull=target.hp=target.maxHull*.1;
      Object.assign(target,{disabled:true,boardingState:'disabled',disableAttempts:1});
      h.place(pilot,'new_harbor',[target.x,target.y,target.z-55]);
      return 'prize '+target.id;
    },
  },
  view: (h) => {
    const p=h.pilotOf();
    return p&&{shield:Math.round(p.shield),cue:p.traitCue?.text,fx:p.traitFx?.map(row=>row.id+':'+row.state),receipt:p.account?.receipt};
  },
});
