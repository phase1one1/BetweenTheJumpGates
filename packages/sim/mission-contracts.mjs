import {trafficProfile} from './traffic-profile.mjs';
import {systemNames,systemProfiles,neighbors} from './galaxy-sortie.mjs';
import {berthWait,escortAcrossGates,portSidePoint,rendezvousPoint,waveAmbushPoint,gatePoint,gateStop,missionEncounter,missionWorld,systemsAtJumps} from './mission-routes.mjs';
import {activeBelligerents,warLevelOf,neutralSystems} from './faction-war.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {warEconomyView} from './war-economy.mjs';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {applyGeneratedCoopPolicy} from '../../content/missions/coop-policy.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {MAX_ACTIVE_CONTRACTS,CONTRACTS_MIN_FOR_FAVOUR} from './local-effects.mjs';
import {contactPrograms} from './contact-confidence.mjs';
import {navalDealer,navalDealerEra,navalLicenceLabel} from './naval-commissions.mjs';
import {contractSite,contractDistance,FAIR_PACE,fairTimeout,flightDistance,minuteWords} from './contract-sites.mjs';
import {contractPay,expectedMinutes,BUILDING_CREDITS,SURVIVOR_CREDITS} from './contract-pay.mjs';
import {contractPorts,emergencySupplyOrders,goodsText,orderText,supplyCandidates,supplyCost,waitingPorts} from './contract-supply.mjs';
import {groundLookOf,openPort} from './ground-look.mjs';
import {contractTopic,contractText,contractGang,contractCaptain,contractFreighters,contractLine} from './contract-variety.mjs';
import {RAIDER_TAUNT,jobLine} from './contract-bounty.mjs';
import {defencePlan,defendablePorts} from './contract-defence.mjs';
import {addTwist,operationPlan,twistOf,twistOffsets} from './contract-twists.mjs';
import {tradeOpen} from './campaign-era.mjs';
import {seedHash,seedRoll} from './seed-roll.mjs';
export {contractPay} from './contract-pay.mjs';
export {contractPorts,emergencySupplyOrders,goodsSoldAt,supplyCandidates} from './contract-supply.mjs';

// Contracts terminal (mission design plan 4b). Every port with a market posts 3-5 finite contracts per contract epoch for the
// faction or authority that owns it, chosen from the live state of its system and the systems next to it. The six templates
// (intercept, convoy, recovery, delivery, supply, observation) are generalised, not multiplied: a strike on the issuer's enemy is the
// intercept template aimed at that enemy, and patrol support is the same template aimed at raiders. Nothing here is per-port code.
function hash(text){
  let seed=2166136261;
  for(const char of text)seed=Math.imul(seed^char.charCodeAt(0),16777619);
  return seed>>>0;
}
export {MAX_ACTIVE_CONTRACTS,CONTRACTS_MIN_FOR_FAVOUR};
export const contractBase=id=>/^contract-([a-z]+)/.exec(id)?.[1]??'';

// ---- issuers ------------------------------------------------------------------------------------------------------------
const cultureIssuers={
  earth:{name:'Earth Alliance',standing:'earth'},centauri:{name:'Centauri Republic',standing:'centauri'},narn:{name:'Narn Regime',standing:'narn'},
  minbari:{name:'Minbari Federation',standing:'minbari'},drazi:{name:'Drazi Freehold',standing:'drazi'},league:{name:'Non-Aligned Worlds',standing:'civilian'}
};
// The Narn homeworld's Contracts desk is the independent relief office, not an occupation-government office.
// Other market Contracts terminals are governmental desks operated by the live authority.
const civilianReliefDesks=new Set(['narn-port']);
// Navy fighter of each culture: the hull a strike on that culture fights.
const strikeHulls={earth:'starfury',narn:'frazi',centauri:'sentri',minbari:'nial'};
const strikeNames={earth:'EarthForce',narn:'Narn',centauri:'Centauri',minbari:'Minbari'};
export function contractIssuer(port,{year=2258,flags={}}={}){
  const system=port.systemId,nativeCulture=systemProfiles[system]?.culture;
  if(system==='epsilon')return {id:'b5-security',name:'Babylon 5 Security',standing:'earth',culture:'neutral'};
  const culture=civilianReliefDesks.has(port.id)?nativeCulture:resolveSystemAuthority(system,{year,flags}).authorityFaction;
  const issuer=cultureIssuers[culture];
  if(issuer)return {id:culture,...issuer,...(civilianReliefDesks.has(port.id)&&flags['canon.narnSurrender']&&!flags['canon.narnFreed']&&{name:'Narn relief office'}),culture};
  return {id:'council-'+system,name:(systemNames[system]??system)+' council',standing:'civilian',culture:culture??'neutral'};
}
// The venue resident who gives the favour contract after three completed contracts: the plan's named job giver where the port has
// one, else the port's first ordinary resident.
const namedGivers={station:'Daro Sek',surface:'Oren Pell'};
export function jobGiver(port){
  const venue=port.services.bar?.venue,names=(venue?.contacts??[]).filter(contact=>!contact.canon).map(contact=>contact.name);
  return namedGivers[port.id]&&names.includes(namedGivers[port.id])?namedGivers[port.id]:names[0]??'the duty officer';
}

// ---- live state ---------------------------------------------------------------------------------------------------------
export function systemState(systemId,year,flags={},issuer){
  const war=neutralSystems.has(systemId)?0:warLevelOf(systemId,year,flags);
  const culture=issuer?.culture;
  let enemy=null;
  for(const row of activeBelligerents(year,flags)){
    if(row.kind==='skirmish')continue;// border clashes are not a war: no strike contracts before the war starts
    if(row.a===culture&&strikeHulls[row.b[0]])enemy=row.b[0];
    else if(row.b.includes(culture)&&strikeHulls[row.a])enemy=row.a;
    if(enemy)break;
  }
  let shortage=[];
  try{shortage=warEconomyView({year,flags},systemId)?.shortage??[];}catch{shortage=[];}
  const traffic=trafficProfile(systemId);
  return {war,enemy,shortage,piracy:traffic.contracts.piracy??0,frontier:['Frontier traffic','Sparse traffic'].includes(traffic.label)};
}

// ---- briefs -------------------------------------------------------------------------------------------------------------
const sentence=text=>text.length>160?text.slice(0,159)+'…':text;
export function contractBrief(definition){
  const base=contractBase(definition.id),pay=definition.rewards.credits+' cr',info=definition.contract??{};
  const work=systemNames[info.workSystemId??definition.contact.systemId]??definition.contact.systemId,here=systemNames[definition.contact.systemId]??definition.contact.systemId;
  const carry=Object.values(definition.nodes).map(node=>node.objective).find(objective=>objective.type==='deliver');
  const supply=Object.values(definition.nodes).map(node=>node.objective).find(objective=>objective.type==='supply');
  const goods=supply?goodsText(supply.commodityId):'';
  const saved=definition.rewards.perSurvivor,extra=saved?', plus '+saved.credits+' cr for each '+(saved.beyond?'extra freighter that arrives':saved.noun+' saved'):'';
  const several=definition.nodes[definition.start]?.enter?.find(effect=>effect.group==='relief')?.ships.length>1,varied=!!info.job;
  const enemy=strikeNames[info.enemy]??'enemy',optionalPass=definition.nodes.observe?.optional?.id==='close-pass'?' A closer visual pass is optional.':'';
  const table={
    intercept:{job:'Raiders are shaking down traffic near '+work+'. Find them and put a stop to it.',success:'Destroy the marked ships. Pays '+pay+extra+'.',failure:'The raiders get away, time runs out or you lose your ship. No payment.',risks:['armed-opposition','time-pressure'],recommend:'Combat-capable ship recommended'},
    strike:{job:(info.issuerName??'The issuer')+' will pay to see the '+enemy+' picket near '+work+' cleared off the lane.',success:'Destroy the marked '+enemy+' picket. Pays '+pay+'.',failure:'The picket survives, time runs out or you lose your ship. No payment.',risks:['armed-opposition','time-pressure'],recommend:'Combat-capable ship recommended'},
    operation:{job:info.job,success:'Win all three fights. Pays '+pay+' and a piece of equipment. The fights you win still pay a part if you have to stop.',failure:'Time runs out in one of the fights, or you leave the operation. You keep only the pay for the parts you finished.',risks:['armed-opposition','time-pressure'],recommend:'Combat-capable ship recommended'},
    defence:{job:info.job,success:'Destroy the raiders before every building is lost. Pays '+pay+extra+'.',failure:'All three buildings are lost, time runs out or you lose your ship. No payment.',risks:['armed-opposition','time-pressure'],recommend:'Combat-capable ship recommended'},
    favour:{job:'One of the regulars wants a toll flight near '+work+' broken up. Good money, and something rare on top.',success:'Destroy the marked flight. Pays '+pay+' plus a piece of equipment.',failure:'The flight gets away, time runs out or you lose your ship. No payment.',risks:['armed-opposition','time-pressure'],recommend:'Combat-capable ship recommended'},
    convoy:{job:'A relief freighter needs cover for '+(info.jumps??1)+(info.jumps===1?' jump':' jumps')+' to '+(systemNames[info.destinationId]??'its rendezvous')+'. Stay with it. It waits at each gate and goes through when you jump.',success:(several?'Get at least one freighter':'Get the freighter')+' to the rendezvous. Pays '+pay+extra+'.',failure:several?'Every freighter is lost or time runs out. Expect raiders in every system after the first. The freighters won’t survive them without you. No payment.':'The freighter is lost or time runs out. Expect raiders in every system after the first. It won’t survive them without you. No payment.',risks:['armed-opposition','escort-at-risk','time-pressure'],recommend:'Combat-capable ship recommended'},
    recovery:{job:'Someone has stolen a civilian ship in '+here+'. Disable it, don’t destroy it, and see the recovery through to the station.',success:'Take the ship intact, keep the witness alive and file the recovery. Pays '+pay+'.',failure:'The ship is destroyed, the witness is lost or time runs out. No payment.',risks:['armed-opposition','escort-at-risk','time-pressure'],recommend:'Combat-capable ship recommended'},
    delivery:{job:'A workshop in '+(systemNames[carry?.systemId]??carry?.systemId)+' is down a pump. Carry the sealed replacement from '+here+' and dock to hand it over.',success:'Dock at the receiving berth with the '+(varied?'shipment':'pump')+'. Pays '+pay+'.',failure:'The '+(varied?'shipment':'pump')+' goes down with your ship, or it arrives late. No payment.',risks:['time-pressure']},
    supply:{job:info.reliefIncidentId?'An emergency shortage in '+here+' needs '+supply?.quantity+' units of '+goods+'. Buy them in another system and bring them here.':
      'The berth in '+here+' needs '+supply?.quantity+' units of '+goods+'. '+(supply?.commodityId==='ore'?'Mine it from asteroids or trade for it: no trading post sells it.':supply?.commodityId==='tungsten-concentrate'?'Mine, buy or trade for them; nobody here minds which.':'Buy or trade for them; nobody here minds which.'),
      success:'Deliver '+(supply?orderText(supply.commodityId,supply.quantity):'the goods')+' from your own hold at the berth. Pays '+pay+'.',failure:'The order isn’t in within 30 minutes, time spent docked included. No payment, but the goods stay yours.',risks:['time-pressure']},
    observation:{job:'Survey wants a steady five-second look at an unknown contact near '+work+'.',success:'Complete the observation from standoff range.'+optionalPass+' Pays '+pay+'.',failure:'You leave the area or time runs out. No payment.',risks:['time-pressure']}
  }[base];
  if(!table)throw Error('No brief template for generated contract '+definition.id);
  return {...table,job:jobLine(info.job??table.job,info.site)};
}

// ---- generation ---------------------------------------------------------------------------------------------------------
// Mean war level and piracy over the systems a job touches, plus the main risk in words for the card.
export function routeRisk(systemIds,year,flags,issuer){
  const rows=systemIds.map(id=>systemState(id,year,flags,issuer));
  const war=rows.reduce((sum,row)=>sum+row.war,0)/rows.length,piracy=rows.reduce((sum,row)=>sum+row.piracy,0)/rows.length;
  const worst=Math.max(...rows.map(row=>row.war));
  return {war,piracy,note:worst>=1?'War zone on the route (level '+worst+')':piracy>=5?'Pirate lanes on the route':'Light opposition'};
}
// Convoy targets: a port with a market 1-3 gate jumps away, by roll. Babylon 5 is neutral for faction clashes only; convoys may start, end and pass there.
const neutralAvoid=new Set();
function convoyRoute(systemId,value,year){
  const roll=(value>>>11)%6;
  for(let want=roll<4?1:roll===4?2:3;want>=1;want--){
    const reach=[...systemsAtJumps(systemId,want,{avoid:neutralAvoid})].filter(([id])=>tradeOpen(id,year)&&contractPorts.some(port=>port.systemId===id));
    if(reach.length){const [id,path]=reach[(value>>>15)%reach.length];return {path,port:contractPorts.find(port=>port.systemId===id)};}
  }
  return null;
}

// One to three freighters, most often one.
const convoySize=seed=>{const roll=seedRoll(seed+':size');return roll<.4?1:roll<.75?2:3;};

function pickTemplates(port,state,value){
  // Recovery is off the boards (weight 0) until its disable fight is winnable for a new pilot: it measured 0 % at rank 0, war 0
  // in the Meridian (2026-11-28). The template stays so it can be switched back on once tuned.
  const weights={intercept:3+(state.piracy>=7?2:0)+state.war,convoy:2+state.war,recovery:0,delivery:2,supply:2+(state.shortage.length?4:0),observation:state.frontier?2:.2};
  if(!convoyRoute(port.systemId,hash(port.id+':convoy')))delete weights.convoy;
  if(state.enemy&&state.war>=1)weights.strike=5;
  const count=3+value%3,chosen=[];
  const keys=Object.keys(weights);
  let roll=value;
  while(chosen.length<Math.min(count,keys.length)){
    const pool=keys.filter(key=>!chosen.includes(key)&&weights[key]>0),total=pool.reduce((sum,key)=>sum+weights[key],0);
    roll=Math.imul(roll^0x9e3779b9,1597334677)>>>0;
    let at=(roll%1000)/1000*total;
    for(const key of pool){at-=weights[key];if(at<=0||key===pool.at(-1)){chosen.push(key);break;}}
  }
  // Every rotation has a job a pilot can use to repair standing without
  // crossing hostile space, carrying cargo or buying a combat ship.
  if(port.id==='station'&&!chosen.includes('observation')){
    if(chosen.length===5)chosen.pop();
    chosen.push('observation');
  }
  if(state.relief&&!chosen.includes('supply')){
    const replace=chosen.findLastIndex(key=>port.id!=='station'||key!=='observation');
    chosen[replace]='supply';
  }
  return chosen;
}

const portPoint=(systemId,portId)=>{
  const sites=missionWorld(systemId).sites,site=sites.find(row=>row.id===portId)??sites.find(row=>row.kind==='port');
  return [site.x,site.y,site.z];
};
// A convoy forms up somewhere round its port, clear of everything, with no planet and not the port itself between it and the gate.
const CONVOY_OLD_START=[1300,110,1400];
const convoyStart=(systemId,seed)=>portSidePoint(systemId,seed,[gateStop(systemId)])??CONVOY_OLD_START;
const convoyEnd=systemId=>rendezvousPoint(systemId)??[250,70,650];
const RAIDER_HOLD=36;// seconds a pilot has before raiders fire on a ward: a fighter needs them to fly in anyway, a frigate's long gun does not
const DEFENCE_WAKES=4200;// m from the buildings at which the settlement calls. The raiders fire once a pilot is there (ESCORT_ARRIVAL_RANGE)
const SECOND_WAVE=60;// seconds into the last leg: the first raiders have had their fight by then
// How the leader of the raiders hails the pilot. A named captain says something else (contract-bounty.mjs).
const tauntHail=(key,group,systemId,gang)=>({id:RAIDER_TAUNT,speaker:'Raider lead',speakerGroup:group,text:contractLine('raiderTaunt',key,{},{gang:gang?.id}),systemId,trigger:{kind:'proximity',group,distance:2800}});

// `own`: the offer has its own title and text (a favour, a naval qualification or a contact's private work), so it takes no written row,
// keeps a single freighter and is never a bounty.
function build(port,issuer,state,template,epoch,seed,year,flags={},qualification,own=template==='favour'||!!qualification){
  const systemId=port.systemId,portId=port.id,value=hash(seed+':'+epoch+':'+portId+':'+template+(qualification?':naval:'+qualification.level:''));
  const localSurvey=portId==='station'&&template==='observation';
  const near=(neighbors[systemId]??[]).filter(id=>tradeOpen(id,year)&&contractPorts.some(other=>other.systemId===id)),workSystem=!localSurvey&&['intercept','strike','observation','favour'].includes(template)&&near.length&&value%3===0?near[(value>>>3)%near.length]:systemId;
  const key=seed+':'+portId,job=key+':'+epoch+':'+template+(own?':own':'');
  const scene=template==='intercept'&&!own?(seedRoll(job+':scene')<.6?'shakedown':'lair'):undefined;
  // What else can happen in the fight (contract-twists.mjs). The card says nothing about it.
  const twist=scene?twistOf(job):null;
  const usesSite=['intercept','strike','favour','recovery','observation'].includes(template);
  // The raiders wait at the site; the ships they rob are a little way off, so the fight opens between them.
  const offsets=template==='recovery'?{hijacker:[0,0,0],tender:[320,0,0],ambush:[600,40,150]}:{...(scene==='shakedown'&&{haulers:[0,60,900]}),...twistOffsets(twist)};
  const fixed=template==='recovery'?['off-lane','lane-shoulder']:null;
  const site=!usesSite?null:fixed?missionEncounter(workSystem,fixed,{seed:value,jitter:400,offsets})??missionEncounter(workSystem,fixed,{offsets})
    :contractSite(workSystem,scene??(template==='favour'||template==='intercept'?'lair':template),job,offsets);
  if(usesSite&&!site)return null;
  const from=portPoint(systemId,portId),metres=site?contractDistance(workSystem===systemId?[systemId]:[systemId,workSystem],from,site.position):0;
  const raiders=['intercept','convoy','favour'].includes(template);
  const gang=raiders?contractGang({key,epoch,systemId:workSystem,year,culture:systemProfiles[workSystem]?.culture}):null;
  // Raiders who offer to give up are nobody's famous captain: a wanted one can't buy a way out.
  const captain=raiders&&twist!=='surrender'?contractCaptain({key:key+':'+template,epoch}):null;
  // Text is picked last, when the facts it names are known.
  const facts={key,epoch,culture:issuer.culture,year,flags,here:systemId,work:workSystem,site:site?.id},siteName=site?site.name[0].toLowerCase()+site.name.slice(1):'';
  const values={here:systemNames[systemId]??systemId,work:systemNames[workSystem]??workSystem,...(site&&{site:siteName}),...(gang&&{gang:gang.name}),...(captain&&{captain:captain.name})};
  const peoples=(...systems)=>[...new Set([issuer.culture,...systems.map(id=>systemProfiles[id]?.culture)])].filter(Boolean);
  const words=(family,more={},extra={})=>own&&family!=='favour'?null:contractText(family,{...facts,...extra,values:{...values,...more}});
  const work={metres,fights:1};// what the pilot's time goes into (contract-pay.mjs)
  let text=null,goodsCost;
  const war=state.war;
  let jumps=workSystem===systemId?0:1,riskSystems=[...new Set([systemId,workSystem])],convoy=null;
  const contact={name:issuer.name,role:'Contracts terminal',systemId,portId};
  const common={version:template==='observation'?(site.id==='planet-far-side'?14:13):template==='convoy'?15:template==='supply'?15:template==='recovery'?13:template==='intercept'&&!own?16:usesSite?12:11,kind:'contract',contact,requirements:{minYear:2258,maxYear:2262},
    contract:{issuer:{id:issuer.id,name:issuer.name,standing:issuer.standing},port:portId,epoch,workSystemId:workSystem,war,relationshipChapter:year-2257,
      ...(site&&{site:{id:site.id,name:site.name}})}};
  const relief=template==='supply'?state.relief:undefined;
  const id='contract-'+template+'-'+portId+'-'+epoch+(relief?'-relief':qualification?'-naval-'+qualification.level:'');
  // The opposition's CLASS, crew tier and count come from the pilot's combat rank at run start (combat-rank-scaling.mjs).
  const fight=(hullId,name,groupName,extra={})=>({type:'spawn',group:groupName,systemId:workSystem,position:site.position,ships:[{hullId,name,role:'attacker'}],formation:'screen',hostile:true,...extra});
  const ATTACK_DISTANCE=3000;// m from the pilot to the freighters
  const portVoice=values.here+' control';
  const securityEffect={type:'security',systemId:workSystem,level:1};
  let definition;
  if(template==='intercept'||template==='strike'||template==='favour'){
    const strike=template==='strike',hull=strike?strikeHulls[state.enemy]:value%2?'salt-jackal':'starfury';
    const name=strike?strikeNames[state.enemy]+' picket':'Raider';// raiders take their gang's names at run start (combat-rank-scaling.mjs)
    const favour=template==='favour',timeout=fairTimeout({metres,jumps,task:170,least:jumps?300:240});
    const haulers=scene==='shakedown'?contractFreighters(job,1+Math.floor(seedRoll(job+':haulers')*3),peoples(workSystem)):null,lead=haulers?.[0].name;
    text=words(strike?'strike':favour?'favour':scene,favour?{giver:jobGiver(port)}:{});
    const hails=strike?undefined:[tauntHail(job,'toll-collectors',workSystem,gang)];
    definition={...common,id,title:strike?'Strike the '+strikeNames[state.enemy]+' picket':favour?'A favour for the regulars':'Intercept Raiders',
      premise:strike?'The '+issuer.name+' wants an enemy picket cleared from the lane and will pay a pilot who does not wear its colours.':'A pirate flight is demanding payment from civilian traffic outside the patrol lane.',
      stakes:'Destroy the marked ships. Unrelated ships are not part of this contract. Combat can destroy your ship.',start:'intercept',rewards:{credits:0},
      nodes:{intercept:{title:strike?'Strike the marked picket':'Intercept the marked flight',alert:minuteWords(timeout)+(jumps?', the gate jump included, ':' ')+'to destroy the marked ships, or the contract fails.',text:'Fly to the marked contact ('+siteName+') and destroy the assigned ships.',
        ...(hails&&{hails}),
        enter:[...(haulers?[{type:'spawn',group:'haulers',systemId:workSystem,position:site.points.haulers,ships:haulers,formation:'convoy',hostile:false}]:[]),fight(hull,name,'toll-collectors')],
        // The raiders only circle until a pilot is near enough to do something about it. Then they go for the freighters, and every second one for the pilot.
        ...(haulers&&{events:[{id:'attack',after:0,trigger:{kind:'proximity',group:'haulers',distance:ATTACK_DISTANCE},
          effects:[{type:'retarget',group:'toll-collectors',attackGroup:'haulers',attackPattern:'split',escortGraceSeconds:12}],
          hail:{speaker:lead,speakerGroup:'haulers',text:contractLine('haulerCall',job,{ship:lead},{ships:haulers.map(ship=>ship.name)}),systemId:workSystem}}]}),
        objective:{type:'destroy',group:'toll-collectors'},timeout,onFailure:'failure',onSuccess:'success'}}};
    definition.contract.effect=favour?undefined:securityEffect;
    if(scene){
      definition.contract.scene=scene;definition.contract.variedPacks=true;
      if(captain)definition.contract.rivals=true;
      definition.closingHails={success:{speaker:portVoice,text:contractLine('siteThanks',job,{port:portVoice,work:values.work}),systemId:workSystem}};
    }
    if(twist)addTwist(definition,twist,{nodeId:'intercept',group:'toll-collectors',systemId:workSystem,points:site.points,job,gang,port:portVoice});
    if(haulers){
      definition.stakes='Destroy the marked ships. Losing a freighter does not fail the contract, but each one saved pays a bonus. Combat can destroy your ship.';
      definition.rewards.perSurvivor={group:'haulers',noun:'freighter',credits:SURVIVOR_CREDITS};
      definition.closingHails={success:{speaker:lead,speakerGroup:'haulers',text:contractLine('haulerThanks',job,{ship:lead},{ships:haulers.map(ship=>ship.name)}),systemId:workSystem}};
    }
  }else if(template==='convoy'){
    convoy=convoyRoute(systemId,value,year);
    if(!convoy)return null;
    const path=convoy.path,destName=systemNames[convoy.port.systemId]??convoy.port.systemId;
    jumps=path.length-1;riskSystems=path;
    // Raiders meet the freighters in every system after the first, and once more at the rendezvous. One pack at a time, so a beginner never faces a crowd.
    const pack=(group,index,position)=>({type:'spawn',group,systemId:path[index],position,
      ships:[{hullId:'starfury',name:'Ambush fighter',role:'attacker',count:1,...(group!=='ambush1'&&{tierShift:-1})}],attackGroup:'relief',attackPattern:'split',escortGraceSeconds:RAIDER_HOLD,formation:'loose',hostile:true});
    const ambush=(index,{ambushAt})=>index?[pack('ambush'+index,index,ambushAt)]:[];
    const waves=(index,{destination,systemId:where})=>index<path.length-1?[]:[{after:SECOND_WAVE,effects:[pack('ambush'+index+'b',index,waveAmbushPoint(destination,where))],
      hail:{speaker:'Port control',text:'Port control to escort. More raiders on our scope, and they are heading for your '+(ships.length>1?'freighters':'freighter')+'. No berth opens until they are gone.',systemId:where}}];
    const ships=own?[{hullId:'cargo',name:qualification?.freighter??'Dispatch relief freighter',role:'convoy'}]:contractFreighters(job,convoySize(job),peoples(...path));
    const shipName=ships[0].name,start=convoyStart(systemId,job),end=convoyEnd(path.at(-1)),many=ships.length>1;
    text=words('convoy',{dest:destName,ship:shipName},{dest:convoy.port.systemId});
    const leg=escortAcrossGates({prefix:'leg',group:'relief',ships,path,start,destination:end,joinSeconds:flightDistance(systemId,from,start)/FAIR_PACE,ambush,waves,systemName:id=>systemNames[id]??id,
      hails:[{id:'approach',speaker:shipName,text:text?contractLine('convoyCall',job,{ship:shipName,dest:destName},{ships:[shipName]}):'Escort, we are booked through '+jumps+(jumps===1?' gate':' gates')+' to '+destName+'. Stay on my wing. I will wait at each gate and go through when you jump. Raiders may split between us and your wing.',systemId,trigger:{kind:'proximity',group:'relief',distance:1800}}]});
    leg.nodes.leg1.hails=[...(leg.nodes.leg1.hails??[]),tauntHail(job,'ambush1',path[1],gang)];
    Object.assign(work,{escortMetres:contractDistance(path,start,end,leg.stops),escortPace:leg.pace,waitSeconds:leg.waitSeconds,fights:leg.fights});
    definition={...common,id,title:'Escort a freighter to '+destName,premise:'A relief skipper has a run through '+jumps+(jumps===1?' gate':' gates')+' to '+destName+' and asks for protection.',
      stakes:(many?'Keep at least one freighter alive to the rendezvous. They hold at each gate. When all of them are there, jump, and they go through with you.':'Keep the freighter alive to the rendezvous. It holds at each gate until you jump, then goes through with you.')+(Object.keys(leg.stops).length?' On the way there is a short stop at a station. You don’t have to dock.':'')+' Expect raiders in every system after the first. The '+(many?'freighters':'freighter')+' will not survive them without you. The port opens no berth while raiders are about. The contract fails when the time runs out. Payment follows actual arrival.',start:leg.start,rewards:{credits:0},nodes:leg.nodes};
    definition.contract.effect={type:'security',systemId:path[1],level:1};
    definition.contract.workSystemId=path[1];
    definition.contract.destinationId=convoy.port.systemId;
    if(many)definition.rewards.perSurvivor={group:'relief',noun:'freighter',credits:SURVIVOR_CREDITS,beyond:1};
  }else if(template==='recovery'){
    // The tender waits at the station approach for a berth while the accomplices are about.
    const tender={hullId:'cargo',name:'Recovery witness tender',role:'convoy'},end=convoyEnd(systemId);
    definition={...common,id,title:'An engine that can be replaced',premise:'A named hijacker must be stopped without destroying a stolen civilian hull.',
      stakes:'Disable the marked ship, escort the civilian witness tender back, then dock to file the recovery. Destroying the target or losing the tender fails. Surviving boardable ships retain their ordinary loot.',start:'disable',rewards:{credits:0},
      nodes:{disable:{title:'Disable the stolen ship',alert:'Four minutes. Destroying the stolen ship fails the contract.',text:'Take down its shields and armor, then cease fire when its engines fail.',
        enter:[{type:'spawn',group:'hijacker',systemId,position:site.points.hijacker,ships:[{hullId:'cargo',name:'Hijacked Dispatch Two',role:'attacker',tier:'green'}],formation:'line',hostile:true}],
        objective:{type:'disable',group:'hijacker'},timeout:240,onFailure:'failure',onSuccess:'cover'},
      cover:{hails:[{id:'approach',speaker:'Recovery witness tender',text:'Escort, we have the identification. We’re proceeding to the station approach.',systemId,trigger:{kind:'proximity',group:'witness-tender',distance:1800}}],title:'Protect the witness tender',text:'The civilian identification crew has witnessed the disabled hull. Their tender must reach the station approach alive; stay within escort range.',
        enter:[{type:'spawn',group:'witness-tender',systemId,position:site.points.tender,ships:[tender],formation:'convoy',hostile:false,route:{destination:end,stop:berthWait('ambush',end)}},
          {type:'spawn',group:'ambush',systemId,position:site.points.ambush,ships:[{hullId:'starfury',name:'Hijacker accomplice',role:'attacker',count:1+(value%100<Math.min(80,50+war*10)?1:0)}],hostile:true,attackGroup:'witness-tender',escortGraceSeconds:RAIDER_HOLD}],
        objective:{type:'escort',group:'witness-tender',systemId,destination:end,radius:160,minSurvivors:1},timeout:540,onFailure:'failure',onSuccess:'file'},
      file:{title:'File the witnessed recovery',text:'Dock at the issuing station. The tender’s surviving identification crew can support the recovery record.',objective:{type:'dock',systemId,portId},onSuccess:'success'}}};
    definition.contract.effect={type:'security',systemId,level:1};
    definition.contract.workSystemId=systemId;
  }else if(template==='delivery'){
    // One or (one time in four) two jumps away; a neighbour is the fallback.
    const farPorts=value%4===0?[...systemsAtJumps(systemId,2)].flatMap(([id,path])=>contractPorts.filter(candidate=>candidate.systemId===id&&tradeOpen(id,year)).map(candidate=>({candidate,path}))):[];
    const nearPorts=near.flatMap(other=>contractPorts.filter(candidate=>candidate.systemId===other)).map(candidate=>({candidate,path:[systemId,candidate.systemId]}));
    const chosen=(farPorts.length?farPorts:nearPorts)[(value>>>7)%Math.max(1,(farPorts.length?farPorts:nearPorts).length)];
    const other=chosen?.candidate??contractPorts.find(candidate=>candidate.systemId===systemId&&candidate.id!==portId);
    if(!other)return null;
    jumps=chosen?chosen.path.length-1:0;riskSystems=chosen?chosen.path:[systemId];
    text=words('delivery',{dest:systemNames[other.systemId]??other.systemId},{dest:other.systemId,work:systemId});
    const freightName=qualification?.cargo??text?.cargo??'Workshop pump',parcel=qualification?'relief stores':text?'shipment':'pump';
    Object.assign(work,{metres:contractDistance(riskSystems,from,portPoint(other.systemId,other.id)),fights:0,docks:1});
    definition={...common,id,title:'A replacement pump before the next shift',premise:'A workshop has paid for a pump. It needs a pilot who can carry the actual package.',
      stakes:'Reserve two hold units. The shipment can be lost with your ship. Payment follows docking at the receiving berth.',
      start:'carry',rewards:{credits:0},nodes:{carry:{title:'Carry the '+parcel+' to the receiving berth',alert:'Ten minutes to dock. Losing your ship loses the '+(qualification?'stores':parcel)+' and fails the contract.',text:qualification?'The sealed relief stores are in your hold. Dock at the declared berth to hand them over.':text?'The shipment is in your hold. Fly the declared route and dock to hand it over.':'The sealed workshop pump is in your hold. Fly the declared route and dock to hand it over.',
        enter:[{type:'cargo',id:'dispatch-pump',name:freightName,quantity:2}],
        objective:{type:'deliver',cargo:'dispatch-pump',systemId:other.systemId,portId:other.id},onSuccess:'success',onFailure:'failure',timeout:600}}};
    definition.contract.effect={type:'price',systemId:other.systemId,commodityId:'machine-spares',commodityName:commodities.goods['machine-spares'].name.toLowerCase(),multiplier:.9};
    definition.contract.workSystemId=other.systemId;
  }else if(template==='observation'){
    const farSide=site.id==='planet-far-side';
    text=words('observation');Object.assign(work,{fights:0,looks:1});
    definition={...common,id,title:'One careful look beyond the traffic lane',premise:'A survey crew wants an unfamiliar contact observed from a safe standoff.',
      stakes:farSide?'No fight is planned. Complete the five-second standoff observation; a closer visual pass is optional and does not change the payment.':'No fight is planned. Keep an observation stable for five seconds. No boarding or destruction is requested.',
      start:'observe',rewards:{credits:0},nodes:{observe:{title:'Observe the distant contact',alert:'Ten minutes to finish the observation, or the contract fails.',text:farSide?'Fly around the planet to the marked contact on the far side. Complete the required five-second observation from within 1 km at 100 m/s or slower. Optional: before completing it, make a close pass at about 450 m from the contact on the open-space side. The contact holds at the marked site; you can skip the pass and still earn the contract payment.':'Fly to the marked contact ('+siteName+'). Observe it from standoff range. You may leave if it becomes dangerous.',
        enter:[{type:'spawn',group:'unfamiliar-contact',systemId:workSystem,position:site.position,ships:[{hullId:year>=2261?'cargo':'shadow-scout',name:year>=2261?'Distant survey freighter':'Unidentified distant contact',role:'survey-contact'}],hostile:false,formation:'loose'}],
        objective:{type:'scan',group:'unfamiliar-contact',systemId:workSystem,radius:1000,duration:5,maxSpeed:100},
        ...(farSide&&{events:[{id:'close-pass',after:0,trigger:{kind:'proximity',group:'unfamiliar-contact',distance:1500},effects:[],hail:{speaker:'Survey desk',text:'Survey desk to pilot. We can use a scan from a kilometre out. If you’ve got a clear approach, come in to about 450 metres for a visual before you send it.',systemId:workSystem}}],
          optional:{id:'close-pass',label:'Make a close visual pass (about 450 m)',objective:{type:'travel',systemId:workSystem,position:site.position,radius:450}}}),
        timeout:600,onFailure:'failure',onSuccess:'success'}}};
  }else if(template==='supply'){
    // Owner report 2026-11-27: an order for goods this port's own trading post sells was filled by buying them at the counter.
    // A purchase order may only ask for what the issuing port cannot sell: mined ore, or a regional specialty sold elsewhere.
    const goods=supplyCandidates(port,year);
    const short=state.shortage.map(row=>goods.find(entry=>entry[0]===row.id)).find(Boolean);
    const [goodsId,lots]=relief?[relief.commodityId,[relief.quantity]]:short??goods[(value>>>9)%goods.length];
    const units=lots[(value>>>13)%lots.length],goodsName=goodsText(goodsId);
    if(!relief){
      text=words('supply',{goods:goodsName,order:orderText(goodsId,units)},{goods:goodsId,work:systemId});
      goodsCost=supplyCost(port,goodsId,units,{year,flags});
      const trips=2*goodsCost.jumps;// there and back
      Object.assign(work,{metres:goodsCost.jumps?2*flightDistance(systemId,from,gatePoint(systemId)):0,jumps:trips,fights:0,docks:goodsCost.jumps?2:1,mined:goodsId==='ore'?units:0});
    }
    const order=orderText(goodsId,units);
    definition={...common,id,title:(relief?'Emergency supply of ':'A purchase order for ')+goodsName,
      premise:relief?'The local shortage has prompted an emergency purchase order.':'The purchasing desk here has an order it cannot fill from local stock and pays any pilot who brings the goods.',
      stakes:'Deliver and consume '+units+' units of '+goodsName+' at this berth within 30 minutes, time spent docked included. One pilot must carry the full amount in their own hold. '+(relief?'Buy the goods in another system.':goodsId==='ore'?'Mine the ore from asteroids or trade for it: no trading post sells it.':'Buying or trade are both acceptable.')+' No planned combat.',
      start:'supply',rewards:{credits:0},nodes:{supply:{title:'Fill the purchase order',alert:'Bring '+order+' to '+port.name+' within 30 minutes. The clock runs while you’re docked.',text:'Bring '+order+' to '+port.name+' and dock. The goods are handed over when you dock.',
        objective:{type:'supply',commodityId:goodsId,quantity:units,systemId,portId},timeout:1800,onSuccess:'success',onFailure:'failure'}}};
    if(relief)definition.contract.reliefIncidentId=relief.incidentId;
    else if(goodsId!=='ore')definition.contract.effect={type:'price',systemId,commodityId:goodsId,commodityName:goodsName,multiplier:.85};
    definition.contract.workSystemId=systemId;
  }
  const risk=routeRisk(riskSystems,year,flags,issuer);
  const minutes=expectedMinutes({jumps,...work});
  definition.rewards.credits=contractPay(template,{minutes,jumps,war:risk.war,piracy:risk.piracy,frontier:state.frontier,goods:goodsCost,
    base:relief?definition.nodes.supply.objective.quantity*relief.unitPay:undefined});
  if(!relief)definition.contract.minutes=minutes;
  if(gang)Object.assign(definition.contract,{gang,...(captain&&{captain})});
  const topic=own&&!text?null:contractTopic(text?.topic,facts);
  if(topic)definition.contract.topic=topic;
  if(text){
    definition.title=text.title;definition.premise=text.premise;definition.contract.job=text.job;
    // The words for the levels at which the captain flies with the pack. An escort stays an escort: its card adds a warning.
    const wanted=template==='intercept'&&captain&&words('bounty');
    if(wanted)definition.contract.bounty={title:wanted.title,premise:wanted.premise,job:jobLine(wanted.job,definition.contract.site),...(wanted.topic&&{topic:contractTopic(wanted.topic,facts)})};
    else if(template==='convoy')definition.contract.bounty={title:text.title,premise:text.premise,job:jobLine(text.job+' A wanted captain hunts on this route.')};
  }
  Object.assign(definition.contract,{jumps,route:convoy?convoy.path:riskSystems,risk:risk.note});
  if(template==='strike'||state.enemy)definition.contract.enemy=state.enemy;
  definition.contract.issuerName=issuer.name;
  // Combat work scales its opposition and pay with the pilot's combat rank (combat-rank-scaling.mjs).
  if(['intercept','strike','favour','convoy','recovery'].includes(template))definition.contract.rankScaled=true;
  definition.contract.variant=template;
  if(!definition.contract.effect)delete definition.contract.effect;
  if(template==='favour'){
    const giver=jobGiver(port);
    definition.requirements={...definition.requirements,contractWork:{issuer:issuer.id,min:CONTRACTS_MIN_FOR_FAVOUR}};
    definition.offer={systemId,portId,by:giver,approach:'person'};
    definition.contract.favour=true;definition.contact={...contact,name:giver,role:'Local contact'};
    definition.version=11;
    definition.rewards={...definition.rewards,rewardFamily:'mixed',odds:{Regular:55,Rare:40,Unique:5}};
  }
  if(qualification){
    const {dealer,level,title,premise,resistance}=qualification;
    definition.title=title;
    definition.premise=premise;
    definition.contact={...contact,name:dealer.officer,role:resistance?'Resistance liaison':'Naval liaison'};
    definition.offer={systemId,portId,by:dealer.officer,approach:'person'};
    definition.requirements.standing={faction:dealer.faction,min:qualification.standing};
    definition.contract.favour=true;
    definition.contract.navalQualification=level;
    definition.rewards.licenses=[{vendor:dealer.vendor,level}];
  }
  return finish(definition,{qualification,relief,portId,systemId});
}
function finish(definition,{qualification,relief,portId,systemId}={}){
  const finished=applyGeneratedCoopPolicy(definition);
  finished.concurrencyKey=qualification?'naval:'+portId+':'+qualification.level:relief?'relief:'+systemId+':'+relief.commodityId:'work:'+finished.id;
  finished.brief=contractBrief(finished);
  if(qualification){
    const licence=navalLicenceLabel(finished.rewards.licenses[0]);
    finished.brief.job=sentence(qualification.premise);
    finished.brief.success=sentence(finished.brief.success+' Earn the '+licence+'.');
  }
  return finished;
}

// An operation: three fights in a row against one gang, in one or two systems (contract-twists.mjs operationPlan). It is drawn by its own roll and
// comes after the port's other postings, so it moves none of them.
export const OPERATION_CHANCE=.45,OPERATION_LEVEL=3;
function buildOperation(port,issuer,state,epoch,seed,year,flags){
  const systemId=port.systemId,portId=port.id,key=seed+':'+portId,job=key+':'+epoch+':operation';
  if(seedRoll(job)>=OPERATION_CHANCE)return null;
  const near=(neighbors[systemId]??[]).filter(id=>tradeOpen(id,year)&&contractPorts.some(other=>other.systemId===id));
  const second=near.length&&seedRoll(job+':second')<.5?near[seedHash(job+':where')%near.length]:systemId,systems=[systemId,second,second];
  const gang=contractGang({key:key+':operation',epoch,systemId:second,year,culture:systemProfiles[second]?.culture}),captain=contractCaptain({key:key+':operation',epoch});
  const sites=[];
  for(const [i,where] of systems.entries()){
    const site=contractSite(where,i?'lair':'shakedown',job+':'+i,i===1?twistOffsets('caller'):{});
    if(!site)return null;
    sites.push(site);
  }
  const from=[portPoint(systemId,portId),...sites.map(site=>site.position)],total={metres:0,jumps:0};
  const stages=systems.map((where,i)=>{
    const before=i?systems[i-1]:systemId,path=before===where?[where]:[before,where],metres=contractDistance(path,from[i],sites[i].position),jumps=path.length-1;
    total.metres+=metres;total.jumps+=jumps;
    // Twice the way: there is time to go back to a berth for repairs between two fights.
    const timeout=fairTimeout({metres:metres*(i?2:1),jumps:jumps*(i?2:1),task:300,least:600});
    return {systemId:where,site:sites[i],timeout,time:minuteWords(timeout).toLowerCase()};
  });
  const here=systemNames[systemId]??systemId,work=systemNames[second]??second,voice=here+' control',facts={culture:issuer.culture,year,flags};
  const text=contractText('operation',{key,epoch,...facts,here:systemId,work:second,values:{here,work,gang:gang.name,captain:captain.name}});
  const riskSystems=[...new Set(systems)],risk=routeRisk(riskSystems,year,flags,issuer),minutes=expectedMinutes({...total,fights:3});
  const credits=contractPay('operation',{minutes,jumps:total.jumps,war:risk.war,piracy:risk.piracy,frontier:state.frontier});
  const fight=(stage,group,tierShift)=>({type:'spawn',group,systemId:stage.systemId,position:stage.site.position,ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',...(tierShift&&{tierShift})}],formation:'screen',hostile:true});
  const plan=operationPlan({stages,fight,job,gang,captain,port:voice,work,credits}),topic=contractTopic(text.topic,facts);
  const definition={id:'contract-operation-'+portId+'-'+epoch,version:1,kind:'contract',title:text.title,premise:text.premise,
    stakes:'Three fights in a row: a patrol, a hideout and a captain. There is time to dock and repair between them. Combat can destroy your ship.',
    contact:{name:issuer.name,role:'Contracts terminal',systemId,portId},requirements:{minYear:2258,maxYear:2262,contractLevel:OPERATION_LEVEL},start:'patrol',
    rewards:{credits,bonuses:plan.bonuses},nodes:plan.nodes,closingHails:{success:plan.closing},
    contract:{issuer:{id:issuer.id,name:issuer.name,standing:issuer.standing},port:portId,epoch,workSystemId:second,war:state.war,relationshipChapter:year-2257,job:text.job,...(topic&&{topic}),
      effect:{type:'security',systemId:second,level:1},minutes,gang,captain,jumps:total.jumps,route:riskSystems,risk:risk.note,issuerName:issuer.name,
      rankScaled:true,variedPacks:true,captainLed:true,sureGear:true,variant:'operation'}};
  addTwist(definition,'caller',{nodeId:'hideout',group:'hideout-flight',systemId:second,points:sites[1].points,job,gang,port:voice,shift:-4,pays:false});
  return finish(definition,{portId});
}

// Defence of a settlement on a planet in this system or the next (contract-defence.mjs). Drawn by its own roll, after the port's other postings.
export const DEFENCE_CHANCE=.4;
function buildDefence(port,issuer,state,epoch,seed,year,flags,graph){
  const systemId=port.systemId,portId=port.id,key=seed+':'+portId,job=key+':'+epoch+':defence';
  if(seedRoll(job)>=DEFENCE_CHANCE)return null;
  const targets=defendablePorts(graph,[systemId,...(neighbors[systemId]??[])].filter(id=>tradeOpen(id,year)));
  if(!targets.length)return null;
  const target=targets[seedHash(job+':where')%targets.length],plan=defencePlan(graph,target,job),work=plan.systemId,route=work===systemId?[systemId]:[systemId,work],jumps=route.length-1;
  const gang=contractGang({key:key+':defence',epoch,systemId:work,year,culture:systemProfiles[work]?.culture}),metres=contractDistance(route,portPoint(systemId,portId),plan.position);
  const facts={culture:issuer.culture,year,flags},voice=systemNames[systemId]+' control',values={here:systemNames[systemId],work:systemNames[work],place:plan.place,gang:gang.name};
  const text=contractText('defence',{key,epoch,...facts,here:systemId,work,values}),topic=contractTopic(text.topic,facts),risk=routeRisk(route,year,flags,issuer);
  const minutes=expectedMinutes({metres,jumps,fights:1}),timeout=fairTimeout({metres,jumps,task:210,least:jumps?360:300}),caller=plan.place[0].toUpperCase()+plan.place.slice(1);
  const call=kind=>({speaker:caller,text:contractLine(kind,job,{place:plan.place}),systemId:work});
  return finish({id:'contract-defence-'+portId+'-'+epoch,version:1,kind:'contract',title:text.title,premise:text.premise,
    stakes:'Destroy the raiders. Each building that still stands pays a bonus. A building that is lost stays a ruin until somebody brings what it takes to rebuild it.',
    contact:{name:issuer.name,role:'Contracts terminal',systemId,portId},requirements:{minYear:2258,maxYear:2262},start:'defend',
    rewards:{credits:contractPay('defence',{minutes,jumps,war:risk.war,piracy:risk.piracy,frontier:state.frontier}),perSurvivor:{group:'buildings',noun:'building',credits:BUILDING_CREDITS}},
    nodes:{defend:{title:'Defend '+plan.place,instruction:'Fly down to '+plan.place+' and destroy the raiders before they burn it.',
      text:'Raiders are coming down on '+plan.place+'. Destroy them. They are after '+plan.names[0]+', '+plan.names[1]+' and '+plan.names[2]+'.',
      alert:'Every building that burns stays a ruin until it is rebuilt.',
      enter:[...plan.wards,{type:'spawn',group:'raiders',systemId:work,position:plan.position,ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker'}],formation:'screen',hostile:true,attackGroup:'buildings',attackPattern:'split',escortGraceSeconds:12}],
      events:[{id:'attack',after:0,trigger:{kind:'proximity',group:'buildings',distance:DEFENCE_WAKES},effects:[],hail:call('defenceCall')},
        {id:'first-lost',after:0,trigger:{kind:'down',group:'buildings',losses:1},effects:[],hail:call('defenceLost')}],
      hails:[tauntHail(job,'raiders',work,gang)],
      objective:{type:'destroy',group:'raiders'},failWhen:{groupDestroyed:'buildings'},timeout,onSuccess:'success',onFailure:'failure'}},
    closingHails:{success:call('defenceThanks')},
    contract:{issuer:{id:issuer.id,name:issuer.name,standing:issuer.standing},port:portId,epoch,workSystemId:work,war:state.war,relationshipChapter:year-2257,job:text.job,...(topic&&{topic}),
      effect:{type:'security',systemId:work,level:1},minutes,gang,jumps,route,risk:risk.note,issuerName:issuer.name,rankScaled:true,variedPacks:true,variant:'defence'}},{portId});
}

// All offers for one contract epoch: for every port with a market, 3-5 postings drawn from its system's live state, now and then an operation, plus one favour
// contract that only a pilot with three completed contracts for that issuer can accept (offered by a named resident of the venue).
export const generateMissionContracts=(seed,year,epoch,context)=>[...missionContractBatches(seed,year,epoch,context)].flat();
/** The same offers, one port at a time, for a caller that spreads the work over several ticks. */
export function* missionContractBatches(seed,year=2258,epoch=0,{flags={},graph}={}){
  const reliefByPort=new Map(emergencySupplyOrders(graph).map(row=>[row.portId,row]));
  const opened=graph?waitingPorts.filter(port=>openPort(port,groundLookOf(graph,port.systemId)).services.missions):[];
  for(const port of [...contractPorts,...opened]){
    if(!tradeOpen(port.systemId,year))continue;
    const out=[];
    const issuer=contractIssuer(port,{year,flags}),state=systemState(port.systemId,year,flags,issuer),value=hash(seed+':'+epoch+':'+port.id);
    const relief=reliefByPort.get(port.id),boardState=relief?{...state,relief}:state;
    for(const template of pickTemplates(port,boardState,value)){
      const definition=build(port,issuer,boardState,template,epoch,seed,year,flags);
      if(definition)out.push(definition);
    }
    const operation=buildOperation(port,issuer,state,epoch,seed,year,flags);
    if(operation)out.push(operation);
    const defence=graph&&buildDefence(port,issuer,state,epoch,seed,year,flags,graph);
    if(defence)out.push(defence);
    const favour=build(port,issuer,state,'favour',epoch,seed,year,flags);
    if(favour)out.push(favour);
    const dealer=navalDealer(port.id);
    if(dealer){
      const {resistance}=navalDealerEra(port.id,{year,flags});
      for(const [key,offer] of Object.entries(dealer.qualifications)){
        const level=Number(key),standing=dealer.hulls.find(([licence])=>licence===level)[1];
        const qualification={...offer,dealer,level,standing,resistance,premise:resistance?offer.resistancePremise:offer.premise};
        const definition=build(port,issuer,state,offer.template,epoch,seed,year,flags,qualification);
        if(definition)out.push(definition);
      }
    }
    for(const [id,program] of Object.entries(contactPrograms)){
      if(program.portId!==port.id)continue;
      const privateOffer=build(port,issuer,state,program.family,epoch,seed,year,flags,undefined,true);
      if(!privateOffer)continue;
      privateOffer.id=`contract-${program.family}-${port.id}-${epoch}-private`;
      privateOffer.concurrencyKey='contact-work:'+id;
      privateOffer.title=program.work;
      privateOffer.contact={...privateOffer.contact,name:program.giver,role:'Local contact'};
      privateOffer.offer={systemId:port.systemId,portId:port.id,by:program.giver,approach:'person'};
      Object.assign(privateOffer.contract,{favour:true,relationship:id,relationshipChapter:year-2257});
      const node=privateOffer.nodes[privateOffer.start],own=program.words?.[node.objective.commodityId];
      if(own){
        privateOffer.premise=own.premise;node.title=program.work;node.text=own.text;
        privateOffer.contract.job=own.job.replace('{n}',node.objective.quantity);
        privateOffer.closingHails={success:{...own.thanks,systemId:port.systemId}};
        privateOffer.brief=contractBrief(privateOffer);
      }
      out.push(privateOffer);
    }
    yield out;
  }
}

export {recordContractWork,contractsDone} from './local-effects.mjs';
