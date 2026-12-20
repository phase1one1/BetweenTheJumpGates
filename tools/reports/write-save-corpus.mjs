// Generates the anonymised version 7 save corpus under packages/sim/fixtures/saves/ with the real server code (in-memory campaign,
// real regions, real missions; no owner data, no host keys). See apps/server/save-corpus.test.mjs.
//
//   node tools/reports/write-save-corpus.mjs --label v7-2026-12 [--out <dir>] [--force]
//
// Files are named <label>-<scenario>.json (gzipped to .json.gz above 1 MB). Existing files are never overwritten without --force:
// OLD CORPUS FILES MUST BE KEPT. They stand for saves already in the wild, so a new migration is checked against them. When you change
// saved state, add a migration (apps/server/save-migrations.mjs) and generate a NEW label alongside the old files.
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {openMemoryPilotCampaign,saveSeatKey} from '../../apps/server/sortie-save.mjs';
import {recordRescue} from '../../packages/sim/encounter-outcomes.mjs';
import {civilianTheme} from '../../packages/sim/civilian-incidents.mjs';
import {launchFrontierEncounter} from '../../packages/sim/frontier-encounters.mjs';
import {buildEncounterTransit} from '../../packages/sim/encounter-transit.mjs';
import {seasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {attachRestrictedSystems} from '../../apps/server/restricted-systems.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {tick} from '../../packages/sim/flight.mjs';
import {deckFor,launchNext,tickDeck,recoverFighter,loseFighter} from '../../packages/sim/carrier-deck.mjs';
import {member} from '../../packages/sim/fleet-roster.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {offerOf} from '../../packages/sim/mission-offers.mjs';
import {findMissionEntities,missionPilotKey,wardGateHop} from '../../packages/sim/mission-scenarios.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {retrofitOffers,shipSales} from '../../packages/sim/flight-content.mjs';
import {hardwareInstance,hardwareGrades} from '../../packages/sim/hardware-inventory.mjs';
import {bondedStorageOrder} from '../../packages/sim/bonded-storage.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {applyCampaignReplay,prepareCampaignReplay} from '../../packages/sim/campaign-replay.mjs';
import {awardTrainingXp,changeTrainingAllocation} from '../../packages/sim/pilot-training-account.mjs';
import {grantChapterReset} from '../../packages/sim/pilot-training-resets.mjs';
import {pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {resolvePilotLoadoutSafe} from '../../packages/sim/flight-content.mjs';
import {refreshTrainingPower} from '../../packages/sim/pilot-training-power.mjs';
import {definitions,newRegion,place,prepare,reaches,current,tickWorlds} from '../../packages/sim/mission-autoplay-support.mjs';

const args=process.argv.slice(2);
const option=name=>{const at=args.indexOf('--'+name);return at<0?undefined:(args[at+1]&&!args[at+1].startsWith('--')?args[at+1]:true);};
const label=option('label')||'v7-2026-12';
const outDir=option('out')&&option('out')!==true?option('out'):fileURLToPath(new URL('../../packages/sim/fixtures/saves/',import.meta.url));
const force=option('force')===true;

// ---- a session: real region, real in-memory campaign, one pilot ------------------------------------------------------------------
function session(callsign,loadoutId='meridian-courier'){
  const region=newRegion();
  let last;
  const save=openMemoryPilotCampaign('corpus-'+label,undefined,text=>{last=text;});
  save.restore(region);
  advanceMissionSystem(region,0,definitions);// builds the mission graph the way the room's mission engine does
  const key=saveSeatKey('c0'.repeat(32));
  if(!save.join(region,'p1',key,callsign,loadoutId))throw Error('join refused');
  const pilot=locate(region,'p1').pilots.get('p1');
  return {region,save,pilot,key,payload(){
    save.commit(region);
    const saved=JSON.parse(last);
    let n=0;for(const seat of Object.values(saved.seats))seat.publicHandle='corpus-seat-'+(++n);
    return saved;
  }};
}
const dock=(s,systemId='epsilon',portId='station')=>{place(s.region,s.pilot,systemId,{portId});};
function simulate(s,seconds,dt=.5){for(let t=0;t<seconds;t+=dt){tickWorlds(s.region,dt);advanceMissionSystem(s.region,dt,definitions);}}

// ---- mission stepping (a trimmed copy of the autoplay pilot; objectives are met by teleport, hostile groups are marked down) --------
function satisfy(s,run,objective){
  const {region,pilot}=s,key=missionPilotKey(pilot);
  switch(objective.type){
    case 'all':for(const child of objective.objectives)satisfy(s,run,child);return;
    case 'any':satisfy(s,run,objective.objectives[0]);return;
    case 'travel':place(region,pilot,objective.systemId,{position:objective.position});return;
    case 'dock':place(region,pilot,objective.systemId,{portId:objective.portId});return;
    case 'deliver':case 'smuggle':{const lot=run.cargo[objective.cargo];if(lot&&lot.carrier===key)place(region,pilot,objective.systemId,{portId:objective.portId});return;}
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      place(region,pilot,objective.systemId,{portId:objective.portId});return;
    }
    case 'destroy':case 'disable':case 'board':
      for(const ship of findMissionEntities(region,run,objective.group)){
        if(objective.type==='destroy'){ship.hull=0;ship.destroyed=true;}
        else{ship.disabled=true;ship.boardingState='disabled';ship.hull=Math.max(1,ship.hull*.1);if(objective.type==='board')ship.plundered=true;}
      }
      return;
    case 'escort':{
      const ships=findMissionEntities(region,run,objective.group).filter(ship=>!ship.destroyed&&ship.hull>0);
      if(ships[0])place(region,pilot,run.groups[objective.group].systemId,{position:[ships[0].x+60,ships[0].y,ships[0].z]});
      if(wardGateHop(run.definitionSnapshot,run.node,objective))for(const ship of ships)ship.missionGateDone=true;
      return;
    }
    case 'wait':case 'choice':case 'scan':case 'recover':return;
    default:throw Error('corpus generator does not know objective type '+objective.type);
  }
}
function accept(s,definition,offered=definitions){
  prepare(s.region,definition,s.pilot);
  const offer=offerOf(definition);
  place(s.region,s.pilot,offer.systemId,{portId:offer.portId});
  if(offered!==definitions)advanceMissionSystem(s.region,0,offered);
  const view=missionSystemView(s.region,s.pilot,offered);
  const row=definition.contract&&!definition.contract.favour?view.contracts.find(entry=>entry.id===definition.id):view.offers.find(entry=>entry.id===definition.id);
  if(!missionOrder(s.region,s.pilot,{action:'accept',missionId:definition.id,offerRevision:row?.offerRevision??s.region.missionGraph.worldRevision},offered))
    throw Error('accept refused for '+definition.id+': '+s.region.missionGraph.notice);
}
const runNow=s=>s.region.missionGraph.runs.at(-1);
/** Plays a mission, optionally stopping at a named node or after a number of non-choice objectives. */
function play(s,definition,{stopAtAction,stopAtNode}={}){
  accept(s,definition);
  let actions=0;
  for(let step=0;step<6000;step++){
    const run=runNow(s);
    if(run.stage!=='active'||run.node===stopAtNode)return run;
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){
      if(node.departureChoice)missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'requestDeparture'},definitions);
      const candidates=node.choices.filter(choice=>reaches(run.definitionSnapshot,choice.next));
      let taken=false;
      for(const choice of candidates.length?candidates:node.choices){
        for(let attempt=0;attempt<2&&!taken;attempt++){
          taken=missionOrder(s.region,s.pilot,{runId:runNow(s).id,runRevision:runNow(s).revision,action:'choose',choiceId:choice.id},definitions);
          if(!taken&&attempt===0){const at=run.pickup;if(at)place(s.region,s.pilot,at.systemId,{portId:at.portId});}
        }
        if(taken)break;
      }
      if(!taken)throw Error('no choice at '+definition.id+'/'+run.node+': '+s.region.missionGraph.notice);
      continue;
    }
    if(stopAtAction!==undefined&&actions>=stopAtAction)return run;
    actions++;
    satisfy(s,run,node.objective);
    advanceMissionSystem(s.region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
  }
  throw Error('mission did not finish: '+definition.id);
}
const mission=id=>definitions.find(definition=>definition.id===id)??(()=>{throw Error('no mission '+id);})();

// ---- scenarios -------------------------------------------------------------------------------------------------------------------
const scenarios={
  'clinic-escort'(){
    const s=session('Clinic escort','vorchan-fleet');
    place(s.region,s.pilot,'epsilon',{position:[5100,2000,3000]});
    const world=s.region.get('epsilon'),theme=civilianTheme(world,'assistance',.22);
    const event=launchFrontierEncounter(world,s.pilot,'distress',()=>.4,false,theme);
    if(event?.mode!=='escort'||s.pilot.hullId!=='vorchan')throw Error('Expected a Vorchan and a clinic escort');
    s.pilot.ammo=3;
    s.pilot.capacitor=47;
    return s.payload();
  },
  'fleet-prize'(){
    const s=session('Salvager');
    const account=s.pilot.account;
    account.prizeSequence=1;
    account.parkedShips=[{id:'captured-1',portId:'harbor',loadoutId:'maximus-fleet',
      provenance:{originalName:'Sentry',hullId:'maximus',faction:'centauri',systemId:'new_harbor',year:2258},
      hull:17,armor:0,shield:0,capacitor:0,ammo:0,mountAmmo:{}}];
    return s.payload();
  },
  'encounter-voices'(){
    const s=session('Scout');
    s.pilot.account.encounterHistory=[{id:'narn-frontier-1',systemId:'narn',text:'Medical runner',
      followup:{name:'Kestrel Dawn',theme:'border-medical',usedOn:'raid-1'}}];
    const graph=s.region.missionGraph;
    graph.localEffects=[{type:'security',level:1,systemId:'narn',untilEpoch:(graph.contractEpoch??0)+3,
      untilClock:(graph.clock??0)+3600,incident:{id:'battle-narn-2',headline:'Fleet engagement ends',
        body:'Patrol activity has increased.',fleet:[{name:'Scout',side:'narn',enemy:'centauri'}]}}];
    return s.payload();
  },
  'market-relief'(){
    const s=session('Relief carrier');
    const graph=s.region.missionGraph;
    graph.localEffects=[{type:'price',systemId:'narn',commodityId:'medical-supplies',commodityName:'Medical supplies',
      multiplier:1.125,relief:{total:12,remaining:6,premium:.25},untilEpoch:(graph.contractEpoch??0)+3,
      untilClock:(graph.clock??0)+3600,incident:{id:'narn-frontier-1',headline:'Narn clinics need supplies',body:'Six lots still needed.'}}];
    return s.payload();
  },
  'rescue-transfer'(){
    const s=session('Relief courier');
    const theme=seasonIncidents.find(row=>row.id==='sealed-research');
    s.pilot.account.encounterTransit=buildEncounterTransit(s.region.get('epsilon'),s.pilot,{id:'epsilon-frontier-4',theme});
    s.pilot.account.encounterHistory=[{id:'epsilon-frontier-4',systemId:'epsilon',text:'Recovery',followup:{name:'Kestrel Dawn'}}];
    return s.payload();
  },
  'standing-benefits'(){
    const s=session('Fleet Ally');
    Object.assign(s.pilot,{docked:true,portId:'station'});
    s.pilot.account.credits=2000;
    serviceOrder(s.pilot,{action:'hireHull',hullId:'frontier',id:1},locate(s.region,'p1'));
    s.pilot.account.hires[0].captainTier='veteran';
    Object.assign(s.pilot.account,{missionStanding:{earth:100,narn:-90},factionHonors:{earth:'defenseLaser_u'},
      hireSponsorshipDay:0,bountyChecks:{standing:140}});
    return s.payload();
  },
  'encounter-receipt'(){
    const s=session('Relief Flight');
    recordRescue(s.region.get('epsilon'),s.pilot,{id:'epsilon-frontier-1',rescue:{shipName:'Kestrel Dawn'}},
      {faction:'civilian',amount:1,resolution:'Relief shuttle confirmed safe passage',firstClaim:true,credits:120});
    s.region.get('epsilon').frontierSequence=1;
    return s.payload();
  },
  'hired-wings'(){
    const s=session('Corpus Wing'),world=locate(s.region,'p1');
    Object.assign(s.pilot,{docked:true,portId:'station'});
    s.pilot.account.credits=2000;
    serviceOrder(s.pilot,{action:'hireHull',hullId:'frontier',id:1},world);
    Object.assign(s.pilot.account.hires[0],{remaining:234.5,release:true,commodityCargo:{'preserved-food':2}});
    serviceOrder(s.pilot,{action:'hireHull',hullId:'kestrel',id:2},world);
    s.pilot.account.hires[1].remaining=0;
    return s.payload();
  },
  'carrier-service'(){
    const s=session('Corpus Deck');
    for(const world of s.region.values())for(const wave of world.fleetWaves??[]){
      const carrier=wave.members.find(c=>!c.fighterComplementLaunched&&deckFor(c)?.slots.length===2);
      if(!carrier)continue;
      const launch=()=>launchNext(carrier,(i,point,hull)=>Object.assign(member(carrier.id+'-test-'+i,hull,'Screen'),point));
      const first=launch();
      tickDeck(carrier,2);
      const second=launch();
      if(!first||!second||!recoverFighter(carrier,first)||!loseFighter(carrier,second))throw Error('carrier service setup failed');
      carrier.fighterComplementLaunched=true;
      tickDeck(carrier,5);
      return s.payload();
    }
    throw Error('no carrier available in corpus region');
  },
  'trained-pilot':()=>{
    const s=session('Corpus Trained');dock(s);
    awardTrainingXp(s.pilot.account,pilotTrainingXpForLevel(25));
    grantChapterReset(s.pilot.account,1);
    grantChapterReset(s.pilot.account,2);
    const train=skillId=>{
      const result=changeTrainingAllocation(s.pilot,{action:'train',skillId,revision:s.pilot.account.training.revision});
      if(!result.ok)throw Error(result.reason);
    };
    train('active-1');
    const reset=changeTrainingAllocation(s.pilot,{action:'reset',revision:s.pilot.account.training.revision});
    if(!reset.ok)throw Error(reset.reason);
    const ranks={'active-1':3,'active-2':3,'active-3':1,'charge-1':3,'shield-1':3};
    for(const [skill,count] of Object.entries(ranks))for(let i=0;i<count;i++)train(skill);
    refreshTrainingPower(s.pilot,resolvePilotLoadoutSafe(s.pilot),{});
    s.pilot.account.training.cooldowns.secondWind=11;
    s.pilot.shield*=.75;
    s.pilot.capacitor*=.72;
    return s.payload();
  },
  'sanctuary-arrival-charge'(){
    const s=session('Corpus Sanctuary');
    const run=play(s,mission('ch2-twilight'),{stopAtNode:'sanctuaryDock'});
    if(run.node!=='sanctuaryDock'||!missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:'refuse'},definitions))
      throw Error('Sanctuary fork did not open');
    const world=s.region.get('epsilon'),ward=findMissionEntities(s.region,run,'narn-cruiser')[0];
    const point=gatePoint(world.gate,0,0,-5000);
    Object.assign(ward,point);
    place(s.region,s.pilot,'epsilon',{position:[point.x+100,point.y+100,point.z]});
    for(let step=0;step<30;step++){
      simulate(s,.1,.1);
      const warship=findMissionEntities(s.region,run,'centauri-warship')[0];
      if(warship?.missionGateIncoming?.phase==='charge')return s.payload();
    }
    throw Error('Sanctuary gate did not start charging');
  },
  'narn-customs-pursuit'(){
    const s=session('Corpus Customs');
    const run=play(s,mission('ch2-twilight'),{stopAtNode:'surrender'});
    if(run.node!=='surrender'||!missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:'run'},definitions))
      throw Error('Narn blockade choice did not open');
    const scanner=findMissionEntities(s.region,run,'customs')[0];
    if(!scanner)throw Error('No occupation customs ship spawned');
    place(s.region,s.pilot,'narn',{position:[scanner.x+100,scanner.y,scanner.z]});
    for(let step=0;step<50;step++){
      simulate(s,.1,.1);
      if(run.node==='seized'&&scanner.missionInspectionTarget)return s.payload();
    }
    throw Error('Narn customs scan did not escalate');
  },
  'gate-layout-overlap'(){
    const s=session('Corpus Gate Overlap');
    attachRestrictedSystems(s.region);
    accept(s,mission('ch1-firing-line'));
    (s.pilot.account.patrons??={}).haven=true;
    // This position belongs to the radial Outer Veil gate's approach but also falls within range of the old axis.
    place(s.region,s.pilot,'outer_veil',{position:[831,0,2864]});
    return s.payload();
  },
  'replayed-outcome-art'(){
    const s=session('Corpus Replay');dock(s);
    const {region,pilot}=s,state=region.missionGraph;
    const definition=mission('ch3-shadow-dancing');
    accept(s,definition);
    const original=runNow(s);
    original.stage='success';
    original.history=[{node:'civilianDebrief'},{choice:'tend'}];
    state.resolved.push(definition.id);
    state.completed.push(definition.id);
    const replay=prepareCampaignReplay(region,pilot,original.id,definitions);
    if(!replay.ok)throw Error(replay.reason);
    replay.checkpoint.replayId='corpus-replay-art';
    replay.run.stage='success';
    replay.run.history=[{node:'sorelRecoveryDebrief'},{choice:'send'}];
    const applied=applyCampaignReplay(region,pilot,replay,definitions);
    if(!applied.applied||state.replayOutcomes[original.id]?.art!=='morden')throw Error('replay art was not saved');
    return s.payload();
  },
  // (a) a fresh pilot docked at Babylon 5
  'fresh-docked'(){
    const s=session('Corpus One');dock(s);
    return s.payload();
  },
  // (b) in flight with a paid retrofit frame, a fitted weapon, loose items and bonded storage
  'in-flight-retrofit'(){
    const sale=shipSales.find(row=>retrofitOffers(row.hullId).some(offer=>offer.position===1));
    const s=session('Corpus Two',sale.loadoutId);dock(s);
    const {pilot,region}=s,world=locate(region,'p1');
    pilot.account.credits=20000;
    const offer=retrofitOffers(sale.hullId).find(row=>row.position===1);
    const submit=(id,action,fields={})=>serviceOrder(pilot,{id,action,...fields,expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
    submit(1,'installRetrofit',{optionId:offer.id});
    const outfitId=offer.socket==='rack'?'lightLauncher':offer.group==='primary'?'laserHead':'coilgun';
    (pilot.account.items??=[]).push({id:'corpus-weapon',template:'hardware',name:outfitId,outfitId,category:'weapon',tradeable:true});
    submit(2,'installRetrofitWeapon',{itemId:'corpus-weapon',mountId:offer.mountId});
    const gear=id=>hardwareInstance(hardwareGrades().find(grade=>grade.id==='courierDrive_r1'),id);
    pilot.account.items.push(gear('corpus-drive-1'),gear('corpus-drive-2'));
    bondedStorageOrder(world,pilot,{action:'deposit',seq:1,revision:0,itemIds:['corpus-drive-2']},{commit:()=>{}});
    Object.assign(pilot,{docked:false,portId:null,x:800,y:60,z:-1500,speed:40,yaw:.5});
    for(let i=0;i<90;i++)tick(world,1/30);
    return s.payload();
  },
  // (c) a story run in progress (chapter 1, after two objectives) with its pinned definitionSnapshot
  'story-ch1-mid-run'(){
    const s=session('Corpus Three');
    const run=play(s,mission('ch1-firing-line'),{stopAtAction:1});
    if(run.stage!=='active')throw Error('ch1-firing-line ended early');
    simulate(s,4);
    return s.payload();
  },
  // (d) a generated convoy contract with its ward mid-route
  'contract-convoy-mid-route'(){
    const s=session('Corpus Four');
    // Contracts the autoplay support already holds (one per template); their ids are already registered with the mission system.
    const found=definitions.find(definition=>definition.contract&&!definition.contract.favour&&Object.values(definition.nodes).some(node=>node.objective?.type==='escort'));
    if(!found)throw Error('no escort contract among the generated templates');
    accept(s,found);
    let run=runNow(s);
    for(let step=0;step<400&&run.stage==='active'&&run.definitionSnapshot.nodes[run.node].objective.type!=='escort';step++){
      const node=run.definitionSnapshot.nodes[run.node];
      if(node.objective.type==='choice'){
        const choice=node.choices.find(c=>reaches(run.definitionSnapshot,c.next))??node.choices[0];
        missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:choice.id},definitions);
      }else{satisfy(s,run,node.objective);advanceMissionSystem(s.region,.5,definitions);}
      run=runNow(s);
    }
    if(run.stage!=='active'||run.definitionSnapshot.nodes[run.node].objective.type!=='escort')throw Error('did not reach the escort node ('+run.node+')');
    const ship=findMissionEntities(s.region,run,run.definitionSnapshot.nodes[run.node].objective.group)[0];
    place(s.region,s.pilot,run.groups[run.definitionSnapshot.nodes[run.node].objective.group].systemId,{position:[ship.x+60,ship.y,ship.z]});
    simulate(s,25,.1);
    return s.payload();
  },
  // (e) a held compact (the Vorlon compact accepted) and (f) ended runs: two completed missions and a completed compact scene
  'compact-held-ended-runs'(){
    const s=session('Corpus Five');
    play(s,mission('ch1-firing-line'));
    play(s,mission('side-foundry'));
    play(s,mission('compact-vorlon'));
    simulate(s,2);
    if(s.pilot.account.patrons?.compact!=='vorlon')throw Error('compact not held: '+JSON.stringify(s.pilot.account.patrons));
    return s.payload();
  },
  // (g) a pilot who fitted the beacon launcher before the nav mount was retired (owner 2026-12-05): staged here, because the generator can no
  // longer make the old shape. The launcher sits in a 13th trailing part of the fit id, bound to the retired 'nav' mount, beacons stocked,
  // and a parked ship holds the same shape (migration 2026-12-05-beacon-launcher-scanner-slot).
  'nav-launcher-old-mount'(){
    const s=session('Corpus Six');dock(s);
    const {pilot,region}=s,world=locate(region,'p1');
    pilot.account.credits=5000;pilot.account.ammoReserve={...pilot.account.ammoReserve,navBeacon:4};
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'navBeaconLauncher',expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
    const saved=s.payload();
    const seat=Object.values(saved.seats)[0],account=seat.account;
    const legacy=id=>{const parts=id.split('~');const launcher=parts[6];parts[6]='';while(parts.length<12)parts.push('');parts.push(launcher);return parts.join('~');};
    if(!account.hardwareMounts?.scanner)throw Error('the launcher was not fitted');
    const parkedBinding={...account.hardwareMounts.scanner,mount:'nav'};
    seat.loadoutId=legacy(seat.loadoutId);
    account.hardwareMounts={nav:{...account.hardwareMounts.scanner,mount:'nav'}};
    (account.parkedShips??=[]).push({id:'corpus-parked',loadoutId:seat.loadoutId,hardwareMounts:{nav:parkedBinding}});
    return saved;
  },
};

// Stand-in for a v7 pilot whose binary memory was earned before confidence existed.
scenarios['legacy-contact-memory']=()=>{
  const s=session('Corpus Contact Pilot');dock(s);
  const saved=s.payload(),account=Object.values(saved.seats)[0].account;
  account.consequences={version:1,contacts:{ha_rin:{trust:0,debt:0,flags:{},remembers:'+',seenYear:2259,lastRun:'corpus-relief'}},
    access:{},psi:{heat:0,tierSeen:0,cooled:{year:0,count:0},hiding:null}};
  account.missionLicenses={...account.missionLicenses,narn:1};
  saved.appliedMigrations=(saved.appliedMigrations??[]).filter(id=>id!=='2026-12-10-contact-relationships');
  return saved;
};

// Word of mouth (2026-12-19): a pilot who holds pieces, told one, found a thread piece, heard a primer, and carries a tip and some damage (migration 2026-12-19-word-of-mouth).
scenarios['word-of-mouth']=()=>{
  const s=session('Corpus Word Pilot');dock(s);
  const saved=s.payload(),account=Object.values(saved.seats)[0].account;
  account.word={held:{'corpus-held':{at:2258},'corpus-conflict':{at:2258,settled:false},'corpus-told':{at:2258,told:'Daro Sek'},'corpus-damaged':7},threads:{'missing-ships:1':'Michael Garibaldi'},seen:['corpus-reaction'],primers:['corpus-primer'],
    earned:{year:2258,standing:{narn:4}},tip:{kind:'shortage',systemId:'epsilon',goods:'Water',line:'Water is short.',at:2258},tipAsked:true};
  saved.appliedMigrations=(saved.appliedMigrations??[]).filter(id=>id!=='2026-12-19-word-of-mouth');
  return saved;
};

// A convoy at its rendezvous under attack (2026-12-19): the freighters hold their lanes and wait for a berth, the first raiders are firing and
// the second pack is still to come.
scenarios['contract-convoy-raiders']=()=>{
  const s=session('Corpus Escort');
  const found=generateMissionContracts('corpus-convoy',2258,0).filter(definition=>definition.contract.variant==='convoy'&&!definition.contract.favour&&!definition.contract.navalQualification&&definition.contract.jumps===2)
    .sort((a,b)=>b.nodes.leg0.enter[0].ships.length-a.nodes.leg0.enter[0].ships.length)[0];
  accept(s,found,[...definitions,found]);
  const last='leg'+(found.contract.route.length-1);
  for(let step=0;step<40&&runNow(s).node!==last;step++){satisfy(s,runNow(s),found.nodes[runNow(s).node].objective);advanceMissionSystem(s.region,.5,definitions);}
  if(runNow(s).node!==last)throw Error('did not reach the last leg ('+runNow(s).node+')');
  const run=runNow(s),beside=()=>{const lead=findMissionEntities(s.region,run,'relief')[0];place(s.region,s.pilot,run.groups.relief.systemId,{position:[lead.x+400,lead.y,lead.z]});};
  for(let t=0;t<48;t+=4){beside();simulate(s,4,.1);}
  const ships=findMissionEntities(s.region,run,'relief');
  const state={stage:run.stage,stopped:ships.some(ship=>ship.missionStop?.arrived),engaged:run.groups['ambush'+(found.contract.route.length-1)]?.engaged};
  if(state.stage!=='active'||!state.stopped||!state.engaged)throw Error('the convoy is not under attack at its rendezvous: '+JSON.stringify(state));
  return s.payload();
};

// --stage-primus: put the retired Centauri Primus (owner 2026-12-04, merged into the Octurion) into the payload the way an old save held it:
// a hurt Primus in a fleet wave and in the raider list of one world, and a pinned spawn spec naming it in the active run's definition.
// The generator no longer makes Primus ships itself, so the corpus file for that migration is staged here (migration 2026-12-04-primus-merged-into-octurion).
function stagePrimus(saved){
  const old=(id,fraction)=>({id,hullId:'primus',name:'Centauri Primus battlecruiser',kind:'escort',x:-1500,y:640,z:1085,yaw:-2.96,pitch:0,vx:0,vy:0,vz:0,
    maxHull:620,hull:Math.round(620*fraction),maxArmor:295,armor:Math.round(295*fraction),maxShield:360,shield:Math.round(360*fraction),
    fleetFaction:'centauri',legalRole:'civilian',captainTier:'standard',creditStock:88,aggressor:null,alertSeconds:0});
  const world=saved.worlds.centauri_prime;
  if(!world)throw Error('no centauri_prime world to stage a Primus in');
  (world.fleetWaves??=[]).push({id:'corpus-primus-wave',faction:'centauri',seconds:300,destinationSystemId:'centauri_prime',members:[old('corpus-primus-0',.6)]});
  (world.raiders??=[]).push(old('corpus-primus-raider',.4));
  for(const run of saved.missionGraph?.runs??[]){
    if(run.stage!=='active')continue;
    const spawn=Object.values(run.definitionSnapshot?.nodes??{}).flatMap(node=>[...(node.enter??[]),...(node.events??[]).flatMap(event=>event.effects??[])]).find(effect=>effect.type==='spawn'&&Array.isArray(effect.ships));
    if(spawn){spawn.ships.push({hullId:'primus',name:'Occupation cruiser',role:'customs-checkpoint',faction:'centauri',invulnerable:true,stock:0,credits:0});break;}
  }
  return saved;
}

mkdirSync(outDir,{recursive:true});
const only=option('only');
for(const [name,make] of Object.entries(scenarios)){
  if(typeof only==='string'&&only!==name)continue;
  const saved=make();
  if(option('stage-primus')===true)stagePrimus(saved);
  let text=JSON.stringify(saved);
  const gz=text.length>1_000_000;
  const file=join(outDir,label+'-'+name+(gz?'.json.gz':'.json'));
  if(!force&&(existsSync(file)||existsSync(file.replace(/\.gz$/,''))||existsSync(file+'.gz'))){console.log('kept existing '+file);continue;}
  writeFileSync(file,gz?gzipSync(text,{level:9}):text);
  console.log((gz?'wrote (gz) ':'wrote ')+file+' '+text.length+' bytes; runs '+(saved.missionGraph?.runs?.length??0)+'; seats '+Object.keys(saved.seats).length);
}
void current;
