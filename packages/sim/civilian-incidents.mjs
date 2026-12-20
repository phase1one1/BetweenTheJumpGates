import {eligibleSeasonIncidents} from './encounter-seasons.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';

// A civilian opportunity's local result and
// handoff are resolved through the same rescue contract as seasonal incidents.
const incidents=[
  {id:'stranded-freighter',band:'assistance',mode:'recovery',title:'Stranded freighter',kind:'cargo',
    brief:'A stalled freighter needs an external power link. Its relief tug is still waiting for a position fix.',
    accept:'Link auxiliary power',response:'Power link established. The tug has our position. Hail again to settle the repair.',load:'Bonded cargo',
    referral:['Dispatch the Guild tug','The Freight Guild tug took the tow',2],
    paid:['Release to the insurer','The insurer arranged the tow and paid its callout premium',30]},
  {id:'medical-transfer',band:'assistance',mode:'escort',title:'Medical transfer',kind:'passenger',
    brief:'A clinic ship has one patient on portable life support. Guide the ship to the medical shuttle’s rendezvous point.',load:'Medical transport pod',
    referral:['Transfer to the clinic shuttle','The clinic shuttle took the patient to its hospital',3],
    paid:['Authorize hospital transport','The captain arranged a sponsored hospital transfer',25]},
  {id:'displaced-families',band:'assistance',mode:'inspection',title:'Displaced families',kind:'passenger',
    brief:'Families displaced by fighting need seats on a relief shuttle or one free hold unit aboard your ship.',
    accept:'Check evacuation roster',response:'The families have checked in. Hail again to arrange their onward passage.',load:'Family transport pod',
    referral:['Call the Minbari relief shuttle','Minbari relief accepted the families without publishing the roster',3,'minbari'],
    paid:['Book a sponsored charter','Families accepted a prepaid charter to their host community',30]},
  {id:'salvage-claim',band:'assistance',mode:'inspection',title:'Salvage claim',kind:'cargo',
    brief:'A salvage crew has found an intact navigation recorder. Approach to verify the recovery tags.',
    accept:'Verify recovery tags',response:'The salvage tags match the recorder. Hail again to choose who receives it.',load:'Recovered navigation recorder',
    referral:['Return recorder to its owner','The owner recovered the recorded survey',3],
    paid:['Send to licensed auction','The broker accepted the recorder after logging the salvage tags',55]},
  {id:'missing-ship',band:'assistance',mode:'inspection',title:'Missing ship',kind:'cargo',
    brief:'A search tender has the last beacon from an overdue ship. Approach to synchronize its flight recorder.',
    accept:'Synchronize beacon recorder',response:'The recorder is synchronized. Hail again to forward the search evidence.',load:'Search beacon recorder',
    referral:['Relay coordinates to Search and Rescue','Search and Rescue plotted a new search corridor',3],
    paid:['Share a copy with the insurer','Search and Rescue retained the coordinates and the insurer bought a copy',25]},
  {id:'supply-shortage',band:'assistance',mode:'recovery',title:'Supply shortage',kind:'cargo',supply:'machine-spares',
    brief:'A freighter carrying replacement pumps stalled. The local repair shops are short of machine spares.',
    accept:'Link auxiliary power',response:'Pumps are secure and the drives are restarting. Hail to assign the shipment.',load:'Replacement pumps',
    referral:['Supply the local repair shops','Repair shops received the reserve machine spares',3],
    paid:['Ship the spares offworld','An offworld buyer paid for the shipment. Local supply stayed tight',55]},
  {id:'suspicious-shipment',band:'customs',mode:'inspection',title:'Suspicious shipment',kind:'cargo',
    brief:'The seals on a broker’s shipment disagree with its manifest. Approach to verify a copy of the manifest.',
    accept:'Verify manifest copy',response:'The seal numbers have been recorded. Hail to send the evidence.',load:'Sealed manifest evidence',
    referral:['File the evidence with Customs','Customs impounded the container pending inspection',3],
    paid:['Arrange a bonded return','The shipper paid to return the container under its seals',35]},
  {id:'trade-dispute',band:'commerce',mode:'inspection',title:'Trade dispute',kind:'cargo',
    brief:'A shipper and a buyer dispute a damaged sample. Approach as an independent witness to the sample seal.',
    accept:'Witness sample seal',response:'Both parties have your signed record. Hail to route the claim.',load:'Disputed sample',
    referral:['File for Guild arbitration','The Freight Guild logged the signed record and reopened the claim',3],
    paid:['Witness a cash settlement','Both parties signed a cash settlement and paid a witness fee',45]},
  {id:'diplomatic-passage',band:'commerce',mode:'escort',title:'Diplomatic passage',kind:'passenger',
    brief:'A Minbari courier is meeting a neutral shuttle to transfer a delegate. Guide the courier to the rendezvous.',load:'Delegate transport pod',
    referral:['Confirm neutral shuttle transfer','The Minbari mission confirmed the delegate reached the shuttle',3,'minbari'],
    paid:['Confirm private charter transfer','The mission arranged private passage and paid a discretion premium',25]},
  {id:'customs',band:'customs',title:'Customs warrant'}
];

const byId=new Map(incidents.map(incident=>[incident.id,incident]));
const sealedResearch={
  ...byId.get('missing-ship'),mode:'recovery',accept:'Link power and sync recorder',
  response:'Power restored and the research recorder synchronized. Hail again to route the evidence.'
};
export const civilianIncident=theme=>theme?.id==='sealed-research'&&theme.family==='missing-ship'?
  sealedResearch:byId.get(theme?.family??theme?.id);
export const civilianLoad=themeId=>byId.get(themeId)?.load;

// Let v7 restore an active transfer using its registered content and origin.
// The seasonal registry validates its own variants by their original IDs.
export function civilianTransitTheme(themeId,systemId){
  const row=byId.get(themeId);
  if(!row?.kind||systemId==='markab'||!Object.hasOwn(systemProfiles,systemId)||
    systemId!=='epsilon'&&row.band!=='assistance')return;
  const {id,title,kind}=row;
  return {id,title,kind,faction:'civilian'};
}
const seasonalFamilies={
  'sealed-research':'missing-ship','displaced-passengers':'displaced-families',
  'coriana-refugees':'displaced-families','telepath-asylum':'displaced-families',
  'shipping-attacks':'salvage-claim'
};
const passageHistory=new WeakMap();
const historyFor=world=>{
  let history=passageHistory.get(world);
  if(!history){history={recent:[],quiet:0};passageHistory.set(world,history);}
  return history;
};

export function epsilonPassageBand(world,roll,security){
  if(roll<security)return 'security';
  const assistance=security+.35,customs=assistance+.15,commerce=customs+.10;
  if(roll<assistance || roll>=commerce && historyFor(world).quiet>=2)return 'assistance';
  if(roll<customs)return 'customs';
  if(roll<commerce)return 'commerce';
  return 'quiet';
}

export function civilianTheme(world,band,sample){
  const candidates=incidents.filter(row=>row.band===band);
  const {recent}=historyFor(world);
  const fresh=candidates.filter(row=>!recent.includes(row.id));
  const notLast=candidates.filter(row=>row.id!==recent[0]);
  const pool=fresh.length?fresh:notLast.length?notLast:candidates;
  const row=pool[Math.floor(sample*pool.length)];
  const {id,title,brief,kind}=row;
  if(world.systemId==='epsilon'){
    const seasonal=eligibleSeasonIncidents(world).find(incident=>seasonalFamilies[incident.id]===id);
    if(seasonal && sample*pool.length%1<.5){
      return {id:seasonal.id,title:seasonal.title,brief:seasonal.brief,kind:seasonal.kind,faction:seasonal.faction,family:id};
    }
  }
  return {id,title,brief,kind,faction:'civilian'};
}

export function recordCivilianPassage(world,{band,theme,admitted}){
  const history=historyFor(world);
  if(admitted){
    history.quiet=0;
    const id=civilianIncident(theme)?.id;
    if(id)history.recent=[id,...history.recent].slice(0,2);
  }else if(band==='quiet')history.quiet=Math.min(2,history.quiet+1);
}
