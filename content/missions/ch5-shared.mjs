// What more than one chapter 5 mission uses. A helper only one mission needs lives in that mission’s file.

export const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
export const flag=(key,value)=>({type:'flag',key,value});
export const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
export const credits=amount=>({type:'credits',amount});
export const at=(systemId,portId)=>({systemId,portId});
export const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
export const is=(key,value)=>({flag:key,equals:value});
export const timed=(id,after,systemId,speaker,text,effects=[])=>({id,after,trigger:{kind:'elapsed'},effects,hail:{speaker,text,systemId}});
export const raiderShip=(name,count)=>({hullId:'vorchan',name,role:'attacker',count,faction:'centauri',tier:'standard'});
export const droneWing=(name,count=3)=>[{hullId:'sentri',name,role:'attacker',count,faction:'centauri',tier:'green'}];
export const darkShip=withdrawAt=>[{hullId:'dark-ship',name:'Unresolved contact',role:'attacker',shrouded:true,withdrawAt}];
export const crippleAll=groups=>groups.map(group=>({type:'cripple',group,hullShown:.25}));
// The warships an order for a cruiser can become (ship-orders.mjs): one from each navy that sells to outsiders.
export const cruiserHulls=['tloth','hyperion','vorchan','tinashi'];
// 5.5 the ledger of lives: Delenn's slate, read at the Red Sector dock desk. One page = one or two Continue nodes.
// Turning a page is not an answer, so `record:false` keeps it off the result's "What you chose".
export const page=(title,text,voices,next)=>({title,at:at('epsilon','station'),text,voices,objective:{type:'choice'},choices:[continueTo('turn',next,'Turn the page','The slate goes on.',{record:false})]});
