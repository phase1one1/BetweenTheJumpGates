// Staging host for compact-signatures-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Commands put the joined pilot in a real starting state through the real fit order and the real sim; they never fake a result:
//   fit {outfit, permit}   give the pilot the compact permit, hold the tier-Unique catalog outfit as hardware and fit it at the Epsilon port (stays docked)
//   launch                 undock 3 km out
//   missileLock            one hostile guided missile 600 m off, locked on the pilot (what the Veil phase drive's phase slip answers)
//   hitShield {damage}     one real applyHit on the pilot
import {serveStaging} from './lib/host.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {hardwareInstalled,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {applyHit} from '../../packages/sim/flight-combat.mjs';
import {getFittingOutfit,weapons} from '../../packages/sim/flight-content.mjs';

let order=0;
await serveStaging({
  commands: {
    fit(cmd, h) {
      const pilot=h.pilotOf();
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      const world=h.worldOf(pilot);
      pilot.account.patrons={...pilot.account.patrons,compact:cmd.permit};pilot.account.items??=[];
      const item=hardwareInstance({...getFittingOutfit(cmd.outfit),id:cmd.outfit},'stage-'+cmd.outfit);
      pilot.account.items.push(item);
      serviceOrder(pilot,{id:++order,action:'fitItem',itemId:item.id},world);
      if(!hardwareInstalled(pilot.account,item.id))throw new Error('fit refused: '+pilot.account.receipt);
      return 'fitted '+item.outfitId+' ('+item.rarity+')';
    },
    launch(cmd, h) {
      const pilot=h.pilotOf();
      h.place(pilot,'epsilon',[2400,300,-4200]);
      return 'in flight';
    },
    missileLock(cmd, h) {
      const pilot=h.pilotOf(),world=h.worldOf(pilot),weaponId=getFittingOutfit('lightLauncher').weapon,w=weapons[weaponId];
      // The same fields flight-combat's launch() gives a guided round.
      world.shots.push({id:++world.serial,ownerId:'staged-raider',weaponId,primitive:'guided_projectile',kind:'missile',
        x:pilot.x+600,y:pilot.y,z:pilot.z+200,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:w.speed??200,range:3000,traveled:0,life:0,lockId:pilot.id,impact:false,birthTick:world.tick});
      return 'missile '+world.serial+' locked';
    },
    hitShield(cmd, h) {
      const pilot=h.pilotOf(),world=h.worldOf(pilot),gun=weapons[getFittingOutfit('laserHead').weapon];
      const layer=applyHit(pilot,{...gun,damage:cmd.damage??20,fullRange:0},0,null,{world,attackerId:'staged-enemy'});
      return 'hit '+layer+' shield '+Math.round(pilot.shield);
    },
  },
  view: (h) => {
    const p=h.pilotOf();
    return p&&{shield:Math.round(p.shield),cue:p.traitCue?.text,fx:p.traitFx?.map(row=>row.id+':'+row.state),receipt:p.account?.receipt,loadout:p.loadoutId};
  },
});
