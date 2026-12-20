// Compact scenes are conversations (owner 2026-11-29): real content (content/missions, the real restricted routes, catalogue and fits), through
// the real entry points (missionOrder, advanceMissionSystem, missionSystemView) and the client's pure venue rule (venueOffers).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {vorlonFighterPrice} from './vorlon-ships.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {compactSummary,compactCard,factRows,permitFacts} from './compact-summary.mjs';
import {restrictedRecords} from './compact-routes.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {venueOffers} from '../../apps/client/venue-offers.mjs';
import {resultSections,resultKicker,resultWorthShowing} from '../../apps/client/mission-result-ui.mjs';

const chapterTwo=['ch2-geometry','ch2-coming-of-shadows','ch2-twilight'];
function world({patrons}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0');
  const pilot=epsilon.pilots.get('p0');pilot.legalId='seat-0';Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});pilot.account.credits=1000;
  region.missionOnline.add('seat-0');applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'red',grant:true}]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2260;state.resolved=[...chapterTwo];state.completed=[...chapterTwo];state.flags['canon.vorlonsRevealed']=true;
  pilot.account.pull={order:12,ambition:12};Object.assign(pilot.account.patrons??={},patrons??{});
  return {region,state,pilot};
}
const view=c=>missionSystemView(c.region,c.pilot,missionDefinitions);
const row=(c,id)=>view(c).offers.find(entry=>entry.id===id);
const accept=(c,id)=>missionOrder(c.region,c.pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
const choose=(c,choiceId)=>{const run=c.state.runs.at(-1);return missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions);};

test('compactSummary is built from the real routes, catalogue, fits and missions for vorlon, shadow, haven, broken and none', () => {
  const options={definitions:missionDefinitions};
  assert.deepEqual(compactSummary({patrons:{}},options),{compact:null,haven:null,broken:false});
  const vorlon=compactSummary({patrons:{compact:'vorlon'}},options).compact;
  assert.equal(vorlon.road.destination.systemId,'vorlon_homeworld');
  assert.deepEqual(vorlon.road.steps.map(step=>step.systemId),restrictedRecords.filter(r=>r[3]==='vorlon').map(r=>r[1]));
  assert.ok(vorlon.uniques.some(name=>/crystal/i.test(name)),'the patron outfits are drops');assert.equal(vorlon.gear.length,0,'no patron outfit is sold');
  assert.ok(vorlon.gear.every(item=>item.ports.every(port=>port.portId==='vorlon_homeworld-port'&&port.name==='Envoy reception point')));
  assert.equal(vorlon.ships[0].name,'Vorlon fighter');assert.equal(vorlon.ships[0].price,vorlonFighterPrice);
  assert.ok(vorlon.fits.length>=1);assert.ok(vorlon.uniques.length>=1);
  assert.ok(vorlon.missions.some(mission=>mission.id==='ch3-shadow-dancing'),'the patron story mission with a compact branch');
  assert.equal(vorlon.canBreak,true);assert.match(vorlon.breakCost.join(' '),/only once/);
  const shadow=compactSummary({patrons:{compact:'shadow'}},options).compact;
  assert.equal(shadow.road.destination.systemId,'zhadum');assert.ok(shadow.uniques.some(name=>/phase/i.test(name)));assert.equal(shadow.gear.length,0);assert.equal(shadow.ships.length,1,'the Shadow fighter, sold at Z\'ha\'dum');assert.equal(shadow.ships[0].name,'Shadow fighter');assert.equal(shadow.ships[0].price,vorlonFighterPrice,'both patron fighters cost the same');
  const haven=compactSummary({patrons:{haven:true}},options);
  assert.equal(haven.compact,null);assert.equal(haven.haven.road.destination.systemId,'silent_archive');assert.equal(haven.haven.canBreak,false);assert.equal(haven.haven.breakCost,null);
  assert.equal(haven.haven.ships[0].name,'Techno-mage transport');assert.ok(haven.haven.fits.length>1);
  const broken=compactSummary({patrons:{broken:true,brokenFrom:'shadow'}},options);
  assert.equal(broken.compact,null);assert.equal(broken.broken,true);assert.equal(broken.brokenFrom,'shadow');
  assert.ok(factRows(permitFacts('vorlon',options)).every(r=>r.text.length>0));
});

test('the badge rule: only an unsigned, eligible signing offer makes the broker want a word; a holder gets the About the compact topic', () => {
  let c=world();
  let offers=venueOffers(view(c));
  assert.ok(offers.wantsWord.get('Kosh')?.some(r=>r.id==='compact-vorlon'),'the signing offer wants a word');
  assert.ok([...offers.wantsWord.values()].flat().filter(r=>r.conversation).every(r=>r.compactRole==='sign'));
  assert.equal(offers.compactTopics.size,0);
  c=world({patrons:{compact:'shadow'}});
  offers=venueOffers(view(c));
  assert.equal(offers.wantsWord.has('Morden'),false,'no permanent wants-a-word badge for a holder');
  assert.ok(offers.rows.every(r=>!r.conversation),'no compact row among the offers');assert.ok(!offers.approach?.conversation);
  assert.equal(offers.compactTopics.get('Morden')?.compactRole,'break');assert.equal(offers.compactTopics.get('Morden')?.id,'compact-shadow-break');
  assert.equal(offers.compactTopics.has('Kosh'),false);
});

test('Not yet and Keep leave no result, no Journal row, no claim, no credits; the closing line is kept for the venue', () => {
  const c=world();
  assert.ok(accept(c,'compact-vorlon'),c.state.notice);
  const open=view(c);assert.equal(open.active.kind,'compact');assert.equal(open.active.status,'active');
  assert.ok(open.active.actions.some(a=>a.action==='choose'&&a.choiceId==='notYet'));
  assert.ok(choose(c,'notYet'),c.state.notice);
  const after=view(c);
  assert.equal(c.pilot.account.missionResult,undefined);assert.equal((c.pilot.account.missionResults??[]).length,0);
  assert.equal(c.pilot.account.credits,1000);assert.equal(after.active,null);assert.equal(after.history.length,0);assert.equal((after.claims??[]).length,0);
  assert.equal(after.notice,'');assert.match(after.compactLast.epilogue,/patient/);assert.equal(after.compactLast.by,'Kosh');
  assert.ok(row(c,'compact-vorlon').eligible,'the offer stays open');
  // Held compact: the break scene, Keep.
  const held=world({patrons:{compact:'shadow'}});
  assert.ok(accept(held,'compact-shadow-break'),held.state.notice);
  const keep=view(held).active.actions.find(a=>a.choiceId==='keepFaith');
  assert.equal(keep.label,'Never mind · the compact stands');
  assert.ok(choose(held,'keepFaith'),held.state.notice);
  assert.equal(held.pilot.account.patrons.compact,'shadow');assert.equal(held.pilot.account.missionResult,undefined);
  assert.match(view(held).compactLast.epilogue,/compact stands/);
});

test('signing and breaking leave one consequence card of concrete places, never Mission complete or credits; one hail names the road', () => {
  const c=world();
  assert.ok(accept(c,'compact-shadow'),c.state.notice);assert.ok(choose(c,'sign'),c.state.notice);
  assert.equal(c.pilot.account.patrons.compact,'shadow');
  const signed=c.pilot.account.missionResult;
  assert.equal(signed.compact.action,'signed');assert.equal(resultKicker(signed),'Compact signed');assert.equal(signed.credits,0);
  assert.equal(resultWorthShowing(signed),true);
  const sections=resultSections(signed).sections;
  assert.deepEqual(sections.map(s=>s.id),['compact']);
  const text=JSON.stringify(sections);
  assert.match(text,/Z’ha’dum/);assert.match(text,/Veil phase drive/);assert.match(text,/Leverage fit/);assert.doesNotMatch(text,/Mission complete|Credits/);
  c.pilot.docked=false;// the hail waits for the pilot to undock
  assert.ok(missionHailsFor(c.region,c.pilot,Date.now()+60000).some(h=>/road to Z’ha’dum/.test(h.text)),'the first-time hail');
  c.pilot.docked=true;
  assert.equal(view(c).compact.compact.permit,'shadow');
  // Break scene: Break withdraws, one card of what was lost.
  assert.ok(accept(c,'compact-shadow-break'),c.state.notice);assert.ok(choose(c,'break'),c.state.notice);
  assert.equal(c.pilot.account.patrons.compact,undefined);assert.equal(c.pilot.account.patrons.broken,true);
  const broken=c.pilot.account.missionResult;
  assert.equal(broken.compact.action,'broken');assert.equal(resultKicker(broken),'Compact broken');
  assert.match(JSON.stringify(resultSections(broken).sections),/closed to you/);
  const lost=compactCard('shadow','broken');assert.equal(lost.title,'Compact broken');
});

test('a conversation closes quietly when the pilot leaves, and a scene saved before conversations existed closes on load', () => {
  const c=world();
  assert.ok(accept(c,'compact-vorlon'),c.state.notice);
  Object.assign(c.pilot,{docked:false,portId:null});advanceMissionSystem(c.region,.1,missionDefinitions);
  const run=c.state.runs.at(-1);assert.equal(run.stage,'failure');assert.equal(c.pilot.account.missionResult,undefined);assert.equal(c.pilot.account.patrons.compact,undefined);
  assert.equal(c.pilot.account.pull.order,12,'no penalty');
  Object.assign(c.pilot,{docked:true,portId:'station'});
  assert.ok(row(c,'compact-vorlon').eligible,'the offer is unchanged');
  // An old save: a run without the conversation mark.
  assert.ok(accept(c,'compact-vorlon'),c.state.notice);const old=c.state.runs.at(-1);delete old.conversation;
  advanceMissionSystem(c.region,.1,missionDefinitions);assert.equal(old.stage,'failure');assert.equal(view(c).active,null);
});
