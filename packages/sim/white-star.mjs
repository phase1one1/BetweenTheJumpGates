import {hullOffset} from './capital-hulls.mjs';
import {perHistory} from './derived-cache.mjs';

export const whiteStarId='white-star';
export const rangerFitId='white-star-ranger';
export const rangerCommissionPort='minbar-port';
export const rangerCommissionNotice='The Rangers have assigned you command of a White Star. Claim the ship at the Minbar Shipyard.';
// Chapter 5 (the 5.4 coda, formerly 5.3 Objects at Rest, now retired; its receipts keep qualifying): "Who I am", Delenn's sealed commission, qualifies. 'campaign-peace' was retired into 5.2 (2026-12-03);
// its key stays only so a receipt already in a save keeps the commission it earned.
const rangerChoices={'campaign-peace':['open','private'],'ch5-objects-at-rest':['who'],'ch5-fall':['who'],'ranger-long-watch':['hold','hunt']};
// A Ranger who signs the Shadow compact loses the commission for good (owner plan 2026-12-11; ship-shop.mjs withdrawRangerCommission).
export const rangerCommissionShipId='ranger-commission';
// Receipts alone (no withdrawal or compact check).
const earnedIn=perHistory(receipts=>receipts.some(receipt=>Object.hasOwn(rangerChoices,receipt.missionId)&&receipt.outcome==='success'&&(receipt.policyVersion!==2||receipt.worker===true)&&receipt.choices?.some(choice=>rangerChoices[receipt.missionId].includes(choice))));
export const rangerEarned=account=>!!account.missionReceipts&&earnedIn(account.missionReceipts);
// Qualified: earned, not withdrawn, and not bound to the Shadows (a Shadow-compact holder never qualifies, owner 2026-12-11).
export const rangerQualified=account=>account.rangerCommissionWithdrawn!==true&&account.patrons?.compact!=='shadow'&&rangerEarned(account);

/** What Delenn can still offer this pilot: 'open', 'held' (a White Star is already theirs, or earned and waiting at Minbar) or 'closed' (Shadow compact, or withdrawn). */
export const rangerCommission=account=>account?.rangerCommissionWithdrawn===true||account?.patrons?.compact==='shadow'?'closed':account&&(account.rangerCommissionClaimed===true||rangerEarned(account))?'held':'open';
export const commissionStates=Object.freeze(['open','held','closed']);

// Hull-local metres in the model's +Z-forward frame.
const pulseMounts=[
  ['port-forward',[-2,2.4,22]],['starboard-forward',[2,2.4,22]],
  ['port-wing',[-14,-.2,7]],['starboard-wing',[14,-.2,7]],
];
export function addWhiteStar(equipment){
  const gun=(id,group,offset,extra=false)=>({id,group,socket:'gun',size:2,offset:hullOffset(whiteStarId,offset),extra});
  equipment.hulls[whiteStarId]={
    name:'White Star',cockpitId:whiteStarId,dryMassKg:206000,outfitMassKg:10500,outfitVolumeM3:58,
    armor:230,hull:320,cargoCrates:20,hyperTrim:Math.sqrt(350/250), // retain the original hyperspace handling
    drive:{...equipment.hulls.kestrel.drive,reactorAvailableW:75000000,essentialW:11500000,
      driveRatedW:44500000,driveRatedThrustN:61000000,driveSupportedSpeedMps:465.5,weaponRatedW:27000000},
    mounts:[gun('neutron-beam','primary',[0,-1,29.8]),
      ...pulseMounts.map(([id,offset],i)=>gun(id,'secondary',offset,i>0)),
      gun('dorsal-turret','secondary',[0,4.3,9.6],true),gun('ventral-turret','secondary',[0,-3.4,-1],true),
      {id:'screen',socket:'internal',size:2},{id:'mage-utility',socket:'internal',size:1}],
  };
  equipment.weapons.rangerNeutron={...equipment.weapons.thread,name:'White Star neutron beam',damage:200,energyCost:70,
    cooldown:4.4,color:'#b6ff98',fullRange:1960,range:4750,flashSeconds:.22,beamSeconds:2.6,aimClass:'heavy',
    // Held beam (owner decision 2026-11-27): burns while the primary trigger is down, drawing 40 capacitor per
    // second (the old 70-per-discharge, but paid by the second), at the old 200 / 2.6 s = 76.9 damage per second.
    // It burns at least 0.3 s once started, then stops on release or when the capacitor cannot pay the next tick.
    heldBeam:true,heldEnergyPerSecond:40,heldMinSeconds:.3,heldRecoverySeconds:.8};
  equipment.weapons.rangerFusion={...equipment.weapons.pulse,name:'White Star fusion pulse',damage:9,damageType:'particle',
    energyCost:3.75,cooldown:.55,range:2100,fullRange:720,speed:1040,radius:1.1,color:'#a8eaff'};
  Object.assign(equipment.outfits,{
    rangerNeutronHead:{name:'White Star neutron projector',art:'outfit-art/rangerNeutronHead.webp',weapon:'rangerNeutron',socket:'gun',size:2,massKg:1620,volumeM3:8.5},
    rangerFusionHead:{name:'White Star fusion emitter',art:'outfit-art/rangerFusionHead.webp',weapon:'rangerFusion',group:'secondary',socket:'gun',size:1,massKg:372,volumeM3:1.8},
    rangerScreen:{name:'White Star defensive field',art:'outfit-art/rangerScreen.webp',socket:'internal',size:2,massKg:2060,volumeM3:9.6,shield:200,recharge:19},
  });
  equipment.loadouts.push({id:rangerFitId,hullId:whiteStarId,name:'White Star · Ranger patrol',hangarOnly:true,
    description:'Ranger escort with a forward neutron beam and four fusion pulse emitters, with a dorsal point-defence laser. The pulse battery gives the crew a close-range alternative while the main projector recycles.',
    fit:[{mount:'neutron-beam',outfit:'rangerNeutronHead',trigger:'primary'},
      ...pulseMounts.map(([mount])=>({mount,outfit:'rangerFusionHead',trigger:'secondary'})),
      // Point defence in the dorsal turret (owner 2026-11-28); the ventral turret stays empty for outfitter guns.
      {mount:'dorsal-turret',outfit:'defenseLaser',trigger:'secondary'},
      {mount:'screen',outfit:'rangerScreen'}]});
  equipment.shipSales.push({hullId:whiteStarId,loadoutId:rangerFitId,commissionOnly:true,price:0});
}
