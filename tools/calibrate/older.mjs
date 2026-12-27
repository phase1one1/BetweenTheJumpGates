// Makes today's harness start in a game that is older than it. The harness imports files and names of the game that came later. For the few it needs
// on a whole flight there is a stand-in here, made of what the old game has; every other missing name throws when it is called. The old game itself
// never imports any of it, so it runs as it was. A game that still doesn't start is reported and left out, not ported.
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';

const STATIC=/(import|export)\s*(\*\s*as\s+\w+|\w+(?:\s*,\s*\{[^}]*\})?|\{[^}]*\}|\*)\s*from\s*(['"])(\.{1,2}\/[^'"]+)\3/g;
/** Files that stand alone: a copy of today's is as good as the old one would be. */
const WHOLE=['apps/client/target-view.mjs','packages/sim/sim-random.mjs','tools/review/limits.json'];
/** What copyOf (revisions.mjs) lays over the game besides tools/playtest. */
const OVERLAID=['packages/sim/mission-walk.mjs','packages/sim/benchmark-loadouts.mjs'];
export const STAND='packages/sim/stand-ins.today.mjs';
const stands={
  // Only the words at the head of a result use it: every flight here brings its own ship.
  benchmarkFit:`export const benchmarkFit=()=>({loadout:'aurora-standard',rank:0});`,
  everyShip:`export const everyShip=world=>[...world.traffic??[],...world.ambientTraffic??[],...world.raiders??[],...world.darkContacts??[]];`,
  standingDown:`export const standingDown=ship=>!!(ship.missionHold||ship.missionCeased||ship.missionDepart||ship.missionRetiring||ship.missionWithdrawing||ship.inTransit||ship.missionDeparted);`,
  stationOfShooter:`export const stationOfShooter=owner=>typeof owner==='string'&&owner.startsWith('station:')?owner.split(':')[1]:undefined;`,
  isCapitalHull:`export const isCapitalHull=id=>capitalScale(id)>1;`,
  fleetFits:`export const fleetFits={};`,
  displayLoadout:`export const displayLoadout=id=>describeLoadout(id)??describeLoadout(id,{'mass-1':5});`,
  // As the old scene.js placed the marker: every gun sights down its own mount.
  fixedSightFrame:`export const fixedSightFrame=(fit,pilot,weapon)=>launchFrame(pilot,weapon.offset);`,
  projectileAim:`export function projectileAim(fit,pilot,weapon,target,velocity){if(!target)return;const from=launchFrame(pilot,weapon.offset),aim=projectileLead(from,pilot,target,velocity,weapon);if(aim)return {pilot,from,aim,weapon};}`,
};
/** What the stand-ins are made of, wherever the old game keeps it. */
const made=['launchFrame','projectileLead','describeLoadout','capitalScale'];
/** The names a module exports; '*' in the set when it hands on another module that cannot be read. */
export function exportsOf(file){
  const text=readFileSync(file,'utf8'),names=new Set();
  for(const [,name] of text.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/g))names.add(name);
  for(const [,list] of text.matchAll(/export\s+(?:const|let)\s*\{([^}]*)\}\s*=/g))for(const name of list.split(','))names.add(name.split(':').at(-1).trim());
  // `export const a=…,b=…` in one statement: any name with an `=` after a comma counts, which can only find too many.
  for(const [line] of text.matchAll(/^export (?:const|let) .*$/gm))for(const [,name] of line.matchAll(/,\s*([\w$]+)\s*=(?![=>])/g))names.add(name);
  for(const [,list] of text.matchAll(/export\s*\{([^}]*)\}/g))for(const name of list.split(','))names.add(name.split(/\sas\s/).at(-1).trim());
  for(const [,path] of text.matchAll(/export\s*\*\s*from\s*['"](\.[^'"]+)['"]/g)){const next=join(dirname(file),path);if(existsSync(next))for(const name of exportsOf(next))names.add(name);else names.add('*');}
  if(/export\s+default/.test(text))names.add('default');
  return names;
}
const wanted=clause=>(clause.match(/\{([^}]*)\}/)?.[1]??'').split(',').map(item=>item.trim()).filter(Boolean).map(item=>({item,name:item.split(/\sas\s/)[0].trim()}));
/** `at`: the old game with the harness in it. `root`: today's tree. Returns {copied,stood,dead}: files copied, names stood in for, names that throw. */
export function fitHarness(at,root,first=['tools/playtest/mission-run.mjs',...OVERLAID]){
  const seen=new Set(),queue=[...first],names=new Set(),copied=[];
  for(const path of WHOLE)if(!existsSync(join(at,path))){mkdirSync(dirname(join(at,path)),{recursive:true});cpSync(join(root,path),join(at,path));copied.push(path);}
  // Older rooms open in one step, and older regions run every system on every step.
  const room=join(at,'tools/playtest/room.mjs');
  if(existsSync(room))writeFileSync(room,readFileSync(room,'utf8').replace('room.setup();','(room.setup??room.onCreate).call(room);').replace('{focusSystems}=await','{focusSystems=region=>new Set(region.keys())}=await').replace('{seedSimRandom}=await','{seedSimRandom=()=>{}}=await'));
  while(queue.length){
    const path=queue.shift(),file=join(at,path);if(seen.has(path)||!existsSync(file))continue;seen.add(path);
    const text=readFileSync(file,'utf8'),of=target=>relative(at,join(dirname(file),target)).replaceAll('\\','/');
    for(const [,target] of text.matchAll(/import\(\s*['"](\.{1,2}\/[^'"`]+)['"]/g))if(/^tools\//.test(of(target)))queue.push(of(target));
    const changed=text.replace(STATIC,(whole,word,clause,quote,target)=>{
      const to=of(target);if(/^tools\//.test(to)){queue.push(to);return whole;}
      if(!/\.m?js$/.test(to))return whole;
      const there=existsSync(join(at,to)),has=there?exportsOf(join(at,to)):new Set(),all=wanted(clause),gone=has.has('*')?[]:all.filter(row=>!has.has(row.name));if(!gone.length)return whole;
      for(const row of gone)names.add(row.name);
      const rest=all.filter(row=>!gone.includes(row)),stand=relative(dirname(file),join(at,STAND)).replaceAll('\\','/');
      return `${word}{${gone.map(row=>row.item)}} from ${quote}${stand.startsWith('.')?stand:'./'+stand}${quote}`+(rest.length?`;${word}{${rest.map(row=>row.item)}} from ${quote}${target}${quote}`:'');
    });
    if(changed!==text)writeFileSync(file,changed);
  }
  const dead=[...names].filter(name=>!stands[name]);
  const code=[...names].map(name=>stands[name]??`export const ${name}=()=>{throw Error('${name} is not in this old game');};`).join('\n');
  if(!names.size)return {copied,stood:[],dead};
  const sim=join(at,'packages/sim'),files=readdirSync(sim).filter(name=>/\.mjs$/.test(name)&&!/\.test\.mjs$|today/.test(name)).map(name=>({name,text:readFileSync(join(sim,name),'utf8')}));
  // Only what the stand-ins use is imported: an old game may lack the rest.
  const heads=made.filter(name=>new RegExp('\\b'+name+'\\(').test(code)).map(name=>{const from=files.find(file=>new RegExp('export (?:function|const) '+name+'\\b').test(file.text));return from?`import {${name}} from './${from.name}';`:`const ${name}=()=>undefined;`;});
  writeFileSync(join(at,STAND),heads.join('\n')+'\n'+code+'\n');
  return {copied,stood:[...names].filter(name=>stands[name]),dead};
}
