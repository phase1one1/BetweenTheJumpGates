// Walks a character's history without flying: node tools/playtest/past-run.mjs '{"past":"order","to":"ch4-endgame","save":"in.gz","saveTo":"out.gz","story":"story.json"}'
// `to`: up to that mission, not included. `only`: just that one mission, for a story whose flight failed.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {clock} from './browser.mjs';
import {openRoom} from './room.mjs';
import {walk,walkTo} from './past.mjs';
import {missionById} from './mission-start.mjs';
import {sameHarness} from './version.mjs';

const job=JSON.parse(process.argv[2]);sameHarness(job);
const room=await openRoom({seed:job.seed??1,clock,save:job.save?gunzipSync(readFileSync(job.save)).toString():true}),link=room.connect({name:'Newcomer',loadoutId:'meridian-courier'},()=>{});
let story;
try{story=job.only?[walk(room.region,link.sessionId,job.past,missionById(job.only))]:walkTo(room.region,link.sessionId,job.past,job.to);}
catch(error){console.error(error.message);process.exit(4);}
// A walked story takes seconds, so the radio of its last missions would still be waiting: “All ships, stay with us” is no order in the next one.
for(const run of room.region.missionGraph?.runs??[]){delete run.hailEvents;delete run.beatEvents;}
link.leave();writeFileSync(job.saveTo,gzipSync(room.saved()));writeFileSync(job.story,JSON.stringify(story));
console.log(`${job.past}: walked ${story.length} missions${job.to?' up to '+job.to:''}`);process.exit(0);
