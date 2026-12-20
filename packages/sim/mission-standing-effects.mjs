import {standingOf} from './faction-standing.mjs';

// The public board stays the same for everyone. Each participating pilot can
// repair one relationship through a local survey under Babylon 5's protection.
const labels={earth:'Earth Alliance',narn:'Narn',centauri:'Centauri',minbari:'Minbari',drazi:'Drazi',ranger:'Rangers',civilian:'Civilian'};
function reconciliation(info,account){
  const survey=info?.issuer?.id==='b5-security'&&info.variant==='observation'&&info.workSystemId==='epsilon';
  const relief=info?.issuer?.id==='b5-security'&&info.variant==='convoy';
  if(!survey&&!relief)return;
  let faction,lowest=0;
  for(const id of Object.keys(labels)){
    const value=standingOf(account,id);
    if(value<lowest){lowest=value;faction=id;}
  }
  if(!faction)return;
  // Do not stack a full repair on top of the normal Earth issuer credit.
  const amount=Math.min(10,-lowest)-(faction===info.issuer.standing?1:0);
  if(amount>0)return {faction,amount};
}

// Don’t infer a military strike from info.enemy alone. The generator also
// records wartime enemies on relief and civilian contracts.
function rivalCost(info){
  if(info?.variant==='strike'&&Object.hasOwn(labels,info.enemy)&&info.enemy!==info.issuer?.standing)
    return {faction:info.enemy,amount:-3};
}
export const standingLabel=faction=>labels[faction]??faction;
/** The standing a success moves on top of the issuer's own: {faction, amount}, or nothing. */
export const contractExtraStanding=(info,account)=>rivalCost(info)??reconciliation(info,account);
export function contractStandingNote(info,account){
  const rival=rivalCost(info);
  if(rival)return 'Destroying the picket costs '+Math.abs(rival.amount)+' standing with '+labels[rival.faction]+'.';
  const repair=reconciliation(info,account);
  if(repair)return 'Reconciliation '+(info.variant==='convoy'?'relief escort':'survey')+'. Extra +'+repair.amount+' with '+labels[repair.faction]+' at current standings. Repairs your lowest standing at completion, up to neutral.';
}

// Apply each change in order, preserving the existing cap at both ends. Fold
// repeated rows only for the receipt so it reports the net movement per pilot.
export function settleStanding(account,run,staged=[]){
  const info=run.definitionSnapshot?.contract;
  const extra=run.stage==='success'&&contractExtraStanding(info,account);
  const totals=new Map();
  for(const {faction,amount} of extra?[...staged,extra]:staged){
    const before=standingOf(account,faction),after=Math.max(-100,Math.min(100,before+amount));
    (account.missionStanding??={})[faction]=after;
    const first=totals.get(faction)?.before??before;
    totals.set(faction,{faction,amount:after-first,before:first,after});
  }
  return [...totals.values()].filter(row=>row.amount!==0);
}
