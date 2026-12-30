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
import {eliteInstanceForBase} from '../../packages/sim/elite-instances.mjs';
import {recordRescue} from '../../packages/sim/encounter-outcomes.mjs';
import {civilianTheme} from '../../packages/sim/civilian-incidents.mjs';
import {launchFrontierEncounter} from '../../packages/sim/frontier-encounters.mjs';
import {launchStandingHunt} from '../../packages/sim/bounty-hunters.mjs';
import {huntBands} from '../../packages/sim/standing-hunters.mjs';
import {buildEncounterTransit} from '../../packages/sim/encounter-transit.mjs';
import {seasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {attachRestrictedSystems} from '../../apps/server/restricted-systems.mjs';
import {setDistrict} from '../../packages/sim/ground-districts.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {tick} from '../../packages/sim/flight.mjs';
import {stampWorldWar} from '../../packages/sim/faction-war.mjs';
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
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {poolMission} from '../../apps/server/reward-pool-fixture.mjs';
import {definitions,newRegion,place,prepare,reaches,current,tickWorlds} from '../../packages/sim/mission-autoplay-support.mjs';
import {openEndPosition} from '../../packages/sim/cover-pilot.mjs';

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
    case 'deliver':case 'smuggle':{const lot=run.cargo[objective.cargo];if(lot&&lot.carrier===key)place(region,pilot,objective.systemId,objective.portId?{portId:objective.portId}:{position:openEndPosition(region,run,objective,pilot)});return;}
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      place(region,pilot,objective.systemId,{portId:objective.portId});return;
    }
    case 'destroy':case 'disable':case 'down':case 'board':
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
    case 'wait':{
      // A wait that names a place to watch from may need the pilot out of the dock (`enterOnArrival`).
      const spot=run.definitionSnapshot.nodes[run.node].optional?.objective;
      if(spot?.type==='travel')place(region,pilot,spot.systemId,{position:spot.position});
      return;
    }
    case 'choice':case 'scan':case 'recover':return;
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
function play(s,definition,{stopAtAction,stopAtNode,prefer=[]}={}){
  accept(s,definition);
  let actions=0;
  for(let step=0;step<6000;step++){
    const run=runNow(s);
    if(run.stage!=='active'||run.node===stopAtNode)return run;
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){
      if(node.departureChoice)missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'requestDeparture'},definitions);
      const candidates=node.choices.filter(choice=>reaches(run.definitionSnapshot,choice.next)).sort((a,b)=>prefer.includes(b.id)-prefer.includes(a.id));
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
    // A step whose encounter waits for an arrival starts when the pilot is there.
    if(node.enterOnArrival&&run.clockStart===undefined){place(s.region,s.pilot,node.enterOnArrival,{position:[0,400,0]});advanceMissionSystem(s.region,.5,definitions);continue;}
    satisfy(s,run,node.objective);
    advanceMissionSystem(s.region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
  }
  throw Error('mission did not finish: '+definition.id);
}
const mission=id=>definitions.find(definition=>definition.id===id)??(()=>{throw Error('no mission '+id);})();

// ---- a fleet battle that is ending: the resistance raid on Narn has struck and runs, the occupiers are still there ------------------
function raidEnding(){
  const s=session('Witness'),flags={'canon.narnSurrender':true};
  s.region.missionGraph.year=2259;Object.assign(s.region.missionGraph.flags??={},flags);
  place(s.region,s.pilot,'narn',{position:[0,0,0]});
  const world=s.region.get('narn');
  stampWorldWar(world,2259,flags,false);
  tick(world,.1);
  Object.assign(world.clash,{count:1,timer:0});world.watchSeconds=100;
  const raid=()=>world.fleetWaves.find(wave=>wave.clashId!==undefined&&wave.faction==='narn');
  for(let t=0;t<120&&!raid()?.exit;t+=.1)tick(world,.1);
  if(!raid()?.exit)throw Error('Expected a raid on its way out');
  tick(world,.1);
  return {s,world,raid:raid()};
}

// ---- scenarios -------------------------------------------------------------------------------------------------------------------
const scenarios={
  'battle-ending'(){return raidEnding().s.payload();},
  // The same moment in a save from before one side held the field: every survivor queues at the gate, and no wave has an `exit`.
  'battle-ending-gate-queue'(){
    const {s,world,raid}=raidEnding();
    for(const wave of world.fleetWaves)if(wave.exit){
      delete wave.exit;
      for(const ship of wave.members)if(!ship.destroyed){delete ship.coversRetreat;delete ship.missionVortex;Object.assign(ship,{withdrawal:'approach',gateOffset:0});}
    }
    Object.assign(world.clash,{endedAt:world.clash.elapsed-20,winner:'narn'});
    for(const wave of world.fleetWaves)if(wave.clashId!==undefined&&wave!==raid)for(const ship of wave.members)if(!ship.destroyed)ship.retreating=true;
    return s.payload();
  },
  // A finished chapter 2 that owes its unique (its list was empty then), chapters 1 and 3 paid with an Elite Unique each (one fitted to nothing in
  // the locker, one still waiting at Babylon 5), a drawn prize on the result (an order), and a second run whose list is not drawn yet.
  'chapter-unique-owed'(){
    const s=session('Corpus Prize');dock(s);
    attachRewardLedger(s.region,Buffer.alloc(32,7),undefined,{chapterUniques:{chapters:{}}});attachMissionRewardAdapter(s.region);
    const finale=poolMission({id:'ch2-twilight',title:'The Long, Twilight Struggle',rewards:{pool:[{hull:'aurora',odds:100}],poolFrom:'the dock foreman'}}),next=poolMission();
    s.region.missionOnline=new Set([missionPilotKey(s.pilot)]);
    accept(s,finale,[finale,next]);
    const run=runNow(s);
    if(!missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:'done'},[finale,next]))throw Error('finale refused: '+s.region.missionGraph.notice);
    if(s.pilot.account.chapterUniques?.owed.join()!=='2'||!s.pilot.account.items.some(item=>item.template==='aurora'))throw Error('prize or debt missing');
    accept(s,next,[finale,next]);
    const account=s.pilot.account,ledger=account.rewardLedger??={sequence:0,issued:{},pending:[]};
    account.chapterUniques.given=[1,3];
    account.items.push({...eliteInstanceForBase('courierDrive','drop-corpus-1'),acquisition:'The dock crew fitted it the night the President died. Nobody billed you.'});
    const waiting={...eliteInstanceForBase('screen','drop-corpus-3'),acquisition:'Taken from a Minbari cruiser’s bulkhead before she went.'};
    for(const number of [1,3])ledger.issued['chapter:'+number]=++ledger.sequence;
    ledger.pending.push({sequence:ledger.sequence,key:'chapter:3',destination:'station',title:'Chapter 3',item:waiting,version:2});
    return s.payload();
  },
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
  'standing-hunt'(){// a fleet still coming out of its jump point, and the saved gap behind it
    const s=session('Hunted Pilot'),from=locate(s.region,'p1'),world=s.region.get('vesari_gate');
    from.pilots.delete('p1');world.pilots.set('p1',s.pilot);
    Object.assign(s.pilot,{docked:false,portId:null,x:world.gate.x*2.5,y:0,z:world.gate.z*2.5});
    Object.assign(s.pilot.account,{missionStanding:{narn:-95},bountyChecks:{standing:900}});
    launchStandingHunt(world,s.pilot,{faction:'narn',band:huntBands.at(-1)},()=>.5);
    for(let i=0;i<30;i++)tick(world,1/30);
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
  // One missing person, on Sera's last leg: before version 22 beside a ferry with two ships after it, since then with Sera aboard, in sight of the cutter.
  // 3.1 in the middle of the battle, with the second wave through the gate and the Churchill on the line.
  'severed-dreams-battle'(){
    const s=session('Corpus Churchill');
    const run=play(s,mission('ch3-severed-dreams'),{stopAtNode:'secede'});
    if(run.node!=='secede')throw Error('ch3-severed-dreams stopped at '+run.node);
    place(s.region,s.pilot,'epsilon',{position:[660,1600,1010]});
    for(let i=0;i<1200&&!(run.elapsed-run.clockStart>=61);i++)simulate(s,.1,.1);
    if(run.node!=='secede'||run.stage!=='active')throw Error('the battle ended early at '+run.node);
    return s.payload();
  },
  // 3.2 with Ledger Nine still running.
  'ship-of-tears-intercept'(){
    const s=session('Corpus Ledger Nine');
    const run=play(s,mission('ch3-ship-of-tears'),{stopAtNode:'intercept'});
    place(s.region,s.pilot,'riftwatch',{position:[0,4000,0]});simulate(s,10,.1);
    if(run.node!=='intercept'||run.stage!=='active')throw Error('the intercept ended early at '+run.node);
    return s.payload();
  },
  // The petition is aboard, at Tau Ceti, short of Cutter Anchorage.
  'pier-petition'(){
    const s=session('Corpus Petition');
    const run=play(s,mission('side-pier'),{stopAtNode:'petition'});
    if(run.node!=='petition')throw Error('side-pier stopped at '+run.node);
    place(s.region,s.pilot,'wayfarer',{position:[1900,1500,2300]});simulate(s,10,.1);
    if(run.node!=='petition'||run.stage!=='active')throw Error('the petition ended early at '+run.node);
    return s.payload();
  },
  'missing-last-leg'(){
    const s=session('Corpus Last Leg');
    const run=play(s,mission('side-missing'),{stopAtNode:'sera'});
    if(run.node!=='sera'||!missionOrder(s.region,s.pilot,{runId:run.id,runRevision:run.revision,action:'choose',choiceId:'fled'},definitions))throw Error('Sera did not come aboard');
    const goal=run.definitionSnapshot.nodes.ferry.objective,at=goal.systemId??'wayfarer';
    place(s.region,s.pilot,at,{position:at==='wayfarer'?[600,60,900]:[1918,600,4400]});
    simulate(s,10,.1);
    if(run.node!=='ferry'||run.stage!=='active')throw Error('the last leg ended early at '+run.node);
    return s.payload();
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
  // 1.3 at Io, in the middle of the scan that keeps what it has read
  'chrysalis-io'(){
    const s=session('Corpus Io');
    const run=play(s,mission('ch1-chrysalis'),{stopAtNode:'crates'});
    if(run.node!=='crates')throw Error('ch1-chrysalis stopped at '+run.node);
    const [crate]=findMissionEntities(s.region,run,'io-crates-near');
    place(s.region,s.pilot,'sol',{position:[crate.x-200,crate.y,crate.z]});
    simulate(s,20);
    if(s.region.missionGraph.flags['ch1.ioScan']!=='stamp')throw Error('the scan did not begin');
    return s.payload();
  },
  // 4.1 with the radio dead: a Vorlon captain who kept silent at the dock and has just warned a ship, so his compact ends at the next dock
  'apotheosis-dead-radio'(){
    const s=session('Corpus Lamp');
    s.pilot.account.patrons={...(s.pilot.account.patrons??{}),compact:'vorlon'};
    const run=play(s,mission('ch4-apotheosis'),{stopAtNode:'warnSilent',prefer:['silent']});
    if(run.node!=='warnSilent')throw Error('ch4-apotheosis stopped at '+run.node);
    const [boat]=findMissionEntities(s.region,run,'clinic');
    place(s.region,s.pilot,'kar_desh_belt',{position:[boat.x+300,boat.y,boat.z]});simulate(s,3);
    if(run.node!=='warnSilent'||!s.region.missionGraph.flags['ch4.warnedInFlight'])throw Error('nobody was warned at '+run.node);
    return s.payload();
  },
  // 4.1 ahead of the debris: Ventari broken, the front on the lane and Night Scale on the pilot's line
  'apotheosis-debris'(){
    const s=session('Corpus Climb');
    const run=play(s,mission('ch4-apotheosis'),{stopAtNode:'eclipse'});
    for(let i=0;i<130&&['eclipse','shot','run'].includes(run.node)&&!(run.node==='run'&&run.elapsed>12);i++){
      for(const group of ['raid-a','raid-b','duel-vorlon','duel-shadow'])if(run.groups[group])for(const ship of findMissionEntities(s.region,run,group)){ship.hull=0;ship.destroyed=true;}
      const [ship]=findMissionEntities(s.region,run,'coop-night-scale');
      place(s.region,s.pilot,'kar_desh_belt',{position:[ship.x+(run.node==='run'?200:3000),ship.y,ship.z]});simulate(s,1);
    }
    if(run.node!=='run'||!findMissionEntities(s.region,run,'coop-night-scale')[0]?.missionTow?.by)throw Error('no tow ahead of the debris at '+run.node);
    return s.payload();
  },
  // 3.3 route N under way: the lifepods of the retired battlefield (made with the code before the rebuild), then the Neshara's boats
  'shadow-dancing-rescue'(){
    const s=session('Corpus Sector');
    const run=play(s,mission('ch3-shadow-dancing'),{stopAtNode:'rescue'});
    if(run.node!=='rescue')throw Error('ch3-shadow-dancing stopped at '+run.node);
    const [pod]=findMissionEntities(s.region,run,'pods');
    place(s.region,s.pilot,'silent_spire',{position:[pod.x+200,pod.y+60,pod.z]});
    simulate(s,6,.1);
    if(run.node!=='rescue')throw Error('the escort ended early at '+run.node);
    return s.payload();
  },
  // 3.3 route N in the battle: two fighters on the Neshara, her clock running, her first boat out and the counts in the run's flags
  'shadow-dancing-hold'(){
    const s=session('Corpus Neshara');
    const run=play(s,mission('ch3-shadow-dancing'),{stopAtNode:'hold'});
    const [neshara]=findMissionEntities(s.region,run,'neshara');
    place(s.region,s.pilot,'silent_spire',{position:[neshara.x+900,neshara.y+300,neshara.z]});
    simulate(s,20,.1);
    if(run.node!=='hold'||s.region.missionGraph.flags['ch3.neshara']!==1)throw Error('no boat is out at '+run.node);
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

// Word told to the Procyon regular under his old name (migration 2026-12-23-relay-technician).
scenarios['relay-technician']=()=>{
  const s=session('Corpus Relay Pilot');dock(s);
  const saved=s.payload(),account=Object.values(saved.seats)[0].account;
  account.word={held:{'night-repairs':{at:2259,settled:true,told:'Emil Dunn'}},threads:{},seen:[],primers:[],earned:{year:0,standing:{}}};
  saved.appliedMigrations=(saved.appliedMigrations??[]).filter(id=>id!=='2026-12-23-relay-technician');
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

// Hiding beneath a moving column (2026-12-24): lifted off from a landing site that has a flag-dependent look, the hunters chasing, the scan under way.
scenarios['under-cover']=()=>{
  const s=session('Corpus Smuggler'),run=play(s,mission('ch5-veil'),{stopAtNode:'column'});
  if(run.node!=='column')throw Error('did not reach the column');
  const site=s.region.get('centauri_prime').sites.find(entry=>entry.id==='centauri_prime-surface');
  place(s.region,s.pilot,'centauri_prime',{position:[site.x,site.y+300,site.z-300]});simulate(s,12,.1);
  s.region.missionGraph.flags['ch5.palace']='burning';
  if(!runNow(s).scanProgress)throw Error('no scan under way');
  return s.payload();
};

// Over a landing site (2026-12-28): buildings on the ground, districts lit by a run under way, others rebuilt or part mended by hand.
scenarios['ground-roof']=()=>{
  const s=session('Corpus Lift'),run=play(s,mission('side-yedor-roof'),{stopAtNode:'holdList',prefer:['list']}),graph=s.region.missionGraph;
  if(run.node!=='holdList')throw Error('did not reach the roof');
  for(const [portId,id,state] of [['narn-surface','market','repaired'],['narn-surface','homes','ruined'],['coriana-surface','fields','ruined']])setDistrict(graph,portId,id,state);
  place(s.region,s.pilot,'minbar',{position:run.definitionSnapshot.nodes.holdList.objective.position});simulate(s,12,.1);
  if(!runNow(s).lit||graph.groundWorks['minbar-surface']?.healing?.state!=='burning'||!findMissionEntities(s.region,runNow(s),'hall').length)throw Error('the healers\u2019 quarter does not burn');
  return s.payload();
};

// The last flight with the President under way, and a campaign finished on the cruiser's side of its last answer (2026-12-24).
scenarios['fall-escort']=()=>{
  const s=session('Corpus Farewell'),run=play(s,mission('ch5-fall'),{stopAtNode:'escort'});
  if(run.node!=='escort')throw Error('did not reach the farewell flight');
  const ship=findMissionEntities(s.region,run,'whitestar')[0];
  place(s.region,s.pilot,'epsilon',{position:[ship.x+300,ship.y,ship.z-200]});simulate(s,20,.1);
  if(runNow(s).stage!=='active'||runNow(s).node!=='escort')throw Error('the farewell flight ended early');
  return s.payload();
};
scenarios['fall-want']=()=>{
  const s=session('Corpus Purse'),run=play(s,mission('ch5-fall'),{prefer:['want','court']});
  advanceMissionSystem(s.region,.5,definitions);
  if(run.stage!=='success'||s.region.missionGraph.flags['ch5.forward']!=='want')throw Error('did not finish on the purse: '+run.stage);
  return s.payload();
};
// The Narn council's scene, waiting where the pilot is docked (2026-12-25). Label council-before was written by the mission as it was, with the
// council at the anchorage in orbit; the run finishes there on that definition.
scenarios['narn-council']=()=>{
  const s=session('Corpus Registrar'),run=play(s,mission('ch4-long-night'),{stopAtNode:'councilEnd',prefer:['council']});
  if(run.node!=='councilEnd'||!s.pilot.docked)throw Error('did not land at the council');
  return s.payload();
};
// The runaway telepath (5.1, 2026-12-24): lifted off with a passenger the Corps wants, the first flight of the pursuit in the air. Label
// telepaths-before was written by the mission as it was, with the runaway behind the landing strut; the run finishes on that definition.
scenarios['telepaths-run']=()=>{
  const s=session('Corpus Telepath Runner'),run=play(s,mission('ch5-tragedy'),{stopAtNode:'run'});
  if(run.node!=='run')throw Error('did not reach the run');
  place(s.region,s.pilot,'epsilon',{position:[400,0,600]});simulate(s,8,.1);
  if(!findMissionEntities(s.region,runNow(s),'departure-flight').length)throw Error('no pursuit in the air');
  return s.payload();
};
// The same mission after its rebuild: half a minute into the night beside the outer lock, its lamp and windows lit.
scenarios['telepaths-lock']=()=>{
  const s=session('Corpus Lock Waiter'),run=play(s,mission('ch5-tragedy'),{stopAtNode:'lock'});
  if(run.node!=='lock')throw Error('did not reach the lock');
  place(s.region,s.pilot,'epsilon',{position:run.definitionSnapshot.nodes.lock.objective.position});simulate(s,32,.1);
  if(runNow(s).node!=='lock'||!runNow(s).stationLights?.length)throw Error('no night at the lock');
  return s.payload();
};
// 5.5 in the middle (2026-12-24), in whichever version the catalogue holds: over Centauri Prime, the bombardment under way.
scenarios['movements-mid']=()=>{
  const s=session('Corpus Courier'),run=play(s,mission('ch5-movements'),{stopAtNode:'lift'});
  if(run.node!=='lift')throw Error('did not reach the family ships');
  simulate(s,40,.1);
  if(runNow(s).stage!=='active')throw Error('the run ended');
  return s.payload();
};

// An operation in its second fight, a surrender offer still open, and captains on record (2026-12-22): one who got away and one who is finished.
scenarios['contract-operation-rival']=()=>{
  const s=session('Corpus Hunter');
  const jobs=[0,1,2,3].flatMap(epoch=>generateMissionContracts('corpus-operation',2258,epoch));
  const found=jobs.find(definition=>definition.contract.variant==='operation'),offer=jobs.find(definition=>definition.contract.twist==='surrender'&&definition.id!==found?.id);
  if(!found||!offer)throw Error('no operation or no surrender contract to stage');
  s.pilot.account.contractLevel=6;
  const definitionsNow=[...definitions,found,offer];
  const step=()=>advanceMissionSystem(s.region,.5,definitionsNow);
  accept(s,offer,definitionsNow);const first=runNow(s);step();step();
  for(const ship of findMissionEntities(s.region,first,offer.nodes.intercept.objective.group))Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.3});
  step();step();if(first.node!=='offer')throw Error('no offer: '+first.node);
  accept(s,found,definitionsNow);const run=runNow(s);
  for(let n=0;n<20&&run.node!=='hideout';n++){satisfy(s,run,found.nodes.patrol.objective);step();}
  if(run.node!=='hideout'||run.stage!=='active'||first.stage!=='active')throw Error('not in the second fight: '+run.node+' '+first.stage);
  const {captain}=jobs.find(definition=>definition.contract.rivals).contract;
  s.pilot.account.rivals=[{name:captain.name,ship:captain.ship,systemId:'epsilon',level:6,contractId:'contract-intercept-station-0',epoch:0,meetings:1,state:'loose'},{name:'Oda Vance',state:'gone'}];
  return s.payload();
};

// 5.2 The Ragged Edge (2026-12-24): the raid under way with the masked ship behind it (written before and after the rebuild), and the wait off
// the pier in the middle of the second signal, with the lights of the port switched by the run.
scenarios['ragged-raid']=()=>{
  const s=session('Corpus Convoy'),run=play(s,mission('ch5-ragged-edge'),{stopAtNode:'raid'});
  if(run.node!=='raid')throw Error('did not reach the raid');
  simulate(s,16,.1);
  if(run.node!=='raid'||!findMissionEntities(s.region,run,'dark').some(ship=>ship.shrouded))throw Error('no masked ship');
  return s.payload();
};
scenarios['ragged-signal']=()=>{
  const s=session('Corpus Lamp'),run=play(s,mission('ch5-ragged-edge'),{stopAtNode:'signal'});
  if(run.node!=='signal')throw Error('did not reach the pier');
  place(s.region,s.pilot,'zagros',{position:run.definitionSnapshot.nodes.signal.optional.objective.position});simulate(s,49,.1);
  if(run.node!=='signal'||!run.stationLights?.length)throw Error('no lamp');
  return s.payload();
};

// 2.1 in the middle of the bait (2026-12-25), in whichever version the catalogue holds: half a minute in sight of the hunters, one shot down.
// Label mages-old was written while a hundred mages were counted by the second and the hunters came back 24 times.
scenarios['mages-bait']=()=>{
  const s=session('Corpus Decoy'),run=play(s,mission('ch2-geometry'),{stopAtNode:'bait'});
  if(run.node!=='bait')throw Error('did not reach the bait');
  for(let t=0;t<32;t+=.1){
    const hunters=findMissionEntities(s.region,run,'trackers').filter(ship=>!ship.destroyed&&ship.hull>0);
    if(t>=14&&hunters.length===3&&run.groups.trackers.ids.length===3)Object.assign(hunters[2],{hull:0,destroyed:true});
    const at=hunters[0];
    tickWorlds(s.region,.1);// the pilot is set beside a hunter between the two halves of a tick: nothing flies the ship here
    if(at)Object.assign(s.pilot,{x:at.x+900,y:at.y,z:at.z,speed:200,shield:s.pilot.maxShield,hull:s.pilot.maxHull});
    advanceMissionSystem(s.region,.1,definitions);
  }
  if(run.node!=='bait'||!run.lure?.lost.length||!run.counters?.mages)throw Error('not in the middle of the bait: '+run.node);
  return s.payload();
};
// The same mission back at the berth, on the scene with Londo and the box (label mages-old: one card, before it became two).
scenarios['mages-coat']=()=>{
  const s=session('Corpus Boxholder'),run=play(s,mission('ch2-geometry'),{stopAtNode:'bait'});
  for(let t=0;t<900&&run.stage==='active'&&run.node!=='coat';t+=.25){
    const hunters=['trackers','late-trackers'].flatMap(group=>findMissionEntities(s.region,run,group)).filter(ship=>!ship.destroyed&&ship.hull>0),at=hunters[0];
    if(run.node==='bait'&&at&&run.definitionSnapshot.nodes.bait.objective.position)for(const ship of hunters)[ship.x,ship.y,ship.z]=run.definitionSnapshot.nodes.bait.objective.position;// led behind the planet
    if(run.node==='bait'&&at)Object.assign(s.pilot,{x:at.x+900,y:at.y,z:at.z,speed:200});
    if(run.node==='chase')for(const ship of hunters)Object.assign(ship,{hull:0,destroyed:true});
    if(run.node==='gather')satisfy(s,run,run.definitionSnapshot.nodes.gather.objective);
    advanceMissionSystem(s.region,.25,definitions);
  }
  if(run.node!=='coat')throw Error('did not reach the ramp: '+run.node);
  dock(s);advanceMissionSystem(s.region,.25,definitions);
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

/** --stage-parts: a capital ship with shot-out and recovering parts (capital-parts.mjs) in the pilot's own system. */
function stageParts(saved){
  const world=Object.values(saved.worlds)[0];
  (world.raiders??=[]).push({id:'corpus-parts-raider',hullId:'omega',name:'Omega destroyer',kind:'raider',x:-1500,y:640,z:1085,yaw:-2.96,pitch:0,vx:0,vy:0,vz:0,
    maxHull:620,hull:400,maxArmor:295,armor:0,maxShield:360,shield:0,fleetFaction:'earth',legalRole:'raider',captainTier:'standard',creditStock:88,aggressor:null,alertSeconds:0,
    partsRecover:60,partWear:{engines:.5,launchers:1},partRest:{launchers:42.5}});
  return saved;
}

/** --stage-crews: a fighter breaking from a missile beside its mate, and a frigate in the middle of a shield restart (npc-maneuver, npc-wing, npc-habits). */
function stageCrews(saved){
  const world=Object.values(saved.worlds).find(each=>(each.traffic??[]).filter(ship=>ship.missionHostile&&ship.hull>0).length>=1);
  if(!world)throw Error('no hostile ship to stage');
  const one=world.traffic.find(ship=>ship.missionHostile&&ship.hull>0);
  Object.assign(one,{captainTier:'champion',evade:{rest:4,aimed:0,react:0,slip:.9,count:3,missile:412,breakAt:0,way:[.8,.1,-.59]},pair:{wait:.1,held:2,want:'bait',role:'bait'}});
  (world.raiders??=[]).push({id:'corpus-crew-raider',hullId:'thentus',name:'Raider frigate',kind:'raider',x:one.x+900,y:one.y,z:one.z,yaw:0,pitch:0,vx:0,vy:0,vz:0,
    maxHull:299,hull:240,maxArmor:138,armor:60,maxShield:42,shield:3,legalRole:'pirate',captainTier:'champion',creditStock:88,aggressor:Object.values(saved.seats)[0]?.pilot?.id??null,alertSeconds:12,
    shieldReserveSpent:true,shieldRestartRemaining:2.2,combatReadout:'Shield relay restarting',habit:{on:5,rest:0,count:1,quiet:1.6,pool:303}});
  return saved;
}

mkdirSync(outDir,{recursive:true});
const only=option('only');
for(const [name,make] of Object.entries(scenarios)){
  if(typeof only==='string'&&only!==name)continue;
  const saved=make();
  if(option('stage-primus')===true)stagePrimus(saved);
  if(option('stage-parts')===true)stageParts(saved);
  if(option('stage-crews')===true)stageCrews(saved);
  let text=JSON.stringify(saved);
  const gz=text.length>1_000_000;
  const file=join(outDir,label+'-'+name+(gz?'.json.gz':'.json'));
  if(!force&&(existsSync(file)||existsSync(file.replace(/\.gz$/,''))||existsSync(file+'.gz'))){console.log('kept existing '+file);continue;}
  writeFileSync(file,gz?gzipSync(text,{level:9}):text);
  console.log((gz?'wrote (gz) ':'wrote ')+file+' '+text.length+' bytes; runs '+(saved.missionGraph?.runs?.length??0)+'; seats '+Object.keys(saved.seats).length);
}
void current;
