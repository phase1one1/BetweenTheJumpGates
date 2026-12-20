// Techno-mage transport (canon; Elric's order, "The Geometry of Shadows"; design by Tim Earls after Lippisch's
// delta-wing projects): shared constants for the client model (apps/client/technomage-ship.js) and the sim hull.
// Owner decision 2026-11-27: purchasable only at the technomage haven (The Rim, the Veiled Refuge) by a pilot
// with haven authorization (account.patrons.haven). Its identity is stealth and utility, not firepower.
// Hull-local metres, +Z bow, +Y dorsal; about 34 m long and 42 m across the wings.
export const technomageId='technomage';
export const technomageFitId='technomage-veil';
export const technomagePort='outer_veil-port';
export const technomagePermit='haven';
export const technomagePrice=3200;

// Fuselage stations [z, half-width, half-height, vertical offset]: a long, slightly flattened teardrop with a deep keel.
export const technomageFuselage=Object.freeze([[17.4,.25,.2,.1],[15.5,1.5,1.15,.05],[12,2.8,2.05,0],[6,3.9,2.85,-.25],
  [-1,4.2,3.1,-.35],[-8,3.6,2.65,-.3],[-12.5,2.5,1.85,-.15],[-15.2,1.5,1.1]].map(Object.freeze));
// Swept blades: root leading edge, root trailing edge and tip (side x is mirrored). The two wings and the tall
// dorsal fin are long, narrow triangles that trail well aft of the hull, like the reference silhouette.
export const technomageWing=Object.freeze({rootLead:[3,-.3,3],rootTrail:[3,-.45,-9],tip:[25,-2,-20],thickness:7});
export const technomageFin=Object.freeze({rootLead:[0,2.4,2],rootTrail:[0,2.2,-9.5],tip:[0,15.5,-18],thickness:6.4});

const segment=(a,b,n)=>Array.from({length:n},(_,i)=>{const t=(i+.5)/n;return a.map((v,k)=>v+(b[k]-v)*t);});
// Collision proxies: the fuselage in three boxes and each blade as a run of small boxes along its mid-chord line.
export function technomageBoxes(){
  const box=(x,y,z,w,h,d,angles)=>Object.freeze({x,y,z,hx:w/2,hy:h/2,hz:d/2,...angles});
  const blade=({rootLead,rootTrail,tip},side,vertical)=>{
    const midRoot=rootLead.map((v,k)=>(v+rootTrail[k])/2),chord=rootLead[2]-rootTrail[2];
    return segment(midRoot.map((v,k)=>k===0?v*side:v),tip.map((v,k)=>k===0?v*side:v),6).map((p,i)=>{
      const c=chord*(1-(i+.5)/6)*.8+1;
      return vertical?box(0,p[1],p[2],1.4,(technomageFin.tip[1]-technomageFin.rootLead[1])/6+.6,c):
        box(p[0],p[1],p[2],(technomageWing.tip[0]-technomageWing.rootLead[0])/6+.6,1.4,c);
    });
  };
  return [box(0,0,11.5,4.6,3.4,11.8),box(0,-.2,-1.5,7,4.8,15),box(0,-.1,-12.4,4.2,2.9,6.6),
    ...[-1,1].flatMap(s=>blade(technomageWing,s,false)),...blade(technomageFin,1,true)];
}

export function addTechnomage(equipment){
  const kestrel=equipment.hulls.kestrel;
  equipment.hulls[technomageId]={
    name:'Techno-mage transport',cockpitId:technomageId,
    // Light and quick: 0.7x the Kestrel's dry mass on 1.15x its thrust, the best acceleration of the purchasable
    // hulls and a fighter-class top speed. Thin armour and hull: it survives by not being found (Veil lattice).
    dryMassKg:52000,outfitMassKg:2400,outfitVolumeM3:14,armor:70,hull:95,cargoCrates:18,
    drive:{...kestrel.drive,reactorAvailableW:34000000,essentialW:5200000,driveRatedW:19500000,
      driveRatedThrustN:20000000,driveSupportedSpeedMps:330,weaponRatedW:17000000},
    mounts:[
      // A long-reach precision projector under the nose, and a point-defense emitter in the keel.
      {id:'nose-emitter',socket:'gun',size:2,offset:[0,-.6,17.3]},
      {id:'keel-defense',socket:'gun',size:1,offset:[0,-2.6,2]},
      {id:'screen',socket:'internal',size:1},{id:'mage-utility',socket:'internal',size:1},
    ],
  };
  equipment.loadouts.push({id:technomageFitId,hullId:technomageId,name:'Techno-mage transport · veil',hangarOnly:true,
    description:'A techno-mage courier: a long-reach precision projector, a point-defense emitter, a listening array and a bound Veil lattice that hides it from hostile sensors and guided missiles. Fast and lightly built.',
    fit:[{mount:'nose-emitter',outfit:'precisionEmitter',trigger:'primary'},{mount:'keel-defense',outfit:'defenseLaser',trigger:'secondary'},
      {mount:'screen',outfit:'compactScreen'},{mount:'scanner',outfit:'listeningArray'},{mount:'mage-utility',outfit:'mage_veil'}],
    mageTool:'veil'});
  equipment.shipSales.push({hullId:technomageId,loadoutId:technomageFitId,price:technomagePrice,ports:[technomagePort],permit:technomagePermit});
}
