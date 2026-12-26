/**
 * Ordered, idempotent save migrations (review ENG-3).
 *
 * The save format stays version 7. Instead of bumping it, every load-time repair is an entry in `migrations`, and `openSortieSave` /
 * `openPilotCampaign` run all of them over the whole payload when the save is opened: every seat (offline pilots too, not only the
 * one who joins), every world, the campaign gifts, and, once the mission catalog is known, the mission graph's live runs.
 * The ids that have run are recorded in the payload's additive `appliedMigrations` array (a save without it is an older one; loading
 * it simply runs everything). Join-time repairs in sortie-save.mjs stay as well: they cost nothing and guard seats changed while live.
 *
 * HOW TO ADD A MIGRATION
 *  1. Append (never reorder or delete) an entry to `migrations`: { id, description, appliesTo, phase?, run(target, context) }.
 *     - id: unique and permanent, e.g. '2026-12-05-parked-ship-fuel'.
 *     - appliesTo: 'seat' (target = one stored seat object), 'world' (target = one stored world, context.systemId),
 *       'graph' (target = the missionGraph; needs phase 'region'), or 'campaign' (target = the whole payload).
 *     - phase: 'payload' (default; runs on the parsed JSON, no live game state needed) or 'region' (runs after restore(), with
 *       context.region and context.catalog, for repairs that need live entities or the current mission definitions).
 *  2. run() must be idempotent: running it a second time over its own output changes nothing. Read old fields, write new ones, never
 *     assume a field is missing or present. It must tolerate a hand-damaged target (a throw is caught per target, logged, and the
 *     target is left as it was; a load never loses a pilot).
 *  3. Save-format compatibility: add the new field additively with a default, or convert the old field here. Do not bump
 *     `saveFormatVersion` without the owner's approval.
 *  4. Regenerate a corpus file (node tools/reports/write-save-corpus.mjs --label <name>) so the new state is covered by
 *     apps/server/save-corpus.test.mjs. KEEP old corpus files: they stand for saves already in the wild.
 */
import {restoreBoardingState} from '../../packages/sim/boarding.mjs';
import {grantChapterReset,resetChapterForId} from '../../packages/sim/pilot-training-resets.mjs';
import {deckFor} from '../../packages/sim/carrier-deck.mjs';
import {fleetFits,retiredHullIds} from '../../packages/sim/faction-fleet.mjs';
import {sanitizeEliteState,sanitizeEliteItem} from '../../packages/sim/elite-state.mjs';
import {oweChapterUnique} from '../../packages/sim/chapter-uniques.mjs';
import {migrateContactRelationships} from '../../packages/sim/contact-relationships.mjs';
import {sanitizeWord} from '../../packages/sim/word-state.mjs';
import {migratePendingEscortGrace} from '../../packages/sim/mission-scenarios.mjs';
import {carrySeatToNewGate,carryWorldToNewGate,repinRunDefinitions,savedGateLayouts} from './gate-facing-migration.mjs';
import {migrateCorianaApproach,migrateMissionWaypoints} from './mission-waypoint-migration.mjs';
import {ports,portApproach} from '../../packages/sim/port-services.mjs';
import {factionHonors} from '../../packages/sim/faction-dealer.mjs';
import {suppliers} from '../../packages/sim/faction-benefits.mjs';
import {longestHuntGap} from '../../packages/sim/standing-hunters.mjs';
import {buildEncounterTransit} from '../../packages/sim/encounter-transit.mjs';
import {seasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {civilianTransitTheme} from '../../packages/sim/civilian-incidents.mjs';
import {dutyRate,DUTY_SECONDS} from '../../packages/sim/hired-crew.mjs';
import {prizeValue} from '../../packages/sim/prize-hulls.mjs';
import {resultArtFile} from '../../packages/sim/mission-art.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};
import {shipChoiceOrderItem} from '../../packages/sim/ship-orders.mjs';
import {waitAtStation,wasGranted} from '../../packages/sim/mission-grants.mjs';
import {cruiserHulls} from '../../content/missions/ch5-shared.mjs';
import {
  sanitizeSeat,refreshSeatItems,refreshItemStats,repairFittedOutfitIds,returnRemovedMountWeapons,repairRetrofitRecord,
  settleInstalledAuxiliaries,settleTransientSides,retireNavLauncherMount,
} from './sortie-save.mjs';

export const migrations = [
  {id:'2026-12-19-word-of-mouth',appliesTo:'seat',description:'Word of mouth: a stored account.word is rebuilt within its caps (finite numbers, bounded lists, plain ids); seats without it gain nothing.',
    run:seat=>{if(seat.account&&typeof seat.account==='object'&&seat.account.word!==undefined)seat.account.word=sanitizeWord(seat.account.word);}},
  {id:'pilot-training-account',appliesTo:'seat',description:'Initialize the pilot training record on an existing seat.',
    run:seat=>{if(seat.account&&typeof seat.account==='object')seat.account.training??={xp:0,revision:0,ranks:{},cooldowns:{}};}},
  {id:'seat-sanitize-numbers',appliesTo:'seat',description:'Non-finite stored position, condition, credits and counters (JSON turned NaN into null) fall back to defaults (SRV-3, SRV-6).',
    run:seat=>sanitizeSeat(seat)},
  {id:'seat-refresh-items',appliesTo:'seat',description:'Re-derive item boosts and rename fit ids that name an outfit id a refresh changed.',
    run:seat=>refreshSeatItems(seat)},
  {id:'seat-fitted-outfit-ids',appliesTo:'seat',description:'Rename mount entries that name a different roll of the same grade as the bound item.',
    run:seat=>repairFittedOutfitIds(seat)},
  {id:'seat-removed-mounts',appliesTo:'seat',description:'A weapon fitted on a mount its hull no longer has returns to the ship locker.',
    run:seat=>returnRemovedMountWeapons(seat)},
  {id:'seat-retrofit-record',appliesTo:'seat',description:'Put back a paid retrofit position that an older unfit dropped from the fit id.',
    run:seat=>repairRetrofitRecord(seat)},
  {id:'seat-installed-auxiliaries',appliesTo:'seat',description:'A fitted auxiliary belongs to one hull; drop claims on unowned or doubly claimed items.',
    run:seat=>settleInstalledAuxiliaries(seat)},
  {id:'seat-transient-sides',appliesTo:'seat',description:'Navy grudges and the contract side are no longer saved (owner 2026-11-28).',
    run:seat=>settleTransientSides(seat)},
  {id:'world-boarding-channel',appliesTo:'world',description:'A boarding channel saved mid-way is released (legacy restart) on every stored ship.',
    run:world=>{for(const ship of [...world.traffic??[],...world.ambientTraffic??[],...world.raiders??[]])restoreBoardingState(ship);}},
  {id:'campaign-gift-items',appliesTo:'campaign',description:'Refresh the item inside every stored wing gift.',
    run:payload=>{for(const gift of Object.values(payload.gifts??{}))refreshItemStats(gift?.item);}},
  {id:'graph-escort-grace',appliesTo:'graph',phase:'region',description:'Copy newly authored escort staging into old pinned runs whose ship has not yet moved.',
    run:(graph,{region,catalog})=>{
      for(const run of graph?.runs??[])if(run.stage==='active')migratePendingEscortGrace(region,run,catalog?.get(run.definitionId));
    }},
  {id:'graph-retired-chapter-4-5-missions',appliesTo:'graph',phase:'region',description:'Giants, Witness and Peace were merged into chapters 4 and 5 (2026-12-03): a save that finished them counts the chapter missions they stand for as resolved, so the next chapter still opens.',
    run:graph=>retireOldChapterMissions(graph)},
  {id:'2026-12-04-world-port-names',appliesTo:'world',description:'Naming pass: each content-owned port site takes its current display name from content by id (mission-spawned sites are left alone), and a stored objective label that quotes an old port name follows.',
    run:(world,{systemId})=>renamePortSites(world,systemId)},
  {id:'2026-12-04-sanctuary-cruiser-flag',appliesTo:'graph',phase:'region',description:'2.3 became the sanctuary set piece: the old tender outcome (ch2.sanctuaryTender safe or lost) is carried into ch2.sanctuaryCruiser (escaped or lost), the flag chapter 3 now reads.',
    run:graph=>carrySanctuaryTender(graph)},
  {id:'2026-12-04-primus-merged-into-octurion',appliesTo:'campaign',description:'The Centauri Primus was retired (owner 2026-12-04): every stored ship with hullId primus (traffic, fleet waves, mission ships, wrecks) becomes an Octurion with its health fractions kept, and pinned mission definitions that spawn a primus spawn an octurion.',
    run:payload=>mergeRetiredHulls(payload)},
  {id:'2026-12-05-beacon-launcher-scanner-slot',appliesTo:'seat',description:'The nav launcher mount was removed (owner 2026-12-05): a beacon launcher in it moves into an empty scanner slot, otherwise to the ship locker; beacon ammunition stays. Covers the active ship and every parked ship.',
    run:seat=>retireNavLauncherMount(seat)},
  {id:'2026-12-05-gate-facing-world',appliesTo:'world',description:'Gates moved onto a radius from the system centre and turned outward: ships stored beside the old gate move rigidly into the new gate frame and drop their old queue slot.',
    run:(world,{systemId,gateLayouts})=>carryWorldToNewGate(world,systemId,gateLayouts.worlds.get(systemId))},
  {id:'2026-12-05-gate-facing-seat',appliesTo:'seat',description:'A pilot flying beside an old gate moves into the new gate frame and drops the old queue slot.',
    run:(seat,{gateLayouts})=>carrySeatToNewGate(seat,gateLayouts)},
  {id:'2026-12-05-gate-facing-runs',appliesTo:'graph',phase:'region',description:'The pinned definition of an active mission run is repinned: coordinates beside an old gate move to the new gate (the same rule the catalogue applies).',
    run:graph=>repinRunDefinitions(graph)},
  {id:'2026-12-05-chapter-4-civil-war-bridge',appliesTo:'graph',phase:'region',description:'Chapter 4 now ends at Endgame (4.2 No Surrender, 4.3 Between the Darkness and the Light, 4.4 Endgame; 2026-12-05): a 2262 save that finished the old finale or the retired Giants/Witness/Peace counts the new chapter 4 missions as resolved, so 5.1 still opens. Reruns the bridge for saves that already took the 2026-12-03 one.',
    run:graph=>retireOldChapterMissions(graph)},
  {id:'2026-12-05-ended-run-mission-cargo',appliesTo:'campaign',description:'Mission cargo is tagged with the run that loaded it: a stored seat still holding a shipment of a run that has ended (or is gone from the graph) drops it. Goods bought at a market carry no run tag and are never touched.',
    run:payload=>clearEndedRunCargo(payload)},
  {id:'2026-12-06-replay-outcome-art',appliesTo:'campaign',description:'Keep recognized optional replay art codes. Legacy revised outcomes without an art code keep their recorded text.',
    run:payload=>{
      for(const row of Object.values(payload.missionGraph?.replayOutcomes??{})){
        if(row&&typeof row==='object'&&Object.hasOwn(row,'art')&&!resultArtFile(missionArt,row.missionId,row.art))delete row.art;
      }
    }},
  {id:'2026-12-06-gate-layout-provenance',appliesTo:'campaign',description:'Record the coordinate layout of pinned runs before restoring the live gate sites, so overlapping old and new gate neighborhoods cannot cause a second rotation.',
    run:(payload,{gateLayouts})=>repinRunDefinitions(payload.missionGraph,gateLayouts)},
  {id:'2026-12-06-sanctuary-gate-cinematic',appliesTo:'graph',phase:'region',description:'Update compatible Sanctuary runs that have yet to spawn the Centauri warship. Encounters already in progress keep their original event sequence.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch2-twilight');
      // These versions include the gate-arrival cinematic. Keep the route pace from the original pin.
      if(![35,36,37,38].includes(latest?.version))return;
      for(const run of graph.runs??[]){
        const snapshot=run.definitionSnapshot;
        // The shared co-op policy adds one to the authored version, so both variants of the old pin can exist.
        if(run.stage!=='active'||run.definitionId!==latest.id||![33,34].includes(snapshot?.version)||run.definitionVersion!==snapshot.version)continue;
        if(!snapshot.nodes?.sanctuaryBattle||run.groups?.['centauri-warship']||run.receipts?.includes(run.id+':sanctuaryBattle:event:warship'))continue;
        if(snapshot.nodes.sanctuaryBattle.events?.some(event=>event.id==='warship-entry'))continue;
        const version=latest.version;
        const updated=structuredClone({
          sanctuaryBattle:latest.nodes.sanctuaryBattle,cruiserEscaped:latest.nodes.cruiserEscaped,cruiserLost:latest.nodes.cruiserLost,
        });
        const oldPace=snapshot.nodes.sanctuaryBattle.enter?.find(effect=>effect.group==='narn-cruiser')?.route?.speed;
        const route=updated.sanctuaryBattle.enter.find(effect=>effect.group==='narn-cruiser')?.route;
        if(route&&Number.isFinite(oldPace))route.speed=oldPace;
        run.definitionSnapshot={...snapshot,version,nodes:{...snapshot.nodes,...updated}};
        run.definitionVersion=version;
      }
    }},
  {id:'2026-12-06-direct-mission-waypoints',appliesTo:'graph',phase:'region',description:'Move compatible active runs on retired transit checkpoints to their next real task, keeping the pilot, cargo, and prior decisions.',
    run:(graph,{catalog})=>migrateMissionWaypoints(graph,catalog)},
  {id:'2026-12-06-endgame-episode-debrief',appliesTo:'graph',phase:'region',description:'Replace Endgame’s pending testimony choice with its Babylon 5 debrief while preserving the pinned battle and all previously recorded choices.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch4-endgame');
      if(!latest||latest.version<6||latest.nodes.testimony||latest.nodes.weeks?.onSuccess!=='marcus'||latest.nodes.marcus?.enter?.length||latest.nodes.glassed?.objective?.type!=='choice')return;
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||![4,5].includes(snapshot?.version)||run.definitionVersion!==snapshot.version)continue;
        if(snapshot.nodes?.testimony?.objective?.type!=='choice'||!snapshot.nodes.marcus)continue;
        const nodes={...snapshot.nodes};
        delete nodes.testimony;
        for(const id of ['quiet','weeks','marcus','glassed'])nodes[id]=structuredClone(latest.nodes[id]);
        run.definitionSnapshot={...snapshot,version:latest.version,nodes};
        run.definitionVersion=latest.version;
        run.revision=(run.revision??0)+1;
        if(run.node!=='testimony')continue;
        run.node='marcus';
        run.elapsed=0;
        run.flightElapsed=0;
        run.eventTimes={};
        delete run.clockStart;
        (run.history??=[]).push({node:'marcus',at:graph.clock??0});
      }
    }},
  {id:'2026-12-06-mokafa-food-confirmation',appliesTo:'graph',phase:'region',description:'Show the Mokafa confirmation in 5.1 runs that have yet to pick up food. A crate already in transit keeps its carrier and delivery leg.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch5-tragedy');
      if(![13,14,17,18,19,20,21].includes(latest?.version)||latest.nodes.food?.onSuccess!=='loaded'||latest.nodes.loaded?.objective?.type!=='choice')return;
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||![11,12].includes(snapshot?.version)||run.definitionVersion!==snapshot.version)continue;
        if(!['terms','food'].includes(run.node)||run.cargo?.['brown-food']||snapshot.nodes?.food?.onSuccess!=='brown')continue;
        const nodes={...snapshot.nodes};
        for(const id of ['food','loaded','brown'])nodes[id]=structuredClone(latest.nodes[id]);
        run.definitionSnapshot={...snapshot,version:latest.version,nodes};
        run.definitionVersion=latest.version;
        run.revision=(run.revision??0)+1;
      }
    }},
  {id:'2026-12-06-psi-corps-pursuit',appliesTo:'graph',phase:'region',description:'Update the pending Chapter 5 smuggling fork and chase without moving pursuit ships in a run already in flight.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch5-tragedy');
      if(![13,14,17,18,19,20,21].includes(latest?.version)||!latest.nodes.chase?.enter?.some(effect=>effect.group==='pursuit-carrier'))return;
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||![11,12,13,14,17,18,19,20,21].includes(snapshot?.version)||run.definitionVersion!==snapshot.version)continue;
        if(!['terms','food','loaded','brown','byron','bay','runaway','cadet'].includes(run.node))continue;
        if(!snapshot.nodes?.chase?.events?.some(event=>event.id==='hounds'&&event.effects?.some(effect=>effect.group==='hounds')))continue;
        const nodes={...snapshot.nodes};
        // `isolation` is where the fork's quarantine answer leads (word of mouth, 2026-12-19); `shotDown` where a lost ship does (2026-12-24).
        for(const id of ['runaway','cadet','run','chase','caught','drop',...['stopped','isolation','shotDown'].filter(id=>latest.nodes[id])])nodes[id]=structuredClone(latest.nodes[id]);
        run.definitionSnapshot={...snapshot,version:latest.version,nodes};
        run.definitionVersion=latest.version;
        run.revision=(run.revision??0)+1;
      }
    }},
  {id:'2026-12-07-charge-start-time',appliesTo:'graph',phase:'region',description:'Give existing charge beams their original zero start offset so a resumed countdown keeps its elapsed time.',
    run:graph=>{
      for(const run of graph.runs??[]){
        if(!Array.isArray(run?.chargeBeams))continue;
        for(const charge of run.chargeBeams){
          if(charge&&typeof charge==='object'&&!Number.isFinite(charge.startedAt))charge.startedAt=0;
        }
      }
    }},
  {id:'2026-12-07-coriana-battle-approach',appliesTo:'graph',phase:'region',description:'Switch a Coriana VI approach to the new encounter before its convoy spawns. Keep battles already underway on their saved definition.',
    run:(graph,{catalog})=>migrateCorianaApproach(graph,catalog)},
  {id:'2026-12-07-sanctuary-live-hails',appliesTo:'graph',phase:'region',description:'Update pending Sanctuary arrivals to the live parley. Keep the saved sequence once the Centauri warship spawns.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch2-twilight');
      const events=latest?.nodes?.sanctuaryBattle?.events;
      if(![36,37,38].includes(latest?.version)||!events?.some(event=>event.id==='vettari'&&event.trigger?.phase==='emerged'))return;
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||![35,36].includes(snapshot?.version)||run.definitionVersion!==snapshot.version)continue;
        const battle=snapshot.nodes?.sanctuaryBattle;
        if(!battle?.events?.some(event=>event.id==='vettari'&&event.hail?.logOnly))continue;
        if(run.groups?.['centauri-warship']||run.receipts?.includes(run.id+':sanctuaryBattle:event:warship-entry'))continue;
        run.definitionSnapshot={...snapshot,version:latest.version,nodes:{...snapshot.nodes,sanctuaryBattle:{...battle,events:structuredClone(events)}}};
        run.definitionVersion=latest.version;
      }
    }},
  {id:'2026-12-08-sanctuary-fighting-blockade',appliesTo:'graph',phase:'region',description:'Adopt the new gate blockade before Sanctuary begins. Keep deployed ships and their battle orders on the pinned definition.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch2-twilight');
      const battle=latest?.nodes?.sanctuaryBattle;
      if(![39,40].includes(latest?.version)||!battle)return;
      const beforeBattle=new Set(['crates','narnApproach','surrender','declared','run','clinic','seized','homeward','sanctuaryDock']);
      const battleGroups=[...(battle.enter??[]),...(battle.events??[]).flatMap(event=>event.effects??[])]
        .filter(effect=>effect.type==='spawn').map(effect=>effect.group);
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||!beforeBattle.has(run.node))continue;
        if(![33,34,35,36,37,38].includes(snapshot?.version)||run.definitionVersion!==snapshot.version||!snapshot.nodes?.sanctuaryBattle)continue;
        if(battleGroups.some(group=>run.groups?.[group]))continue;
        if(run.receipts?.some(receipt=>typeof receipt==='string'&&receipt.startsWith(run.id+':sanctuaryBattle:')))continue;
        run.definitionSnapshot={...snapshot,version:39,nodes:{...snapshot.nodes,sanctuaryBattle:structuredClone(battle)}};
        run.definitionVersion=39;
      }
    }},
  {id:'2026-12-08-narn-customs-response',appliesTo:'graph',phase:'region',description:'Adopt the new occupation response and champion Octurion before their respective encounters deploy.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch2-twilight');
      const approach=latest?.nodes?.run,battle=latest?.nodes?.sanctuaryBattle;
      if(latest?.version!==40||!approach?.objective?.inspectionResponse||!battle)return;
      const beforeBattle=new Set(['crates','narnApproach','surrender','declared','run','clinic','seized','homeward','sanctuaryDock']);
      const battleGroups=[...(battle.enter??[]),...(battle.events??[]).flatMap(event=>event.effects??[])]
        .filter(effect=>effect.type==='spawn').map(effect=>effect.group);
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot;
        if(run?.stage!=='active'||run.definitionId!==latest.id||!beforeBattle.has(run.node))continue;
        if(snapshot?.version!==39||run.definitionVersion!==39||!snapshot.nodes?.sanctuaryBattle)continue;
        if(battleGroups.some(group=>run.groups?.[group])||run.receipts?.some(receipt=>typeof receipt==='string'&&receipt.startsWith(run.id+':sanctuaryBattle:')))continue;
        const nodes={...snapshot.nodes,sanctuaryBattle:structuredClone(battle)};
        if(['crates','narnApproach','surrender'].includes(run.node)&&snapshot.nodes.run&&!run.groups?.customs&&!run.groups?.['duty-post']){
          nodes.run=structuredClone(approach);
          nodes.surrender=structuredClone(latest.nodes.surrender);
        }
        run.definitionSnapshot={...snapshot,version:40,nodes};
        run.definitionVersion=40;
      }
    }},
  {id:'2026-12-10-sanctuary-strike',appliesTo:'graph',phase:'region',description:'Upgrade compatible pre-battle Sanctuary runs without changing encounters already deployed.',
    run:(graph,{catalog})=>{
      const latest=catalog.get('ch2-twilight'),battle=latest?.nodes?.sanctuaryBattle,approach=latest?.nodes?.run;
      if(!(latest?.version>=41)||!battle||!approach?.objective?.inspectionResponse)return;
      const beforeBattle=new Set(['crates','narnApproach','surrender','declared','run','clinic','seized','homeward','sanctuaryDock']);
      const battleGroups=[...(battle.enter??[]),...(battle.events??[]).flatMap(event=>event.effects??[])]
        .filter(effect=>effect.type==='spawn').map(effect=>effect.group);
      for(const run of graph.runs??[]){
        const snapshot=run?.definitionSnapshot,version=snapshot?.version;
        if(run?.stage!=='active'||run.definitionId!==latest.id||!beforeBattle.has(run.node))continue;
        if(![33,34,35,36,37,38,39,40].includes(version)||run.definitionVersion!==version||!snapshot.nodes?.sanctuaryBattle)continue;
        if(battleGroups.some(group=>run.groups?.[group])||run.receipts?.some(receipt=>typeof receipt==='string'&&receipt.startsWith(run.id+':sanctuaryBattle:')))continue;
        const nodes={...snapshot.nodes,sanctuaryBattle:structuredClone(battle)};
        if(latest.nodes.cruiserStranded)for(const id of ['cruiserStranded','night','fallLost'])nodes[id]=structuredClone(latest.nodes[id]);
        if(version<40&&['crates','narnApproach','surrender'].includes(run.node)&&snapshot.nodes.run&&!run.groups?.customs&&!run.groups?.['duty-post']){
          nodes.run=structuredClone(approach);nodes.surrender=structuredClone(latest.nodes.surrender);
        }
        run.definitionSnapshot={...snapshot,version:41,nodes};run.definitionVersion=41;
      }
    }},
  {id:'2026-12-10-elite-cooldowns',appliesTo:'seat',description:'Bound optional Elite cooldowns without changing existing items, rolls, or sealed rewards.',
    run:({account})=>{
      if(!account||typeof account!=='object')return;
      sanitizeEliteState(account);
      const rows=value=>Array.isArray(value)?value:[];
      for(const item of [...rows(account.bondedStorage?.items),...rows(account.rewardLedger?.pending).map(row=>row?.item),
        account.tradeEscrow?.item,account.lastContainer?.item])if(item)sanitizeEliteItem(item);
    }},
  {id:'2026-12-10-elite-cooldown-gifts',appliesTo:'campaign',description:'Bound Elite cooldowns in transfers and shared mission entitlements, preserving sealed identities.',
    run:payload=>{
      for(const gift of Object.values(payload.gifts??{}))if(gift?.item)sanitizeEliteItem(gift.item);
      for(const run of Array.isArray(payload.missionGraph?.runs)?payload.missionGraph.runs:[])
        for(const slot of Object.values(run?.rewardV2?.slots??{}))if(slot?.item)sanitizeEliteItem(slot.item);
    }},
  {id:'2026-12-10-contact-relationships',appliesTo:'seat',description:'Seed personal contact confidence from legacy marks and contract history without issuing rewards or licences.',
    run:({account})=>{
      if(account&&typeof account==='object')migrateContactRelationships(account);
    }},
  {id:'2026-12-12-mission-physical-progress',appliesTo:'graph',phase:'region',
    description:'Resume in-zone hold progress and preserve untyped departures without treating them as physical crossings.',
    run:graph=>{
      for(const run of Array.isArray(graph?.runs)?graph.runs:[]){
        if(!run||typeof run!=='object')continue;
        const goal=run.definitionSnapshot?.nodes?.[run.node]?.objective;
        if(run.stage==='active'&&goal?.type==='wait'&&Array.isArray(goal.position)&&Number.isFinite(goal.seconds))
          run.holdSeconds=Math.max(0,Math.min(goal.seconds,Number.isFinite(run.holdSeconds)?run.holdSeconds:0));
        else delete run.holdSeconds;
        // Legacy departed:true includes gate timeouts. Never infer a successful exit from it.
        for(const group of Object.values(run.groups??{}))for(const row of Object.values(group?.outcomes??{})){
          if(!row||typeof row!=='object'||row.exit===undefined)continue;
          const exit=row.exit;
          if((!row.departed&&!(row.gateCrossed&&exit?.kind==='gate'))||!['dock','carrier','jump','gate','cleanup'].includes(exit?.kind)||
             (['dock','carrier'].includes(exit.kind)&&(typeof exit.target!=='string'||!exit.target||exit.target.length>64)))delete row.exit;
        }
      }
    }},
  {id:'2026-12-12-finite-carrier-decks',appliesTo:'world',
    description:'Link surviving legacy complement fighters to their original bays without recreating lost ships.',
    run:world=>{
      for(const wave of world.fleetWaves??[]){
        if(!Array.isArray(wave?.members))continue;
        for(const parent of wave.members){
          if(!parent?.fighterComplementLaunched||parent.carrierDeck||!parent.id)continue;
          const deck=deckFor(parent);
          if(!deck)continue;
          deck.serial=deck.slots.length;
          for(const fighter of wave.members){
            if(!fighter?.launchedComplement||fighter.carrierId!==parent.id||!fighter.id||fighter.destroyed||!(fighter.hull>0)
              ||fighter.hullId!==fleetFits[parent.hullId].fighterComplement.hullId||!Number.isInteger(fighter.fighterComplementIndex))continue;
            const index=fighter.fighterComplementIndex-1;
            if(deck.slots[index]?.state!=='lost'||deck.slots.some(s=>s.id===fighter.id))continue;
            fighter.carrierSlot=index;
            deck.slots[index]={state:'flying',id:fighter.id};
          }
        }
      }
    }},
  {id:'2026-12-12-mission-outcomes',appliesTo:'graph',phase:'region',
    description:'Keep bounded mission failure details where recorded. Legacy outcomes have no inferred cause.',
    run:graph=>{
      for(const run of Array.isArray(graph?.runs)?graph.runs:[]){
        for(const entry of Array.isArray(run?.history)?run.history:[]){
          const result=entry?.completed;
          if(!result||typeof result!=='object'||result.outcome!=='failure')continue;
          if(typeof result.reason==='string')result.reason=result.reason.slice(0,160);
          else delete result.reason;
          if(!['condition','objective','timeout'].includes(result.cause))delete result.cause;
        }
      }
    }},
  {id:'2026-12-13-npc-observation',appliesTo:'world',
    description:'Keep valid NPC observations. Absent or incomplete tracks reacquire normally.',
    run:world=>{
      const clean=ships=>{
        for(const ship of Array.isArray(ships)?ships:[]){
          const t=ship?.npcTrack;
          if(t!==undefined&&(!t||typeof t.id!=='string'||!t.id||
            ![t.tick,t.ready,t.sample,t.vx,t.vy,t.vz].every(Number.isFinite)))delete ship.npcTrack;
        }
      };
      clean(world.traffic);clean(world.ambientTraffic);clean(world.raiders);
      for(const wave of Array.isArray(world.fleetWaves)?world.fleetWaves:[])clean(wave?.members);
    }},
  {id:'2026-12-13-hired-wings',appliesTo:'seat',
    description:'Start legacy captains without hired crews. Market recovery and relief accrue on first use.',
    run:seat=>{if(seat.account && !Array.isArray(seat.account.hires))seat.account.hires=[];}},
  {id:'2026-12-13-training-resets',appliesTo:'seat',
    description:'Credit each pilot once for their own successful campaign finales, including the retired fifth chapter ending.',
    run:({account})=>{
      if(!Array.isArray(account?.missionReceipts))return;
      for(const receipt of account.missionReceipts){
        if(receipt?.outcome!=='success'||receipt.worker===false||(receipt.policyVersion===2&&receipt.worker!==true))continue;
        grantChapterReset(account,resetChapterForId(receipt.missionId));
      }
    }},
  {id:'2026-12-14-encounter-history',appliesTo:'seat',
    description:'Keep the five most recent encounter receipts for each pilot.',
    run:seat=>{
      const a=seat?.account;
      if(!a||typeof a!=='object')return;
      a.encounterHistory=(Array.isArray(a.encounterHistory)?a.encounterHistory:[])
        .filter(r=>typeof r?.id==='string'&&typeof r.systemId==='string'&&typeof r.text==='string').slice(0,5);
    }},
  {id:'2026-12-15-standing-benefits',appliesTo:'seat',
    description:'Preserve valid faction awards, crew sponsorship and pursuit cooldowns on returning pilots.',
    run:seat=>{
      const a=seat?.account;
      if(!a||typeof a!=='object')return;
      a.factionHonors=Object.fromEntries(Object.entries(factionHonors)
        .filter(([key,offer])=>offer.choices.includes(a.factionHonors?.[key]))
        .map(([key])=>[key,a.factionHonors[key]]));
      if(!Number.isSafeInteger(a.hireSponsorshipDay)||a.hireSponsorshipDay<0)delete a.hireSponsorshipDay;
      for(const crew of Array.isArray(a.hires)?a.hires:[])
        if(crew&&typeof crew==='object'&&crew.captainTier!=='veteran')crew.captainTier='standard';
      const clocks=a.bountyChecks;
      if(clocks&&typeof clocks==='object'&&(!Number.isFinite(clocks.standing)||clocks.standing<0||clocks.standing>longestHuntGap))delete clocks.standing;
    }},
  {id:'2026-12-15-standing-hunters',appliesTo:'world',
    description:'Limit active faction contracts to their remaining flight time.',
    run:world=>{
      for(const ship of Array.isArray(world.raiders)?world.raiders:[]){
        if(!ship?.standingHunterFaction)continue;
        if(!Object.hasOwn(factionHonors,ship.standingHunterFaction)||!Number.isFinite(ship.standingHuntSeconds))
          ship.standingHuntSeconds=0;
        else ship.standingHuntSeconds=Math.max(0,Math.min(120,ship.standingHuntSeconds));
      }
    }},
  {id:'2026-12-15-encounter-voyages',appliesTo:'seat',
    description:'Preserve active rescue manifests and bounded promises of aid.',
    run:({account})=>{
      if(!account)return;
      for(const receipt of Array.isArray(account.encounterHistory)?account.encounterHistory:[]){
        const f=receipt?.followup;
        if(!f)continue;
        if(typeof f.name!=='string'||!f.name.trim()){delete receipt.followup;continue;}
        receipt.followup={name:f.name.slice(0,100),
          ...(Object.hasOwn(suppliers,f.faction)&&{faction:f.faction}),
          ...(f.enemy&&{enemy:f.enemy}),...(f.theme&&{theme:f.theme}),
          ...(typeof f.usedOn==='string'&&{usedOn:f.usedOn.slice(0,100)})};
      }
      const lot=account.encounterTransit;
      if(lot==null)return;
      const theme=seasonIncidents.find(row=>row.id===lot.themeId&&row.systems.includes(lot.originSystemId))
        ??civilianTransitTheme(lot.themeId,lot.originSystemId);
      if(!theme||typeof lot.eventId!=='string'||!lot.eventId||
        lot.eventId.length>128||lot.generation!==(account.shipGeneration??0)){
        delete account.encounterTransit;return;
      }
      // A new campaign can first run this migration after accepting a pickup.
      const standing=lot.destination?.amount===3 && lot.alternate?.amount===2?[3,2]:undefined;
      account.encounterTransit={...buildEncounterTransit({systemId:lot.originSystemId},{account},{id:lot.eventId,theme},standing),
        ...(lot.intercepted===true&&{intercepted:true}),...(typeof lot.clue==='string'&&{clue:lot.clue.slice(0,200)})};
    }},
  {id:'2026-12-15-incident-relief',appliesTo:'campaign',
    description:'Preserve partial relief deliveries and leave older timed price effects on their original terms.',
    run:save=>{
      const rows=save.missionGraph?.localEffects;
      if(!Array.isArray(rows))return;
      for(const row of rows){
        if(!row?.relief)continue;
        const {total,remaining,premium}=row.relief;
        if(row.type!=='price'||!row.incident?.id||!Number.isSafeInteger(total)||total<1||total>1000||
          !Number.isSafeInteger(remaining)||remaining<0||remaining>total||
          !Number.isFinite(premium)||premium<=0||premium>.30){
          delete row.relief;
          if(row.type==='price'&&row.incident)row.multiplier=1;
        }
      }
    }},
  {id:'2026-12-15-encounter-voices',appliesTo:'campaign',
    description:'Keep bounded public fleet credits and private reminders on existing favours.',
    run:save=>{
      for(const seat of Object.values(save.seats??{})){
        const history=seat?.account?.encounterHistory;
        for(const receipt of Array.isArray(history)?history:[]){
          const f=receipt?.followup;
          if(!f||typeof f!=='object')continue;
          if(!Object.hasOwn(suppliers,f.faction)||!Object.hasOwn(suppliers,f.enemy)||f.enemy===f.faction)delete f.enemy;
          if(f.faction||(!seasonIncidents.some(t=>t.id===f.theme)&&!civilianTransitTheme(f.theme,receipt.systemId)))delete f.theme;
        }
      }
      const rows=save.missionGraph?.localEffects;
      for(const {incident} of Array.isArray(rows)?rows:[]){
        if(!incident?.fleet)continue;
        const fleet=(Array.isArray(incident.fleet)?incident.fleet:[]).filter(r=>typeof r?.name==='string'&&r.name.trim()&&
          Object.hasOwn(suppliers,r.side)&&Object.hasOwn(suppliers,r.enemy)&&r.side!==r.enemy)
          .slice(0,3).map(({name,side,enemy})=>({name:name.slice(0,32),side,enemy}));
        if(fleet.length)incident.fleet=fleet;else delete incident.fleet;
      }
    }},
  {id:'2026-12-15-escort-duty-days',appliesTo:'seat',
    description:'Carry existing escort contracts into prepaid travel days without charging on load.',
    run:seat=>{
      const hires=seat.account?.hires;
      if(!Array.isArray(hires))return;
      // Freeze the old price table. A contract retained its hiring port's
      // discount even after the pilot changed systems or gained standing.
      const old={meridian:25,kestrel:50,frontier:35,sentri:50,frazi:60,flyer:45,
        sky_serpent:55,nial:65,aurora:50,lantern:35,gantry:30,swift:30,caravan:100,
        'vorlon-fighter':75,'shadow-fighter':75,technomage:50,'sun-hawk':95};
      for(const crew of hires){
        if(!crew || crew.dutyVersion>=2 || !Object.hasOwn(old,crew.hullId))continue;
        const previous=old[crew.hullId];
        const factor=[1,.95,.85,.75,.65,1.1].find(f=>Math.round(previous*f)===crew.rate)??1;
        crew.rate=Math.max(1,Math.round(dutyRate(crew.hullId)*factor));
        crew.remaining=DUTY_SECONDS;
        crew.dutyVersion=2;
      }
    }},
  {id:'2026-12-16-fleet-prizes',appliesTo:'seat',
    description:'Preserve existing fleets without attributing captures to purchased or commissioned ships.',
    run:seat=>{
      const account=seat.account;
      if(!account)return;
      if(!Number.isSafeInteger(account.prizeSequence)||account.prizeSequence<0)account.prizeSequence=0;
      const valid=record=>record && typeof record.originalName==='string' && typeof record.hullId==='string' &&
        typeof record.systemId==='string' && Number.isSafeInteger(record.year);
      if(!valid(account.activeShipProvenance))delete account.activeShipProvenance;
      for(const ship of account.parkedShips??[])if(ship && !valid(ship.provenance))delete ship.provenance;
    }},
  {id:'2026-12-16-prize-attempt',appliesTo:'world',
    description:'Only a completed hijack roll consumes the one capture attempt on an existing disabled vessel.',
    run:world=>{
      for(const ship of [...world.traffic??[],...world.ambientTraffic??[],...world.raiders??[]]){
        if(!ship)continue;
        if(ship.hijackAttempted!==true)delete ship.hijackAttempted;
        if(ship.boardingMode==='hijack')restoreBoardingState(ship);
      }
    }},
  {id:'2026-12-18-existing-escort-rendezvous',appliesTo:'world',
    description:'Keep the agreed rendezvous and settlement for escorts launched before physical handoffs.',
    run:world=>{
      const event=world.frontierEncounter;
      if(event?.mode==='escort'&&!event.escort)event.legacyEscort=true;
    }},
  {id:'2026-12-19-thentus-shields',appliesTo:'world',
    description:'Thentus frigates already flying get the standard shield (owner 2026-12-19). Ships of an accepted mission keep the terms they were spawned with.',
    run:world=>{
      const fit=fleetFits.thentus,ships=[world.traffic,world.ambientTraffic,...(Array.isArray(world.fleetWaves)?world.fleetWaves:[]).map(wave=>wave?.members)].filter(Array.isArray).flat();
      for(const ship of ships){
        if(ship?.hullId!=='thentus'||ship.missionEntity||ship.maxShield>0||!(ship.maxArmor>0))continue;
        ship.maxShield=Math.floor(fit.shield*ship.maxArmor/fit.armor);// a better crew carries more, in step with its armour
        ship.shield=ship.hull>0&&!ship.disabled&&!ship.destroyed?ship.maxShield:0;
      }
    }},
  {id:'2026-12-23-relay-technician',appliesTo:'seat',
    description:'The regular at Procyon is Colm Ridley now, not Emil Dunn: a piece of word told to him keeps its answer under the new name.',
    run:seat=>{
      for(const entry of Object.values(seat.account?.word?.held??{}))if(entry?.told==='Emil Dunn')entry.told='Colm Ridley';
    }},
  {id:'2026-12-24-chapter-uniques',appliesTo:'seat',
    description:'Owe each pilot one unique for every chapter they already finished, won or lost: from their training resets and from the receipts of their own finales.',
    run:({account})=>{
      if(!account||typeof account!=='object')return;
      const own=receipt=>['success','failure'].includes(receipt?.outcome)&&receipt.worker!==false&&(receipt.policyVersion!==2||receipt.worker===true);
      const finished=[...(Array.isArray(account.training?.resetChapters)?account.training.resetChapters:[]),
        ...(Array.isArray(account.missionReceipts)?account.missionReceipts:[]).filter(own).map(receipt=>resetChapterForId(receipt.missionId))];
      for(const number of finished)oweChapterUnique(account,number);
    }},
  {id:'2026-12-24-landing-sites',appliesTo:'world',description:'A stored world keeps its own list of ports: a landing site added to the content since (the palace court on Centauri Prime) is put in after the ports it has.',
    run:(world,{systemId})=>addLandingSites(world,systemId)},
  {id:'2026-12-24-cruiser-order',appliesTo:'seat',
    description:'“What I want” at the end of 5.4 was paid as 1,500 cr. It is now an order for a ship worth 7,200 cr: a pilot paid the old way finds the rest, an order worth 5,700 cr, at Babylon 5.',
    run:({account})=>{
      const paid=(Array.isArray(account?.missionReceipts)?account.missionReceipts:[]).find(receipt=>['ch5-fall','ch5-objects-at-rest'].includes(receipt?.missionId)&&receipt.outcome==='success'&&receipt.worker!==false&&
        (receipt.policyVersion!==2||receipt.worker===true)&&receipt.choices?.includes('want')&&!wasGranted(receipt));
      if(!paid||Object.keys(account.rewardLedger?.issued??{}).some(key=>key.startsWith('cruiser-order-')))return;
      const item=shipChoiceOrderItem({hulls:cruiserHulls.filter(id=>prizeValue(id)<=5700),maxValueCr:5700,change:true},'cruiser-order-'+paid.runId);
      item.acquisition='Mara Venn’s drawer, Babylon 5';
      waitAtStation(account,item,{title:'An envelope from Mara Venn',says:'Mara Venn: “This was in the drawer. Order for a cruiser, 5,700. They’d already paid you 1,500 and somebody can subtract.”'});
    }},
  {id:'2026-12-25-narn-landing-site',appliesTo:'world',description:'The landing pad on Narn is put into a stored world, as the palace court was. A mission on its way to the council, or in its scene at the anchorage, finishes on the definition it was accepted with.',
    run:(world,{systemId})=>addLandingSites(world,systemId)},
  {id:'2026-12-25-vega-vein',appliesTo:'world',description:'The charted rock cluster beside Vega Drillworks is gone: its site, its reserves and its broken-rock records are dropped. Ore already floating loose there can still be picked up, and the belt is untouched.',
    run:world=>removeVegaVein(world)},
  {id:'2026-12-25-landing-reach',appliesTo:'world',description:'A stored landing site takes the landing range its port now has (the palace court on Centauri Prime: 600 m).',
    run:(world,{systemId})=>refreshLandingReach(world,systemId)},
  {id:'2026-12-25-mokafa-storekeeper',appliesTo:'seat',
    description:'The stores keeper at Mokafa is Bridie Cobb now, not Mina Vale: whatever a pilot told her (a piece of word, a finished thread, an answer to a case) keeps its answer under the new name.',
    run:seat=>{
      const word=seat.account?.word,now=name=>name==='Mina Vale'?'Bridie Cobb':name;
      if(!word||typeof word!=='object')return;
      for(const entry of Object.values(word.held??{}))if(entry?.told==='Mina Vale')entry.told=now(entry.told);
      for(const [key,name] of Object.entries(word.threads??{}))if(name==='Mina Vale')word.threads[key]=now(name);
      for(const entry of Object.values(word.cases??{})){
        if(entry?.to==='Mina Vale')entry.to=now(entry.to);
        if(Array.isArray(entry?.missedTo))entry.missedTo=entry.missedTo.map(now);
      }
    }},
];

// Cargo cleanup (2026-12-05): `account.missionCargo` always carries `runId`. Only a shipment whose run is no longer active is removed.
export function clearEndedRunCargo(payload){
  const runs=payload?.missionGraph?.runs;
  if(!Array.isArray(runs))return 0;
  const active=new Set(runs.filter(run=>run?.stage==='active').map(run=>run.id));
  let cleared=0;
  for(const seat of Object.values(payload.seats??{})){
    const cargo=seat?.account?.missionCargo;
    if(cargo&&typeof cargo==='object'&&typeof cargo.runId==='string'&&!active.has(cargo.runId)){delete seat.account.missionCargo;cleared++;}
  }
  return cleared;
}

// Primus -> Octurion (2026-12-04). The Primus's last tuning, kept here only to convert stored numbers: a ship keeps its fraction of
// hull, armour and shield (both capitals carry the same 4-missile rack), and keeps any crew-tier or toughness multiplier (the ratio of the two hulls scales it too).
const retiredFits=Object.freeze({primus:Object.freeze({hull:620,armor:295,shield:360,label:'Primus battlecruiser'})});
const rescale=(object,field,ratio)=>{
  const value=object[field];
  if(typeof value==='number'&&Number.isFinite(value)&&Number.isFinite(ratio))object[field]=Math.round(value*ratio);
};
export function mergeRetiredHulls(root){
  const stack=[root];let changed=0;
  while(stack.length){
    const node=stack.pop();
    if(!node||typeof node!=='object')continue;
    if(!Array.isArray(node)&&typeof node.hullId==='string'&&Object.hasOwn(retiredHullIds,node.hullId)){
      const oldId=node.hullId,newId=retiredHullIds[oldId],old=retiredFits[oldId],fit=fleetFits[newId];
      node.hullId=newId;changed++;
      if(old&&fit){
        for(const [fields,ratio] of [[['maxHull','hull'],fit.hull/old.hull],[['maxArmor','armor'],fit.armor/old.armor],[['maxShield','shield'],fit.shield/old.shield]])
          for(const field of fields)rescale(node,field,ratio);
        const label=old.label,now=fit.name;
        for(const field of ['name','prizeTitle'])if(typeof node[field]==='string'&&node[field].includes(label))node[field]=node[field].split(label).join(now);
      }
    }
    for(const child of Array.isArray(node)?node:Object.values(node))if(child&&typeof child==='object')stack.push(child);
  }
  return changed;
}

// Old mission id -> the chapter missions whose place it took. Finishing the old one resolves these (never removed, never un-resolved).
const retiredChapterMissions={
  'campaign-giants':['ch4-apotheosis','ch4-long-night','ch4-into-the-fire','side-proxima','ch4-darkness-light','ch4-endgame'],
  'campaign-witness':['ch4-apotheosis','ch4-long-night','ch4-into-the-fire','side-proxima','ch4-darkness-light','ch4-endgame'],
  'campaign-peace':['ch4-apotheosis','ch4-long-night','ch4-into-the-fire','side-proxima','ch4-darkness-light','ch4-endgame','ch5-tragedy','ch5-movements'],
  // The chapter 4 re-orientation (2026-12-05) moved the finale from Into the Fire to Endgame: a 2262 save past the old finale keeps 5.1 open.
  'ch4-into-the-fire':['side-proxima','ch4-darkness-light','ch4-endgame'],
};
export function retireOldChapterMissions(graph){
  if(!graph||!Array.isArray(graph.resolved))return;
  // A save still in 2261 can play chapter 4 itself; only a save past it (2262, where 4.x no longer opens) needs the bridge.
  if(!(Number(graph.year)>=2262))return;
  const wanted=[];
  for(const [oldId,replacements] of Object.entries(retiredChapterMissions))if(graph.resolved.includes(oldId))wanted.push(...replacements);
  for(const id of wanted)if(!graph.resolved.includes(id))graph.resolved.push(id);
}

// 2.3 rebuild (2026-12-04): a save that finished the old 2.3 keeps its outcome under the new flag. Never overwrites a value the new 2.3 set.
export function carrySanctuaryTender(graph){
  const flags=graph?.flags;if(!flags||typeof flags!=='object')return;
  const old=flags['ch2.sanctuaryTender'];
  if(flags['ch2.sanctuaryCruiser']===undefined&&(old==='safe'||old==='lost'))flags['ch2.sanctuaryCruiser']=old==='safe'?'escaped':'lost';
}

// Naming pass (2026-12-04): site and port ids never change, only the display name. Idempotent: a second run finds every name current.
const currentPortSites=new Map(ports.map(port=>[port.id,{site:portApproach(port).name,port:port.name,system:port.systemId}]));
export function renamePortSites(world,systemId){
  if(!world||!Array.isArray(world.sites))return;
  const swaps=[];
  for(const site of world.sites){
    if(!site||site.kind!=='port'||typeof site.id!=='string')continue;
    const now=currentPortSites.get(site.id);
    if(!now||now.system!==systemId||typeof site.name!=='string'||site.name===now.site)continue;
    const oldPort=site.name.split(' · ')[0];
    swaps.push([site.name,now.site],[oldPort,now.port]);
    site.name=now.site;
  }
  const label=world.objective?.label;
  if(typeof label==='string')for(const [from,to] of swaps)if(from&&label.includes(from)){world.objective.label=label.split(from).join(to);break;}
}

// Landing sites (ports of kind `planet`) that a stored world does not have yet. Every other site stays as it is, in its order.
export function addLandingSites(world,systemId){
  if(!world||!Array.isArray(world.sites))return;
  for(const port of ports){
    if(port.kind!=='planet'||port.systemId!==systemId||world.sites.some(site=>site?.id===port.id))continue;
    world.sites.splice(world.sites.findLastIndex(site=>currentPortSites.has(site?.id))+1,0,structuredClone(portApproach(port)));
  }
}

// The five rocks were a site called spur-vein, with their ore under world.mining and rock ids ore-rock-0 to ore-rock-4.
export function removeVegaVein(world){
  if(Array.isArray(world?.sites))world.sites=world.sites.filter(site=>site?.id!=='spur-vein');
  const mining=world?.mining;
  if(!mining||typeof mining!=='object')return;
  for(const key of ['reserve','richReserve','veinReserves'])delete mining[key];
  for(const id of Object.keys(mining.fractures??{}))if(id.startsWith('ore-rock-'))delete mining.fractures[id];
}

export function refreshLandingReach(world,systemId){
  if(!Array.isArray(world?.sites))return;
  for(const port of ports){
    const site=port.kind==='planet'&&port.systemId===systemId&&world.sites.find(item=>item?.id===port.id);
    if(!site||site.reach===port.approach.reach)continue;
    if(port.approach.reach===undefined)delete site.reach;else site.reach=port.approach.reach;
  }
}

const phaseOf=migration=>migration.phase??'payload';
const report=(context,migration,error)=>{
  const line='Save migration '+migration.id+' skipped one target: '+(error?.message??error);
  if(context.errors)context.errors.push(line);else console.warn(line);
};
function runOne(migration,target,context){
  try{migration.run(target,context);return true;}catch(error){report(context,migration,error);return false;}
}
function remember(saved,ids){
  const list=Array.isArray(saved.appliedMigrations)?saved.appliedMigrations.filter(id=>typeof id==='string'):[];
  for(const id of ids)if(!list.includes(id))list.push(id);
  saved.appliedMigrations=list;
  return list;
}

/**
 * Run every payload-phase migration over a parsed save, in order, mutating it. Returns the `appliedMigrations` array now stored on it
 * (the same array object stays on `saved`). `context.errors` (optional array) collects skipped-target messages.
 */
export function migrateSave(saved,context={}) {
  context={...context,gateLayouts:savedGateLayouts(saved)};
  const ran=[];
  for (const migration of migrations) {
    if (phaseOf(migration)!=='payload') continue;
    let ok=true;
    if (migration.appliesTo==='seat') for (const seat of Object.values(saved.seats??{})) {if(seat&&typeof seat==='object')ok=runOne(migration,seat,context)&&ok;}
    else if (migration.appliesTo==='world') for (const [systemId,world] of Object.entries(saved.worlds??{})) {if(world&&typeof world==='object')ok=runOne(migration,world,{...context,systemId})&&ok;}
    else if (migration.appliesTo==='campaign') ok=runOne(migration,saved,context);
    if (ok) ran.push(migration.id);
  }
  return remember(saved,ran);
}

/** Region-phase migrations: call after the saved world is restored and the mission catalog (definitions array) is known. Returns the ids that ran. */
export function migrateRegion(region,definitions=[],context={}) {
  const catalog=new Map(definitions.map(definition=>[definition.id,definition]));
  const ran=[];
  for (const migration of migrations) {
    if (phaseOf(migration)!=='region') continue;
    let ok=true;
    if (migration.appliesTo==='graph') {if(region.missionGraph)ok=runOne(migration,region.missionGraph,{...context,region,catalog});}
    if (ok) ran.push(migration.id);
  }
  return ran;
}
