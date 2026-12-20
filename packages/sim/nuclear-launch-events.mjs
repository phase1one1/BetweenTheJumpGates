// Transient launch observations are kept outside the world and its saves.
const events=new WeakMap();
const worldIds=new WeakMap();
let nextWorldId=0;
const lifetime=90, limit=64, radius=5000;
function recent(world){
  const existing=events.get(world);
  if(!existing)return [];
  const list=existing.filter(event=>world.tick-event.tick<lifetime);
  for(const event of list)for(const pilot of event.recipients.keys())
    if(world.pilots.get(pilot.id)!==pilot)event.recipients.delete(pilot);
  if(list.length)events.set(world,list);else events.delete(world);
  return list;
}
export function recordNuclearLaunch(world,shot,weapon){
  if(weapon.primitive!=='guided_projectile'||weapon.damageType!=='nuclear')return;
  const recipients=new Map();
  for(const pilot of world.pilots.values()){
    if(pilot.id===shot.ownerId||pilot.jump||pilot.trainingRecoverySeconds)continue;
    const dx=shot.x-pilot.x,dy=shot.y-pilot.y,dz=shot.z-pilot.z,distance=Math.hypot(dx,dy,dz);
    if(distance>radius)continue;
    const bearing=((Math.atan2(dx,dz)-(pilot.yaw??0))*180/Math.PI+360)%360;
    recipients.set(pilot,{distance,bearing});
  }
  const list=recent(world);
  if(!worldIds.has(world))worldIds.set(world,++nextWorldId);
  list.push({id:shot.id,worldId:worldIds.get(world),tick:world.tick,recipients});
  if(list.length>limit)list.splice(0,list.length-limit);
  events.set(world,list);
}
export function nuclearLaunchesFor(world,pilot){
  return recent(world).flatMap(({id,worldId,tick,recipients})=>{
    const observation=recipients.get(pilot);
    return observation?[{id,worldId,tick,...observation}]:[];
  });
}
export function pruneNuclearLaunches(world){if(events.has(world))recent(world);}
