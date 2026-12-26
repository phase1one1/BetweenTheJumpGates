import {factionNames,standingBand,thresholds} from './faction-standing.mjs';
import {standingLabel,standingShortLabel} from './mission-standing-effects.mjs';
import {homeDealer,standingCautions,suppliers} from './faction-benefits.mjs';
import {factionHonors,reservedLines} from './faction-dealer.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {factionShips} from './faction-ships.mjs';
import {outfitStock,shipSales} from './flight-content.mjs';
import {vendorFaction} from './faction-catalog.mjs';
import {activeBelligerents} from './faction-war.mjs';
import {hostilityReason} from './npc-engagement.mjs';

// What a mission did to each faction's standing, one line per faction for the result screen: the change, what it opened (or the next
// thing one more favour opens) and what it costs. Every name comes from the shop data, so a mission never types one.
export const FAVOUR_REACH=8;// points one favour pays (content/missions/standing.mjs)
const steps=[thresholds.friendly,thresholds.trusted,thresholds.ally,thresholds.distinguished,100];
const signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
const outfitName=grade=>outfitStock.find(item=>grade.startsWith(item.id+'_'))?.name;

// The headline a faction opens at exactly this standing: a ship this pilot could then buy, else its signature outfit, else a reserved Rare.
export function standingUnlock(faction,points,account){
  const where=homeDealer[faction],at=value=>({...account,missionStanding:{...account?.missionStanding,[faction]:value}});
  if(points===100)return {name:'the '+factionHonors[faction].name,line:'You can claim the '+factionHonors[faction].name+' at '+where+'.',where};
  if(points===thresholds.distinguished)return {name:'your choice of one Rare outfit',line:'You can requisition one Rare outfit at '+where+'.',where};
  const buys=(sale,portId,value)=>eligibleSale({portId,account:at(value)},sale);
  const kit=factionShips.find(sale=>sale.faction===faction&&sale.minStanding===points&&buys(sale,sale.ports[0],points));
  const hull=kit??shipSales.find(sale=>!sale.naval&&vendorFaction[sale.vendor]===faction&&buys(sale,sale.vendor+'-port',points)&&!buys(sale,sale.vendor+'-port',points-1));
  const supplier=suppliers[faction],rare=reservedLines.find(row=>row.faction===faction&&row.required===points);
  const found=hull?{name:hull.name,where}:supplier.required===points?{name:supplier.label,where:supplier.where}:rare&&{name:'Rare '+outfitName(rare.item),where};
  return found&&{name:'the '+found.name,where:found.where,line:'The '+found.name+(/[^s]s$/.test(found.name)?' are':' is')+' on sale at '+found.where+'.'};
}

// The navies that turn on the pilot for this standing alone, away from Babylon 5, while today's wars last.
function newRivals(graph,account,faction,before,after){
  const belligerents=activeBelligerents(graph?.year,graph?.flags),navies=new Set(belligerents.flatMap(row=>[row.a,...row.b]));
  const hostile=(navy,value)=>hostilityReason({belligerents},navy,{missionStanding:{...account?.missionStanding,[faction]:value}});
  return [...navies].filter(navy=>navy!==faction&&hostile(navy,after)&&!hostile(navy,before));
}
const patrols=navy=>navy==='rangers'?'Ranger':standingShortLabel(navy);

// rows: settled standing rows {faction,before,after}. why: the authored reason of a loss, by faction. graph: the campaign's year and flags.
export function standingLines(rows,{account,graph,why={}}={}){
  const moves=new Map();
  for(const {faction,before,after} of rows??[]){
    if(!Object.hasOwn(suppliers,faction)||!Number.isFinite(before)||!Number.isFinite(after))continue;
    moves.set(faction,{from:moves.get(faction)?.from??before,to:after});
  }
  const lines=[];
  for(const [faction,{from,to}] of moves){
    if(from===to)continue;
    const notes=[];
    if(to>from){
      const crossed=steps.filter(step=>from<step&&to>=step),next=steps.find(step=>step>to);
      for(const step of crossed)notes.push(standingUnlock(faction,step,account)?.line);
      if(!crossed.length&&next-to<=FAVOUR_REACH){
        const unlock=standingUnlock(faction,next,account);
        if(unlock)notes.push('One more favour opens '+unlock.name+' at '+unlock.where+'.');
      }
      const band=standingBand(from);
      if(band!==standingBand(to)&&standingCautions(faction,from).length)notes.push('No longer '+band+'.');
      const rivals=newRivals(graph,account,faction,from,to).map(patrols);
      if(rivals.length){
        const ally=faction==='ranger'?'Ranger':standingShortLabel(faction);
        notes.push('While the war lasts, '+rivals.join(' and ')+' patrols will attack you as '+(/^[AEIOU]/.test(ally)?'an ':'a ')+ally+' ally.');
      }
    }else{
      if(why[faction])notes.push(why[faction]);
      const supplier=suppliers[faction];
      if(from>=supplier.required&&to<supplier.required)notes.push('The '+supplier.label+' at '+supplier.where+' needs +'+supplier.required+' again.');
      const worse=standingCautions(faction,to).filter(text=>!standingCautions(faction,from).includes(text));
      if(worse.length)notes.push(worse.join('. ')+'.');
    }
    lines.push(['Standing · '+factionNames[faction]+' '+signed(to-from)+' (now '+signed(to).replace('+','')+').',...notes.filter(Boolean)].join(' '));
  }
  return lines;
}
