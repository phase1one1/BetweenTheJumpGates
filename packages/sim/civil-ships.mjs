export const civilShips=[
  {id:'aurora',name:'Aurora Starfury',price:550,base:'kestrel-interceptor',cargo:5,mass:58000,speed:325,thrust:19000000,armor:94,structure:86,emitter:'pulseHead',rounds:6,accent:'#94b4d3',desc:'Fast vertical-thrust interceptor with a short defensive magazine.'},
  {id:'lantern',name:'Lantern packet liner',price:450,base:'meridian-courier',cargo:36,mass:140000,speed:190,thrust:18500000,armor:63,structure:130,emitter:'laserHead',rounds:12,accent:'#dbb68e',desc:'Pressurized passenger galleries and a thirty-six-unit service hold. Broadside berths and low acceleration favor scheduled traffic.'},
  {id:'gantry',name:'Gantry salvage tender',price:260,base:'frontier-hauler',cargo:30,mass:156000,speed:175,thrust:21500000,armor:130,structure:135,emitter:'surveyLance',rounds:18,accent:'#cead59',desc:'Twin recovery booms, a two-unit ore cutter and armored salvage cages for extended belt operations.'},
  {id:'swift',name:'Swift dispatch courier',price:350,base:'meridian-courier',cargo:9,mass:49500,speed:360,thrust:13000000,armor:43,structure:54,emitter:'houseEmitter',rounds:10,accent:'#79c9c3',desc:'A narrow envelope courier with twin high-output drives, nine dispatch lockers and a light hull.'},
];
const muzzles={
  aurora:{primary:[-1.15,-.9,3.35],secondary:[1.15,-.9,3.35]},
  lantern:{primary:[0,-1,9.6],secondary:[2,-.5,6]},
  gantry:{primary:[-5,-.65,9.5],secondary:[5,-.65,9.5]},
  swift:{primary:[0,-.48,7.7],secondary:[2.8,-.3,.4]},
};

export function addCivilEquipment(e) {
  for(const spec of civilShips) {
    const original=e.loadouts.find(l=>l.id===spec.base),fit=structuredClone(original),hull=structuredClone(e.hulls[original.hullId]);
    Object.assign(hull,{name:spec.name,dryMassKg:spec.mass,cargoCrates:spec.cargo,armor:spec.armor,hull:spec.structure,cockpitId:spec.id});
    hull.drive.driveSupportedSpeedMps=spec.speed;hull.drive.driveRatedThrustN=spec.thrust;
    Object.assign(fit,{name:spec.name,id:spec.id+'-standard',hullId:spec.id,hangarOnly:true,description:spec.desc});
    fit.fit[0].outfit=spec.emitter;fit.fit[1].rounds=spec.rounds;
    for(const item of fit.fit.filter(item=>item.trigger)) {
      hull.mounts.find(mount=>mount.id===item.mount).offset=muzzles[spec.id][item.trigger];
    }
    e.hulls[spec.id]=hull;e.loadouts.push(fit);e.shipSales.push({hullId:spec.id,loadoutId:fit.id,price:spec.price});
  }
}
