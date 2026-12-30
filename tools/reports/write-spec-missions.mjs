// Writes Appendix B of the design spec: every story mission and side story, read from the mission definitions
// (content/missions/*.mjs), plus the data the generated contracts and the venue regulars read.
// Usage (from the repo root):  node tools/reports/write-spec-missions.mjs <output.md>
//
// Nothing may be dropped in silence. The data is read through `watch`, which notes every field and list entry that is read. After each
// mission `allRead` walks the raw data and throws on anything that was neither read nor named in SKIPPED below. An unknown effect,
// objective, trigger or condition throws too. So a new field in the content stops this script until it is printed or skipped on purpose.
// No dates; the output is the same on every run.
import {hullName} from '../../packages/sim/ship-orders.mjs';
import {LURE_DEFAULTS} from '../../packages/sim/mission-lure.mjs';
import {departureGroups} from '../../packages/sim/mission-counter.mjs';
import {STANDOFF_DEFAULTS} from '../../packages/sim/mission-standoff.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';

const root=process.cwd();
const load=path=>import(pathToFileURL(resolve(root,path)).href);
const {missionDefinitions}=await load('content/missions/index.mjs');
const {systemNames,galaxyPorts}=await load('packages/sim/galaxy-sortie.mjs');
const {offerOf,sceneOf,openingOf,flightScene}=await load('packages/sim/mission-offers.mjs');
const {rewardFamilies,missionRewardOdds}=await load('packages/sim/loot-sources.mjs');
const {poolName}=await load('packages/sim/reward-pool.mjs');
const {poolValue}=await load('packages/sim/reward-draw.mjs');
const {contactById,accessZoneById}=await load('packages/sim/consequences.mjs');
const {contactPrograms}=await load('packages/sim/contact-confidence.mjs');
const {riskTexts}=await load('packages/sim/mission-brief.mjs');
const {wardGateHop}=await load('packages/sim/mission-scenarios.mjs');
const {getFittingOutfit}=await load('packages/sim/flight-content.mjs');
const word=await load('content/systems/venue-word.mjs');
const {whereIs}=await load('packages/sim/venue-word-where.mjs');
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const variety=await json('content/missions/contract-variety.json');
const commodities=await json('content/systems/commodities.json');
const regionalPorts=(await json('content/systems/regional-ports.json')).ports;
const seriesLines=(await json('content/consequences/canon-phrases.json')).phrases.map(row=>row.phrase);

const outPath=process.argv[2];
if(!outPath){console.error('usage: node write-spec-missions.mjs <output.md>');process.exit(2);}
const fail=text=>{throw Error('write-spec-missions: '+text);};

// ---------- fields left out on purpose: path in the definition, and why ----------
const SKIPPED=[
  [/^version$/,'bookkeeping: it rises with every content change'],
  [/^policyVersion$/,'always 2; the only co-op rules in use'],
  [/^rewards\.summary$/,'wording: says in words that the mission pays nothing'],
  [/^stakes$/,'wording: the offer’s sales line; its facts are on the Card, Requires and Rewards lines'],
  [/^resources$/,'derived: the engine works it out from the effects, conditions and berths printed here'],
  [/^nodes\.[^.]+\.choices\[\]\.id$/,'internal key; the option is named by its text'],
  [/^nodes\.[^.]+\.hails\[\]\.id$/,'internal key that makes a hail play once'],
  [/^nodes\.[^.]+\.optional\.id$/,'internal key; the objective is named by its label'],
  [/^nodes\.[^.]+\.events\[\]\.expect$/,'read only by the mission tests'],
  [/^premises\.[^.]+\[\]\.episode$/,'note for writers: the episode the row reflects; the game does not read it'],
  [/^(gangs|captains)\[\]\.episode$/,'note for writers: the episode the row reflects; the game does not read it'],
  [/^premises\.[^.]+\[\]\.job$/,'wording: it restates the task of its kind of contract, which section 11.10 gives'],
  [/^venueWord\[\]\.(text|why)$/,'wording: the teller’s speech; the gist printed is the Journal note'],
  [/^(venueWord|primers)\[\]\.ask$/,'wording of the pilot’s question'],
  [/^(venueWord|wordThreads\[\]\.chapters)\[\]\.tell\[\]\.(label|reply)$/,'wording of the button and of the taker’s thanks'],
  [/^wordThreads\[\]\.chapters\[\]\.done$/,'wording of the Journal line once the chapter is told'],
  [/^venueWord\[\]\.settle\.note$/,'wording: says whether the story proved true, which the table shows'],
];
const skippedUsed=new Set();

// ---------- reading with a record ----------
const readKeys=new WeakMap(),proxies=new WeakMap();
function watch(raw){
  if(!raw||typeof raw!=='object')return raw;
  if(proxies.has(raw))return proxies.get(raw);
  const seen=new Set();readKeys.set(raw,seen);
  const proxy=new Proxy(raw,{get(target,key,self){
    const value=Reflect.get(target,key,self);
    if(typeof key==='string'&&Object.hasOwn(target,key)&&key!=='length')seen.add(key);
    return value&&typeof value==='object'?watch(value):value;
  }});
  proxies.set(raw,proxy);
  return proxy;
}
function allRead(raw,label){
  const missed=new Set();
  findUnread(raw,'',missed);
  if(missed.size)fail(label+': nothing prints or skips '+[...missed].join(', '));
}
function findUnread(raw,path,missed){
  const seen=readKeys.get(raw)??new Set();
  for(const key of Object.keys(raw)){
    if(raw[key]===undefined)continue;
    const at=Array.isArray(raw)?path+'[]':path?path+'.'+key:key;
    const skip=SKIPPED.findIndex(([test])=>test.test(at));
    if(skip>=0){skippedUsed.add(skip);continue;}
    if(!seen.has(key)){missed.add(at);continue;}
    if(raw[key]&&typeof raw[key]==='object')findUnread(raw[key],at,missed);
  }
}

// ---------- small helpers ----------
const titles=new Map(missionDefinitions.map(m=>[m.id,m.title.replace(' · ',' ')]));
const missionName=id=>titles.get(id)??fail('unknown mission '+id);
const missionRef=id=>missionName(id).match(/^\d\.\d(?= )/)?.[0]??missionName(id);// a numbered mission is named by its number
const sys=id=>systemNames[id]??fail('unknown system '+id);
const portName=(system,id)=>id==='station'?'Babylon 5':id==='surface'?'Weather Station Kilo':(regionalPorts.find(p=>p.systemId===system&&p.id===id)??galaxyPorts.find(p=>p.id===id))?.name??fail('unknown port '+system+'/'+id);
const berth=(system,id)=>portName(system,id)+' ('+sys(system)+')';
const num=n=>String(Math.round(n*100)/100);
const signed=n=>(n>=0?'+':'−')+Math.abs(n);
const pos=p=>'('+p.map(v=>Math.round(v)||0).join(', ')+')';
const degrees=r=>Math.round(r*180/Math.PI)+'°';
const percent=f=>Math.round(f*100)+'%';
const list=(items,last='and')=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' '+last+' '+items.at(-1);
const cap=s=>s[0].toUpperCase()+s.slice(1);
const cell=s=>String(s).replace(/\|/g,'/').replace(/\s+/g,' ').trim();
const goods=id=>id==='ore'?'ore':commodities.goods[id]?.name??fail('unknown goods '+id);
const plural=(n,one)=>n+' '+one+(n===1?'':'s');
const pullMark=side=>side==='order'?'◇':side==='ambition'?'◆':fail('unknown pull side '+side);
const value=v=>typeof v==='string'?'“'+v+'”':String(v);

// Whole sentences from the start of a text: as many as fit in `max` characters, at least one, and no more once `enough` is reached.
// A sentence with a registered series line is left out (spec 3).
const plain=s=>s.toLowerCase().replace(/[’‘]/g,"'");
const series=seriesLines.map(plain);
function sentences(text){
  const all=String(text).replace(/\s+/g,' ').trim(),out=[];
  let from=0;
  for(const match of all.matchAll(/[.!?…]+[”’"')]*(?= |$)/g)){
    const end=match.index+match[0].length;
    if(/\b(?:Mr|Mrs|Ms|Dr|St|Lt|Cmdr|Capt|No)\.$/.test(all.slice(from,end)))continue;
    out.push(all.slice(from,end).trim());from=end;
  }
  if(from<all.length)out.push(all.slice(from).trim());
  return out.filter(Boolean);
}
const isSeries=s=>{const bare=plain(s).replace(/[“”"]/g,'').trim();return series.some(line=>bare.includes(line)||bare.length>9&&line.includes(bare));};
const stop=s=>/[.!?…][”’)]*$/.test(s)?s:s+'.';// one full stop, also after a quotation
function gist(text,max=240,enough=max){
  let out='';
  for(const s of sentences(text)){
    if(isSeries(s))continue;
    if(out&&(out.length>=enough||out.length+1+s.length>max))break;
    out+=(out?' ':'')+s;
  }
  if(!out)return 'a series line';
  const open=(out.match(/“/g)??[]).length-(out.match(/”/g)??[]).length;
  return open>0?out+'”':open<0?'“'+out:out;
}
const quote=(text,max=90)=>{const s=gist(text,max,20);return s==='a series line'||/^“/.test(s)&&/”$/.test(s)?s:'“'+s.replace(/“/g,'‘').replace(/”/g,'’')+'”';};

// ---------- conditions ----------
function pred(p,depth=0){
  const one=(key,text)=>{const keys=Object.keys(p);if(keys.length!==(key==='flag'?2:1))fail('condition with extra fields: '+keys);return text;};
  const group=(items,joiner)=>{const s=items.map(x=>pred(x,depth+1)).join(joiner);return depth&&items.length>1?'('+s+')':s;};
  // “Gone” is the usual pair: every ship destroyed or disabled, or one ship has left.
  const gone=x=>x.any?.length===2&&x.any[0].groupDown&&x.any[0].groupDown===x.any[1].groupDeparted?x.any[0].groupDown:null;
  if(p.all?.length===2&&p.all[0].resolved&&p.all[1].not?.completed===p.all[0].resolved)return one('all',missionRef(p.all[0].resolved)+' failed');
  if(p.all){
    const away=p.all.map(gone).filter(Boolean),rest=p.all.filter(x=>!gone(x));
    if(away.length<2)return one('all',group(p.all,' AND '));
    const text=groupsText(away)+' are each gone';
    return one('all',rest.length?'('+[...rest.map(x=>pred(x,depth+1)),text].join(' AND ')+')':text);
  }
  if(gone(p))return one('any',g(gone(p))+' is gone');
  if(p.any)return one('any',group(p.any,' OR '));
  if(p.not?.yearAtLeast)return one('not','before '+p.not.yearAtLeast);
  if(p.not?.battleBelow){const {side,fraction}=p.not.battleBelow;return one('not',(side==='allies'?'allied':'enemy')+' battle strength is '+percent(fraction)+' or more');}
  if(p.not)return one('not','NOT '+pred(p.not,depth+1));
  if(p.flag)return one('flag','`'+p.flag+'`'+(p.equals===true?'':' = '+value(p.equals)));
  if(p.word)return one('word','the pilot has heard `'+p.word+'`');
  if(p.wordTold){const {id,to}=p.wordTold;return one('wordTold','the pilot told `'+id+'`'+(to?' to '+to:''));}
  if(p.case){const {id,is,to}=p.case;if(to)return one('case','the pilot told '+to+' a wrong answer to the case `'+id+'`');return one('case',{right:'the pilot solved the case `'+id+'` at the first try',late:'the pilot solved the case `'+id+'` the hard way',solved:'the pilot solved the case `'+id+'`',missed:'the pilot gave a wrong answer to the case `'+id+'`',open:'the case `'+id+'` is open for the pilot'}[is]);}
  if(p.completed)return one('completed',missionRef(p.completed)+' succeeded');
  if(p.resolved)return one('resolved',missionRef(p.resolved)+' ended');
  if(p.yearAtLeast)return one('yearAtLeast','year '+p.yearAtLeast+' or later');
  if(p.eventFired)return one('eventFired','event `'+p.eventFired+'` has fired');
  if(p.cargoLost)return one('cargoLost','`'+p.cargoLost+'` went down with its carrier’s ship');
  if(p.cargoDetected)return one('cargoDetected','a scan of `'+p.cargoDetected+'` was finished');
  if(p.visited)return one('visited','step `'+p.visited+'` was entered');
  if(p.hailed)return one('hailed','the hail `'+p.hailed+'` was heard');
  if(p.optionalComplete)return one('optionalComplete',p.optionalComplete===true?'the optional objective is complete':'the optional objective `'+p.optionalComplete+'` was completed');
  if(p.groupDamaged)return one('groupDamaged','`'+p.groupDamaged+'` has taken damage');
  if(p.shipDisabled)return one('shipDisabled','ship '+p.shipDisabled.ship+' of `'+p.shipDisabled.group+'` disabled, not destroyed');
  if(p.groupDisabled)return one('groupDisabled','all of `'+p.groupDisabled+'` disabled');
  if(p.groupDestroyed)return one('groupDestroyed','all of `'+p.groupDestroyed+'` destroyed');
  if(p.groupDown)return one('groupDown','all of `'+p.groupDown+'` destroyed or disabled');
  if(p.groupDeparted)return one('groupDeparted','a ship of `'+p.groupDeparted+'` has left');
  if(p.groupArrived)return one('groupArrived','a ship of `'+p.groupArrived+'` has arrived');
  if(p.counter)return one('counter','the count `'+p.counter.id+'` is at least '+p.counter.atLeast);
  if(p.standoff)return one('standoff',p.standoff==='broken'?'the standoff has broken':p.standoff.calmed+' calling '+(p.standoff.calmed===1?'ship has':'ships have')+' been calmed');
  if(p.lured)return one('lured','every hunter still has a pilot in sight');
  if(p.gateHidden)return one('gateHidden','a planet hides the gate from every hunter');
  if(p.lureSpent)return one('lureSpent','every hunter is down and none is still to come');
  if(p.heardOut)return one('heardOut','every line said in turn has been heard and read');
  if(p.gridDown)return one('gridDown','the station’s defense grid is gone');
  if(p.groupExited){const {group:g,kind,min}=p.groupExited;return one('groupExited',(min?'at least '+min:'all')+' of `'+g+'` '+({gate:'left through the gate',jump:'left by jump point'}[kind]??fail('unknown exit '+kind)));}
  if(p.groupTargets){const {group:g,attackGroup}=p.groupTargets;return one('groupTargets','a ship of `'+g+'` is attacking `'+attackGroup+'`');}
  if(p.battleBelow){const {side,fraction}=p.battleBelow;return one('battleBelow',(side==='allies'?'allied':'enemy')+' battle strength below '+percent(fraction));}
  if(p.wardStrained){const w=p.wardStrained;return one('wardStrained',typeof w==='string'?'strain on `'+w+'` at its limit':'strain on `'+w.group+'` at '+percent(w.fraction??1)+' of its limit');}
  if(p.compact)return one('compact',p.compact==='none'?'the pilot has no compact':'the pilot holds the '+cap(p.compact)+' compact');
  if(p.flies)return one('flies','the pilot flies a '+(hullName(p.flies)??fail('hull '+p.flies)));
  if(p.commission)return one('commission',{open:'Delenn’s commission is still open to the pilot',held:'the pilot has a White Star, or has earned one',closed:'the pilot can no longer have a White Star'}[p.commission]??fail('commission '+p.commission));
  if(p.compactBroken)return one('compactBroken',p.compactBroken==='any'?'the pilot has broken a compact':'the pilot has broken or lost the '+cap(p.compactBroken)+' compact');
  if(p.pull){const {side,min}=p.pull;return one('pull',pullMark(side)+' pull '+min+' or more');}
  if(p.road)return one('road','trust with the hidden road '+[p.road.min!==undefined&&signed(p.road.min)+' or more',p.road.max!==undefined&&signed(p.road.max)+' or less'].filter(Boolean).join(' and '));
  if(p.pullLeads)return one('pullLeads',pullMark(p.pullLeads)+' pull leads or ties');
  if(p.contactFlag){const {id,key,equals}=p.contactFlag;return one('contactFlag','the record of '+(contactById(id)?.name??fail('contact '+id))+' has `'+key+'` = '+equals);}
  if(p.remembers){const {id,remember}=p.remembers;return one('remembers',(contactById(id)?.name??fail('contact '+id))+' remembers the pilot '+({'+':'well','-':'badly'}[remember]??fail('remember '+remember)));}
  return fail('unknown condition '+JSON.stringify(p));
}

// ---------- offer ----------
function requirementsOf(m){
  const r=m.requirements??{},out=[];
  if(r.resolved)out.push(list(r.resolved.map(missionName))+' ended, as a success or a failure');
  if(r.completed)out.push(list(r.completed.map(missionName))+' succeeded');
  if(r.minYear||r.maxYear)out.push('year '+(r.minYear===r.maxYear?r.minYear:r.maxYear?(r.minYear??2258)+'–'+r.maxYear:r.minYear+' or later'));
  if(r.access)out.push('access to '+zoneName(r.access.stationId,r.access.zone));
  if(r.compact)out.push(pred({compact:r.compact}));
  if(r.psiHeat)out.push('Psi Corps attention '+r.psiHeat.min+' or more');
  if(r.when)out.push(pred(r.when));
  return out;
}
const zoneName=(station,zone)=>(accessZoneById(station,zone)?.label??fail('unknown zone '+zone))+' at '+(station==='epsilon'?'Babylon 5':sys(station));

// ---------- effects ----------
const g=id=>'`'+id+'`';
const groupsText=ids=>list(ids.map(g));
function routeText(m,route,where){
  const bits=['flies to '+pos(route.destination)+(where?' '+where:'')+(route.speed?' at '+route.speed+' m/s':'')];
  if(route.stop)bits.push(stopText(route.stop));
  if(route.tow)bits.push(towText(route.tow));
  if(route.silent)bits.push('without its stock lines');
  if(route.independent)bits.push('on its own');
  if(route.gateDeparture)bits.push('leaves by the gate'+(route.pace?', paced':''));
  if(route.departs)bits.push('leaves the system there');
  if(route.jumpOut)bits.push('opens its own jump point there and leaves');
  if(route.gateWaitForDestroyed)bits.push('may use the gate only once '+g(route.gateWaitForDestroyed)+' is beaten');
  if(route.gateHoldPosition)bits.push('waits for that at '+pos(route.gateHoldPosition));
  if(route.holdWeapons)bits.push(route.holdWeapons==='guns'?'fires its guns at that group while it waits':fail('unknown holdWeapons '+route.holdWeapons));
  return bits.join(', ');
}
const stopText=stop=>'by way of '+stop.name+' '+pos(stop.position)+(stop.seconds?', stopping there '+stop.seconds+' s':'')+(stop.hail?' (says '+quote(stop.hail)+')':'')+(stop.passed?' (says after it '+quote(stop.passed)+')':'');
const towText=tow=>'moves only while a pilot tows it from within '+tow.distance+' m'+(tow.taken?' (says when taken '+quote(tow.taken)+')':'')+(tow.lost?' (says when let go '+quote(tow.lost)+')':'');
function ship(s){
  const bits=[s.hullId];
  if(s.role!=='attacker')bits.push(s.role);
  if(s.tier&&s.tier!=='standard')bits.push(s.tier);
  if(s.faction)bits.push(s.faction);
  if(s.invulnerable)bits.push('invulnerable');
  if(s.disabled)bits.push('starts disabled');
  if(s.canDisable===false)bits.push('cannot be disabled');
  if(s.toughness)bits.push('toughness '+s.toughness);
  if(s.killableBy)bits.push(s.killableBy==='station'?'only a station’s guns can hurt it':'only the mission’s own events can hurt it');
  if(s.partsRecover)bits.push('a part shot out works again after '+s.partsRecover+' s');
  if(s.stock!==undefined)bits.push('cargo '+s.stock);
  if(s.credits!==undefined)bits.push('credits '+s.credits);
  if(s.battleDamage)bits.push('scarred '+s.battleDamage);
  if(s.boardingRetry)bits.push('boarding can be retried');
  if(s.friendGuard)bits.push('friends cannot hurt it');
  if(s.noQuarter)bits.push('shoots to destroy');
  if(s.unlit)bits.push('lights out until released');
  if(s.noBoarding)bits.push('cannot be boarded');
  if(s.watches)bits.push('keeps its bow on the pilot');
  if(s.silent)bits.push('never speaks');
  if(s.sectorGuard)bits.push('only pilots and allies ordered onto it can hurt it');
  if(s.markGuard)bits.push('only pilots can hurt it, and the fleet while a pilot’s mark is on it');
  if(s.takeAlive)bits.push('a hit that disables it cannot destroy it');
  if(s.shrouded)bits.push('shrouded');
  if(s.scriptedHullFloor)bits.push('crippled at '+percent(s.scriptedHullFloor)+' hull');
  if(s.withdrawAt)bits.push('withdraws at '+percent(s.withdrawAt));
  if(s.fleeAt)bits.push('runs for the gate at '+percent(s.fleeAt)+' hull');
  if(s.jumpOutAt)bits.push('tries to jump out at '+percent(s.jumpOutAt));
  return (s.count>1?s.count+'× ':'')+s.name+' ('+bits.join(', ')+')';
}
const arrivals={vortex:'arrives by its own jump point',gate:'arrives through the gate'};
const formations={loose:'',screen:'',convoy:'',line:'line abreast'};// all but `line` start as the same wedge
function spawnText(m,e){
  const bits=[];
  if(e.join)bits.push('joins the group');
  bits.push(e.hostile?'hostile':'friendly');
  if(e.carrierGroup)bits.push('launched from '+g(e.carrierGroup));
  const shape=formations[e.formation??'loose']??fail('unknown formation '+e.formation);if(shape&&e.ships.some(s=>s.count>1)||shape&&e.ships.length>1)bits.push(shape);
  if(e.arrival)bits.push(arrivals[e.arrival]??fail('unknown arrival '+e.arrival));
  if(e.near)bits.push('they appear '+pos(e.near.offset)+' m from where the group '+e.near.group+' is at that moment');
  if(e.faces)bits.push('its ships face '+pos(e.faces)+' when they appear');
  if(e.roll)bits.push('banked '+e.roll+' rad');
  if(e.hold)bits.push('held until released');
  if(e.hostileOnRelease)bits.push('friendly until then'+(e.hostileOnRelease==='protected'?' and protected':''));
  if(e.awake)bits.push('awake at once');
  if(e.unopposed)bits.push('nobody aboard resists boarding');
  if(e.anchored)bits.push('anchored');
  if(e.afterTargets)bits.push('circles '+(e.attackGroup?g(e.attackGroup):'the ships it is sent at')+' once '+(e.attackGroup?'it is':'they are')+' down'+(e.closesIn?', from '+e.closesIn.from+' m out to '+e.closesIn.to+' m over '+e.closesIn.seconds+' s':''));
  if(e.attackGroup)bits.push('hunts '+g(e.attackGroup));
  if(e.attackPattern)bits.push(e.attackPattern+' pattern');
  if(e.escortGraceSeconds!==undefined)bits.push(e.escortGraceSeconds+' s before it attacks escorts'+(e.escortWaitSeconds?', waiting up to '+e.escortWaitSeconds+' s for a pilot':''));
  if(e.defendGroup)bits.push('defends '+g(e.defendGroup)+(e.defendFightersOnly?' against fighters only':'')+(e.defendRadius?', only from enemies within '+e.defendRadius+' m of it':'')+(e.slot?', flying '+pos(e.slot)+' from it':''));
  if(e.route)bits.push(routeText(m,e.route));
  if(e.post)bits.push('holds post '+pos(e.post)+(e.postYaw!==undefined?', heading '+degrees(e.postYaw):''));
  if(e.returnPortId)bits.push('returns to '+portName(e.systemId,e.returnPortId));
  if(e.onward)bits.push('flies on to '+e.onward.name+' at '+pos(e.onward.position)+' when its part is over');
  if(e.background)bits.push('background traffic');
  if(e.when)bits.push('only if '+pred(e.when));
  return 'spawn '+g(e.group)+' at '+pos(e.position)+' in '+sys(e.systemId)+': '+e.ships.map(ship).join('; ')+' — '+bits.join('; ');
}
const scopeText={actor:' (acting pilot)',crew:' (whole crew)'};
const strongContact=new Set(Object.keys(contactPrograms));
const betrayals=[];// contact effects that carry the −40 weight
function contactText(m,e){
  const c=contactById(e.contactId)??fail('unknown contact '+e.contactId),bits=[];
  if(e.flag&&!e.remember&&!e.trust)return c.name+'’s own record: '+g(e.flag)+' = '+value(e.value);
  const mark=e.remember??(e.trust?(e.trust>0?'+':'-'):fail('contact effect without a mark'));
  if(e.trust)bits.push('trust '+signed(e.trust));
  if(strongContact.has(e.contactId))bits.push('confidence '+signed(mark==='+'?24:-24));
  return c.name+' '+(mark==='+'?'+':'−')+(bits.length?' ('+bits.join(', ')+')':'');
}
function effect(m,e){
  switch(e.type){
    case 'spawn':return spawnText(m,e);
    case 'flag':return g(e.key)+' = '+value(e.value);
    case 'reputation':return cap(e.faction)+' standing '+signed(e.amount)+(e.why?' (reason shown: “'+e.why+'”)':'');
    case 'credits':return signed(e.amount)+' cr'+(e.scope?scopeText[e.scope]??fail('scope '+e.scope):'')+(e.timing==='immediate'?' at once':'');
    case 'contact':return contactText(m,e);
    case 'psiHeat':return 'Psi Corps attention '+signed(e.amount)+(e.scope&&e.scope!=='actor'?scopeText[e.scope]:'')+(e.flat?', in full wherever the mission ends':'')+(e.to!==undefined?', and at least down to '+e.to:'')+' (reason shown: “'+e.reason+'”)';
    case 'access':return (e.grant?'opens ':'closes ')+zoneName(e.stationId,e.zone);
    case 'permit':return 'grants the '+({haven:'haven permit',vorlon:'Vorlon compact',shadow:'Shadow compact'}[e.permit]??fail('permit '+e.permit))+' on success'+(e.orCredits?', or pays '+e.orCredits+' cr to a pilot who already holds it':'');
    case 'road':return 'on success, a private road for the acting pilot: '+sys(e.from)+' to '+sys(e.to);
    case 'grant':return 'on success, '+(e.order?'an order for a ship worth up to '+e.order.maxValueCr+' cr ('+e.order.hulls.map(hullName).join(', ')+')'+(e.order.change?', with the change':''):list(e.outfits.map(row=>row.grade+' '+poolName(row)+' (`'+row.outfit+'`)'+(row.ifOwned?' (if owned, the first one lacked of '+row.ifOwned.map(outfit=>'`'+outfit+'`').join(', ')+')':''))));
    case 'breakCompact':return 'breaks the pilot’s compact at once';
    case 'withdrawCompact':return 'the '+cap(e.patron)+' compact of the pilot whose act this is ends when the mission is settled, whatever its outcome';
    case 'unload':return 'puts '+g(e.id)+' ashore';
    case 'cargo':return e.register?'registers cargo '+g(e.id)+' with the authorities':'loads '+g(e.id)+' “'+e.name+'” ('+(e.quantity?plural(e.quantity,'hold unit'):'no hold space')+(e.contraband?', contraband':'')+(e.lift?', lifted aboard a ship within '+num(e.lift.radius)+' m of '+pos(e.lift.position)+' in '+sys(e.lift.systemId):'')+(e.inspection==='patrol'?', patrols inspect it':e.inspection?fail('inspection '+e.inspection):'')+')';
    case 'security':return 'security '+signed(e.level)+' in '+sys(e.systemId)+(e.until==='year'?' until the year ends':fail('security until '+e.until));
    case 'price':return goods(e.commodityId)+' price in '+sys(e.systemId)+' ×'+e.multiplier;
    case 'year':return 'the year becomes at least '+e.value;
    case 'transit':return 'transit '+g(e.group)+' to '+sys(e.systemId)+' at '+pos(e.position)+(e.route?', then '+routeText(m,e.route):'')+(e.returnPortId?', returns to '+portName(e.systemId,e.returnPortId)+' when its part is over':'');
    case 'release':return (e.depart?'send home ':'release ')+(e.count?(e.count===1?'the next ship':'the next '+e.count+' ships')+' of ':'')+groupsText(e.groups)+(e.resume?', back into the fight they were in':'')+(e.unlit?', still with their lights out':'')+(e.recoverGroup?' to land on '+g(e.recoverGroup):'');
    case 'retarget':{
      const others=e.otherTargets&&[e.attackGroup,...e.otherTargets];
      return 'order '+g(e.group)+(others?' to attack only '+list(others.map(g),'or'):' onto '+g(e.attackGroup))+(e.combatStandoff?', standing off '+e.combatStandoff+' m':'')+(e.escortGraceSeconds!==undefined?', after '+e.escortGraceSeconds+' s of held fire'+(e.escortWaitSeconds?', waiting up to '+e.escortWaitSeconds+' s for a pilot':''):'');
    }
    case 'unmask':return g(e.group)+' is unmasked for good';
    case 'district':return 'district `'+e.districtId+'` of the landing site `'+e.portId+'` is '+e.state;
    case 'ceaseFire':return 'cease fire: '+groupsText(e.groups);
    case 'jumpOut':return 'jump out '+g(e.group)+(e.withGroups?' together with '+groupsText(e.withGroups):'');
    case 'cripple':if(e.dark)return g(e.group)+' puts its lights out and stands down';return (e.fatal?'destroy ':e.underway?'scar ':e.wreck?'make a falling wreck of ':'cripple ')+g(e.group)+(e.by?' with a beam from '+g(e.by):'')+(e.underway?e.hullShown!==undefined?', her hull down to '+percent(e.hullShown)+' at most':'':e.fatal?'':', shown at '+percent(e.hullShown??0.15)+' hull');
    case 'maneuver':return 'move '+g(e.group)+' to '+pos(e.destination)+' at '+e.speed+' m/s'+(e.within?', to within '+e.within+' m':'')+(e.facing?', nose towards '+pos(e.facing)+(e.turnIn?', turning over the last '+e.turnIn+' m':''):'')+(e.cuts?', cutting into the hull there for '+e.cuts+' s':'')+(e.presses?', still an attacker':'')+(e.blind?', turning aside for nothing':'');
    case 'reroute':return 'reroute '+g(e.group)+' to '+pos(e.destination)+(e.speed!==undefined?' at '+e.speed+' m/s':'')+(e.abreast?', '+e.abreast+' m apart':'')+(e.independent===undefined?'':e.independent?', on its own':', as the pilot’s ward')+(e.gateDeparture?', leaves by the gate'+(e.pace?', paced':''):'')+(e.stop?' '+stopText(e.stop):'')+(e.tow?', '+towText(e.tow):'');
    case 'stationFire':return portName(e.systemId,e.portId)+' fires on '+g(e.group)+(e.delay?', from '+e.delay+' s on':'');
    case 'count':return 'count '+g(e.id)+' '+(e.amount>0?'+':'')+e.amount;
    case 'bombard':return g(e.group)+' fires on '+(e.at?g(e.at)+' in '+sys(e.systemId):portName(e.systemId,e.portId))+(e.aims?', walking its shots over '+list(e.aims.map(pos))+' from the berth':'')+(e.nose?', bow first':'')+(e.burn?', '+e.burn+' s a beam':'')+(e.delay?', after '+e.delay+' s':'')+(e.aim?', aimed at '+pos(e.aim):'')+(e.priority?' (kept up beside the orders of other groups)':'');
    case 'chargeBeam':return 'on-screen charge clock of '+e.seconds+' s on '+g(e.group);
    case 'standoff':return 'the standoff meter '+(e.change>0?'climbs':'falls')+' by '+Math.abs(e.change);
    case 'stationLights':return 'lights '+g(e.row)+' on '+portName(e.systemId,e.portId)+': '+({on:'on'+(e.color?', '+e.color:''),off:'dark',sweep:'a white flash runs along the row and leaves it dark',flash:e.times+(e.times===1?' flash':' flashes')+(e.uneven?', uneven':'')}[e.state]??fail('lights '+e.state))+(e.seconds?' ('+e.seconds+' s'+(e.state==='flash'?' each':'')+')':'');
    case 'bodyStrike':if(e.kind==='burning')return 'fires burn in '+sys(e.systemId)+(e.city?', in the city towards '+pos(e.city):'')+(e.chargeSeconds?', '+e.chargeSeconds+' s in':'');return ({shatter:'planet destroyed in ',bombard:'planet bombarded in '}[e.kind]??fail('body strike '+e.kind))+sys(e.systemId)+' by '+g(e.by)+' after a '+e.chargeSeconds+' s charge'+(e.flag?'; sets '+g(e.flag)+' = true':'')+(e.city?'; the shots fall on a city at direction '+e.city.join(', ')+', which burns':'');
    case 'stationBreakup':return e.portId+' in '+sys(e.systemId)+' goes dark over '+e.darkSeconds+' s, then parts into '+e.levels+' levels over '+e.breakSeconds+' s'+(e.charges?', cut free by demolition charges, '+e.charges.perSeam+' round each cut, the first '+e.charges.still+' s after the last light':'');
    case 'runningLights':return 'running lights in '+sys(e.systemId)+', one ship every '+e.spacing+' s: '+list(e.groups.map(g));
    case 'asteroidBlast':return plural(e.rocks.length,'rock')+' at '+list(e.rocks.map(pos))+' explode'+(e.rocks.length===1?'s':'')+': '+e.damage+' damage to '+g(e.group)+' within '+e.radius+' m';
    case 'scriptedStrike':if(e.kind==='internal')return 'one ship of '+g(e.group)+' is destroyed by a blast inside it in '+e.seconds+' s';return 'scripted '+(e.ancient?'ancient ':'')+({beam:'beam',missile:'missile'}[e.kind]??fail('strike '+e.kind))+' from '+(e.by?g(e.by):pos(e.from))+' destroys one ship of '+g(e.group)+' in '+(e.windupSeconds?e.windupSeconds+' s of windup and ':'')+e.seconds+' s'+(e.aimGroup?'; until then the victim flies at '+g(e.aimGroup):'');
    case 'hailBurst':return 'burst of calls in '+sys(e.systemId)+', one every '+e.spacing+' s: '+e.lines.map(l=>speakerName(l.speaker)+' '+quote(l.text)).join('; ');
    case 'collect':if(e.group)return 'the pilot takes '+g(e.group)+' aboard';// else as a collision:
    case 'scriptedCollision':return fail(e.type+' is printed by its event');// its two ships come from the trigger
    default:return fail('unknown effect '+e.type);
  }
}
// A list of effects in their own order. Neighbours that give the same order to several groups become one line.
function effectLines(m,effects,eventTrigger){
  const rows=[];
  for(const e of effects??[]){
    let key='',subject=null,text;
    if(e.type==='collect'&&!e.group||e.type==='scriptedCollision')text=contactEffect(e,eventTrigger??fail(e.type+' outside an event'));
    else if(e.type==='retarget'){const whole=effect(m,e),name=g(e.group);subject=name;text=whole;key='order'+whole.slice(('order '+name).length);}
    else if(e.type==='jumpOut'&&!e.withGroups){text=effect(m,e);subject=g(e.group);key='jump out';}
    else text=effect(m,e);
    const last=rows.at(-1);
    if(key&&last?.key===key){last.subjects.push(subject);continue;}
    rows.push({key,subjects:[subject],text,small:['flag','reputation','contact','credits','access','psiHeat','year','price','security','permit','road','maneuver'].includes(e.type)});
  }
  return rows.map(r=>r.subjects.length<2?r:{...r,text:r.key==='jump out'?'jump out '+list(r.subjects):'order '+list(r.subjects)+r.key.slice(5)});
}
const effectsText=(m,effects,eventTrigger)=>effectLines(m,effects,eventTrigger).map(r=>r.text).join('; ');
function contactEffect(e,t){
  if(e.type==='scriptedCollision')return 'the closest ships of '+g(t.group)+' and '+g(t.of)+' collide; both are destroyed and nobody gets the kill';
  return g(t.of)+' picks up '+g(t.group)+', which leaves without a wreck, prize or kill';
}

// ---------- triggers, objectives ----------
function trigger(t){
  switch(t.kind){
    case 'elapsed':return '';
    case 'proximity':return 'a pilot is within '+t.distance+' m of '+(t.position?pos(t.position):g(t.group));
    case 'range':return g(t.group)+' is within '+t.distance+' m of '+(t.of==='gate'?'the gate':g(t.of));
    case 'damaged':return g(t.group)+' has taken damage';
    case 'disabled':return 'all of '+g(t.group)+' are disabled';
    case 'destroyed':return 'all of '+g(t.group)+' are destroyed';
    case 'down':return (t.losses?'at least '+t.losses:'all')+' of '+g(t.group)+' are destroyed or disabled';
    case 'departed':return 'a ship of '+g(t.group)+' has left';
    case 'hull':return 'the weakest ship of '+g(t.group)+' is at '+percent(t.fraction)+' health or less';
    case 'gateArrival':return g(t.group)+(t.phase==='emerged'?' is out of the gate':t.phase?fail('phase '+t.phase):' starts to come through the gate');
    case 'partOut':return 'a ship of '+g(t.group)+' has its '+t.part+' shot out';
    case 'pressure':return (t.atLeast!==undefined?'at least '+t.atLeast:'at most '+t.atMost)+' of '+groupsText(t.attackers)+' are attacking '+g(t.group)+' from within '+t.distance+' m';
    case 'designated':return 'a pilot has marked '+g(t.group);
    case 'fleetClear':return 'the ships of '+g(t.group)+' are clear of each other';
    case 'scanWarning':return 'a pilot nears the scan range of '+g(t.group);
    case 'scanning':return g(t.group)+' has completed '+percent(t.share)+' of a scan';
    case 'covered':return 'a pilot is first under cover of '+g(t.group);
    case 'friendlyFire':return 'a pilot keeps firing on '+g(t.group)+(t.fraction?' and has cost it '+percent(t.fraction)+' of its hull':'');
    case 'gateDeparture':return 'a ship of '+g(t.group)+' begins its run into the gate';
    case 'stopPassed':return 'a ship of '+g(t.group)+' has left the stop on its route behind';
    case 'scanHeld':return 'a pilot has held a scan on '+g(t.group)+' for '+t.seconds+' s';
    case 'posted':return 'a ship of '+g(t.group)+' has held its post for '+t.seconds+' s';
    case 'port':return 'a pilot is within '+t.distance+' m of '+g(t.portId)+(t.clearOf?', out of sight of '+g(t.clearOf):'');
    case 'presence':return '';
    default:return fail('unknown trigger '+t.kind);
  }
}
function eventStart(e){
  const condition=trigger(e.trigger),parts=[];
  if(e.following)parts.push(e.afterBeat?(e.after?e.after+' s after':'as soon as')+' the camera moment of '+g(e.following)+' ends':e.after?e.after+' s after '+g(e.following):'right after '+g(e.following));
  else if(e.trigger.since==='flight')parts.push(e.after?'after '+e.after+' s of flying':'once a pilot is flying');
  else if(e.trigger.since==='hold')parts.push('after '+e.after+' s of holding the place');
  else if(e.trigger.since)fail('since '+e.trigger.since);
  else if(e.after)parts.push((condition?'from ':'at ')+e.after+' s');
  else if(!condition)parts.push('at once');
  if(condition)parts.push('when '+condition);
  if(e.when)parts.push('if '+pred(e.when));
  if(e.unless)parts.push('unless '+g(e.unless)+' has fired');
  return parts.join(', ');
}
const names=(raw,id)=>{// the ships of a group, as its first spawn names them
  for(const n of Object.values(raw.nodes))for(const e of effectsOf(n))if(e.type==='spawn'&&e.group===id)return [...new Set(e.ships.map(s=>s.name))].slice(0,3).join(', ')+' ('+g(id)+')';
  return fail('group '+id+' is never spawned');
};
const marked=o=>o.place?', marked “'+o.place+'”':'';
function objective(m,o,id){
  const at=o.systemId&&o.portId?berth(o.systemId,o.portId):'';
  const raw=m.raw;
  switch(o.type){
    case 'travel':return 'fly within '+o.radius+' m of '+pos(o.position)+' in '+sys(o.systemId)+(o.departureActor?'; only the pilot cleared by the choice before counts':'')+(o.sameShip?'; it must be the ship they had when the step began':'')+(o.patience?'; after '+o.patience+' s of flight in the system the step goes on without them':'')+marked(o);
    case 'dock':return o.orLeave?'every member in flight in '+sys(o.systemId)+' docks or leaves; marked: '+at:'dock at '+at+(o.freshArrival?', as a fresh arrival':'');
    case 'deliver':return 'the carrier docks at '+at+' with '+g(o.cargo);
    case 'smuggle':{
      const bits=[(o.portId?'the carrier docks at '+at:o.position?'the carrier flies within '+o.radius+' m of '+pos(o.position)+' in '+sys(o.systemId):'the carrier flies in '+sys(o.systemId))+' with '+g(o.cargo)+(o.mustAvoidDetection?' undetected':'')];
      if(o.until)bits.push('it stays open until '+pred(o.until));
      if(o.cover)bits.push('hidden from the scan within '+o.cover.within+' m of the hull of '+g(o.cover.group)+(o.cover.below?', under its keel':'')+(o.cover.maxDrift?', at no more than '+o.cover.maxDrift+' m/s against it':'')+(o.cover.sweeps?'; the detectors fly along that hull with search lights for '+o.cover.sweeps.seconds+' s, '+list(o.cover.sweeps.at)+' s of flying into the step':''));
      if(o.carries)bits.push('its loss is told as “You lost '+o.carries+'”');
      if(o.scanSeconds)bits.push('a scan takes '+o.scanSeconds+' s');
      bits.push('detector '+g(o.detectorGroup)+', shown as “'+o.scannerLabel+'”, radius '+o.detectionRadius+' m');
      if(o.pursuitStartFactor)bits.push('it starts to pursue at '+o.pursuitStartFactor+'× that radius');
      if(o.pursueOnActivation)bits.push(o.pursueOnActivation===true?'it pursues as soon as the step starts':'it pursues '+o.pursueOnActivation+' s into the flight');
      if(o.listening)bits.push('it listens and is not the law: the meter reads “'+o.listening.meter+'”, and when it is full '+speakerName(o.listening.speaker)+' says '+quote(o.listening.text)+' and no offence is recorded');
      if(o.inspectionResponse)bits.push('when a scan completes or a pilot attacks, '+speakerName(o.inspectionResponse.speaker)+' says '+quote(o.inspectionResponse.text)+' and the patrol turns hostile');
      return bits.join('; ');
    }
    case 'supply':return 'one docked member holds '+o.quantity+' '+goods(o.commodityId)+' at '+at+(o.mined?'; until a pilot has enough aboard, the marker leads to a rock that holds it':'')+(o.soldOut?'; the port itself is sold out while the mission runs':'');
    case 'escort':{
      const spawn=raw&&Object.values(raw.nodes).flatMap(effectsOf).find(e=>e.type==='spawn'&&e.group===o.group);
      const end=spawn?.route?.gateDeparture?'leave by the gate':raw&&wardGateHop(raw,id,o)?'reach the gate and cross it with the pilot':'arrive';
      return 'escort '+names(raw,o.group)+' to within '+o.radius+' m of '+pos(o.destination)+' in '+sys(o.systemId)+'; at least '+o.minSurvivors+' must '+end;
    }
    case 'scan':return 'scan '+names(raw,o.group)+' in '+sys(o.systemId)+' for '+o.duration+' s within '+o.radius+' m '+(o.view?'and in the pilot’s view'+(o.maxSpeed?', at '+o.maxSpeed+' m/s or less':''):'at '+(o.maxSpeed??25)+' m/s or less')+(o.keeps?'; a scan that stops keeps its seconds':'')+(o.task?'; no scan but work beside it: “'+o.task.line+'”, shown as “'+o.task.doing+'”':'');
    case 'destroy':return 'destroy '+names(raw,o.group);
    case 'disable':return 'disable '+names(raw,o.group)+' without destroying it';
    case 'down':return 'destroy or disable '+names(raw,o.group)+(o.label?', on the panel "'+o.label+'"':'');
    case 'board':return 'board '+names(raw,o.group)+(o.rescue?', as a rescue: no attack, no loot, and it always works':'');
    case 'recover':return 'board the disabled '+names(raw,o.group)+' and take '+g(o.cargo.id)+' “'+o.cargo.name+'” ('+plural(o.cargo.quantity,'hold unit')+')';
    case 'wait':{
      const until=o.until?pred(o.until):'';
      if(o.noHold)return (o.seconds?fail('noHold with seconds'):'')+'be within '+o.radius+' m of '+pos(o.position)+' in '+sys(o.systemId)+'; nothing depends on it, the step ends when '+until+(o.label?'; the panel says “'+o.label+'”, and “Stand by” once the instruction has changed':'')+marked(o);
      if(o.position)return 'hold within '+o.radius+' m of '+pos(o.position)+' in '+sys(o.systemId)+' for '+o.seconds+' s'+(o.maxSpeed?', below '+o.maxSpeed+' m/s':'')+(until?', and until '+until:'')+marked(o);
      return o.seconds?'wait '+o.seconds+' s'+(o.label?' (“'+o.label+'”)':'')+(until?', and until '+until:''):until?'wait until '+until:'none; the step ends at once';
    }
    case 'defend':return defend(o);
    case 'all':return 'all of these: '+o.objectives.map((x,i)=>'('+(i+1)+') '+objective(m,x,id)).join('; ');
    case 'any':return 'any one of these: '+o.objectives.map((x,i)=>'('+(i+1)+') '+objective(m,x,id)).join('; ');
    default:return fail('unknown objective '+o.type);
  }
}
function defend(o){
  const timed=!!o.groups,bits=['defend the area within '+o.radius+' m of '+pos(o.position)+' in '+sys(o.systemId)];
  bits.push('enemies: '+groupsText(timed?o.groups:[o.group]));
  if(o.creditGroups)bits.push('fighting '+groupsText(o.creditGroups)+' also counts as contribution');
  if(o.protectGroup)bits.push('fighting any enemy that is attacking '+g(o.protectGroup)+' also counts as contribution');
  const draw='each shot drawn is worth '+o.drawFireCredit;
  if(o.grid){
    const {portId,label,capacity,drawFireCap,until,bonusCredits,unopposed}=o.grid;
    bits.push('“'+label+'”: '+portName(o.systemId,portId)+' has '+capacity+' integrity, reduced only by those enemies'+(unopposed?'; their hits count '+unopposed+' times until the crew’s combined contribution is '+o.minDamage:''));
    bits.push('done when event '+g(until)+' has fired, '+o.seconds+' s have passed and integrity is above 0'+(o.until?', and '+pred(o.until):''));
    bits.push('failed if integrity reaches 0 before '+g(until)+' fires'+(o.until?' (the failure is applied once '+pred(o.until)+')':''));
    bits.push('bonus +'+bonusCredits+' cr for each eligible pilot if, at the moment '+g(until)+' fires, integrity is above 0 and the crew’s combined contribution is '+o.minDamage+' or more ('+draw+', at most '+drawFireCap+' in all). It is paid only if the mission succeeds, and missing it does not fail the step');
    return bits.join('; ');
  }
  bits.push('done when '+[(timed?'the crew’s combined contribution is ':'one pilot in the area has a contribution of ')+o.minDamage+' or more ('+draw+(o.drawFireCap?', at most '+o.drawFireCap+' in all':'')+')',
    ...(timed?[]:['every enemy ship is destroyed, disabled or gone']),o.seconds+' s have passed',...(o.until?[pred(o.until)]:[])].join(', and '));
  return bits.join('; ');
}

// ---------- one mission ----------
const effectsOf=n=>[...(n.enter||[]),...(n.choices||[]).flatMap(c=>c.effects||[]),...(n.branches||[]).flatMap(b=>b.effects||[]),...(n.events||[]).flatMap(e=>e.effects||[])];
const nextsOf=n=>[n.onSuccess,n.onDisabled,...(n.choices||[]).map(c=>c.next),...(n.branches||[]).map(b=>b.next),...(n.failureBranches||[]).map(b=>b.next),n.onFailure].filter(Boolean);
// Steps in reading order: breadth first from the start. A step no link reaches would be a fault in the data.
function order(raw){
  const seen=[],queue=[raw.start];
  while(queue.length){const id=queue.shift();if(!raw.nodes[id]||seen.includes(id))continue;seen.push(id);queue.push(...nextsOf(raw.nodes[id]));}
  for(const id of Object.keys(raw.nodes))if(!seen.includes(id))fail(raw.id+': step '+id+' is never reached');
  return seen;
}
const speakerName=s=>String(s).split(',')[0].trim();
const mayFail=o=>['deliver','smuggle','escort','disable','board','recover','scan'].includes(o.type)||!!o.grid||!!o.objectives?.some(mayFail);
// Where mission cargo can be loaded: the port of the last finished dock or delivery on the way, or else the giver's berth.
function pickups(raw){
  const at=new Map(Object.keys(raw.nodes).map(id=>[id,new Set()]));
  const leaf=o=>o.objectives?o.objectives.map(leaf).find(Boolean):['dock','deliver','smuggle'].includes(o.type)&&o.portId?o.systemId+'/'+o.portId:null;
  at.get(raw.start).add(raw.contact.systemId+'/'+raw.contact.portId);
  for(let changed=true;changed;){
    changed=false;
    for(const [id,n] of Object.entries(raw.nodes)){
      const done=leaf(n.objective),good=[n.onSuccess,...(n.choices||[]).map(c=>c.next),...(n.branches||[]).map(b=>b.next)],bad=[n.onFailure,n.onDisabled,...(n.failureBranches||[]).map(b=>b.next)];
      for(const [targets,places] of [[good,done?[done]:[...at.get(id)]],[bad,[...at.get(id)]]])
        for(const next of targets)if(raw.nodes[next])for(const place of places)if(!at.get(next).has(place)){at.get(next).add(place);changed=true;}
    }
  }
  return at;
}
const readers=new Map();// flag -> missions whose conditions read it
for(const d of missionDefinitions)if(!d.retired)(function walk(v){
  if(!v||typeof v!=='object')return;
  if(typeof v.flag==='string'&&Object.hasOwn(v,'equals'))(readers.get(v.flag)??readers.set(v.flag,new Set()).get(v.flag)).add(d.id);
  Object.values(v).forEach(walk);
})(d);

function people(m){
  const out=new Map(),add=(name,role)=>{const key=name.trim();if(!out.get(key))out.set(key,role?.trim()??'');};
  const label=text=>{const [name,...rest]=String(text).split(',');add(name,rest.join(','));};
  add(m.contact.name,m.contact.role);
  for(const id of m.steps){
    const n=m.nodes[id];
    if(n.speaker)add(n.speaker.name,n.speaker.role);
    for(const h of n.hails??[])label(h.speaker);
    for(const v of n.voices??[])label(v.speaker);
    for(const e of n.events??[]){if(e.hail)label(e.hail.speaker);if(e.beat?.line)label(e.beat.line.speaker);}
  }
  return [...out].map(([name,role])=>name+(role?' ('+role+')':'')).join('; ');
}
// Ending labels: S1, S2… for success and F1, F2… for failure, in the order the steps mention them.
function ending(m,outcome,from,via,info={}){
  const row={label:(outcome==='success'?'S':'F')+(m.endings.filter(e=>e.outcome===outcome).length+1),outcome,from,via,...info};
  m.endings.push(row);
  return 'ending '+row.label+' ('+outcome+')';
}
const goTo=(m,id,from,via,info)=>id==='success'||id==='failure'?ending(m,id,from,via,info):'step '+m.number.get(id)+', '+(m.nodes[id]??fail('unknown step '+id)).title;

function hailText(h,several){
  const when=trigger(h.trigger),notes=[];
  if(several)notes.push(sys(h.systemId));else void h.systemId;
  if(when)notes.push('when '+when);
  if(h.when)notes.push('if '+pred(h.when));
  if(h.slot)notes.push('slot '+h.slot);
  if(h.urgent)notes.push('urgent');
  if(h.inTurn)notes.push('in turn');
  if(h.lamp)notes.push('by signal lamp');
  if(h.speakerGroup)notes.push('said by '+g(h.speakerGroup)+', ends if they are destroyed');
  return speakerName(h.speaker)+(notes.length?' ['+notes.join('; ')+']':'')+': '+quote(h.text);
}
function eventLine(m,e,several){
  const out=[];
  if(e.effects.length)out.push(effectsText(m,e.effects,e.trigger));
  if(e.fleetEncounter)out.push('fleet clash '+g(e.fleetEncounter.row)+' at '+pos(e.fleetEncounter.position)+', along a line turned '+degrees(e.fleetEncounter.axis));
  const b=e.beat,line=b?.line;
  void e.hail?.systemId;// printed here if hails play in several systems, else once on the Speakers line
  if(e.hail&&!(line&&line.text===e.hail.text))out.push('hail, '+speakerName(e.hail.speaker)+(e.hail.anywhere?' [in whichever system the pilots are]':several?' ['+sys(e.hail.systemId)+']':'')+(e.hail.urgent?' [urgent]':'')+(e.hail.speakerGroup?' [said by '+g(e.hail.speakerGroup)+', ends if they are destroyed]':'')+(e.hail.lamp?' [by signal lamp]':'')+(e.hail.logOnly?' [comms log only]':'')+': '+quote(e.hail.text));
  if(b){
    const bits=[b.seconds+' s'];
    if(b.camera)bits.push({impact:'impact shot',frame:'framed shot'}[b.camera]??fail('camera '+b.camera));
    if(b.position)bits.push((b.camera==='frame'?'with '+b.radius+' m around ':'looking at ')+pos(b.position));
    if(b.with)bits.push('together with '+b.with.map(g).join(', '));
    if(b.from)bits.push('seen from '+(Array.isArray(b.from)?'the direction '+pos(b.from):{behind:'behind',front:'ahead',side:'the side',above:'above'}[b.from]));
    if(b.withPilot)bits.push('with the pilot’s ship');
    if(b.label)bits.push('with a name label');
    if(b.cue)bits.push(b.cue+' music cue');
    if(b.shelter)bits.push('nothing touches the pilots who watch');
    if(b.sequence)bits.push('part of sequence “'+b.sequence+'”');
    out.push('camera on '+(b.focus?g(b.focus):'a place in '+sys(b.systemId))+' ('+bits.join(', ')+')'+(line?', '+speakerName(line.speaker)+': '+quote(line.text)+(e.hail&&line.text===e.hail.text?(void e.hail.speaker,' (also a hail'+(several?' in '+sys(e.hail.systemId):'')+(e.hail.urgent?', urgent':'')+(e.hail.logOnly?', comms log only':'')+')'):''):''));
  }
  const stage=e.stage?(e.stage.distance===undefined?' Waits until a pilot is in flight in the system of ':' Waits until a pilot is within '+e.stage.distance+' m of ')+g(e.stage.group)+', at most '+e.stage.patience+' s'+(e.stage.since==='flight'?', counted only while a pilot there flies':'')+'.':'';
  return '   - Event '+g(e.id)+', '+eventStart(e)+': '+stop(out.join('; ')||'marker only')+stage;
}
function choiceLine(m,n,id,c,from){
  const marks=[c.pull?pullMark(c.pull):'',c.when?'if '+pred(c.when):''].filter(Boolean).join(' ');
  const effects=effectsText(m,c.effects);
  const locked=c.requirement?' When locked it shows: '+gist(c.requirement,160,60):'';
  const epilogue=[...(c.epilogues??[]).map(e=>(e.when?'if '+pred(e.when)+': ':'')+gist(e.text,150,45)),...(c.epilogue?[(c.epilogues?'otherwise: ':'')+gist(c.epilogue,150,45)]:[])].join(' / ');
  const credits=(c.effects??[]).filter(e=>e.type==='credits'&&e.timing!=='immediate').reduce((sum,e)=>sum+e.amount,0);
  return '   - Option '+(marks?'['+marks+'] ':'')+'“'+c.label.replace(/^“|”$/g,'')+'” → '+goTo(m,c.next,from,'“'+c.label.replace(/^“|”$/g,'')+'”',{epilogue,credits,node:id})+'. '+gist(c.consequence,140,30)+(effects?' Effects: '+stop(effects):'')+(c.record===false?' Not listed under “What you chose”.':'')+(c.remembers?' '+'The answer shows that '+contactById(c.remembers).name+' will remember the captain.':'')+locked;
}
function step(m,id){
  const n=m.nodes[id],raw=m.raw.nodes[id],at=m.number.get(id),L=[],several=m.systems.size>1;
  const add=text=>L.push('   - '+text);
  const o=n.objective,choice=o.type==='choice';
  let place='';
  if(choice){
    const scene=sceneOf(m.raw,id);
    place=scene.kind==='comms'?'by radio in flight, '+(flightScene({node:id},m.raw)==='beat'?'continues by itself':'waits for an answer'):(scene.debrief?'debrief at ':'')+berth(scene.systemId,scene.portId);
    if(n.at&&(scene.systemId!==n.at.systemId||scene.portId!==n.at.portId))fail(m.id+'/'+id+': scene berth differs from `at`');
    if(o.systemId&&o.systemId!==scene.systemId)place+=', marker in '+sys(o.systemId);
    if(o.group)place+=', marker on `'+o.group+'`';
    if(n.departLine)place+='; parting line';
    if(openingOf(m.raw)?.node===raw)place+='; shown on the offer card, where Accept gives the answer';
  }
  const who=n.speaker?n.speaker.name+({message:' by message',local:' face to face',aboard:' aboard the pilot’s ship on the way there, then face to face'}[n.speaker.channel]??fail('channel '+n.speaker.channel)):'';
  L.push(at+'. **'+n.title+'**'+(place||who?' — '+[place,who].filter(Boolean).join('; '):''));
  add('Scene: '+gist(n.text,160,35));
  if(n.italicParagraphs)add('Paragraphs '+list(n.italicParagraphs.map(i=>String(i+1)))+' of the text are in italics.');
  for(const v of n.voices??[])add('Also '+speakerName(v.speaker)+(v.slot?' (one of `'+v.slot+'`)':'')+(v.when?', if '+pred(v.when):'')+': '+quote(v.text));
  if(!choice)add('Goal: '+objective(m,o,id)+'.');
  if(n.instruction)add('Panel: “'+n.instruction+'”');
  for(const line of n.instructions??[])add('Panel, if '+pred(line.when)+': “'+line.text+'”');
  if(n.alert)add('Alert'+(n.alertWhen?', while '+pred(n.alertWhen):'')+': '+gist(n.alert,200));
  if(n.optional?.quiet)add('The optional goal is only a waypoint: it is not on the checklist.');
  if(n.optional)add('Optional goal “'+n.optional.label+'”'+(n.optional.navigateFirst?' (first waypoint)':'')+(n.optional.timeout?', within '+n.optional.timeout+' s':'')+': '+objective(m,n.optional.objective,id)+(n.optional.after?'. Shown once event `'+n.optional.after+'` has fired':'')+'.');
  if(n.enterOnArrival)add('Starts when a member arrives in '+sys(n.enterOnArrival)+(n.alone?', and not during another story mission’s flight there':'')+'.');
  if(n.timeout)add('Time limit'+(n.clockLabel?', shown as “'+n.clockLabel+'”':'')+': '+n.timeout+' s'+(n.clockFrom==='arrival'?', counted from a member’s arrival in the goal’s system':n.clockFrom==='launch'?', counted from lifting off':n.clockFrom?', counted from event '+g(n.clockFrom):'')+'.'+(n.timeoutImpact?' If it runs out: '+gist(n.timeoutImpact,200):''));
  if(n.clock)add('Clock shown: “'+n.clock.label+'”, '+n.clock.seconds+' s; after it, the time limit.');
  if(n.failWhen)add('Fails if '+pred(n.failWhen)+'.');
  if(n.stays)add('Still there: '+groupsText(n.stays)+'.');
  if(n.noRetry)add('No retry.');
  if(n.keepsCargo)add('A carrier who loses the ship keeps the mission cargo.');
  if(n.requirePresence)add('Only a member docked at that berth can answer.');
  if(n.departureChoice)add('The choice clears one pilot to launch: the one who asks to leave and answers.');
  if(n.battle)add('Battle strength: allies '+groupsText(n.battle.allies)+'; enemies '+groupsText(n.battle.enemies)+'.');
  if(n.ward)add('Ward under strain: '+g(n.ward.group)+', limit '+n.ward.strain+'.');
  if(n.designation)add('Designation of '+groupsText(n.designation.groups)+': lock '+n.designation.lockSeconds+' s, mark '+n.designation.holdSeconds+' s, allied damage ×'+n.designation.multiplier+(n.designation.shroudLock?', shrouded ships take '+n.designation.shroudLock+'× the lock time':'')+'.');
  if(n.music)add('Music: '+(typeof n.music==='string'?n.music:'the cue '+g(n.music.cue)+', once'+(n.music.peak!==undefined?', its peak at '+n.music.peak+' s':''))+'.');
  if(n.quiet)add('Quiet view: the HUD fades and the view holds '+pos(n.quiet.position)+' in '+sys(n.quiet.systemId)+'.');
  if(n.radio?.systemId)add('The radio is dead in '+sys(n.radio.systemId)+', shown as “'+n.radio.label+'”: a ship is heard within '+num(n.radio.within)+' m, and signal lamps are seen.');
  else if(n.radio)add('Radio: earlier lines leave the screen as the step begins, and no route chatter is heard.');
  if(n.debrisFront){const f=n.debrisFront;add('Debris front in '+sys(f.systemId)+' from '+pos(f.from)+' to '+pos(f.to)+' at '+num(f.speed)+' m/s, '+num(f.radius)+' m across its half width: it destroys '+list(f.groups.map(g))+' and costs a pilot '+percent(f.damage)+' of shield, armour and hull together a second, never below a quarter of the hull; the warning comes '+f.warnSeconds+' s ahead'+(f.following?'; it starts '+(f.after?f.after+' s after':'with')+' the event '+g(f.following):f.after?'; it starts '+f.after+' s in':'')+'; the panel calls it “'+f.label+'” and shows its distance to '+g(f.groups[0])+'.');}
  if(n.fallingFire)add('Falling fire within '+n.fallingFire.radius+' m of '+pos(n.fallingFire.position)+' in '+sys(n.fallingFire.systemId)+': '+n.fallingFire.rate+' a second, each line shown '+n.fallingFire.warnSeconds+' s ahead, '+percent(n.fallingFire.damage)+' of the full shield.');
  if(n.lanes)add('Jump lanes open to the pilot for this step only: '+n.lanes.map(([from,to])=>sys(from)+' to '+sys(to)).join(', ')+'.');
  if(n.guard)add('Guarded on the panel: '+groupsText(n.guard)+'.');
  if(n.nameTags)add('Named on the screen: '+groupsText(n.nameTags)+'.');
  if(n.stay)add('A place to stay, “'+n.stay.label+'”: within '+n.stay.radius+' m of '+pos(n.stay.position)+' in '+sys(n.stay.systemId)+'.');
  if(n.clockLast)add('The clock is hidden until its last '+n.clockLast+' s.');
  if(n.shake)add('Shake: '+n.shake.after+' s in, for '+n.shake.seconds+' s at strength '+n.shake.strength+'.');
  if(n.sky)add('Sky: '+n.sky+' (`packages/sim/mission-skies.mjs`).');
  if(n.distantBattle){const {position,systemId,spread,busy,sides}=n.distantBattle;add('A battle seen far away, towards '+pos(position)+' in '+sys(systemId)+[spread!==undefined&&'spread '+spread+'°',busy!==undefined&&'busy '+busy,sides&&'beams '+list([...sides])].filter(Boolean).map(note=>', '+note).join('')+'.');}
  if(n.disguise)add('The pilots’ own displays name their ship “'+n.disguise+'”.');
  if(n.standoff){const s={...STANDOFF_DEFAULTS,...n.standoff};add('Standoff “'+s.label+'”: '+s.calls.map(c=>g(c.group)+' at '+g(c.target)+(c.hail?' ('+c.hail.speaker+': “'+c.hail.text+'”)':'')).join('; ')+', in this order, over and over. The meter breaks after '+s.build+' s with nobody in the way. In the way: within '+s.radius+' m of a point '+s.stand+' m from the '+(s.guard?'target':'calling ship')+', on the line between them.'+(s.settle!==undefined?' A ship gives up after '+s.settle+' s of that: the meter falls by '+s.ease+', and the next calls after '+s.rest+' s.':'')+(s.hold?' Between calls, a pilot within '+s.hold.radius+' m of '+JSON.stringify(s.hold.position)+' brings it down by '+s.hold.falls+' a second.':'')+(s.fireJump?' Each pilot shot adds '+s.fireJump+', at most once a second.':'')+(s.glow?' The guns glow, full after '+s.glow+' s.':'')+(s.until?' It ends when '+pred(s.until)+'.':''));}
  if(n.lure){const l={...LURE_DEFAULTS,...n.lure};add('Bait: '+groupsText(l.groups)+' hunt the pilots, not '+g(l.prize)+', while one is within '+l.range+' m and moving or hitting them. A hunter that sees nobody for '+l.patience+' s turns on '+g(l.prize)+'. A pilot who sits still without a hit for '+l.still+' s does not count.'+(l.replace?' A downed hunter is replaced after '+l.replace.after+' s, at most '+l.replace.max+' times.':''));}
  if(n.counter){const c=n.counter;add('Count `'+c.id+'` shown: “'+c.label+'”, of '+c.total+(c.to!==undefined?', from '+c.from+' to '+c.to+' over '+c.seconds+' s'+(c.while?' while '+pred(c.while):''):c.from!==undefined?', from '+c.from:'')+(c.departures?'; each ship of '+groupsText(departureGroups(c.departures))+' that leaves adds '+c.departures.each:'')+'.');}
  if(n.page)add('Page “'+n.page.title+'” ('+g(n.page.id)+(n.page.header?', headed “'+n.page.header+'”':'')+'), kept in the Journal: '+n.page.entries.map(e=>g(e.id)+' '+(e.when?'(if '+pred(e.when)+') ':'')+quote(e.text)).join('; '));
  const loads=(raw.enter??[]).concat((raw.choices??[]).flatMap(c=>c.effects??[]),(raw.branches??[]).flatMap(b=>b.effects??[])).some(e=>e.type==='cargo'&&!e.register);
  if(loads)add('Pickup berth: '+list([...m.pickups.get(id)].map(key=>berth(...key.split('/'))),'or')+'.');
  if(o.type==='deliver'&&!n.enter?.length&&[...m.pickups.get(id)].every(key=>key===o.systemId+'/'+o.portId))add('The cargo is loaded at this same berth, so the step completes at once unless the carrier has left.');
  let small=false;// neighbouring short effects share a line; a spawn or an order has its own
  for(const r of effectLines(m,n.enter)){
    if(r.small&&small)L[L.length-1]=L.at(-1).replace(/\.$/,'')+'; '+r.text+'.';else add(stop(/^spawn /.test(r.text)?cap(r.text):'On entry: '+r.text));
    small=r.small;
  }
  for(const h of n.hails??[])add('Hail, '+hailText(h,several));
  for(const e of n.events??[])L.push(eventLine(m,e,several));
  for(const c of n.choices??[])L.push(choiceLine(m,n,id,c,at));
  const when=x=>x.effects?.length?'. Effects: '+effectsText(m,x.effects):'';
  for(const b of n.branches??[])add((choice?'Instead, if ':'On success, if ')+pred(b.when)+' → '+goTo(m,b.next,at,'if '+pred(b.when),{node:id})+when(b)+'.');
  if(n.onSuccess)add((n.branches?'Otherwise on success → ':'On success → ')+goTo(m,n.onSuccess,at,'goal met',{node:id})+'.');
  if(n.onDisabled)add('If the escorted ship is adrift and can be boarded → '+goTo(m,n.onDisabled,at,'')+'.');
  const causes={timeout:'the time limit',condition:'the “Fails if” rule',objective:'the goal'};
  for(const b of n.failureBranches??[])add('On failure'+(b.cause?' by '+(causes[b.cause]??fail('cause '+b.cause)):'')+(b.when?', if '+pred(b.when):'')+(b.turn?', which is no failure but the next turn of the story':'')+' → '+goTo(m,b.next,at,'failure',{node:id})+'.');
  if(n.onFailure)add((n.failureBranches?'Otherwise on failure → ':'On failure → ')+goTo(m,n.onFailure,at,'step failed',{node:id})+'.');
  else if(!choice&&(mayFail(raw.objective)||raw.timeout||raw.failWhen))add('On failure → '+ending(m,'failure',at,'step failed',{node:id})+'.');
  return L;
}

// Credits of options, branches and entries that can still end in a failure: they are paid there too.
function failurePay(raw,number){
  // Follows the links with the story flags the mission itself has set so far, so a branch that cannot be taken does not count.
  // true, false, or null when the mission alone does not decide the condition.
  const holds=(p,flags)=>{
    if(p.flag)return Object.hasOwn(flags,p.flag)?flags[p.flag]===p.equals:null;
    if(p.not){const v=holds(p.not,flags);return v===null?null:!v;}
    if(p.all){const v=p.all.map(x=>holds(x,flags));return v.includes(false)?false:v.includes(null)?null:true;}
    if(p.any){const v=p.any.map(x=>holds(x,flags));return v.includes(true)?true:v.includes(null)?null:false;}
    return null;
  };
  const set=(flags,effects)=>{const next={...flags};for(const e of effects??[])if(e.type==='flag')next[e.key]=e.value;return next;};
  const open=(rows,flags)=>{const out=[];for(const row of rows??[]){const v=row.when?holds(row.when,flags):true;if(v!==false)out.push(row);if(v===true)break;}return {out,closed:out.length>0&&(!out.at(-1).when||holds(out.at(-1).when,flags)===true)};};
  const edges=(id,before)=>{
    const n=raw.nodes[id],flags=set(before,n.enter),links=[];
    for(const e of n.events??[])for(const x of e.effects)if(x.type==='flag')delete flags[x.key];// the event may or may not fire
    const good=open(n.branches,flags);
    for(const b of good.out)links.push({next:b.next,flags:set(flags,b.effects),row:b});
    if(!good.closed)for(const c of n.choices??[])if(!c.when||holds(c.when,flags)!==false)links.push({next:c.next,flags:set(flags,c.effects),row:c});
    if(!good.closed&&n.onSuccess)links.push({next:n.onSuccess,flags});
    if(n.objective.type!=='choice'&&(mayFail(n.objective)||n.timeout||n.failWhen||n.onFailure)){
      const bad=open(n.failureBranches,flags);
      for(const b of bad.out)links.push({next:b.next,flags});
      links.push({next:n.onFailure??'failure',flags});
      if(n.onDisabled)links.push({next:n.onDisabled,flags});
    }
    return links;
  };
  const known=new Map(),rows=new Map();
  const reach=(id,flags)=>{
    if(id==='failure')return true;if(id==='success')return false;
    const key=id+JSON.stringify(Object.entries(flags).sort());
    if(!known.has(key)){known.set(key,false);known.set(key,edges(id,flags).map(link=>walk(id,link)).includes(true));}
    return known.get(key);
  };
  const pay=(effects,id,what)=>{for(const e of effects??[])if(e.type==='credits'&&e.timing!=='immediate'&&e.amount>0)rows.set(id+what,'+'+e.amount+' cr from step '+number.get(id)+what);};
  const walk=(id,link)=>{
    const fails=reach(link.next,link.flags);
    if(fails){pay(raw.nodes[id].enter,id,'');pay(link.row?.effects,id,link.row?.label?', “'+link.row.label.replace(/^“|”$/g,'')+'”':' (branch)');}
    return fails;
  };
  reach(raw.start,{});
  return [...rows.values()];
}
function rewards(m){
  const r=m.rewards,out=['success: '+r.credits+' cr for each eligible pilot, plus any credits in the effects along the way'];
  const extra=failurePay(m.raw,m.number);
  out.push('failure: '+(r.failureCredits?r.failureCredits+' cr for each eligible pilot':'no mission pay')+(extra.length?', but these credits are still paid if they were earned first: '+extra.join('; '):r.failureCredits?'':', and no other credits'));
  if(m.patrolPost)out.push('that system’s standing patrols circle '+pos(m.patrolPost.position)+' in '+sys(m.patrolPost.systemId)+' meanwhile');
  if(m.quietReturn)out.push('nothing random comes after the pilot on the way home once the work is done');
  if(r.rewardFamily){
    const odds=r.odds?{Regular:r.odds.Regular,Rare:r.odds.Rare,Unique:r.odds.Unique}:missionRewardOdds;
    const named=r.namedGear?Object.keys(m.raw.rewards.namedGear).map(k=>'with the '+cap(k)+' compact it is always '+(getFittingOutfit(r.namedGear[k])?.name??fail('outfit '+r.namedGear[k]))+' (`'+r.namedGear[k]+'`)'):[];
    out.push('gear on success'+(r.gearWhen?', only if '+pred(r.gearWhen):'')+': one item of the '+(rewardFamilies[r.rewardFamily]??fail('family '+r.rewardFamily))+' family ('+Object.entries(odds).map(([k,v])=>k+' '+v+'%').join(', ')+')'+(named.length?'; '+named.join('; '):''));
  }
  for(const b of r.bonuses??[])out.push((b.credits?b.credits+' cr '+(b.on==='failure'?'on failure':'more'):'a line without pay'+(b.on==='failure'?' on failure':''))+' if '+pred(b.when)+' (“'+b.text+'”)');
  if(r.pool){
    const when=r.rewardFamily?', when the condition above does not hold':r.gearWhen?', only if '+pred(r.gearWhen):'';
    out.push('prize list on success'+when+(r.poolFrom?' (from '+r.poolFrom+')':'')+': one entry drawn for each pilot, '+r.pool.map(row=>row.odds+'% '+(row.hull?'an order for '+(/^[AEIOU]/.test(poolName(row))?'an ':'a ')+poolName(row)+' (`'+row.hull+'`)':row.grade+' '+poolName(row)+' (`'+row.outfit+'`)')).join(', ')+'; '+poolValue(r.pool)+' cr when nothing on it is left for the pilot');
  }
  for(const l of r.licenses??[])out.push('on success a hull licence, vendor '+(systemNames[l.vendor]??cap(l.vendor))+' (`'+l.vendor+'`), level '+l.level);
  return out;
}
function finishText(f){
  if(f.kind==='atCompletion')return 'paid at once';
  if(f.kind==='dock')return 'paid on docking at '+berth(f.systemId,f.portId)+', or at '+berth(f.fallback.systemId,f.fallback.portId)+' if that is unavailable';
  return fail('unknown finish '+f.kind);
}
function mission(raw){
  const copy=structuredClone(raw),seen=watch(copy),steps=order(raw);
  const m={id:raw.id,raw:copy,steps,nodes:seen.nodes,contact:seen.contact,rewards:seen.rewards,requirements:seen.requirements,patrolPost:seen.patrolPost,quietReturn:seen.quietReturn,
    number:new Map(steps.map((id,i)=>[id,i+1])),endings:[],pickups:pickups(raw),systems:new Set()};
  for(const n of Object.values(raw.nodes))for(const h of [...(n.hails??[]),...(n.events??[]).map(e=>e.hail).filter(Boolean)])m.systems.add(h.systemId);
  const o=offerOf(raw);if(seen.offer)void [seen.offer.systemId,seen.offer.portId,seen.offer.zone,seen.offer.by,seen.offer.approach];
  const L=['### '+seen.title+' (`'+seen.id+'`)'],add=(name,text)=>L.push('- **'+name+':** '+text);
  const kinds={campaign:'campaign mission',arc:'side story',compact:'compact scene'};
  add('Kind',(kinds[seen.kind]??fail('kind '+seen.kind))+(seen.chapter?', chapter '+seen.chapter:'')+'. Run key '+g(seen.concurrencyKey)+'.'
    +(seen.side==='none'?' No navy flies on the pilot’s side.':seen.side?' The '+cap(seen.side)+' navy is on the pilot’s side'+(seen.sideHelp==='holds'?' but stays out of the fights.':seen.sideHelp?fail('sideHelp '+seen.sideHelp):' and helps in the fights.'):seen.sideHelp==='holds'?' Passing navies stay out of its fights.':seen.sideHelp?fail('sideHelp '+seen.sideHelp):'')
    +(seen.resolutionYear?' When it ends, the year becomes '+seen.resolutionYear+'.':''));
  if(seen.canon)add('Canon',gist(seen.canon.event,400)+(/[.!?]$/.test(seen.canon.event)?'':'.')+' Episode: '+seen.canon.episode+' ('+seen.canon.year+').');
  const approach={person:'in person',bar:'in the venue',broker:'through a broker'}[o.approach]??fail('approach '+o.approach);
  add('Offered by',o.by+' at '+berth(o.systemId,o.portId)+(o.zone?', '+zoneName(o.systemId,o.zone):'')+', '+approach+'.'+(m.contact.systemId!==o.systemId||m.contact.portId!==o.portId?' Its giver’s berth is '+berth(m.contact.systemId,m.contact.portId)+'.':''));
  add('Requires',requirementsOf(m).join('; ')+'.');
  if(seen.apart)add('Apart','flown in '+seen.apart.year+' in a region of its own, once '+g(seen.apart.after)+' is resolved'+(seen.apart.empty?'; no port offers any service':'')+'. Closing line: '+quote(seen.apart.closing));
  for(const page of seen.apart?.pages??[])add('Page on the campaign record, '+page.title,gist(page.text,400)+(page.voices??[]).map(v=>' '+speakerName(v.speaker)+(v.when?', if '+pred(v.when):'')+': '+quote(v.text)).join(''));
  add('Situation',gist(seen.premise,200,90));
  const b=seen.brief;
  add('Card','Job: '+b.job+' Success: '+b.success+' Failure: '+b.failure+(b.recommend?' Advice: '+stop(b.recommend):'')+' Tags: '+list(riskTexts({risks:b.risks.map(x=>x)}))+'.');
  add('Speakers',people(m)+'.'+(m.systems.size===1?' All hails play in '+sys([...m.systems][0])+'.':''));
  L.push('- **Steps**');
  const printed=new Map();// a line that an earlier step already has in full: short label, "as in step N"
  for(const id of steps){
    const at=m.number.get(id),lines=step(m,id),label=line=>line.match(/^ {3}- (?:Spawn `[^`]+`|Event `[^`]+`|(?:Hail, |Also )[^[:,]+|Scene|Goal|Battle strength|Optional goal “[^”]+”)/)?.[0].trimEnd();
    for(const line of lines){
      const short=label(line),before=line.length>90&&short?printed.get(line):undefined;
      L.push(before?short+(/Scene|Goal|strength/.test(short)?': as in step ':', as in step ')+before+'.':line);
    }
    const labels=lines.map(label);
    for(const line of lines){const short=label(line);if(short&&!printed.has(line)&&labels.filter(x=>x===short).length===1)printed.set(line,at);}
  }
  L.push('- **Endings**');
  const completion=seen.completion;
  if(completion.failure.kind!=='atCompletion')fail('failure finish '+completion.failure.kind);
  const finishes=new Set(m.endings.filter(e=>e.outcome==='success').map(e=>finishText(completion.success[e.node]??fail(m.id+': no finish for '+e.node))));
  if(finishes.size===1)L.push('   - Every success is '+[...finishes][0]+'.');
  for(const e of m.endings)e.alone=m.endings.filter(x=>x.from===e.from).length===1;
  for(const e of m.endings){
    const pay=finishes.size>1&&e.outcome==='success'?cap(finishText(completion.success[e.node]))+'.':'';
    L.push('   - '+e.label+', from step '+e.from+(e.alone?'':', '+e.via)+'.'+(pay?' '+pay:'')+(e.outcome==='failure'&&e.credits>0?' Pays '+e.credits+' cr for each eligible pilot.':'')+(e.epilogue?' Epilogue: '+e.epilogue:''));
  }
  L.push('- **Rewards**');for(const line of rewards(m))L.push('   - '+cap(line)+'.');
  if(seen.closingHails)for(const key of Object.keys(copy.closingHails)){const h=seen.closingHails[key];add('Closing hail on '+key,speakerName(h.speaker)+' in '+sys(h.systemId)+': '+quote(h.text));}
  const flags=new Map();
  for(const n of Object.values(raw.nodes))for(const e of effectsOf(n))if(e.type==='flag')(flags.get(e.key)??flags.set(e.key,new Set()).get(e.key)).add(value(e.value));
  const carried=[...flags.keys()].flatMap(key=>{const by=[...(readers.get(key)??[])].filter(id=>id!==raw.id).map(missionRef);return by.length?[g(key)+' by '+list(by)]:[];});
  if(seen.reopens)add('Offered again','until it has been completed; a failure or a refusal does not close it.');
  if(carried.length)add('Flags read later',carried.join('; ')+'.');
  void [seen.retired,seen.start];// a retired mission is left out below; the start is step 1
  allRead(copy,raw.id);
  L.push('');
  return L;
}

// ---------- the appendix ----------
const out=[];
const table=(head,rows)=>{out.push('| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|');for(const r of rows){if(r.length!==head.length)fail('table row of '+head[0]);out.push('| '+r.map(cell).join(' | ')+' |');}out.push('');};
out.push('# Appendix B. Mission outlines','');
out.push('*Spoiler warning: this appendix tells every story mission and side story in full, including every fork and ending.*','');
out.push('This appendix is generated from the mission definitions by `node tools/reports/write-spec.mjs`. Run it after a mission changes. Section 11 defines every field, effect, objective and condition named here. The rules are complete. Story text, hails and epilogues are cut to their first whole sentences, as a guide to what new wording must say.','');
out.push('**How to read an outline**','');
out.push('- **Steps** are numbered. “→ step 4, Title” is the next step. “→ ending S1” is a success and “→ ending F1” a failure; both are listed under Endings.');
out.push('- **Branches** are checked in the order written. The first that matches is taken. A step that fails without a link for it ends the mission in failure.');
out.push('- **Forks.** ◇ marks an option that adds order pull, ◆ one that adds ambition pull.');
out.push('- **Positions** are `(x, y, z)` in metres in the system’s own frame. y is up.');
out.push('- **Spawn lines** are effects on entry to the step, in the order shown with the “On entry” lines. They read: group, start position, system, ships, then orders. A ship reads `count× name (hull, role, crew tier, faction, special rules)`. No role means `attacker`, no tier means standard, no faction means outlaw if hostile and civilian if friendly. Hulls are in Appendix A. A default from Section 11.6 is not printed.');
out.push('- **Where the ships of a group stand.** The first ship stands 35 m to the −x side of the position and up to 14 m above or below it. The others form a wedge behind it, in turn to the +x and −x side. Each wing is swept back 34°, or not at all in line abreast. From one ship to the next on the same side is 150 m for a fighter, 260 m for a freighter, 300 m for a frigate, 380 m for a cruiser and 480 m for a capital ship, or 1.5 times the two hull radii together plus 60 m if that is more. A cruiser or capital ship that would overlap something moves to the nearest clear spot, upward first.');
out.push('- **Facing.** No spawn sets a facing. A ship faces +z until its orders turn it. A group that arrives by its own jump point and has a post faces that post. One that arrives through the gate comes out of the gate, whatever its start position says. A launched wing takes off from its carrier.');
out.push('- **Event times** count from the start of the step. “From 14 s, when …” means that at least 14 s have passed and the condition is true at that moment. There is no extra delay after the condition comes true.');
out.push('- **Attack orders.** “Attack only `a`, `b` or `c`” binds every ship of the group to those targets. “Onto `a`” changes the target but keeps the usual rules for answering an attacker.');
out.push('- **Gone and left.** A ship has “left” when it jumped out, flew home or was picked up. A group is “gone” when all its ships are destroyed or disabled, or when one of them has left.');
out.push('- **Hails** play when a pilot of the mission is flying in their system, or when the condition in brackets is met. Of several hails with the same slot, only the first whose condition holds can play. An event’s hail plays with the event.');
out.push('- **Also** lines are extra speakers in a scene. The pilot sees the first three whose condition holds.');
out.push('- **Who is affected.** Credits and standing go to the whole crew unless the line says “acting pilot”. Contacts, station zones, permits, compacts and Psi Corps attention change only for the pilot who chose the option. “At once” means now. Everything else is settled when the mission ends. Standing, contacts, zones and attention are then applied after a failure as well as a success. Permits, licences and gear need a success.');
out.push('- **Credits after a failure.** Credits gained in effects are still paid. If the total of such effects is negative it counts as 0.');
out.push('- **Contacts.** `Name +` means that the contact remembers the pilot well, `Name −` badly. '+list([...strongContact].map(id=>contactById(id).name))+' also keep the confidence score of Section 11.9, so a mark moves it by 24. '
  +'BETRAYAL_LINE');
out.push('- **Trust** is a separate number from −100 to 100. No mission condition reads it. Tamsin Roke’s trust is spent in the Psi Corps favour deal, which needs 10.');
out.push('- **Flags** are the story record. “Flags read later” names the other missions whose conditions use a flag this one sets. People in venues read flags too (see the reactions below).');
out.push('- **Conditions.** A flag alone, like `ch1.report`, means that it is set to true. With “= “x”” it must have that value. “1.1 ended” means that the mission with that number is over, “1.1 succeeded” and “1.1 failed” say how.');
out.push('- **Parting line.** The scene has a line that is spoken when the pilot leaves without an answer.');
out.push('- **As in step N** means: exactly the same as the line with that name in step N.','');
const betrayalLine=out.findIndex(line=>line.includes('BETRAYAL_LINE'));
for(const d of missionDefinitions)for(const n of Object.values(d.nodes))for(const e of effectsOf(n))if(e.type==='contact'&&e.confidence!==undefined)betrayals.push(d.id);
if(betrayals.length)fail('a contact effect sets its own confidence weight; print it');
out[betrayalLine]=out[betrayalLine].replace('BETRAYAL_LINE','No option in these missions uses the −40 weight of a serious betrayal.');

const chapterYears={1:2258,2:2259,3:2260,4:2261,5:2262};
const sections=[1,2,3,4,5].map(c=>['## Chapter '+c+' ('+chapterYears[c]+')',m=>m.chapter===c]);
sections.push(['## Stories without a chapter',m=>!m.chapter]);
let count=0;
for(const [head,test] of sections){
  out.push(head,'');
  // A retired mission is never offered again, so it is not printed. It is still walked, which proves that its fields are known.
  for(const d of missionDefinitions.filter(test)){const lines=mission(d);if(d.retired)continue;count++;out.push(...lines);}
}

// ---------- generated contracts ----------
const pool=watch(variety);
const cultures=list=>list.map(cap).join(', ');
// Rules of a row: every filter it has. Wording is printed by the caller.
function filters(r){
  const bits=[];
  if(r.cultures)bits.push('ports: '+cultures(r.cultures));
  if(r.minYear||r.maxYear)bits.push(r.minYear===r.maxYear?String(r.minYear):(r.minYear??2258)+'–'+(r.maxYear??2262));
  if(r.systems){
    if(Array.isArray(r.systems))bits.push('home: '+r.systems.map(sys).join(', '));
    else for(const [key,text] of [['here','posted in'],['work','work in'],['dest','bound for']])if(r.systems[key])bits.push(text+' '+list(r.systems[key].map(sys),'or'));
  }
  if(r.sites)bits.push('place: '+list(r.sites.map(x=>x.replace(/-/g,' ')),'or'));
  if(r.goods)bits.push('goods: '+list(r.goods.map(goods),'or'));
  if(r.requires)bits.push('needs '+g(r.requires));
  if(r.unless)bits.push('not after '+g(r.unless));
  if(r.unlessAny)bits.push('not after '+list(r.unlessAny.map(g),'or'));
  return bits.join('; ')||'any';
}
out.push('## Generated contracts: text pools','');
out.push('Section 11.10 says how contracts are built. These pools in `content/missions/contract-variety.json` give them titles, reasons, names and voices. The rules of each row are complete. Reasons and lines are cut to their first sentences.','');
out.push('- **Filters.** A row is open when every filter it has is met: the people of the posting port, the year, the system, the place of the job, the goods, and the story flags (“needs” a flag that is set, “not after” a flag that is not set).');
out.push('- **Picking a row.** Take the rows open at that port. A row with a system or flag filter stands in the list three times, one with a people or year filter twice, any other once. Order the list by a seeded roll for each row, with copies evenly spread. Each new board moves on by a step of about 38% of the list’s length that shares no factor with it, so every row comes up before any repeats. If a row does not suit the job (place, goods, work system or destination), take the next one that does.');
out.push('- **Blanks** filled by the game: `{here}` posting system, `{work}` system of the job, `{dest}` destination, `{gang}`, `{captain}`, `{ship}`, `{goods}`, `{giver}`, `{place}` the settlement.');
out.push('- **Lengths:** title 48 characters, reason 200, job 105, cargo name 28, topic title 40, topic text 240, radio line 300, name 40. A captain’s taunt has at most 25 words.','');
const families={shakedown:'Intercept, robbery: raiders stop ships on a lane',lair:'Intercept, hideout: strike a raider base',bounty:'A named captain leads the raiders',rival:'A captain who got away comes back',operation:'Operation: three linked fights against one gang',strike:'Strike: break a navy picket',defence:'Defence: keep raiders off a settlement on a planet',convoy:'Convoy: escort freighters',delivery:'Delivery: carry one named cargo',observation:'Observation: look at a contact',supply:'Supply: bring goods to a port that lacks them',favour:'Favour: a person at the port asks for help'};
for(const family of Object.keys(variety.premises)){
  const rows=pool.premises[family];
  out.push('### '+(families[family]??fail('contract family '+family)),'');
  table(['Row','Title','Reason',...(family==='delivery'?['Cargo']:[]),'Filters','Topic'],rows.map(r=>[g(r.id),r.title,gist(r.premise,90,30),...(family==='delivery'?[r.cargo]:[]),filters(r),r.topic?g(r.topic):'by people']));
}
out.push('### Topics','');
out.push('The “what is going on” paragraph of a card. A row without its own topic uses the list for the people of the port: the first entry whose filters hold.','');
table(['Topic','Title','Gist'],Object.keys(variety.topics).map(id=>[g(id),pool.topics[id].title,gist(pool.topics[id].text,120,50)]));
for(const culture of Object.keys(variety.topicByCulture))out.push('- **'+cap(culture)+':** '+pool.topicByCulture[culture].map(r=>{const f=filters(r);return g(r.topic)+(f==='any'?'':' ('+f+')');}).join(', then ')+'.');
out.push('','### Raider gangs','');
out.push('A gang with a home has its filter written as “home”. Half the time, a job in its home system uses such a gang; otherwise any open gang can appear.','');
table(['Gang','Filters','Fighter call signs','Frigates'],pool.gangs.map(r=>[cap(r.name)+' ('+g(r.id)+')',filters(r),r.calls.map(x=>x).join(', '),r.frigates.map(x=>x).join(', ')]));
out.push('### Named captains','');
out.push('A captain has no filter. Which hull they fly follows the contract level (Section 11.10).','');
table(['Captain','Ship','Story','Taunt','Taunt on return'],pool.captains.map(r=>[r.name+' ('+g(r.id)+')',r.ship,gist(r.hook,150),quote(r.taunt,110),quote(r.again,150)]));
out.push('### Freighter names','');
for(const hull of Object.keys(variety.haulers)){
  const by=new Map();
  for(const r of pool.haulers[hull]){const key=r.culture?cap(r.culture):'Any people';by.set(key,[...(by.get(key)??[]),r.name]);}
  out.push('- **'+({cargo:'Freighter','bulk-freighter':'Bulk freighter'}[hull]??fail('hauler '+hull))+':** '+[...by].map(([k,v])=>k+': '+v.join(', ')).join('. ')+'.');
}
out.push('','### Radio lines','');
out.push('A line may belong to certain peoples (every freighter that says it must be theirs) or to certain gangs. Two times in three such a line is chosen when one fits; otherwise the draw is among all that fit.','');
const lineUse={defenceCall:'A settlement under attack calls',defenceLost:'It has lost its first building',defenceThanks:'The raiders are beaten',haulerCall:'A freighter calls for help',haulerThanks:'A freighter gives thanks',raiderTaunt:'The raiders’ leader taunts the pilot',convoyCall:'The convoy master’s first call',runnerBreaks:'A courier breaks away',runnerStopped:'The courier is stopped',runnerGone:'The courier escapes',callerSignals:'A ship calls for help',callerSilenced:'The calling ship is silenced',callerAnswered:'Help for the raiders arrives',heavyComing:'A heavier ship is on the way',heavyWarning:'The port warns of the heavier ship',surrender:'Raiders surrender',operationStart:'An operation begins',operationHideout:'Orders for the hideout',operationCaptain:'Orders for the captain',siteThanks:'Thanks for a cleared site',operationThanks:'Thanks for a finished operation'};
for(const key of Object.keys(variety.lines)){
  out.push('- **'+(lineUse[key]??fail('lines '+key))+'**');
  for(const r of pool.lines[key])out.push('   - '+(r.cultures?cultures(r.cultures):r.gangs?list(r.gangs.map(g),'or'):'Anyone')+': '+gist(r.text,90,20));
}
out.push('');
allRead(variety,'contract-variety.json');

// ---------- word of mouth ----------
const wordData={venueWord:word.venueWord,wordThreads:word.wordThreads,primers:word.primers,reactions:word.reactions},told=watch(wordData);
for(const key of Object.keys(word))if(!['venueWord','wordThreads','primers','reactions','tipLines','leadLines','wordAbout','wordTruth'].includes(key))fail('venue-word.mjs has a new part: '+key);
const places=new Map();// person -> where they sit, printed once
const person=name=>{const w=whereIs(name);if(w)places.set(name,berth(w.systemId,w.portId));return name;};
const years=y=>y?(y[0]===y[1]?String(y[0]):y[0]+'–'+y[1]):'';
const span=r=>[years(r.years),r.when?'if '+pred(r.when):'',r.until?'until '+pred(r.until):''].filter(Boolean).join('; ')||'any time';
function pays(t){
  const bits=[];
  if(t.credits)bits.push(t.credits+' cr');
  if(t.standing)bits.push(cap(t.standing.faction)+' standing '+signed(t.standing.amount));
  if(t.remember)bits.push((contactById(t.remember.contactId)?.name??fail('contact '+t.remember.contactId))+' '+(t.remember.mark==='+'?'+':'−'));
  if(t.leak){
    const cost=[];
    if(t.leak.standing)cost.push(cap(t.leak.standing.faction)+' standing '+signed(t.leak.standing.amount));
    if(t.leak.psiHeat)cost.push('Psi Corps attention '+signed(t.leak.psiHeat));
    bits.push('leak: '+(cost.join(', ')||fail('leak without a cost'))+' ('+gist(t.leak.text,120)+')');
  }
  return bits.join(', ')||'nothing';
}
const taker=t=>{const limits=span(t);return '**'+person(t.to)+'**'+(limits==='any time'?'':' ['+limits+']')+': '+gist(t.wants,110,30)+' Gives: '+pays(t);};
out.push('## Word of mouth','');
out.push('Section 11.8 has the rules. A piece can be heard, and told, only in its own time. “Until” ends it. Two pieces that contradict each other are settled together at the gate of the system shown.','');
out.push('### Pieces of news','');
table(['Piece','Told by','When','What the Journal notes','Who wants it and what they give','Contradicts, and where it is settled'],told.venueWord.map(w=>[
  g(w.id)+' '+w.title+(w.thread?' (thread '+g(w.thread)+', chapter '+w.chapter+')':''),person(w.from),span(w),w.note+(w.careful?' Warning shown: '+gist(w.careful,200):'')+(w.askWhy?' Second question: “'+w.askWhy+'”':''),
  (w.tell??[]).map(taker).join('<br>')||'nobody; it only informs',
  w.conflict?g(w.conflict)+', at '+sys(w.settle.systemId)+'. This one is '+(w.settle.truth?'true':'false')+'. Recorder: '+quote(w.settle.hail,120):'—']));
for(const t of told.wordThreads){
  out.push('### Thread: '+t.title+' (`'+t.id+'`)','');
  out.push('When the pilot holds every piece of a chapter, the whole chapter can be told once, to one of these people.','');
  table(['Chapter','What it is about','Who wants it and what they give'],t.chapters.map(c=>[c.chapter,gist(c.intro,300),c.tell.map(taker).join('<br>')]));
}
out.push('### “Who is that?”','');
table(['Subject','Told by','When','Gist'],told.primers.map(p=>[p.title+' ('+g(p.id)+')',person(p.from),span(p),gist(p.text,110,30)]));
out.push('### Reactions','');
out.push('What a person says about the pilot’s past. Among the reactions of one person that fit and were not heard yet, the last in this list wins. Hearing it also retires the earlier ones that fit.','');
const said=new Map();
for(const r of told.reactions){void r.id;const row='   - '+cap(span(r).replace(/^if /,''))+': '+gist(r.text,60,20);said.set(person(r.from),[...(said.get(r.from)??[]),row]);}
for(const [name,rows] of said)out.push('- **'+name+'**',...rows);
out.push('');
out.push('### Where these people sit','');
const atPort=new Map();
for(const [name,port] of places)atPort.set(port,[...(atPort.get(port)??[]),name]);
for(const [port,people] of [...atPort].sort(([a],[b])=>a<b?-1:a>b?1:0))out.push('- **'+port+':** '+people.sort().join(', ')+'.');
out.push('');
out.push('### Tips','');
out.push('Tip lines exist for these peoples: '+Object.keys(word.tipLines).map(cap).join(', ')+'. Each has lines for `shortage`, `prize`, `fighting` and `quiet`, with the blanks `{system}`, `{port}`, `{goods}` and `{ship}`. A people without its own set speaks as the League. Each regular also has one line of their own that sends the pilot to the nearest person with news, with the blanks `{person}`, `{port}`, `{system}` and `{about}`.','');
allRead(wordData,'venue-word.mjs');

for(const [i,[test,why]] of SKIPPED.entries())if(!skippedUsed.has(i))fail('SKIPPED entry is out of use: '+test+' ('+why+')');
const text=out.join('\n').replace(/\n{3,}/g,'\n\n');
await writeFile(resolve(root,outPath),text.endsWith('\n')?text:text+'\n');
console.log('Wrote '+count+' mission outlines, '+Math.round(Buffer.byteLength(text)/1024)+' KB to '+outPath);
