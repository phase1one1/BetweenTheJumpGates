import {weapons} from '../../packages/sim/flight-content.mjs';
import {weaponClass,weaponMass} from './weapon-feel.mjs';
import {massBucket} from './weapon-audio.mjs';
import {explosionClasses,fireTier,hitTier,soundEvents,weaponVoiceOverrides} from './audio-mix.mjs';

// The audition catalogue for the Sound test panel: every sound event the game can make, as rows of
// {label, descriptor, world}. `world` rows get Own / Near (150 m, right) / Far (1500 m, left) buttons; the others
// (UI, alarms, hails, loops) only play at their own level. Pure, so a test can check it covers the whole registry.
export function soundTestCatalog(catalogue=weapons){
  const fire=new Map(),hit=new Map();
  for(const [id,weapon] of Object.entries(catalogue)){
    if(weapon.pointDefense)continue;
    const cls=weaponClass(weapon),bucket=massBucket(weaponMass(weapon));
    const key=cls+':'+bucket;
    if(!fire.has(key))fire.set(key,{cls,bucket,ids:[]});fire.get(key).ids.push(id);
    const type=weapon.damageType??'particle',hitKey=type+':'+bucket;
    if(!hit.has(hitKey))hit.set(hitKey,{type,bucket,ids:[]});hit.get(hitKey).ids.push(id);
  }
  const names=ids=>ids.slice(0,3).join(', ')+(ids.length>3?' (+'+(ids.length-3)+')':'');
  const sections=[];
  sections.push({title:'Weapon fire (one voice per class and mass bucket)',rows:[...fire.values()]
    .sort((a,b)=>({heavy:2,medium:1,light:0})[fireTier(b.cls,b.bucket)]-({heavy:2,medium:1,light:0})[fireTier(a.cls,a.bucket)] || a.cls.localeCompare(b.cls))
    .map(g=>({label:`${g.cls} ${g.bucket} [${fireTier(g.cls,g.bucket)}]: ${names(g.ids)}`,descriptor:{kind:'fire',weaponId:g.ids[0]},world:true}))});
  // Weapons with their own voice (weaponVoiceOverrides): one row each, played through the real weapon entry point.
  sections.push({title:'Faction weapons',rows:Object.entries(weaponVoiceOverrides)
    .filter(([id])=>catalogue[id]).map(([id,event])=>({label:`${event}: ${id}`,descriptor:{kind:'fire',weaponId:id},world:true,events:[event]}))});
  const pdLaser=Object.entries(catalogue).find(([,w])=>w.pointDefense && w.primitive==='beam')?.[0];
  const pdGun=Object.entries(catalogue).find(([,w])=>w.pointDefense && w.primitive!=='beam')?.[0];
  sections.push({title:'Point defence and sustained beams',rows:[
    ...(pdLaser?[{label:'Point-defence laser',descriptor:{kind:'fire',weaponId:pdLaser},world:true,event:'fire.pd.laser'}]:[]),
    ...(pdGun?[{label:'Point-defence gun (minigun recipe)',descriptor:{kind:'fire',weaponId:pdGun},world:true}]:[]),
    ...['omegaLaser','rangerNeutron','shadowRay'].filter(id=>catalogue[id]).map(id=>({
      label:'Sustained beam, 3 s: '+id,descriptor:{kind:'beam',weaponId:id,seconds:3000},world:true,
      events:[(catalogue[id].damageType==='particle'?'beam.hum.high':'beam.hum.low')]})),
  ]});
  const tierWeapon={};
  for(const g of hit.values()){const tier=hitTier(g.bucket);tierWeapon[tier]??=g.ids[0];}
  sections.push({title:'Hits (voice plus material layer)',rows:[
    ...['heavy','medium','light'].flatMap(tier=>tierWeapon[tier]?[
      {label:`Hit on you, hull, ${tier}`,descriptor:{kind:'hit',weaponId:tierWeapon[tier],mode:'you',material:'metal'},world:false},
      {label:`Hit on you, shield, ${tier}`,descriptor:{kind:'hit',weaponId:tierWeapon[tier],mode:'you',material:'shield'},world:false},
      {label:`Your hit lands, hull, ${tier}`,descriptor:{kind:'hit',weaponId:tierWeapon[tier],mode:'out',material:'metal'},world:false},
      {label:`Hit between other ships, hull, ${tier}`,descriptor:{kind:'hit',weaponId:tierWeapon[tier],mode:'near',material:'metal'},world:true},
    ]:[]),
    ...['ore','fracture'].map(material=>({label:'Rock layer: '+material,descriptor:{kind:'hit',weaponId:tierWeapon.medium??tierWeapon.heavy,mode:'you',material},world:false})),
    ...[0,100,200].map(closing=>({label:'Collision, closing speed '+closing,descriptor:{kind:'collision',closing},world:false,events:['collision.'+closing]})),
    ...[...hit.values()].map(g=>({label:`Hit voice only ${g.type}:${g.bucket}: ${names(g.ids)}`,descriptor:{kind:'hit',weaponId:g.ids[0],mode:'you'},world:false})),
  ]});
  sections.push({title:'Explosions',rows:explosionClasses.map(blastClass=>({label:'Ship destroyed, '+blastClass,descriptor:{kind:'explosion',blastClass},world:true,events:['explosion.'+blastClass]}))});
  sections.push({title:'Alarms',rows:[
    {label:'Hostile contact',descriptor:{kind:'event',id:'alarm.hostile'},world:false},
    {label:'Customs scan warning',descriptor:{kind:'event',id:'alarm.scan'},world:false},
    {label:'Blast warning',descriptor:{kind:'event',id:'alarm.blast'},world:false},
  ]});
  sections.push({title:'Gate and hyperspace',rows:[
    {label:'Jump gate · departure',descriptor:{kind:'event',id:'gate.charge',world:'gate'},world:true},
    {label:'Jump gate · arrival',descriptor:{kind:'event',id:'gate.arrival',world:'gate'},world:true},
    {label:'Jump point · blue arrival',descriptor:{kind:'event',id:'vortex.arrive',world:'gate'},world:true},
    {label:'Shadow ship · scream',descriptor:{kind:'event',id:'shadow.scream'}},
    {label:'Jump point · gold departure',descriptor:{kind:'event',id:'vortex.depart',world:'gate'},world:true},
    {label:'Gate aperture insertion',descriptor:{kind:'event',id:'gate.insertion'},world:false},
    {label:'Gate priming hum, staged (2.5 s)',descriptor:{kind:'gatePrime',level:1},world:true,events:[]},
    {label:'Gate priming hum, far (2.5 s)',descriptor:{kind:'gatePrime',level:.05},world:true,events:[]},
    {label:'Vortex collapse, entry (orange)',descriptor:{kind:'gateCollapse',gateKind:'orange'},world:true,events:[]},
    {label:'Vortex collapse, exit (blue)',descriptor:{kind:'gateCollapse',gateKind:'blue'},world:true,events:[]},
  ]});
  sections.push({title:'Engine and weapon charge',rows:[
    {label:'Engine, advanced propulsion (Minbari, Vorlon, Shadow), full thrust (3 s)',descriptor:{kind:'loop',id:'engine.loop',seconds:3000},world:false,events:['engine.loop']},
    ...['light','medium','heavy'].map(size=>({label:`Engine, rocket thrust, ${size} hull (${{light:'fighter',medium:'shuttle or courier',heavy:'freighter or capital'}[size]}), full thrust (3 s)`,
      descriptor:{kind:'loop',id:'engine.rocket.'+size,seconds:3000},world:false,events:['engine.rocket.'+size]})),
    {label:'Charge whine, railgun, full (2 s)',descriptor:{kind:'whine',cls:'railgun',level:1,seconds:2000},world:false,events:[]},
    {label:'Charge whine, coil, full (2 s)',descriptor:{kind:'whine',cls:'coil',level:1,seconds:2000},world:false,events:[]},
    {label:'Charge whine, other, full (2 s)',descriptor:{kind:'whine',cls:'pulse',level:1,seconds:2000},world:false,events:[]},
  ]});
  sections.push({title:'UI and hails',rows:[
    ...Object.keys(soundEvents).filter(id=>id.startsWith('ui.')).map(id=>({label:id,descriptor:{kind:'event',id},world:false})),
    {label:'Hail / exchange desk',descriptor:{kind:'event',id:'hail'},world:false},
  ]});
  // Every registry event not already on a row above (the recorded clips from apps/client/assets/audio): one-shots play
  // as events (weapon fire gets Near and Far too), loops play for 3 s.
  const listed=coveredEvents(sections);
  const rest=Object.keys(soundEvents).filter(id=>!listed.has(id));
  sections.push({title:'Recorded clips (registry events)',rows:rest.map(id=>{
    const spec=soundEvents[id],fireLike=/^(fire|missile)\./.test(id);
    return spec.loop
      ?{label:id+' (loop, 3 s)',descriptor:{kind:'loop',id,seconds:3000},world:false,events:[id]}
      :{label:id,descriptor:{kind:'event',id,world:fireLike?'weapon':undefined},world:fireLike};
  })});
  return sections;
}

// Registry event ids that a catalogue row exercises, used by the coverage test.
export function coveredEvents(sections){
  const covered=new Set();
  for(const {rows} of sections)for(const row of rows){
    const d=row.descriptor;
    if(d.kind==='event')covered.add(d.id);
    for(const id of row.events??[])covered.add(id);
    if(row.event)covered.add(row.event);
  }
  return covered;
}
