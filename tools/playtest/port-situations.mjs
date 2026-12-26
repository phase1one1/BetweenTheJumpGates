// Every port in the states a player really arrives in: press every button the port screen offers and see whether the order holds.
// An order is refused when the client let it be pressed, it reached the server, and nothing changed but the receipt.
// This is the one place that prepares a pilot by hand: the state is set at the berth, and from there only the screen is used.
import {writeFileSync} from 'node:fs';
import {openSeat} from './seat.mjs';
import {ports} from '../../packages/sim/port-services.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';

const freight=pilot=>{pilot.account.crates=Math.max(0,pilot.cargoCapacity);};
const junk=(pilot,freeKg)=>{const {remainingKg}=storageStatus(pilot);if(Number.isFinite(remainingKg)&&remainingKg>freeKg)pilot.account.items=[...(pilot.account.items??[]),{id:'playtest-salvage',template:'cargoJunk',category:'outfit',name:'Salvage',massKg:remainingKg-freeKg,tradeable:true}];};
const SITUATIONS={
  comfortable:pilot=>{pilot.account.credits=50000;},
  'locker full':pilot=>{pilot.account.credits=50000;junk(pilot,5);},
  // Bought through the screen first (see `buys`), so that a new part has an old one to displace.
  'locker full, bought parts fitted':pilot=>{pilot.account.credits=50000;},
  'hold full':pilot=>{pilot.account.credits=50000;freight(pilot);},
  poor:pilot=>{pilot.account.credits=3;},
  damaged:pilot=>{pilot.account.credits=2000;pilot.hull=pilot.maxHull*.4;pilot.armor=0;pilot.shield=0;},
};
const PRESSES_PER_TAB=300;
// Leaving, talking and settings are the sessions' business.
const skip=/request departure|journal|settings|comms log|star chart|^pilot\b|switch|server|sortie|close|cancel|hail/i;
const only=process.argv[3]?.split(','),brief=!only;

const orders=[];
const seat=await openSeat({seed:1,sent:(type,message)=>{if((type==='portOrder'||type==='bondedStorage')&&message?.action!=='view')orders.push({type,message});}});
const {region,pilotId}=seat.truth,home=[...region.values()].find(world=>world.pilots.has(pilotId)),pilot=home.pilots.get(pilotId);
const starting=structuredClone(pilot);
let world=home;
function berth(port,state){
  world.pilots.delete(pilotId);
  for(const key of Object.keys(pilot))if(!(key in starting))delete pilot[key];
  Object.assign(pilot,structuredClone(starting),{docked:true,portId:port.id,x:port.x??0,y:port.y??0,z:port.z??0,speed:0,vx:0,vy:0,vz:0});
  world=region.get(port.systemId);world.pilots.set(pilotId,pilot);
  SITUATIONS[state](pilot);
}
const keep=()=>structuredClone(pilot);
const put=saved=>{for(const key of Object.keys(pilot))if(!(key in saved))delete pilot[key];Object.assign(pilot,structuredClone(saved));};
const worth=row=>{const {receipt,lastOrder,credits,...account}=row.account;return JSON.stringify([account,credits,row.loadoutId,row.hull,row.armor,row.shield,row.ammo,row.mountAmmo]);};
const words=row=>row.text.replace(/\s+/g,' ').slice(0,110);

const findings=new Map(),tally={ports:0,buttons:0,orders:0,refused:0};
async function pressAll(port,state){
  berth(port,state);await seat.wait(.4,15);
  if(seat.screen().view!=='port')return;
  const tabs=()=>seat.document.querySelectorAll('#portServices [data-service]').filter(node=>!node.disabled&&node.checkVisibility());
  for(const service of tabs().map(node=>node.dataset.service)){
    const tab=tabs().find(node=>node.dataset.service===service);if(!tab)continue;
    const buys=state.includes('bought parts');
    if(buys?service!=='outfitter':state!=='comfortable'&&!/market|outfitter|shipyard/.test(service))continue;
    tab.click();await seat.wait(.1,15);
    if(buys){await explore(port,state,service,4);junk(pilot,5);await seat.wait(.2,15);}
    await explore(port,state,service,0);
  }
}
/** Presses everything on one tab. With `buy`, it only buys: it keeps what it gets and stops after that many. */
async function explore(port,state,service,buy){
  const saved=keep(),pressed=new Set(),from=new Map();let trail=[],shown=new Set(),last='',slot='',roots=null;
  for(let count=0;count<PRESSES_PER_TAB;count++){
    const rows=seat.screen().buttons.filter(item=>!skip.test(item.text)&&!item.node.closest('header,#portServices,.port-actions'));
    // “Buy and install” is a different button for each item: remember which press brought it up, and try the newest first.
    for(const item of rows)if(!shown.has(words(item)))from.set(words(item),last);
    shown=new Set(rows.map(words));
    roots??=shown;
    // The Dealer's list follows the chosen slot, so “Dealer” is a new button after each slot.
    const key=item=>words(item)+'<'+(item.text==='Dealer'?slot:item.text.length<40?from.get(words(item)):''),fresh=rows.filter(item=>!pressed.has(key(item)));
    const row=fresh.find(item=>from.get(words(item))===last)??fresh.find(item=>item.text==='Dealer')??fresh[0];
    if(!row)break;
    last=words(row);if(roots.has(last)&&last!=='Dealer')slot=last;
    pressed.add(key(row));tally.buttons++;trail=[...trail.slice(-3),last];
    const before=worth(pilot),sentBefore=orders.length;
    pilot.account.receipt='';
    seat.click(row);await seat.wait(.1,15);
    if(orders.length>sentBefore){
      const {message}=orders.at(-1);
      tally.orders++;if(process.env.PLAYTEST_ORDERS)console.log(state,service,buy,JSON.stringify(message).slice(0,140),worth(pilot)===before?'same':'changed',pilot.account.receipt.slice(0,110));
      if(buy){if(worth(pilot)!==before&&--buy===0)return;continue;}
      if(worth(pilot)===before&&pilot.account.receipt){
        tally.refused++;
        const key=[message.action,pilot.account.receipt.replace(/[\d.,]+/g,'#').slice(0,60)].join('|'),old=findings.get(key);
        if(old){old.times++;if(!old.ports.includes(port.id))old.ports.push(port.id);}
        else findings.set(key,{check:'offer-holds',saw:`At ${port.name}, ${state}: “${words(row)}” could be pressed, and the port answered “${pilot.account.receipt.slice(0,180)}”`,action:message.action,order:message,trail,tab:service,state,times:1,ports:[port.id]});
      }
      if(worth(pilot)!==before){put(saved);await seat.wait(.1,15);}
    }
    for(const dialog of seat.document.querySelectorAll('dialog:modal'))dialog.close();
  }
}
function errorsAt(port,state){for(const {error} of seat.errors.splice(0)){const text=String(error.stack??error).split('\n').slice(0,4).map(line=>line.trim().replace(/\(?file:\S*\/(apps|packages)\//,'($1/')).join(' ').slice(0,320),old=findings.get(text);if(old)old.times++;else findings.set(text,{check:'no-errors',saw:`Client error at ${port.name}, ${state}: ${text}`,times:1,ports:[port.id]});}}
const began=Number(process.hrtime.bigint());
const hangars=new Set();
for(const port of ports){
  if(only&&!only.includes(port.id))continue;
  if(!region.get(port.systemId))continue;
  tally.ports++;
  for(const state of Object.keys(SITUATIONS)){
    // Ports that sell the same things from the same yard behave alike in the rarer states.
    const kind=JSON.stringify([port.services.hangar?.stock??port.services.hangar,!!port.services.market])+state;
    if(brief&&state!=='comfortable'&&hangars.has(kind))continue;
    hangars.add(kind);
    try{await pressAll(port,state);}catch(error){findings.set(port.id+state,{check:'no-errors',saw:`At ${port.name}, ${state}: ${String(error.stack).slice(0,300)}`,times:1,ports:[port.id]});}
    errorsAt(port,state);
  }
}
const result={kind:'ports',wall:Math.round((Number(process.hrtime.bigint())-began)/1e9),tally,findings:[...findings.values()].sort((a,b)=>b.times-a.times)};
if(process.argv[2]&&process.argv[2]!=='-')writeFileSync(process.argv[2],JSON.stringify(result));
console.log(`ports: ${tally.ports} ports, ${tally.buttons} buttons pressed, ${tally.orders} orders sent, ${tally.refused} refused, in ${result.wall} s`);
if(process.argv[2]==='-')for(const row of result.findings)console.log(' ',row.times+'x',row.saw,row.ports.length+' ports',row.trail?'\n      after: '+row.trail.join(' > ')+'\n      order: '+JSON.stringify(row.order):'');
process.exit(0);
