// What can happen in a raider contract after the first pass, and the operation: three linked fights in one contract.
// Everything here is ordinary mission data (events, hails, branches, a choice, a dock objective with `orLeave`, rewards.bonuses), so it runs on the shared mission engine and is
// stored with the run. A twist never decides the contract: leave it alone and the marked flight alone still earns the full pay.
import {contractLine} from './contract-variety.mjs';
import {flightDistance,gatePoint,missionWorld} from './mission-routes.mjs';
import {seedOrder,seedRoll} from './seed-roll.mjs';

export const TWIST_CHANCE=.75;
export const TWISTS=Object.freeze({runner:1,surrender:1,caller:1,heavier:1});
/** The twist of this posting, or null (about one time in four). */
export const twistOf=job=>seedRoll(job+':twist')<TWIST_CHANCE?seedOrder(TWISTS,job+':twist-kind')[0]:null;
// Where the extra ships wait, from the middle of the site. The site is chosen so that these points are clear as well.
export const twistOffsets=kind=>kind==='runner'?{runner:[260,120,-420]}:kind==='caller'?{caller:[-900,200,-700],arrivals:[1900,300,-1700]}:kind==='heavier'?{arrivals:[1900,300,-1700]}:{};

const CALL_SECONDS=75,CHOICE_SECONDS=60;
// Seconds between the last raider and the heavier ship. The slowest starter ship does about 300 m/s; the rest is for hearing the port out, turning and
// braking. The site is `metres` from the station or the gate, whichever is nearer, so nobody waits long at a near one.
const headStart=metres=>Math.ceil((20+metres/300)/5)*5;
const BONUS={runner:45,caller:40,mercy:40,kills:60,heavier:110};// credits at contract level 0
const down=group=>({groupDown:group}),left=group=>({groupDeparted:group});
const spawn=(group,systemId,position,ship,extra={})=>({type:'spawn',group,systemId,position,ships:[ship],formation:'loose',hostile:true,...extra});
const add=(node,key,...items)=>{node[key]=[...(node[key]??[]),...items];};
const bonus=(definition,...rows)=>add(definition.rewards,'bonuses',...rows);
// The ways home from a point: the nearest berth in the system, and how far the nearer of berth and gate is.
function wayHome(systemId,at){
  const [port]=missionWorld(systemId).sites.filter(site=>site.kind==='port').map(site=>({id:site.id,metres:flightDistance(systemId,at,[site.x,site.y,site.z])})).sort((a,b)=>a.metres-b.metres);
  return {portId:port.id,metres:Math.min(port.metres,flightDistance(systemId,at,gatePoint(systemId)))};
}
// A call sign the marked flight does not use (it counts from the front), and not one the gang is named after.
const raider=(gang,index)=>gang.calls.filter(name=>!gang.name.includes(name)).at(-1-index);

/** `at`: {nodeId, group (the marked flight), systemId, points, job, gang, port (who speaks for the port)}. */
const apply={
  // A courier breaks away with the gang's records. It can still be caught after the fight, or left alone.
  runner(definition,{nodeId,group,systemId,points,job,gang,port}){
    const node=definition.nodes[nodeId],say=(kind,values)=>({speaker:port,text:contractLine(kind,job,{port,gang:gang.name,...values}),systemId});
    add(node,'enter',spawn('runner',systemId,points.runner,{hullId:'salt-jackal',name:raider(gang,0),role:'courier',tier:'standard'},
      {hold:true,route:{destination:gatePoint(systemId),speed:150,independent:true,departs:true}}));
    add(node,'events',
      {id:'runner-breaks',after:0,unless:'runner-stopped',trigger:{kind:'damaged',group},effects:[{type:'release',groups:['runner']}],hail:say('runnerBreaks')},
      {id:'runner-stopped',after:0,trigger:{kind:'down',group:'runner'},effects:[],hail:say('runnerStopped')},
      {id:'runner-gone',after:0,trigger:{kind:'departed',group:'runner'},effects:[],hail:say('runnerGone')});
    add(node,'branches',{when:{not:{any:[down('runner'),left('runner')]}},next:'chase'});
    definition.nodes.chase={title:'Stop the courier, or let it go',alert:'The marked flight is down and your pay is safe. The courier is still running for the jumpgate. Stop it for a bonus.',
      text:'The contract is done. The courier with the records is still flying. Stop it for a bonus, or let it go.',
      events:[{id:'courier-stopped',after:0,trigger:{kind:'down',group:'runner'},effects:[],hail:say('runnerStopped')},{id:'courier-gone',after:0,trigger:{kind:'departed',group:'runner'},effects:[],hail:say('runnerGone')}],
      objective:{type:'down',group:'runner'},timeout:120,failureBranches:[{cause:'timeout',next:'success',turn:true}],onFailure:'success',onSuccess:'success'};
    bonus(definition,{when:down('runner'),credits:BONUS.runner,text:'The raiders’ records were recovered.'});
  },
  // A ship at the back calls for help. Silence it in time and nobody comes; it leaves once somebody has answered.
  caller(definition,{nodeId,group,systemId,points,job,gang,port,shift=-3,pays=true}){
    const node=definition.nodes[nodeId],ship=raider(gang,0),say=(kind,speaker=port)=>({speaker,text:contractLine(kind,job,{port,ship,seconds:String(CALL_SECONDS)}),systemId});
    add(node,'enter',spawn('caller',systemId,points.caller,{hullId:'salt-jackal',name:ship,role:'signal ship',tier:'standard'},{hold:true}));
    add(node,'events',
      {id:'calling',after:0,trigger:{kind:'proximity',group,distance:3000},effects:[],hail:say('callerSignals')},
      {id:'silenced',after:0,unless:'answered',trigger:{kind:'down',group:'caller'},effects:[],hail:say('callerSilenced')},
      {id:'answered',after:CALL_SECONDS,following:'calling',unless:'silenced',trigger:{kind:'elapsed'},
        effects:[spawn('reinforcements',systemId,points.arrivals,{hullId:'salt-jackal',name:'Raider',role:'attacker',tierShift:shift},{arrival:'vortex',awake:true,attackPattern:'intercept'}),{type:'jumpOut',group:'caller'}],
        hail:say('callerAnswered',raider(gang,1))});
    if(pays)bonus(definition,{when:down('caller'),credits:BONUS.caller,text:'The call for help was cut off.'});
  },
  // Hurt raiders offer their cargo for their lives. Refusing, or saying nothing, goes on with the fight.
  surrender(definition,{nodeId,group,systemId,job,port}){
    const node=definition.nodes[nodeId];
    add(node,'events',{id:'white-flag',after:0,trigger:{kind:'hull',group,fraction:.45},effects:[]});
    node.failWhen={eventFired:'white-flag'};node.failureBranches=[{cause:'condition',next:'offer',turn:true}];
    definition.nodes.offer={title:'The raiders want to give up',speaker:{name:'Raider lead',role:'Raider',channel:'message'},text:contractLine('surrender',job),
      enter:[{type:'ceaseFire',groups:[group]}],objective:{type:'choice'},
      choices:[{id:'accept',label:'Let them go',consequence:'The raiders leave their cargo and go. The port pays you a bonus for it.',effects:[],next:'success'},
        {id:'refuse',label:'Refuse',consequence:'The raiders fight on. The port pays a bonus if none of them escapes.',effects:[],next:'finish'}],
      timeout:CHOICE_SECONDS,failWhen:down(group),failureBranches:[{cause:'condition',next:'success',turn:true},{cause:'timeout',next:'finish',turn:true}],onFailure:'finish'};
    definition.nodes.finish={title:'Finish the marked flight',alert:'The raiders are fighting again. Destroy the rest of the marked flight. The port pays a bonus if none of them escape.',
      text:'The raiders are fighting again. Destroy what is left of the marked flight.',enter:[{type:'release',groups:[group],resume:true}],objective:{type:'destroy',group},timeout:240,
      failureBranches:[{cause:'timeout',next:'success',turn:true},{cause:'objective',next:'success',turn:true}],onFailure:'success',onSuccess:'success'};
    bonus(definition,{when:{all:[{visited:'offer'},{not:{any:[{visited:'finish'},down(group)]}}]},credits:BONUS.mercy,text:'The raiders left their cargo and went.'},
      {when:{all:[{visited:'finish'},down(group)]},credits:BONUS.kills,text:'None of the raiders got away.'});
  },
  // Something heavier is on its way. The pay is already earned: the pilot docks or jumps out to go home with it, or stays and fights for more.
  heavier(definition,{nodeId,group,systemId,points,job,gang,port}){
    const node=definition.nodes[nodeId],ship=gang.frigates.filter(name=>!gang.name.includes(name)).at(-1),say=(kind,speaker)=>({speaker,text:contractLine(kind,job,{port,ship}),systemId});
    add(node,'events',{id:'heavier-called',after:0,trigger:{kind:'damaged',group},effects:[],hail:{...say('heavyComing','Raider lead'),speakerGroup:group}});
    add(node,'branches',{when:{any:[down(group),left(group)]},next:'warned'});
    const {portId,metres}=wayHome(systemId,node.enter.find(effect=>effect.group===group).position),home={type:'dock',systemId,portId,orLeave:true};
    definition.nodes.warned={title:'A heavier ship is coming',clockLabel:'It arrives in',alert:'Your pay is safe. Dock or leave through the jumpgate to finish the contract. Stay and destroy '+ship+' for a bonus.',
      text:'The marked flight is gone and your pay is safe. Dock at any station or leave through the jumpgate, and the contract ends there. If you stay, '+ship+' will come for you.',
      hails:[{id:'backup',...say('heavyWarning',port),trigger:{kind:'presence'}}],objective:home,timeout:headStart(metres),failureBranches:[{cause:'timeout',next:'heavier',turn:true}],onFailure:'heavier',onSuccess:'success'};
    definition.nodes.heavier={title:'Destroy the heavier ship, or leave',alert:ship+' is here. Destroy it for a bonus. Your pay is safe: dock or leave through the jumpgate at any time to finish the contract.',
      text:'The heavier ship has arrived. Destroy it for a bonus, or dock or leave through the jumpgate to finish the contract with your pay.',
      enter:[spawn('heavier',systemId,points.arrivals,{hullId:'thentus',name:ship,role:'attacker',tierShift:0,solo:true},{arrival:'vortex',awake:true,attackPattern:'intercept'})],
      objective:{type:'any',objectives:[{type:'destroy',group:'heavier'},home]},timeout:300,failureBranches:[{cause:'timeout',next:'success',turn:true},{cause:'objective',next:'success',turn:true}],onFailure:'success',onSuccess:'success'};
    bonus(definition,{when:down('heavier'),credits:BONUS.heavier,text:'The heavier raider ship was destroyed.'});
  }
};
export function addTwist(definition,kind,at){apply[kind](definition,at);definition.contract.twist=kind;return definition;}

/** The nodes, bonuses and hails of an operation: the patrol, the hideout, then the captain. `stages`: three {systemId, site, timeout, time (words)}. */
export function operationPlan({stages,fight,job,gang,captain,port,work,credits}){
  const say=(kind,values={})=>contractLine(kind,job,{port,captain:captain.name,gang:gang.name,work,...values});
  const checkpoint=(kind,stage)=>({id:'checkpoint',speaker:port,text:say(kind,{minutes:stage.time}),systemId:stage.systemId,trigger:{kind:'presence'}});
  const taunt=(stage,group,text,speaker='Raider lead')=>({id:'raiders',speaker,speakerGroup:group,text,systemId:stage.systemId,trigger:{kind:'proximity',group,distance:2800}});
  const [patrol,hideout,last]=stages,alert=stage=>stage.time[0].toUpperCase()+stage.time.slice(1)+' for this fight, repairs included, or the operation ends here. You keep the pay for the parts you finished.';
  const nodes={
    patrol:{title:'First: the patrol',alert:alert(patrol),text:'Fly to the marked patrol ('+patrol.site.name.toLowerCase()+') and destroy it.',hails:[checkpoint('operationStart',patrol),taunt(patrol,'patrol',contractLine('raiderTaunt',job,{},{gang:gang.id}))],
      enter:[fight(patrol,'patrol',-2)],objective:{type:'destroy',group:'patrol'},timeout:patrol.timeout,onFailure:'failure',onSuccess:'hideout'},
    hideout:{title:'Second: the hideout',alert:alert(hideout),text:'The patrol is down. Dock and repair if you need to, then fly to the hideout ('+hideout.site.name.toLowerCase()+') and destroy the marked guards.',hails:[checkpoint('operationHideout',hideout)],
      enter:[fight(hideout,'hideout-flight',-1)],objective:{type:'destroy',group:'hideout-flight'},timeout:hideout.timeout,onFailure:'failure',onSuccess:'captain'},
    captain:{title:'Third: the captain',alert:alert(last),text:'The hideout is gone. Repair if you need to, then find '+captain.name+' ('+last.site.name.toLowerCase()+') and destroy the whole flight.',
      hails:[checkpoint('operationCaptain',last),taunt(last,'captain-flight',captain.taunt,captain.name+' · '+captain.ship)],
      enter:[fight(last,'captain-flight')],objective:{type:'destroy',group:'captain-flight'},timeout:last.timeout,onFailure:'failure',onSuccess:'success'}};
  // Ending early still pays for the fights that were won.
  const part=share=>Math.max(5,Math.round(credits*share/5)*5);
  const bonuses=[{when:down('patrol'),credits:part(.2),text:'The patrol was destroyed.',on:'failure'},{when:down('hideout-flight'),credits:part(.3),text:'The hideout was destroyed.',on:'failure'}];
  return {nodes,bonuses,closing:{speaker:port,text:say('operationThanks'),systemId:last.systemId}};
}
