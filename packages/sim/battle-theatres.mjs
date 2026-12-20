import {neutralSystems} from './faction-war.mjs';
import {worldRegions} from './world-region.mjs';

const pacing={
  front:{chance:.80,interval:[120,240]},
  border:{chance:.62,interval:[180,300]},
  frontier:{chance:.40,interval:[240,420]},
  trade:{chance:.20,interval:[360,540]},
  core:{chance:.08,interval:[720,1080]},
};
const epsilonScenes=['epsilon-runner-intercept','epsilon-freight-rescue'];
const epsilonPatrols=Object.freeze({
  outlook:Object.freeze({tier:'trade',title:'Babylon 5 Traffic Control · local security incidents',chance:.15}),
  interval:pacing.trade.interval,scenes:epsilonScenes,varyFirstScene:true,visitOnly:true,
});
const epsilonRangerPatrols=Object.freeze({
  ...epsilonPatrols,scenes:[...epsilonScenes,'epsilon-beam-intercept'],
});

// A fleet engagement is local to its participants. The theatre supplies
// the route outlook and rotation without changing the faction war table.
const phaseGroups={
  early:[
    ['border','Centauri–Narn border patrols',['ragesh'],['border-reprisal','border-probe']],
    ['frontier','Centauri–Narn frontier patrols',['selari_crossing','kar_desh_belt','gthar_approach','gorash'],['border-reprisal','border-probe']],
    ['frontier','Earth commerce under raider threat',['vesari_gate','farpoint_relay'],['commerce-raid','commerce-patrol']],
    ['trade','Earth commerce under escort',['new_harbor','proxima','arcturus','carthage_reach','meridian_spur'],['commerce-raid','commerce-patrol']],
    ['core','EarthForce commerce patrols',['sol'],['commerce-raid','commerce-patrol']],
  ],
  narnWar:[
    ['front','War on the Centauri supply routes',['ragesh','selari_crossing'],['convoy-interception','narn-counterattack']],
    ['front','War on the Narn evacuation routes',['kar_desh_belt'],['evacuation-flight','narn-counterattack']],
    ['border','War on the Narn evacuation routes',['gthar_approach'],['evacuation-flight','narn-counterattack']],
    ['frontier','Narn evacuation traffic under escort',['gorash'],['evacuation-flight','narn-counterattack']],
    ['border','Narn raids on Centauri supply lines',['vesari_gate'],['convoy-interception','narn-counterattack']],
    ['trade','Centauri naval supply traffic',['crestfall_estate','silaris_foundry'],['convoy-interception','narn-counterattack']],
  ],
  postSurrender:[
    ['border','Centauri pressure on League shipping',['zhabar','thorn_pass','split_crest'],['drazi-shipping','pakmara-shipping']],
    ['frontier','Centauri pressure on League shipping',['zagros','copper_exchange'],['pakmara-shipping','drazi-shipping']],
    ['trade','Centauri inspections of League shipping',['vesari_gate','selari_crossing','brakir'],['pakmara-shipping','drazi-shipping']],
  ],
  shadowWar:[
    ['front','Blockade and relief traffic',['zagros'],['relief-defense','zagros-blockade']],
    ['front','Shadows attacking Brakiri shipping',['brakir'],['brakiri-strike','relief-defense']],
    ['border','Shadow strikes on League shipping',['zhabar','thorn_pass','split_crest'],['league-defense','relief-defense']],
    ['trade','Escorted League relief traffic',['copper_exchange','green_anvil','vreetan'],['relief-defense','league-defense']],
  ],
  shadowWarOpenZagros:[
    ['front','Shadow strikes on relief traffic',['zagros'],['relief-defense','league-defense']],
  ],
  ancientWar:[
    ['front','Shadow and Vorlon attacks on the League routes',['zagros','zhabar'],['ancient-crossfire','relief-defense']],
    ['border','Shadow and Vorlon patrol contacts',['thorn_pass','brakir','copper_exchange'],['ancient-crossfire','league-defense']],
    ['frontier','Shadow attacks on League shipping',['split_crest','kar_desh_belt'],['league-defense','relief-defense']],
  ],
  leaguePatrols:[
    ['border','Ranger and Drazi convoy protection',['zagros','zhabar'],['ranger-counterpiracy','drazi-counterpiracy']],
    ['frontier','League frontier convoy protection',['thorn_pass','split_crest','kar_desh_belt','selari_crossing','gthar_approach'],['drazi-counterpiracy','ranger-counterpiracy']],
    ['trade','Escorted League shipping',['copper_exchange','green_anvil','brakir','vreetan'],['drazi-counterpiracy','ranger-counterpiracy']],
  ],
  postAncientsLeague:[
    ['border','League convoys and unidentified armed contacts',['zagros','zhabar'],['relief-freighter-ambush','ranger-counterpiracy','ranger-beam-intercept','drazi-counterpiracy']],
    ['frontier','League frontier patrols and unidentified armed contacts',['thorn_pass','split_crest','kar_desh_belt'],['ranger-beam-intercept','drazi-counterpiracy','relief-freighter-ambush','ranger-counterpiracy']],
    ['trade','Escorted League shipping and unidentified armed contacts',['copper_exchange','green_anvil','brakir','vreetan'],['relief-freighter-ambush','ranger-counterpiracy','ranger-beam-intercept','drazi-counterpiracy']],
  ],
  casteEvacuation:[
    ['frontier','Minbari caste-war evacuations',['valens_passage'],['caste-evacuation','minbari-transport-defense']],
  ],
  minbariPatrols:[
    ['frontier','Minbari patrols guarding transport routes',['valens_passage'],['minbari-transport-defense','minbari-patrol-defense']],
    ['trade','Minbari patrols guarding transport routes',['luminous_reach'],['minbari-transport-defense','minbari-patrol-defense']],
  ],
  earthWar:[
    ['front','Earth civil war at Proxima',['proxima'],['defector-flight','loyalist-interception']],
    ['border','Loyalist interceptions on Earth routes',['vesari_gate','arcturus','farpoint_relay'],['loyalist-interception','defector-flight']],
    ['trade','Loyalist pursuit of EarthForce defectors',['carthage_reach','new_harbor','meridian_spur'],['defector-flight','loyalist-interception']],
    ['core','Earth civil war on the Sol approaches',['sol'],['defector-flight','loyalist-interception']],
  ],
  shippingAttacks:[
    ['border','Unidentified attacks on Alliance shipping',['zhabar','zagros'],['shipping-attack','unidentified-strike']],
    ['frontier','Unidentified attacks on Alliance shipping',['thorn_pass','split_crest','kar_desh_belt'],['unidentified-strike','shipping-attack']],
    ['trade','Unidentified attacks on merchant shipping',['copper_exchange','brakir','green_anvil','vreetan','selari_crossing'],['shipping-attack','unidentified-strike']],
  ],
  centauriWar:[
    ['front','Alliance–Centauri fighting on the shipping routes',['zhabar','zagros','selari_crossing'],['alliance-crisis','narn-alliance-line']],
    ['border','Alliance warships guarding the shipping routes',['thorn_pass','split_crest','kar_desh_belt'],['narn-alliance-line','alliance-crisis']],
    ['trade','Alliance escorts under Centauri fire',['copper_exchange','brakir','green_anvil','vreetan'],['alliance-crisis','narn-alliance-line']],
  ],
};

const phases=Object.fromEntries(Object.entries(phaseGroups).map(([phase,groups])=>[
  phase,new Map(groups.flatMap(([tier,title,systems,scenes])=>{
    const {chance,interval}=pacing[tier];
    const theatre=Object.freeze({outlook:Object.freeze({tier,title,chance}),interval,scenes,
      varyFirstScene:phase==='postAncientsLeague'});
    return systems.map(system=>[system,theatre]);
  })),
]));

export function battleTheatre(world){
  const {systemId,campaignYear:year,encounterFlags:flags={}}=world;
  if(world.tradeRestricted||world.dockingClosed)return;
  const region=worldRegions.get(world);
  if(region?.trainingReplay)return;
  const resolved=region?.missionGraph?.resolved;
  const ancientsDeparted=flags['canon.ancientsDeparted']||
    resolved?.includes('ch4-into-the-fire')||resolved?.includes('campaign-giants');
  // Traffic Control reports isolated incidents. Epsilon remains neutral
  // under the faction rules and has no scheduled strategic battles.
  if(systemId==='epsilon'&&year>=2258&&year<=2262)
    return year>=2261&&ancientsDeparted ? epsilonRangerPatrols : epsilonPatrols;
  if(neutralSystems.has(systemId))return;
  const ancientWar=world.shadowWar&&!ancientsDeparted;
  if(year===2258)return phases.early.get(systemId);
  if(year===2259)return (flags['canon.narnSurrender']||flags['canon.narnFreed']?phases.postSurrender:phases.narnWar).get(systemId);
  if(year===2260){
    if(systemId==='zagros'&&flags['canon.zagrosBlockadeLifted'])return ancientWar?phases.shadowWarOpenZagros.get(systemId):undefined;
    return ancientWar?phases.shadowWar.get(systemId):undefined;
  }
  if(year===2261){
    if(ancientWar)return phases.ancientWar.get(systemId);
    // The short evacuation window closes as the campaign reaches Proxima.
    if(!flags['canon.earthLiberated']&&!resolved?.includes('side-proxima')&&phases.casteEvacuation.has(systemId))
      return phases.casteEvacuation.get(systemId);
    return (!flags['canon.earthLiberated']&&phases.earthWar.get(systemId))||
      (ancientsDeparted&&phases.postAncientsLeague.get(systemId))||
      phases.leaguePatrols.get(systemId)||phases.minbariPatrols.get(systemId);
  }
  if(year===2262){
    if(flags['canon.centauriWithdrawn'])return phases.leaguePatrols.get(systemId);
    // A failed capture can still resolve Movements without setting either pod flag.
    const crisis=flags['ch5.pod']||resolved?.includes('ch5-movements');
    return (crisis?phases.centauriWar:phases.shippingAttacks).get(systemId);
  }
}

export function battleOutlook(world){
  return battleTheatre(world)?.outlook;
}

export function battleSceneEligible(world,row){
  return !!battleTheatre(world)?.scenes.includes(row);
}
