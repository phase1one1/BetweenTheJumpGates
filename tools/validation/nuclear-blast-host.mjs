// Staging host for nuclear-blast-edge.mjs (runs under Linux Node in WSL via startStagingHost).
// Commands: scene {blast: true|false}  pilot 900 m behind a target starfury with three more at 100 m, 375 m and 600 m from it;
//           blast=false strips the ammunition blast so the same build shows the old single-hit look (the BEFORE frames).
//           fire                         launches a real Anvil round (heavyGuided) at the target; the sim resolves the hit and blast.
import {serveStaging} from './lib/host.mjs';
import {ammunition,weapons} from '../../packages/sim/flight-content.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';

const blastDefinition={...ammunition.heavyMissile.blast};
const pins=new Map();
const craft=(id,x,y,z)=>{
  const fit=fleetFits.starfury;
  return {id,kind:'raider',ambush:true,hullId:'starfury',name:'Practice starfury',faction:'earth',x,y,z,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:null,alertSeconds:0,responseDelay:0,capacitor:100};
};
function clear(){for(const timer of pins.values())clearInterval(timer);pins.clear();}
const h=await serveStaging({
  commands: {
    scene(cmd, h) {
      clear();
      const pilot=h.pilotOf();
      h.place(pilot,'riftwatch',[0,0,3000]);
      const w=h.worldOf(pilot);
      w.raiders=[];
      if(cmd.blast===false)delete ammunition.heavyMissile.blast;else ammunition.heavyMissile.blast={...blastDefinition};
      for(const [id,dx] of [['target',0],['near',100],['mid',-375],['far',600]]){
        const ship=craft(id,dx,0,3900);w.raiders.push(ship);
        const pose={x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw};
        pins.set(id,setInterval(()=>Object.assign(ship,pose,{vx:0,vy:0,vz:0,hull:ship.maxHull,shield:ship.maxShield,armor:ship.maxArmor}),33));
      }
      pins.set('pilot',setInterval(()=>Object.assign(pilot,{x:0,y:0,z:3000,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,capacitor:100,shield:1e6,maxShield:1e6}),33));
      return 'staged';
    },
    fire(cmd, h) {
      const pilot=h.pilotOf(),w=h.worldOf(pilot),weapon=weapons.heavyGuided;
      w.shots.push({id:++w.serial,ownerId:pilot.id,weaponId:'heavyGuided',primitive:'guided_projectile',kind:'missile',x:0,y:0,z:3020,yaw:0,pitch:0,
        direction:{x:0,y:0,z:1},speed:weapon.speed,launchSpeed:weapon.speed,range:weapon.range,traveled:0,life:0,lockId:'target',impact:false,birthTick:w.tick,
        interceptHealth:2,licenses:undefined,damage:weapon.damage,ownerGeneration:pilot.account.shipGeneration||0});
      return 'fired';
    },
  },
  view: (h) => { const p=h.pilotOf(),w=p&&h.worldOf(p); return w&&{tick:w.tick,blasts:w.impacts.filter((e)=>e.layer==='blast').length,shots:w.shots.length}; },
});
