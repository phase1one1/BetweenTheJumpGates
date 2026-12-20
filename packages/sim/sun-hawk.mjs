// Drazi Sun-Hawk (canon medium warship, the Drazi Freehold's A-class battle cruiser): shared constants for the
// client model (apps/client/sun-hawk.js) and the sim hull. Owner decision 2026-11-27: purchasable at Drazi worlds.
// Both Drazi yards sell it: Freehold Freight Anchorage (Zhabar) and the Fendamir Modular Yard (Fendamir).
// Canon is 197 m long and 135 m across; the game flies it at about half that, 100 m, like the Caravan.
// Hull-local metres, +Z bow, +Y dorsal.
export const sunHawkId='sun-hawk';
export const sunHawkFitId='sun-hawk-warship';
export const sunHawkYards=Object.freeze(['zhabar-port','green_anvil-port']);
export const sunHawkPrice=4800;

// Layout in metres. Bow at z 50, the blunt tail of the aft engine egg at z -46.3.
export const sunHawkBody=Object.freeze({
  nose:50,neck:12,collar:[12,6],
  // Aft drive egg: [z, radius] stations, widest about a third of the way back.
  // A fat egg with a blunt, rounded end, much wider than the forward hull (the Deathwalker aft view).
  egg:Object.freeze([[6,7],[3,9],[-3,11.4],[-12,12.5],[-22,12.4],[-31,11.2],[-38,9],[-43,6],[-45.5,3],[-46.3,.5]].map(Object.freeze)),
});
// Forward-swept gull wing rooted at the collar: the inner panel rises to a long red-topped engine pod; the outer
// panel drops a little to the outboard gun nacelle, which carries the four plasma cannons as two prongs each.
// Wing chords [front z, back z] at the root, the pod and the nacelle.
export const sunHawkWing=Object.freeze({root:[17,6],pod:[25,16],nacelle:[29,21]});
export const sunHawkPod=Object.freeze({x:16,y:3,front:36,back:13,r:2.7});
export const sunHawkNacelle=Object.freeze({x:29,y:1.2,front:38,back:15,r:2.6});
// Short, stubby cannon prongs (model photos), splayed a little outboard.
export const sunHawkProngs=Object.freeze([-1,1].flatMap(side=>[-1,1].map(lane=>Object.freeze({side,lane,
  base:[side*(29+lane*2.1),1.2-1.1,37],tip:[side*(29+lane*2.1+lane*.8),1.2-1.1-lane*.3,44.5]}))));
// Ventral pylon and pod.
export const sunHawkKeel=Object.freeze({top:[0,-6,17],foot:[0,-15,12],pod:[0,-17.2,12],podLength:20,podR:3.4});

const r=v=>Math.round(v*1000)/1000;
const plasmaMount=({side,lane,tip})=>({id:(side<0?'port':'starboard')+'-'+(lane<0?'inner':'outer')+'-plasma',offset:tip.map(r)});
export const sunHawkPlasmaMounts=Object.freeze(sunHawkProngs.map(plasmaMount).map(Object.freeze));

export function sunHawkBoxes(){
  const box=(x,y,z,w,h,d,angles)=>Object.freeze({x,y,z,hx:w/2,hy:h/2,hz:d/2,...angles});
  const {egg}=sunHawkBody,{x:nx,y:ny,front,back,r:nr}=sunHawkNacelle,{x:px,y:py,front:pf,back:pb,r:pr}=sunHawkPod;
  return [
    // Forward segmented hull, tapering to the nose, and the midbody under the wing roots.
    box(0,.3,41,6,5.6,18),box(0,.2,27,10.6,9.6,12),box(0,0,15.5,15,12.6,11),box(0,0,9,13.6,13.6,6),
    // Aft egg as a run of drums, with the shoulder cowls along its flanks.
    ...egg.slice(1).map(([z,rad],i)=>{const [pz,pr2]=egg[i];const m=Math.max(rad,pr2)*.93*2;return box(0,0,(z+pz)/2,m,m,pz-z);}),
    // Ventral pylon and pod.
    box(0,-10.5,14.5,1.2,9,8),box(0,-17.2,12,6.6,6.6,20),
    ...[-1,1].flatMap(s=>[
      box(s*10.5,1.8,15.5,10,2.4,10,{yaw:-s*.6}),box(s*22.5,2.2,22.5,11,2,8),   // inner and outer wing panels
      box(s*px,py,(pf+pb)/2,pr*2,pr*2,pf-pb),                  // engine pod
      box(s*nx,ny,(front+back)/2,nr*2,nr*2,front-back+3),     // nacelle with cap
      box(s*(nx+5.5),ny-3,back+1,8,1,10,{roll:s*.5}),         // outboard fin
      box(s*nx,ny,41.2,5.6,2.2,7),                            // prong pair
    ]),
  ];
}

export function addSunHawk(equipment){
  const whiteStar=equipment.hulls['white-star'];
  const gun=(id,group,size,offset,extra=false)=>({id,group,socket:'gun',size,offset,extra});
  equipment.hulls[sunHawkId]={
    name:'Sun-Hawk',cockpitId:sunHawkId,
    // A medium warship: about 1.5x the White Star's dry mass on 0.74x its thrust, so it accelerates at about half
    // the White Star's rate and turns slower than it (but faster than the Caravan); heavier armour and hull than any
    // other purchasable hull but the Caravan.
    dryMassKg:300000,outfitMassKg:8200,outfitVolumeM3:46,armor:260,hull:400,cargoCrates:48,
    drive:{...whiteStar.drive,reactorAvailableW:70000000,essentialW:12000000,driveRatedW:40000000,
      driveRatedThrustN:45000000,driveSupportedSpeedMps:240,weaponRatedW:30000000,
      capacitorCapacity:260,capacitorRechargeScale:1.65},
    mounts:[
      // Canon armament: a nose particle beam cannon, four medium plasma cannons on the nacelles, two missile launchers.
      gun('nose-beam','primary',2,[0,-.4,50.2]),
      ...sunHawkPlasmaMounts.map(({id,offset},i)=>gun(id,'primary',2,[...offset],true)),
      {id:'port-launcher',socket:'rack',size:2,offset:[-7.4,-3.2,22]},
      {id:'starboard-launcher',group:'secondary',socket:'rack',size:2,offset:[7.4,-3.2,22],extra:true},
      {id:'screen',socket:'internal',size:2},{id:'mage-utility',socket:'internal',size:1},
    ],
  };
  // Two of the four plasma cannons are fitted at purchase (the outer pair); the inner pair takes outfitter guns.
  equipment.loadouts.push({id:sunHawkFitId,hullId:sunHawkId,name:'Sun-Hawk · warship',hangarOnly:true,
    description:'A Drazi medium warship: a nose particle beam, two nacelle plasma cannons with two more empty prongs, twin missile launchers and an escort screen. Slow to turn, heavily built.',
    fit:[{mount:'nose-beam',outfit:'surveyLance',trigger:'primary'},
      {mount:'port-outer-plasma',outfit:'pulseHead',trigger:'primary'},{mount:'starboard-outer-plasma',outfit:'pulseHead',trigger:'primary'},
      {mount:'port-launcher',outfit:'mediumLauncher',trigger:'secondary',rounds:8},
      {mount:'starboard-launcher',outfit:'mediumLauncher',trigger:'secondary',rounds:8},
      {mount:'screen',outfit:'escortScreen'}]});
  equipment.shipSales.push({hullId:sunHawkId,loadoutId:sunHawkFitId,price:sunHawkPrice,ports:sunHawkYards});
}
