// What the Journal's Campaign tab is told: who to see and why, the last things that happened in a run, and the chapter so far.
import test from 'node:test';
import assert from 'node:assert/strict';
import {telepathsRun} from './telepaths-support.mjs';
import {definitions,newRegion,place} from './mission-autoplay-support.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionSystemView} from './mission-system.mjs';
import {leadReason,leadText} from './mission-venue.mjs';
import {plainLine} from './plain-line.mjs';
import {RECENT_STEPS,STORY_ROWS,recentSteps,storySoFar} from './mission-story.mjs';

const mission=id=>definitions.find(row=>row.id===id);

test('a story contact is named with a place and a reason, and a broker stays a stranger',()=>{
  assert.equal(leadText(mission('ch5-no-answer')),'Zack Allan, Blue Sector at Babylon 5');
  assert.equal(leadReason(mission('ch5-no-answer')),mission('ch5-no-answer').brief.job);
  assert.equal(leadText(mission('ch1-mind-war')),'Iona Vale, The Tide Table at New Harbor Exchange');
  for(const id of ['compact-vorlon','compact-shadow']){assert.match(leadText(mission(id)),/^Someone is asking after you in /);assert.equal(leadReason(mission(id)),undefined);}
  // The next story mission of a new campaign, as the server sends it.
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat:p';
  initializeMissionSystem(region,definitions);place(region,pilot,'epsilon',{portId:'station'});
  const view=missionSystemView(region,pilot,definitions),lead=view.leads.find(row=>row.id==='ch1-firing-line');
  assert.equal(lead.text,'Mara Venn, Red Sector at Babylon 5');assert.match(lead.reason,/New Harbor/);
  assert.equal(view.story,undefined,'nothing is finished yet');
  for(const row of view.leads)for(const definition of definitions)assert.ok(!(row.text+' '+(row.reason??'')).includes(definition.title),'a lead never names the mission');
});

test('a finished mission becomes one line of its chapter for the pilot who flew it, and what just happened is at most two lines',()=>{
  const s=telepathsRun();
  try{s.to('no such step');}catch{}
  const run=s.run(),definition=run.definitionSnapshot;
  assert.equal(run.stage,'success');
  const {story}=missionSystemView(s.region,s.pilot,definitions);
  assert.equal(story.chapter,5);assert.equal(story.rows.length,1);
  const [row]=story.rows;
  assert.equal(row.title,mission('ch5-tragedy').title);assert.equal(row.status,'success');
  assert.ok(row.text.length<=150&&run.epilogue.startsWith(row.text.slice(0,40)),row.text);
  assert.equal(recentSteps(definition,run).length,RECENT_STEPS);
  assert.ok(recentSteps(definition,run,99).some(text=>text.startsWith('You chose: ')));
  assert.equal(storySoFar(s.region.missionGraph,'seat:somebody else',[]),null,'a pilot who was not there has no line');
  // Bounded however long the save grows, and a mission flown twice tells its last ending.
  const many=Array.from({length:40},(_,index)=>({...run,id:'run-'+index,definitionId:'mission-'+index})),state={tracked:{},runs:[...many,{...run,id:'again',definitionId:'mission-39',stage:'failure',epilogue:'Lost.'}]};
  const long=storySoFar(state,run.members[0].id,[]);
  assert.equal(long.rows.length,STORY_ROWS);assert.deepEqual([long.rows.at(-1).status,long.rows.at(-1).text],['failure','Lost.']);
});

test('a line is whole sentences, up to its limit, with its quotation closed',()=>{
  assert.equal(plainLine('Dr. Franklin left. Then came the ships. And more.'),'Dr. Franklin left. Then came the ships.');
  assert.equal(plainLine('She said: “Go now. Do not wait. Run.”'),'She said: “Go now. Do not wait.”');
  assert.equal(plainLine('One two three four five six',12),'One two…');
  assert.equal(plainLine(undefined),'');
});
