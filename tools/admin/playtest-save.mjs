// Makes a named save that starts right before one story mission, to playtest it without the campaign before it:
//   node tools/admin/playtest-save.mjs --mission 5.2 --save try-5-2 [--answers order|ambition|mixed]
// The missions before it are walked through their real offers, answers and orders (tools/playtest/past.mjs), so the save holds what a pilot who
// played them would have. It writes one new SQLite file for `play.mjs --save <name> --import-sqlite`, and touches no other save and no database.
// The pilot has no owner and is marked `handover`: the first player who asks takes it over (apps/server/sortie-save.mjs).
import {spawnSync} from 'node:child_process';
import {closeSync,existsSync,mkdirSync,openSync,rmSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {savePath} from '../../apps/server/sortie-save.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {offerOf} from '../../packages/sim/mission-offers.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {linuxNode,wslPath} from '../validation/lib/host.mjs';
import {CHARACTERS,berth,opened,walkTo} from '../playtest/past.mjs';
import {openRoom} from '../playtest/room.mjs';

const playable=missionDefinitions.filter(row=>!row.retired);
const PILOT={name:'Meridian One',loadoutId:'meridian-courier'};

/** `wanted`: an episode number (5.2) or a mission id. */
export function findMission(wanted){
  const found=playable.find(row=>row.id===wanted||row.title.startsWith(wanted+' · '));
  if(!found)throw Error('No mission is called '+wanted+'. Use an episode number or one of: '+playable.map(row=>row.id).join(', '));
  return found;
}
/** The file for this save. Refuses a name that is not a try- save, and a save that is already there. */
export function newSaveFile(name,folder){
  if(!/^try-./.test(name??''))throw Error('A playtest save must have a name that starts with try-, for example try-5-2.');
  const file=savePath(name,folder);
  if(existsSync(file))throw Error('The save '+name+' already exists. Nothing was changed. Choose another name.');
  return file;
}
/** What the player does first, in the words on the screen. `by`: who has the offer there, which is not always the person the mission names. */
export function firstStep(definition,by){
  if(definition.apart)return `Open the Journal (N), choose Campaign, and under After the campaign press Fly it at “${definition.title}”.`;
  const port=portById.get(offerOf(definition).portId);
  return `You are docked at ${port.name}. Open ${port.services.bar.name} and talk to ${by}, who has “${definition.title}”.`;
}
/** Walks one pilot up to the mission and returns the save as text, after opening it once more to see that the mission is still on offer. */
export async function playtestSave(definition,answers='order'){
  if(!CHARACTERS[answers])throw Error('--answers is one of: '+Object.keys(CHARACTERS).join(', '));
  const room=await openRoom({save:true}),link=room.connect(PILOT,()=>{});
  const story=walkTo(room.region,link.sessionId,answers,definition.id),at=berth(room.region,link.sessionId,definition);
  link.leave();
  const save=JSON.parse(room.saved()),[seat]=Object.values(save.seats);seat.handover=true;
  const text=JSON.stringify(save),again=await openRoom({save:text}),back=again.connect(PILOT,()=>{});
  const pilot=locate(again.region,back.sessionId).pilots.get(back.sessionId),by=missionSystemView(again.region,pilot,missionDefinitions).offers.find(row=>row.id===definition.id&&row.here)?.resident;
  if(!opened(again.region,back.sessionId,definition.id)||!definition.apart&&!by)throw Error(definition.title+' is no longer on offer once the save is loaded.');
  return {text,story,by,at:{...at,ship:describeLoadout(seat.loadoutId,seat.account.training?.ranks).hull.name}};
}
/** Writes the save as a new file. The exclusive open means a file that appears meanwhile is never written over. */
export function writeSave(file,text){
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  closeSync(openSync(file,'wx',0o600));
  try{
    const database=new DatabaseSync(file);
    try{
      database.exec('CREATE TABLE sortie (id INTEGER PRIMARY KEY CHECK(id = 1), payload TEXT NOT NULL)');
      database.prepare('INSERT INTO sortie (id,payload) VALUES (1,?)').run(text);
    }finally{database.close();}
  }catch(error){rmSync(file,{force:true});throw error;}
}

async function main(){
  const {values}=parseArgs({options:{mission:{type:'string'},save:{type:'string'},answers:{type:'string',default:'order'}}});
  if(!values.mission||!values.save)throw Error('Usage: node tools/admin/playtest-save.mjs --mission <5.2 or id> --save try-<name> [--answers order|ambition|mixed]');
  const definition=findMission(values.mission),file=newSaveFile(values.save),{text,story,by,at}=await playtestSave(definition,values.answers);
  writeSave(file,text);
  const open=story.find(row=>row.status==='active');
  console.log(`Save ${values.save}: ${PILOT.name}, ${at.ship}, ${at.credits} cr, year ${at.year}, ${story.length} missions behind them (${values.answers}).`);
  console.log(`1. Start:  node scripts/play.mjs --lan --port 2660 --save ${values.save} --import-sqlite --build`);
  console.log(`2. Open the page and press “Take over ${PILOT.name}”, then “Resume as ${PILOT.name}”.`);
  console.log('3. '+firstStep(definition,by)+(open?` “${playable.find(row=>row.id===open.mission).title}” is under way at the same time.`:''));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  // The server room needs the packages installed for Linux, as the host does.
  if(process.platform==='win32'){
    const root=fileURLToPath(new URL('../../',import.meta.url));
    process.exit(spawnSync('wsl.exe',['--cd',wslPath(root),'-e',linuxNode(),'tools/admin/playtest-save.mjs',...process.argv.slice(2)],{stdio:'inherit'}).status??1);
  }
  try{await main();process.exit(0);}catch(error){console.error(error.message);process.exit(1);}
}
