// The rules a mission definition must keep for its scenery fields (`fallingFire`, `distantBattle`, `page`). No game imports: the graph validator
// and the client read this file.
export const FALL_HIT=45;// metres from the line that a shot reaches
export const FALL_TOP=2600,FALL_BOTTOM=1400;// the line runs this far above and below the place
export const FALL_AFTER=.7;// a shot stays on the list this long after it has fallen, for the picture
export const MAX_FALLING=24;
const between=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
export function fallingFireProblem(fire){
  const known=['systemId','position','radius','rate','warnSeconds','damage'];
  if(!fire||typeof fire!=='object'||Array.isArray(fire)||Object.keys(fire).some(key=>!known.includes(key)))return 'fallingFire is {'+known.join(', ')+'}';
  if(!Array.isArray(fire.position)||fire.position.length!==3||!fire.position.every(Number.isFinite))return 'fallingFire needs a position';
  if(!between(fire.radius,100,4000))return 'fallingFire radius must be 100 to 4000 m';
  if(!between(fire.warnSeconds,.5,5))return 'fallingFire warnSeconds must be 0.5 to 5';
  if(!between(fire.rate,.1,6)||fire.rate*(fire.warnSeconds+FALL_AFTER)>MAX_FALLING)return 'fallingFire rate must be 0.1 to 6 shots a second, at most '+MAX_FALLING+' in the air';
  return between(fire.damage,.01,1)?null:'fallingFire damage is a share of the full shield, above 0 up to 1';
}
// Node field `debrisFront` (debris-front.mjs): a wall of debris that moves along a lane.
export const FRONT_BITE=.5;// seconds between two hits on a pilot who is in it
export const FRONT_HULL_LEFT=.25;// it never takes a pilot's hull below this share
export const FRONT_DEPTH=2600;// metres back from the front that the wall is drawn
export const FRONT_LINGER=40;// seconds the wall lies where it stopped once the step is over
export const FRONT_ROOM=1500;// metres round a gate or a port that a wall which has stopped leaves alone
// The field of a broken planet (broken-planet.mjs, debris-harm.mjs).
export const FIELD_DAMAGE=.03,FIELD_LABEL='Debris field';// the share of a pilot's whole health that a second in the thick of it costs
export function debrisFrontProblem(front,groupShips,events=[]){
  const known=['systemId','from','to','speed','radius','label','groups','damage','warnSeconds','following','after'],spot=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
  if(!front||typeof front!=='object'||Array.isArray(front)||Object.keys(front).some(key=>!known.includes(key)))return 'debrisFront is {'+known.join(', ')+'}';
  if(!spot(front.from)||!spot(front.to)||!between(Math.hypot(...front.to.map((n,i)=>n-front.from[i])),500,60000))return 'debrisFront needs from and to, 500 to 60000 m apart';
  if(!between(front.speed,5,400)||!between(front.radius,200,8000))return 'debrisFront speed must be 5 to 400 m/s and its radius 200 to 8000 m';
  if(!between(front.damage,.002,.08)||!between(front.warnSeconds,3,60))return 'debrisFront damage must be 0.002 to 0.08 of a pilot’s health a second, with warnSeconds 3 to 60';
  if(typeof front.label!=='string'||!front.label.length||front.label.length>40||front.label!==front.label.trim())return 'debrisFront needs a label of up to 40 characters';
  if(front.after!==undefined&&!between(front.after,0,600))return 'debrisFront after must be 0 to 600 seconds';
  if(front.following!==undefined&&!events.some(event=>event?.id===front.following))return 'debrisFront follows an event of its own step';
  if(!Array.isArray(front.groups)||!front.groups.length||front.groups.length>12||new Set(front.groups).size!==front.groups.length)return 'debrisFront needs 1 to 12 groups';
  const wrong=front.groups.find(group=>{const ships=groupShips(group);return !ships||ships.some(ship=>ship.invulnerable);});
  return wrong===undefined?null:'debrisFront can only take ships this mission spawns that can be lost: '+wrong;
}
export const frontLength=front=>Math.hypot(...front.to.map((n,i)=>n-front.from[i]));
/** The front's state, if it belongs to the run's current visit to the step. */
export const frontState=(run,front)=>front&&run.debrisFront?.node===run.node&&run.debrisFront.visit===(run.history?.length??0)?run.debrisFront:null;
/** The row the client draws. It is sent from the start of the step, so the picture is ready before the front moves. */
export function debrisFrontRow(run,node,systemId){
  const spec=node?.debrisFront;
  if(!spec||spec.systemId!==systemId)return null;
  const long=frontLength(spec),state=frontState(run,spec);
  return {id:run.id+':'+run.node,from:spec.from.map(Math.round),dir:spec.to.map((n,i)=>Math.round((n-spec.from[i])/long*1e4)/1e4),radius:spec.radius,speed:spec.speed,gone:Math.round(state?.gone??0),long:Math.round(long)};
}
// Node field `distantBattle:{systemId, position, spread?, busy?, sides?}`: flashes and beams far behind the real fight, drawn by the client
// alone (apps/client/distant-battle-view.js). position: the direction it is seen in. No ship, no shot and no rule stands behind it.
export const BATTLE_SIDES=Object.freeze({shadow:'#b04cff',minbari:'#6fd2ff',vorlon:'#a8ff9e',earth:'#ff9a4a',narn:'#ff5a3c',centauri:'#ffd257',drazi:'#7dff6a',raider:'#ff6a4a'});
export function distantBattleProblem(battle){
  const known=['systemId','position','spread','busy','sides'],within=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  if(!battle||typeof battle!=='object'||Array.isArray(battle)||Object.keys(battle).some(key=>!known.includes(key)))return 'distantBattle is {'+known.join(', ')+'}';
  if(!Array.isArray(battle.position)||battle.position.length!==3||!battle.position.every(Number.isFinite))return 'distantBattle needs a position';
  if(battle.spread!==undefined&&!within(battle.spread,5,90))return 'distantBattle spread must be 5 to 90 degrees';
  if(battle.busy!==undefined&&!within(battle.busy,.2,2))return 'distantBattle busy must be 0.2 to 2';
  return battle.sides===undefined||Array.isArray(battle.sides)&&battle.sides.length===2&&battle.sides.every(side=>Object.hasOwn(BATTLE_SIDES,side))?null:'distantBattle sides are two of '+Object.keys(BATTLE_SIDES).join(', ');
}

export const PAGE_CHARS=8000,PAGE_ENTRIES=60,ENTRY_CHARS=720;
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
const paragraphs=(value,max)=>typeof value==='string'&&value.length<=max&&value.split('\n\n').every(part=>readable(part,max));
export const pageSize=page=>[page.title,page.header??'',...page.entries.map(entry=>entry.text??entry)].reduce((sum,text)=>sum+text.length,0);
/** Every way the entries can turn out must fit, so nothing is ever cut: the whole list counts. */
export function pageProblem(page,predicate){
  const known=['id','title','header','entries'];
  if(!page||typeof page!=='object'||Array.isArray(page)||Object.keys(page).some(key=>!known.includes(key)))return 'a page is {'+known.join(', ')+'}';
  if(!readable(page.id,64)||!readable(page.title,80)||page.header!==undefined&&!readable(page.header,300))return 'a page needs an id, a title of up to 80 and at most a header of up to 300 characters';
  const list=page.entries;
  if(!Array.isArray(list)||!list.length||list.length>PAGE_ENTRIES||new Set(list.map(entry=>entry?.id)).size!==list.length)return 'a page needs 1 to '+PAGE_ENTRIES+' entries with different ids';
  for(const entry of list){
    if(!entry||Object.keys(entry).some(key=>!['id','text','when'].includes(key))||!readable(entry.id,64)||!paragraphs(entry.text,ENTRY_CHARS))return 'a page entry is {id, text, when} with a text of up to '+ENTRY_CHARS+' characters';
    if(entry.when!==undefined)predicate(entry.when);
  }
  if(!list.some(entry=>entry.when===undefined))return 'a page needs one entry without a condition';
  return pageSize(page)>PAGE_CHARS?'a page holds at most '+PAGE_CHARS+' characters, all entries counted':null;
}
