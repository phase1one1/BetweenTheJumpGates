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
// Node field `distantBattle: {systemId, position, spread?, busy?, sides?}`: flashes and beams far behind the real fight, drawn by the client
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
