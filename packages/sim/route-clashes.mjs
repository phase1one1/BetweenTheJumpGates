// A passing fight belongs to its two waves. Nearby navy ships can engage
// participants threatening their side. The fight does not declare a war
// or change the system's ordinary belligerents, markets or raid roll.
import {battleTheatre} from './battle-theatres.mjs';
import {gatePoint} from './gate-frame.mjs';
import {gateExitDistance} from './jump-timing.mjs';
import {simRandom} from './sim-random.mjs';

// The first ship on each side is an armed lead. A cargo hull is essential
// when present. Additional escorts are optional within the local roster.
const scenes=[
  {id:'epsilon-runner-intercept',
    a:'outlaw',b:'civilian',title:'Babylon 5 Security exchanging fire with an armed runner',
    incident:'Babylon 5 Security intercepting an armed runner',targets:['the armed runner firing on Security'],
    closed:'The armed runner and Babylon 5 Security have broken contact.',
    hulls:[['salt-jackal'],['starfury']],lead:['Armed runner','Babylon 5 Security Starfury']},
  {id:'epsilon-freight-rescue',passengers:true,
    a:'outlaw',b:'civilian',title:'Babylon 5 Security covering a civilian transport under fire',
    incident:'raid on a civilian transport in Epsilon',targets:['the raider attacking the civilian transport'],
    hulls:[['salt-jackal'],['starfury','cargo']],lead:['Freight raider','Babylon 5 Security Starfury'],cargo:'civilian transport'},
  {id:'epsilon-beam-intercept',unidentified:true,
    a:'unidentified',b:'rangers',title:'Rangers intercepting an unidentified beam ship off the Epsilon approach',
    incident:'Ranger interception of an unidentified beam ship in Epsilon',targets:['the unidentified ship firing on the Rangers'],
    closed:'The Ranger patrol and the unidentified ship have broken contact.',
    hulls:[['dark-ship'],['white-star']],lead:[null,'Ranger White Star']},
  {id:'commerce-raid',
    a:'outlaw',b:'earth',title:'Raiders on an Earth merchant’s tail',
    incident:'raid on Earth commerce',targets:['the raiders chasing our merchant ship'],
    hulls:[['salt-jackal','salt-jackal'],['starfury','cargo']],cargo:'Earth merchant ship'},
  {id:'commerce-patrol',
    a:'outlaw',b:'earth',title:'EarthForce patrol intercepting raiders on a merchant lane',
    incident:'raider interception by EarthForce',targets:['the raiders on the merchant lane'],
    closed:'EarthForce and the raiders have broken contact.',
    hulls:[['salt-jackal','salt-jackal'],['artemis','starfury']]},
  {id:'border-reprisal',
    a:'centauri',b:'narn',title:'Centauri reprisal wing hitting a Narn border patrol',
    incident:'Narn border clash',targets:['the Centauri reprisal wing','the Narn border patrol'],
    closed:'The Centauri and Narn guns have fallen silent on the border.',
    hulls:[['sentri','sentri'],['frazi','frazi']]},
  {id:'border-probe',
    a:'narn',b:'centauri',title:'Narn scouts exchanging fire with a Centauri border picket',
    incident:'Narn probe of a Centauri border picket',targets:['the Narn scout wing','the Centauri picket'],
    closed:'The scouts and border picket have stopped exchanging fire.',
    hulls:[['frazi','frazi'],['maximus','sentri']]},
  {id:'convoy-interception',
    a:'narn',b:'centauri',title:'Narn fighters cutting off a Centauri supply ship',
    incident:'interception of a Centauri supply convoy',targets:['the Narn fighters intercepting our supply convoy','the Centauri convoy escort'],
    hulls:[['frazi','frazi'],['sentri','cargo']],cargo:'Centauri supply ship'},
  {id:'evacuation-flight',passengers:true,
    a:'centauri',b:'narn',title:'Narn evacuation ship taking Centauri fire',
    incident:'attack on a Narn evacuation ship',targets:['the Centauri fighters chasing our evacuees','the Narn evacuation escort'],
    hulls:[['sentri','sentri'],['frazi','cargo']],cargo:'Narn evacuation ship'},
  {id:'narn-counterattack',
    a:'narn',b:'centauri',title:'Narn forces challenging a Centauri strike wing',
    incident:'Narn counterattack on a Centauri wing',targets:['the Narn counterattack','the Centauri strike wing'],
    closed:'The Narn and Centauri forces have broken off.',
    hulls:[['thentus','frazi'],['vorchan','sentri']]},
  {id:'drazi-shipping',
    a:'centauri',b:'drazi',title:'Drazi escort covering a merchant ship under Centauri fire',
    incident:'Centauri attack on a Drazi shipping escort',targets:['the Centauri interceptors','the Drazi shipping escort'],
    hulls:[['vorchan','sentri'],['sun-hawk','cargo']],cargo:'Drazi merchant ship'},
  {id:'pakmara-shipping',
    a:'centauri',b:'drazi',title:'Centauri interceptors firing on a Pak’ma’ra freighter under Drazi escort',
    incident:'Centauri attack on Pak’ma’ra shipping',targets:['the Centauri interceptors','the Drazi escort'],
    hulls:[['sentri','sentri'],['sun-hawk','cargo']],cargo:'Pak’ma’ra freighter'},
  {id:'league-defense',
    a:'shadow',b:'drazi',title:'Drazi patrol fighting off a Shadow strike in League space',
    incident:'Shadow attack on a Drazi patrol',targets:['the Shadow ships attacking our patrol'],
    closed:'The Shadow attack on the Drazi patrol has ended.',
    hulls:[['shadow-scout','shadow-fighter'],['sun-hawk']]},
  {id:'relief-defense',
    a:'shadow',b:'rangers',title:'Shadow attack on a League relief ship under Ranger escort',
    incident:'attack on a League relief convoy',targets:['the Shadows attacking our relief convoy'],
    hulls:[['shadow-scout','shadow-fighter'],['white-star','cargo']],cargo:'League relief ship'},
  {id:'zagros-blockade',
    a:'centauri',b:'rangers',title:'Ranger escort breaking through a Centauri blockade patrol',
    incident:'relief flight under fire at the Zagros blockade',targets:['the Centauri blockade patrol','the Ranger escort'],
    hulls:[['vorchan','sentri'],['white-star','cargo']],cargo:'Zagros relief ship'},
  {id:'brakiri-strike',
    a:'shadow',b:'drazi',title:'Drazi escort under Shadow attack on a Brakiri shipping route',
    incident:'Shadow attack on Brakiri shipping',targets:['the Shadow ships attacking the Brakiri carrier'],
    hulls:[['shadow-scout','shadow-fighter'],['sun-hawk','cargo']],cargo:'Brakiri carrier'},
  {id:'ancient-crossfire',
    a:'shadow',b:'vorlon',title:'Shadow and Vorlon crossfire off the shipping route',
    closed:'Shadow and Vorlon fire has ceased. Approach with caution.',
    hulls:[['shadow-scout','shadow-fighter'],['vorlon-fighter','vorlon-fighter']]},
  {id:'defector-flight',
    a:'earth',b:'rangers',title:'Clark’s loyalists pursuing EarthForce defectors flying with the Rangers',
    incident:'pursuit of EarthForce defectors',targets:['Clark’s fighters pursuing the defectors','the defectors flying with the Rangers'],
    closed:'The pursuit of the EarthForce defectors has ended.',
    hulls:[['thunderbolt','starfury'],['starfury','white-star']],lead:['Clark loyalist','EarthForce defector']},
  {id:'loyalist-interception',passengers:true,
    a:'earth',b:'rangers',title:'EarthForce loyalist patrol attempting to cut off an evacuation',
    incident:'loyalist attack on an evacuation convoy',targets:['the loyalist pursuit patrol','the Ranger escort'],
    hulls:[['artemis','thunderbolt'],['white-star','cargo']],cargo:'civilian evacuation ship',lead:['Clark loyalist']},
  {id:'ranger-counterpiracy',
    a:'outlaw',b:'rangers',title:'White Star escort defending a League cargo ship against raiders',
    incident:'raid on a Ranger-escorted League convoy',targets:['the raiders on the League convoy'],
    hulls:[['salt-jackal','salt-jackal'],['white-star','cargo']],cargo:'League cargo ship'},
  {id:'drazi-counterpiracy',
    a:'outlaw',b:'drazi',title:'Drazi patrol driving raiders off a merchant route',
    incident:'Drazi patrol intercepting raiders',targets:['the raiders on the merchant route'],
    closed:'The Drazi patrol and the raiders have broken contact.',
    hulls:[['salt-jackal','salt-jackal'],['sun-hawk','sun-hawk']]},
  // Local encounters inspired by Lines of Communication. The attacker has
  // no public allegiance, merchant traffic or standing navy of its own.
  {id:'relief-freighter-ambush',unidentified:true,
    a:'unidentified',b:'drazi',title:'Unidentified beam ship firing on a Pak’ma’ra freighter under Drazi escort',
    incident:'unidentified attack on a Pak’ma’ra relief freighter',targets:['the unidentified ship attacking the Pak’ma’ra freighter'],
    hulls:[['dark-ship'],['sun-hawk','cargo']],cargo:'Pak’ma’ra relief freighter'},
  {id:'ranger-beam-intercept',unidentified:true,
    a:'unidentified',b:'rangers',title:'White Star patrol intercepting an unidentified beam ship away from the trade lane',
    incident:'Ranger interception of an unidentified beam ship',targets:['the unidentified ship engaging the White Star patrol'],
    closed:'The White Star patrol and the unidentified ship have broken contact.',
    hulls:[['dark-ship'],['white-star']]},
  {id:'caste-evacuation',passengers:true,
    a:'outlaw',b:'minbari',title:'Raiders attacking a transport carrying families out of the Minbari caste conflict',
    incident:'attack on a Minbari evacuation flight',targets:['the raiders pursuing the evacuees'],
    hulls:[['salt-jackal','salt-jackal'],['nial','cargo']],cargo:'Minbari evacuation ship'},
  {id:'minbari-transport-defense',
    a:'outlaw',b:'minbari',title:'Minbari escort defending a transport against unidentified ships',
    incident:'unidentified attack on a Minbari transport',targets:['the unidentified ships firing on the transport'],
    hulls:[['salt-jackal','salt-jackal'],['nial','cargo']],cargo:'Minbari transport',unidentified:true},
  {id:'minbari-patrol-defense',
    a:'outlaw',b:'minbari',title:'Minbari patrol trading fire with unidentified ships on a transport route',
    incident:'unidentified attack on a Minbari patrol',targets:['the unidentified ships firing on our patrol'],
    closed:'The Minbari patrol has broken contact with the unidentified ships.',
    hulls:[['salt-jackal','salt-jackal'],['torotha','nial']],unidentified:true},
  {id:'shipping-attack',
    a:'outlaw',b:'drazi',title:'Unidentified ships hitting Alliance freight under Drazi escort',
    incident:'unidentified attack on Alliance freight',targets:['the unidentified ships attacking Alliance freight'],
    hulls:[['salt-jackal','salt-jackal'],['sun-hawk','cargo']],cargo:'Alliance freighter',unidentified:true},
  {id:'unidentified-strike',
    a:'outlaw',b:'rangers',title:'Rangers covering Alliance couriers against unidentified ships',
    incident:'unidentified attack on an Alliance courier',targets:['the unidentified ships attacking the courier'],
    hulls:[['salt-jackal','salt-jackal'],['white-star','cargo']],cargo:'Alliance courier',unidentified:true},
  {id:'alliance-crisis',
    a:'centauri',b:'drazi',title:'Drazi patrol defending the Alliance route against Centauri warships',
    incident:'Drazi–Centauri clash on the Alliance route',targets:['the Centauri ships on our trade route','the Drazi patrol on the Alliance route'],
    closed:'The Drazi and Centauri ships have stopped exchanging fire.',
    hulls:[['vorchan','sentri'],['sun-hawk']]},
  {id:'narn-alliance-line',
    a:'narn',b:'centauri',title:'Narn and Centauri warships exchanging fire off an Alliance route',
    incident:'Narn–Centauri fighting off an Alliance shipping route',targets:['the Narn line','the Centauri wing'],
    closed:'The Narn and Centauri warships have broken contact.',
    hulls:[['thentus','frazi'],['vorchan','sentri']]},
];
const byId=new Map(scenes.map(scene=>[scene.id,scene]));
export const routeScene=id=>byId.get(id);

// The existing saved row is also the rotation cursor after a fight closes.
export function routeClashPairs(world,theatre=battleTheatre(world),standingWar){
  if(!theatre)return [];
  const pairs=theatre.scenes.map(routeScene);
  if(standingWar)pairs.unshift(standingWar);
  const next=(pairs.findIndex(pair=>pair.id===world.clash?.row)+1)%pairs.length;
  return pairs.slice(next).concat(pairs.slice(0,next));
}
export const routeClashPair=world=>routeClashPairs(world)[0];

// Draw only for an actual battle start with no valid rotation cursor.
export function selectRouteClashPairs(world,theatre,standingWar){
  const pairs=routeClashPairs(world,theatre,standingWar);
  if(!theatre.varyFirstScene||standingWar||pairs.some(pair=>pair.id===world.clash?.row))return pairs;
  const first=Math.floor(simRandom(world)()*pairs.length);
  return pairs.slice(first).concat(pairs.slice(0,first));
}

const localLanes=new WeakMap();
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function localRouteLanes(world){
  const cached=localLanes.get(world.sites);
  if(cached)return cached;
  const gate=world.gate&&gatePoint(world.gate,0,0,-gateExitDistance);
  const lanes=[];
  if(gate)for(const port of world.sites){
    if(port.kind!=='port'||port.surface)continue;
    const length=range(port,gate);
    if(length<1)continue;
    const dx=(gate.x-port.x)/length,dy=(gate.y-port.y)/length,dz=(gate.z-port.z)/length;
    lanes.push({port,length,dx,dy,dz,yaw:Math.atan2(dx,dz)});
  }
  localLanes.set(world.sites,lanes);
  return lanes;
}

// When a pilot is moving along the route, prefer a battle ahead, across
// the shoulder. A short lane can put it beyond the far end of the route.
// The normal exclusion checks apply to every ship on both sides.
export function routePlacements(lane,clearance,pilot){
  const {port,length,dx,dy,dz,yaw}=lane,axis=Math.atan2(dz,dx);
  const candidates=[];
  const across=point=>(point.x-port.x)*Math.cos(yaw)-(point.z-port.z)*Math.sin(yaw);
  const speed=pilot&&pilot.vx*dx+pilot.vy*dy+pilot.vz*dz;
  if(Math.abs(speed)>10&&Math.abs(across(pilot))<500){
    const along=(pilot.x-port.x)*dx+(pilot.y-port.y)*dy+(pilot.z-port.z)*dz;
    // Angle the engagement along the shoulder to keep both groups ahead
    // and give a convoy a diagonal escape lane. Fall back to a transverse
    // line if a body, another ship or a protected approach blocks the angle.
    const onLane=ship=>Math.abs(across(ship))<900;
    for(const [ahead,offset,angle,mirrored] of [
      [500,1450,-Math.PI/6,true],[750,1450,-Math.PI/6,true],[-50,1650,Math.PI/2,false],[350,1650,Math.PI/2,false],
    ])for(const side of [1,-1]){
      const distance=along+Math.sign(speed)*(clearance+ahead),lateral=side*offset;
      candidates.push({arrival:true,axis:axis+angle*(mirrored?side:1),onLane,
        position:[port.x+distance*dx+lateral*Math.cos(yaw),port.y+distance*dy+250,port.z+distance*dz-lateral*Math.sin(yaw)]});
    }
  }
  // Wide formations can put a wingman inside the exclusion zone even
  // when the two leads are clear. Try both shoulders, then a wider line.
  for(const extra of [250,-250,600,-600]){
    const offset=Math.sign(extra)*clearance+extra;
    candidates.push({arrival:true,axis,position:[port.x+length*.5*dx+offset*Math.cos(yaw),
      port.y+length*.5*dy+250,port.z+length*.5*dz-offset*Math.sin(yaw)]});
  }
  return candidates;
}
