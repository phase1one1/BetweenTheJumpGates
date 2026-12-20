// Spawn-ship field `battleDamage:<severity>` (above 0, at most 1): a ship that arrives already scarred. It is cosmetic only.
// The sim seeds a few `hullScars` marks (the shape combat-strike.mjs appends for real hits) at deterministic ship-local points on the hull's skin,
// and the snapshot row carries `battleDamage` so the client vents and shows the hot wound while the hull is still whole (apps/client/hull-scorches.js).
// Hull, armour, shield, speed, weapons and AI are untouched. Real hits later replace marks through the usual keep-the-last-6 rule.
import {shipBoxes} from './ship-boxes.mjs';
import {hullDistance,hullExtents} from './compound-sweep.mjs';

export const battleDamageProblem=value=>value===undefined||typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1?null:'battleDamage must be above 0 and at most 1';

function seeded(seed){
  let state=2166136261;
  for(const char of String(seed))state=Math.imul(state^char.charCodeAt(0),16777619);
  const mix=value=>{value^=value>>>16;value=Math.imul(value,2246822519);value^=value>>>13;value=Math.imul(value,3266489917);return (value^(value>>>16))>>>0;};
  // Seeds that differ in one character (run counters) must give unrelated sequences: finalise the hash and every step.
  state=mix(state);
  return ()=>{state=(state+0x9e3779b9)|0;return mix(state)/4294967296;};
}
const origin={x:0,y:0,z:0,yaw:0,pitch:0,roll:0};
const round=value=>Math.round(value*10)/10;

/** Marks for `hullId`, raked from one struck flank: an uneven, partly overlapping cluster on that side, one stray far from it, never a mirrored pair.
 *  From the hull centre each mark looks outward along a direction and rests where that line first meets the hull boxes, as the client projects it. */
export function battleDamageScars(hullId,severity,seed){
  const boxes=shipBoxes({hullId}),extents=hullExtents(boxes);
  if(!boxes.length||!(extents.radius>0)||battleDamageProblem(severity))return [];
  const next=seeded(seed),count=Math.min(6,Math.max(3,Math.round(2+4*severity)));
  const longest=2*Math.max(extents.x,extents.y,extents.z),margin=.6;
  // Relative sizes by rank: one dominant wound, one or two medium, the rest a quarter to a third of the main one.
  const ranks=[1,.55+.15*next(),.45+.15*next()].slice(0,count>=5?3:2);
  while(ranks.length<count)ranks.push(.25+.08*next());
  const flank=next()<.5?-1:1,direction=next()<.5?-1:1,start=(next()-.55)*extents.z*.7;
  // Cluster targets walk along the flank at irregular steps; the last mark is the stray on the far side of the ship.
  const targets=[];let z=start;
  for(let i=0;i<count-1;i++){targets.push({side:flank,z,rank:i});z+=direction*extents.z*(.1+.22*next());}
  targets.push({side:next()<.5?flank:-flank,z:(z>0?-1:1)*extents.z*(.55+.3*next()),rank:count-1});
  // A small ship is seen whole and mostly from above: its wounds sit higher on the hull, and the main one is at least the client's own breach size (hull-scorches.js breachSite).
  const small=extents.radius<60,main=Math.max(longest*.09,Math.min(22,extents.radius*.24));
  const scars=[];
  for(const target of targets){
    // An open frame (a Starfury's X) lets many lines through: after eight misses the search looks further up, down and along the hull.
    for(let attempt=0;attempt<32;attempt++){
      const wide=attempt<8?1:3;
      const aim=[target.side*extents.transverse*(.45+.4*next()),small&&wide===1?(.45+.5*next())*extents.y:(next()-(wide>1?.5:.25))*extents.y*.5*wide,Math.max(-extents.z*.95,Math.min(extents.z*.95,target.z+(attempt?(next()-.5)*extents.z*.2*wide:0)))];
      const length=Math.hypot(...aim);
      if(!(length>0))continue;
      const unit=aim.map(v=>v/length);
      let found;
      for(let range=extents.radius+4;range>=0;range-=.5){
        if(hullDistance(origin,{x:unit[0]*range,y:unit[1]*range,z:unit[2]*range},boxes)<=0){found=range;break;}
      }
      if(found===undefined)continue;
      const point=unit.map(v=>round(v*(found+margin)));
      if(!point.every(Number.isFinite))continue;
      if(scars.some(scar=>Math.hypot(...point.map((v,i)=>v-scar.point[i]))<Math.max(.8,longest*.015)))continue;
      // No mirror image: nothing sits where another mark's reflection across the centre line would be (only marks on opposite sides can pair).
      if(scars.some(scar=>point[0]*scar.point[0]<0&&Math.hypot(point[0]+scar.point[0],point[1]-scar.point[1],point[2]-scar.point[2])<longest*.12))continue;
      const size=round(Math.max(.85,main*ranks[Math.min(target.rank,ranks.length-1)]*(.6+.4*severity)));
      scars.push({id:scars.length+1,point,size});
      break;
    }
  }
  return scars;
}

/** Seeds `ship.hullScars` and the `battleDamage` flag. Never touches hull, speed, weapons or AI. A ship already marked keeps its marks.
 *  The engine calls this for every ship a mission presents as damaged: spawned with `battleDamage` or `disabled` (mission-effects.mjs),
 *  or crippled by script (mission-cripple.mjs). Missions need no marks of their own. */
export function applyBattleDamage(ship,severity){
  if(ship.battleDamage>0||severity===undefined||battleDamageProblem(severity))return;
  const scars=battleDamageScars(ship.hullId,severity,ship.id);
  ship.battleDamage=severity;
  // Marks from the last real hits stay beside the seeded ones; ids continue after them, so every mark keeps its own look on the client.
  const hits=(ship.hullScars??[]).slice(-2),last=hits.at(-1)?.id??0;
  if(scars.length)ship.hullScars=[...hits,...scars.map(scar=>({...scar,id:scar.id+last}))];
  ship.battleScars=last+scars.length;// combat-strike.mjs keeps ids up to this count through later hits
}
export const DISABLED_DAMAGE=.8;// a ship that spawns disabled
export const crippledDamage=hullShown=>Math.min(1,Math.max(.4,1-hullShown));// the less hull it shows, the worse it looks
