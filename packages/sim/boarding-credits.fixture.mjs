// Collects boardable ships from every real spawn path (region traffic and fleets, mission spawns,
// raiders, bounty hunters, Psi wings, frontier encounters, authored prize champions), each disabled
// into a prize the way play does it. Used by boarding-credits.test.mjs and the measuring script.
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {applyMissionEffect} from './mission-scenarios.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {launchBountyHunters,launchPsiWing} from './bounty-hunters.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {commissionCaptain} from './npc-captains.mjs';

function disable(world,ship){
  if(!ship.boardable || ship.boardingState!=='disabled'){
    const before=ship.hull;ship.hull=ship.maxHull*.05;
    resolvePrizeDamage(world,ship,before);
  }
  return ship.boardable ? ship : null;
}

// Returns [{label,world,ship}] with every ship disabled and boardable.
export function collectPrizes(){
  const out=[],add=(label,world,ships)=>{for(const ship of ships){const prize=ship && disable(world,ship);if(prize)out.push({label,world,ship:prize});}};
  const region=createRegion();
  for(const id of ['epsilon','new_harbor','narn','sol','meridian_spur'])if(region.get(id)){addPilot(region.get(id),'p-'+id,'Pilot');region.get(id).pilots.get('p-'+id).docked=false;}
  for(let i=0;i<60;i++)tickRegion(region,1);
  for(const [id,world] of region.entries()){
    const wing=(world.fleetWaves??[]).flatMap(wave=>wave.members);
    add('region:'+id,world,[...world.traffic,...(world.raiders??[]),...(world.ambientTraffic??[]),...wing,...world.targets]);
  }
  let serial=0;
  const effectsOf=definition=>Object.values(definition.nodes).flatMap(node=>[
    ...(node.enter??[]),...(node.branches??[]).flatMap(b=>b.effects??[]),...(node.choices??[]).flatMap(c=>c.effects??[])]);
  for(const definition of missionDefinitions)for(const effect of effectsOf(definition).filter(e=>e.type==='spawn')){
    const run={id:'run-'+ ++serial+'-'+definition.id,groups:{},receipts:[],members:[]};
    applyMissionEffect(region,{flags:{},year:2260},run,{...effect,chance:1},'spawn:'+serial);
    const world=region.get(effect.systemId);
    add('mission',world,world.traffic.filter(ship=>ship.missionRun===run.id));
  }
  const fresh=()=>{const w=createWorld('new_harbor');addPilot(w,'p','Aster');const p=w.pilots.get('p');Object.assign(p,{x:5400,y:150,z:1800,docked:false});p.account.localHeat={new_harbor:3};return {w,p};};
  for(const mission of [false,true]){const {w,p}=fresh();launchRaider(w,p,mission);add('raider',w,w.raiders);}
  for(const roll of [.1,.85,.99]){const {w,p}=fresh();launchBountyHunters(w,p,()=>roll);add('bounty',w,[...(w.raiders??[]),...w.traffic]);}
  for(const kind of ['wing','cop','elite']){const {w,p}=fresh();launchPsiWing(w,p,()=>.5,{kind});add('psi',w,[...(w.raiders??[]),...w.traffic]);}
  for(const type of ['raid','smuggling','distress']){
    const w=createWorld('riftwatch');addPilot(w,'p','Lead');const p=w.pilots.get('p');Object.assign(p,{x:8500,y:150,z:400,docked:false});
    launchFrontierEncounter(w,p,type,()=>.4);add('frontier',w,w.raiders);
  }
  // Authored prize champions live in the world's own target list.
  for(const systemId of ['new_harbor','meridian_spur']){const w=createWorld(systemId);add('prize-champion',w,w.targets.filter(t=>t.championKey));}
  // Captain tiers drawn at the three levels on ordinary hulls.
  for(const tier of ['standard','veteran','champion']){
    const w=createWorld('epsilon');
    const hulls=[...w.traffic].filter(s=>s.maxHull);
    for(const ship of hulls.slice(0,6)){const copy={...ship,id:ship.id+'-'+tier,captainTier:undefined,championKey:undefined,boardable:false,boardingState:undefined};commissionCaptain(copy,'civilian',()=>.5,tier,'epsilon');w.traffic.push(copy);add('tier-'+tier,w,[copy]);}
  }
  return out;
}
