// Rivals: a named raider captain who got away, remembered on the pilot (account.rivals, optional and additive).
// A contract with `contract.rivals` may be led by a captain. Badly hurt, the captain sometimes escapes through a jump point
// (combat-rank-scaling.mjs rivalSlips). The job then counts as driven off: part of the pay, no gear, and every pilot of the run remembers the
// captain. A later contract of that kind can bring the captain back (contract-bounty.mjs contractEdition): `contract.returning` holds the old
// meeting, the escort is better, the bounty is paid in full and the gear is certain. Beaten then, the captain is gone and never drawn again.
import {committedLevel,contractOpposition} from './combat-rank-scaling.mjs';

export const RIVALS_MAX=24,LOOSE_MAX=5;
const text=(value,limit)=>typeof value==='string'&&value.length>0&&value.length<=limit;
const valid=row=>row&&typeof row==='object'&&text(row.name,60)&&['loose','gone'].includes(row.state);
/** The stored list, damaged rows left out. */
export const rivalsOf=account=>Array.isArray(account?.rivals)?account.rivals.filter(valid):[];
export const rivalNamed=(account,name)=>rivalsOf(account).find(row=>row.name===name);
export const looseRivals=account=>rivalsOf(account).filter(row=>row.state==='loose'&&text(row.ship,60)&&text(row.systemId,60));
// Gone captains are kept as names only; the oldest rows make room.
function store(account,rows){
  const loose=rows.filter(row=>row.state==='loose').slice(-LOOSE_MAX);
  account.rivals=rows.filter(row=>row.state==='gone'||loose.includes(row)).slice(-RIVALS_MAX);
}
// The marked pack that carries the captain: the attackers spawned with no level shift.
function captainRecord(run){
  return Object.values(run.groups??{}).find(record=>record.config?.hostile&&record.config.ships?.some(ship=>ship.role==='attacker'&&ship.tierShift===undefined&&!ship.solo));
}
/** Called once as a run succeeds, before the pay is worked out: did the captain of the pack get away? */
export function noteDrivenOff(run){
  const contract=run.definitionSnapshot?.contract;
  if(!contract?.rivals||contract.returning||run.drivenOff)return;
  const record=captainRecord(run),lead=record?.outcomes?.[record.ids?.[0]];
  if(!lead?.departed||!contractOpposition(run.definitionSnapshot,committedLevel(run))[0]?.captain)return;
  run.drivenOff={captain:contract.captain.name,systemId:record.systemId};
}
/** Remembers or closes the rival on one pilot's account when that pilot's own settlement runs. */
export function settleRival(account,run){
  const contract=run.definitionSnapshot?.contract,captain=contract?.captain;
  if(!contract?.rivals||!captain||run.stage!=='success')return;
  const rows=rivalsOf(account),others=rows.filter(row=>row.name!==captain.name),known=rows.find(row=>row.name===captain.name);
  if(run.drivenOff){
    if(known?.state==='gone')return;
    store(account,[...others,{name:captain.name,ship:captain.ship,...(captain.hook&&{hook:captain.hook}),systemId:run.drivenOff.systemId,
      level:committedLevel(run),contractId:run.definitionId,epoch:Math.max(0,Math.trunc(Number(contract.epoch))||0),meetings:(known?.meetings??0)+1,state:'loose'}]);
  }else if(contract.returning&&known)store(account,[...others,{name:captain.name,state:'gone'}]);
}
/** What the result screen says about the captain. */
export function rivalLine(run){
  const contract=run.definitionSnapshot?.contract;
  if(run.stage!=='success')return '';
  if(run.drivenOff)return run.drivenOff.captain+' got away through a jump point. The raiders are driven off, and the port pays part of the bounty. Expect to meet this captain again.';
  return contract?.returning?contract.captain.name+' will not be back. The bounty is paid in full.':'';
}
