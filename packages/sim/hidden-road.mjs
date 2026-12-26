// The hidden road (spec 17.19): the people who hide telepaths from the Psi Corps. Each pilot has a trust with them, -4 to +4, read from the answers in
// the pilot's own mission receipts: nothing is stored, so the answers in an old save count. The table is content/consequences/road.json.
// psi-heat.mjs, pull.mjs and the venue code read it.
import roadData from '../../content/consequences/road.json' with {type:'json'};
import {perHistory} from './derived-cache.mjs';

export const ROAD_LIMIT=4;
export const ROAD_WARNS=1;// warns before a Corps inspection (psi-pursuit.mjs)
export const ROAD_BERTH=2;// finds one safe berth a year (psi-heat.mjs takeRoadBerth)
const table=roadData.choices,people=new Map(roadData.people.map(row=>[row.name,row.closed]));
const isInt=value=>Number.isInteger(value);

// What one answer does to the trust: +1, -1 or 0.
export const roadSide=(missionId,choiceId)=>Object.hasOwn(table,missionId??'')&&Object.hasOwn(table[missionId],choiceId??'')?table[missionId][choiceId]:0;
/** The pilot's trust, -4 to +4. A mission counts once, as it was last flown, whether it succeeded or not. */
export const roadTrust=account=>Array.isArray(account?.missionReceipts)?trustFrom(account.missionReceipts):0;
const trustFrom=perHistory(receipts=>{
  const last=new Map();
  for(const receipt of receipts){
    if(!receipt||!Object.hasOwn(table,receipt.missionId??'')||receipt.policyVersion===2&&receipt.worker!==true)continue;
    const side=(Array.isArray(receipt.choices)?receipt.choices:[]).reduce((sum,id)=>sum+roadSide(receipt.missionId,id),0);
    if(side)last.set(receipt.missionId,Math.sign(side));
  }
  const total=[...last.values()].reduce((sum,side)=>sum+side,0);
  return Math.max(-ROAD_LIMIT,Math.min(ROAD_LIMIT,total));
});
export const roadKnown=account=>roadTrust(account)!==0;

// ---- predicate {road:{min?,max?}} over a run.personal snapshot (pull.mjs personalWithPull); absent means 0 ----
export function testRoadPredicate(spec,personal){
  const trust=isInt(personal?.road)?personal.road:0;
  return (spec.min===undefined||trust>=spec.min)&&(spec.max===undefined||trust<=spec.max);
}
export function roadTargetProblem(spec){
  if(!spec||typeof spec!=='object'||Array.isArray(spec)||Object.keys(spec).some(key=>!['min','max'].includes(key)))return 'road predicate takes only min and max';
  for(const field of ['min','max'])if(spec[field]!==undefined&&(!isInt(spec[field])||Math.abs(spec[field])>ROAD_LIMIT))return 'road '+field+' must be an integer -'+ROAD_LIMIT+'..'+ROAD_LIMIT;
  if(spec.min===undefined&&spec.max===undefined)return 'road predicate needs min or max';
  if(spec.min!==undefined&&spec.max!==undefined&&spec.min>spec.max)return 'inverted road range';
  return null;
}

// ---- who no longer talks to a pilot below 0 ----
export const roadPeople=[...people.keys()];
/** The people of the road who will not talk to this pilot: name -> what they say instead. Empty at 0 or above. */
export const roadClosed=account=>roadTrust(account)<0?people:new Map();
