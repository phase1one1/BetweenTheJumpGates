// Two stories told in the bars: what happened to Garibaldi (Sera Imani) and how G'Kar was taken and Narn went free (Ta'Ren).
// Real content through the real entry points (missionSystemView, missionOrder), and who is in the Zócalo while the story has them elsewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {canonSpeakers,validateCanonSpeakers} from './canon-speakers.mjs';
import {checkSocialVenues} from './content-validation.mjs';
import {defaultWordCatalogue} from './venue-word-core.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {portById} from './port-services.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import {venueResidents} from './mission-venue.mjs';
import {venueCastFor} from './venue-cast.mjs';
import {venueCast} from '../../apps/client/venue-offers.mjs';

const byId=id=>missionDefinitions.find(mission=>mission.id===id);
const upTo3=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];
const after41=[...upTo3,'ch4-apotheosis'],after42=[...after41,'ch4-into-the-fire'],after43=[...after42,'side-proxima'],after44=[...after43,'ch4-darkness-light'],after4=[...after44,'ch4-endgame'];
const missing={'canon.captainAndChiefMissing':true},back={...missing,'canon.captainAndChiefReturned':true},gone={...back,'canon.ancientsDeparted':true},mars={...gone,'canon.garibaldiOnMars':true},free={...mars,'canon.earthLiberated':true};

function world({year=2261,resolved=upTo3,flags={}}={}){
  const region=createRegion(),first=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set(['seat-p']);
  addPilot(first,'p','Pilot');const pilot=first.pilots.get('p');pilot.legalId='seat-p';
  applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];Object.assign(state.flags,flags);
  const dock=portId=>{const port=portById.get(portId);for(const place of region.values())place.pilots.delete('p');region.get(port.systemId).pilots.set('p',pilot);Object.assign(pilot,{docked:true,portId,systemId:port.systemId,speed:0});};
  dock('station');
  const view=()=>missionSystemView(region,pilot,missionDefinitions),order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  return {state,pilot,dock,view,order,word:()=>view().venue.word??{},names:()=>view().venue.cast.map(member=>member.name)};
}
// The Zócalo when nobody has work or news: the bar shows three people besides Sera, and Garibaldi is the first of the canon speakers in town.
const quietBar=({year=2261,flags={}}={})=>venueCast(socialVenues.station,{venue:venueCastFor(socialVenues.station,{year,flags,account:{}})});
const hear=(env,piece)=>assert.equal(env.order({action:'wordHear',piece}),true,piece);
const tell=(env,piece,to)=>assert.equal(env.order({action:'wordTell',piece,to}),true,piece+' to '+to);
const newsOf=env=>(env.word().pieces??[]).filter(row=>!row.heard).map(row=>row.id),whosOf=env=>(env.word().primers??[]).map(row=>row.id);
const voicesOf=(env,mission,node,extra={})=>byId(mission).nodes[node].voices.filter(voice=>!voice.when||testMissionPredicate(voice.when,{...env.state,flags:{...env.state.flags,...extra}},{personal:personalWithPull(env.pilot.account)})).map(voice=>voice.text);

test('Sheridan and Garibaldi are out of the bar from the end of 3.3 until 4.1 opens; Garibaldi again from 4.3 until Earth is free',()=>{
  const both=names=>['John Sheridan','Michael Garibaldi'].map(name=>names.includes(name));
  const residents=(flags,year=2261)=>both(venueResidents(socialVenues.station,{year,flags}).map(contact=>contact.name));
  assert.deepEqual(residents(missing),[false,false]);assert.deepEqual(residents(back),[true,true]);assert.deepEqual(residents(gone),[true,true]);
  assert.deepEqual(residents(mars),[true,false]);assert.deepEqual(residents(free),[true,true]);assert.deepEqual(residents(free,2262),[true,true]);
  assert.deepEqual(both(world({flags:missing}).names()),[false,false]);
  assert.ok(!quietBar({flags:mars}).some(contact=>contact.name==='Michael Garibaldi'));
  // A save made before these flags existed has both men in all through 2261, and Sheridan offers his own mission.
  assert.deepEqual(residents({}),[true,true]);assert.deepEqual(residents({'canon.ancientsDeparted':true}),[true,true]);
  assert.deepEqual(both(world().names()),[true,true]);
  assert.equal(world().view().offers.find(row=>row.id==='ch4-apotheosis').resident,'John Sheridan');
});

test('while Sheridan is missing, Ivanova passes on his mission, no lead names him, and taking it brings both men back',()=>{
  const env=world({flags:missing}),offer=env.view().offers.find(row=>row.id==='ch4-apotheosis');
  assert.equal(offer.eligible,true,offer.blockedReason);assert.equal(offer.resident,'Susan Ivanova');
  assert.ok(env.names().includes('Susan Ivanova'));
  const lead=env.view().leads.find(row=>row.id==='ch4-apotheosis');
  assert.match(lead.text,/^Someone in /);assert.equal(lead.reason,undefined);
  assert.match(world().view().leads.find(row=>row.id==='ch4-apotheosis').text,/^John Sheridan/);
  assert.notEqual(env.order({action:'accept',missionId:'ch4-apotheosis',offerRevision:env.state.worldRevision}),false);
  assert.equal(env.state.flags['canon.captainAndChiefReturned'],true);
  assert.ok(env.names().includes('Michael Garibaldi'));
});

test('every ending of 3.3 records that both men are missing, and 4.3 opens with Garibaldi on Mars',()=>{
  const endings=Object.values(byId('ch3-shadow-dancing').nodes).flatMap(node=>[...(node.choices??[]),...(node.branches??[])].filter(row=>['success','failure'].includes(row.next)));
  assert.ok(endings.length>=11);
  for(const ending of endings)assert.ok(ending.effects?.some(effect=>effect.key==='canon.captainAndChiefMissing'&&effect.value===true),ending.id);
  for(const node of Object.values(byId('ch3-shadow-dancing').nodes))assert.ok(![node.onSuccess,node.onFailure].some(next=>['success','failure'].includes(next)),'3.3 ends only through a choice');
  const env=world({resolved:after42,flags:gone});
  env.order({action:'accept',missionId:'side-proxima',offerRevision:env.state.worldRevision});
  assert.equal(env.state.flags['canon.garibaldiOnMars'],true);
  assert.ok(!env.names().includes('Michael Garibaldi'));
});

test('each absence in the registry begins and ends with a flag that a mission sets; a malformed one is refused',()=>{
  const written=new Set(missionDefinitions.flatMap(mission=>Object.values(mission.nodes).flatMap(node=>[...(node.enter??[]),...(node.choices??[]).flatMap(choice=>choice.effects??[])])).filter(effect=>effect.type==='flag').map(effect=>effect.key));
  const away=canonSpeakers.flatMap(speaker=>speaker.away??[]);
  assert.ok(away.length>=3);
  for(const row of away)for(const key of [row.requires,row.unless])assert.ok(written.has(key),key);
  const speaker=value=>({version:1,note:'n',speakers:[{...structuredClone(canonSpeakers.find(row=>row.id==='garibaldi')),away:value}]});
  assert.doesNotThrow(()=>validateCanonSpeakers(speaker([{requires:'canon.a',unless:'canon.b'}])));
  for(const wrong of [[],[{requires:'canon.a'}],[{requires:'side.a',unless:'canon.b'}],'canon.a'])assert.throws(()=>validateCanonSpeakers(speaker(wrong)),/Canon registry/);
});

test('Garibaldi is station security until he resigns, nobody’s officer for the rest of 2261, and Alliance intelligence in 2262',()=>{
  const him=setup=>quietBar(setup).find(contact=>contact.name==='Michael Garibaldi');
  const before=him({year:2258}),resigned=him({flags:gone}),later=him({year:2262,flags:free});
  assert.match(before.role,/Station security/);assert.match(before.topics[0].answer,/call my office/);
  assert.match(resigned.greeting,/not security anymore/);
  assert.match(later.role,/Alliance intelligence/);assert.match(later.greeting,/Alliance/);
  const cured=him({flags:free});
  assert.match(cured.greeting,/say sorry/);assert.doesNotMatch(cured.topics[0].answer,/send you/,'after Endgame he suspects nobody');
  for(const contact of [resigned,cured,later]){
    assert.doesNotMatch(contact.role,/^Station security/);assert.doesNotMatch(contact.topics[0].answer,/call my office/);
    assert.equal(contact.topics.length,before.topics.length);
  }
  // An older save has no new flag, and still never calls him security after he has resigned.
  assert.match(him({flags:{'canon.ancientsDeparted':true}}).greeting,/not security anymore/);
  const broken=structuredClone(socialVenues),contact=broken.station.contacts.find(row=>row.name==='Michael Garibaldi');
  contact.versions[0].topics=[];contact.versions[1].when={};
  assert.equal(checkSocialVenues({venues:broken,rumours:[]}).length,2);
});

test('each piece is offered only in its window',()=>{
  const stages=[['before 3.3 ends',{year:2260,resolved:upTo3.slice(0,-1)}],['after 3.3',{flags:missing}],['after 4.1',{resolved:after41,flags:back}],
    ['after The Long Night',{resolved:[...after41,'ch4-long-night'],flags:{...back,'canon.narnFreed':true}}],['after 4.2',{resolved:after42,flags:gone}],['4.3 under way',{resolved:after42,flags:mars}],
    ['after 4.3',{resolved:after43,flags:mars}],['after 4.4',{resolved:after44,flags:mars}],['2262',{year:2262,resolved:after4,flags:free}],['after 5.1',{year:2262,resolved:[...after4,'ch5-cheap-seats','ch5-tragedy'],flags:free}]];
  const windows={'light-message':['after 4.2'],'gkar-in-chains':['after 4.1'],'what-bester-did':['2262'],
    'garibaldi-missing':['after 3.3'],'gkar-goes-alone':['after 3.3'],'garibaldi-turned':['after 4.3'],
    'gkar-refused':['after The Long Night','after 4.2','4.3 under way','after 4.3','after 4.4','2262','after 5.1']};
  const open=Object.fromEntries(stages.map(([name,setup])=>{const env=world(setup);return [name,[...newsOf(env),...whosOf(env)]];}));
  for(const [id,when] of Object.entries(windows))assert.deepEqual(stages.map(([name])=>name).filter(name=>open[name].includes(id)),when,id);
  // Without the new flags a world has none of the lines that depend on somebody being away.
  for(const resolved of [upTo3,after41,after43]){const env=world({resolved});for(const id of ['garibaldi-missing','gkar-goes-alone','garibaldi-turned'])assert.ok(!whosOf(env).includes(id),id);}
});

test('Ta’Ren is in the bar while he has something to explain, and not after it is heard',()=>{
  const env=world({flags:missing}),member=()=>env.view().venue.cast.find(row=>row.name==='Ta’Ren');
  assert.equal(member().reason,'knows something');
  assert.equal(env.order({action:'wordPrimer',primer:'gkar-goes-alone'}),true);
  assert.equal(member(),undefined);
});

test('the message of lights: what each answer leads to, in Sera’s greeting and in 4.4',()=>{
  const said={'Dr. Stephen Franklin':[/shut the door on him/,/I’m on Mars now/],'Susan Ivanova':[/nothing in the records/,/I searched the records/]};
  for(const [to,[greeting,later]] of Object.entries(said)){
    const env=world({resolved:after42,flags:gone});
    assert.ok(!env.word().tells?.length,'nobody to tell before it is heard');
    hear(env,'light-message');
    const card=env.word().tells.filter(row=>row.piece==='light-message');
    assert.deepEqual(card.map(row=>row.to).sort(),['Dr. Stephen Franklin','Susan Ivanova']);
    for(const row of card)assert.ok(row.wants&&row.closes,'each says what they want, and that it is one or the other');
    tell(env,'light-message',to);
    assert.notEqual(env.order({action:'wordTell',piece:'light-message',to:Object.keys(said).find(name=>name!==to)}),true,'told once');
    assert.match(env.word().greet['Sera Imani'].text,greeting);
    env.state.resolved.push('side-proxima');env.state.flags['canon.garibaldiOnMars']=true;
    for(const lane of ['held','broke']){
      const lines=voicesOf(env,'ch4-darkness-light','muster',{'ch3.lane':lane});
      assert.ok(lines.length<=3);assert.equal(lines.filter(line=>later.test(line)).length,1);
      for(const other of Object.values(said).filter(row=>row[1]!==later))assert.ok(!lines.some(line=>other[1].test(line)));
    }
  }
  const kept=world({resolved:after42,flags:gone});hear(kept,'light-message');
  assert.doesNotMatch(kept.word().greet?.['Sera Imani']?.text??'',/did tell security/,'not while there is still time to tell somebody');
  kept.state.flags['canon.garibaldiOnMars']=true;
  assert.match(kept.word().greet['Sera Imani'].text,/did tell security/);
  assert.ok(!kept.word().tells?.some(row=>row.piece==='light-message'));
});

test('G’Kar in chains: what each answer leads to, in Mar’Tesh’s greeting and in The Long Night',()=>{
  const said={'Mar’Tesh':[/a few at each table/,/a few at a time/],'Keth’Var':[/whole loading deck/,/eleven people/]};
  for(const [to,[greeting,later]] of Object.entries(said)){
    const env=world({resolved:after41,flags:back});
    hear(env,'gkar-in-chains');env.dock('narn-port');
    const card=env.word().tells.find(row=>row.to===to);
    if(to==='Keth’Var'){assert.match(card.wants,/beat people/,'the cost is shown before the choice');assert.ok(card.credits>0);}
    tell(env,'gkar-in-chains',to);
    assert.match(env.word().greet['Mar’Tesh'].text,greeting);
    const lines=voicesOf(env,'ch4-long-night','clinic');
    assert.equal(lines.length,1);assert.match(lines[0],later);
  }
  assert.deepEqual(voicesOf(world({resolved:after41,flags:back}),'ch4-long-night','clinic'),[]);
});

test('what Bester did: the cost to the telepaths is shown first, and each answer is remembered',()=>{
  for(const [to,greeting] of [['Sera Imani',/one of Byron’s people/],['Leth Oran',/stayed out of the market/]]){
    const env=world({year:2262,resolved:after4,flags:free});
    hear(env,'what-bester-did');
    const cards=env.word().tells.filter(row=>row.piece==='what-bester-did'),row=name=>cards.find(card=>card.to===name);
    assert.match(row('Sera Imani').wants,/Byron’s telepaths/);assert.match(row('Leth Oran').wants,/calling Garibaldi a traitor/);
    tell(env,'what-bester-did',to);
    assert.match(env.word().greet[to].text,greeting);
    const lines=held=>voicesOf(env,'ch5-ragged-edge','raids',held);
    for(const mission of [{},{'ch4.mars':'held','ch5.columnLog':'delenn'},{'ch4.mars':'payroll','ch5.columnLog':'nakesh'},{'ch4.mars':'held','ch5.veil':'caught'}]){
      assert.ok(lines(mission).length<=3);
      assert.equal(lines(mission).some(line=>/what Bester did/.test(line)),to==='Sera Imani');
    }
  }
});

test('a piece of news may carry its own second question; the others keep the usual one',()=>{
  for(const [id,setup,question] of [['light-message',{resolved:after42,flags:gone},/before he quit/],['gkar-in-chains',{resolved:after41,flags:back},/do to him/],['what-bester-did',{year:2262,resolved:after4,flags:free},/How did Bester/]]){
    const env=world(setup),row=()=>env.word().pieces.find(piece=>piece.id===id);
    assert.equal(row().askWhy,undefined,'nothing is given away before the news is heard');
    hear(env,id);assert.match(row().askWhy,question);
  }
  assert.ok(defaultWordCatalogue.venueWord.filter(piece=>piece.askWhy).length<defaultWordCatalogue.venueWord.length);
  const wrong={...defaultWordCatalogue,venueWord:defaultWordCatalogue.venueWord.map(piece=>piece.id==='light-message'?{...piece,askWhy:''}:piece)};
  const problems=cat=>checkVenueWord(cat,{missions:missionDefinitions}).map(row=>JSON.stringify(row)).filter(row=>row.includes('askWhy'));
  assert.deepEqual(problems(defaultWordCatalogue),[]);assert.equal(problems(wrong).length,1);
});

test('nobody hints before 4.4 that anyone controlled Garibaldi',()=>{
  const early=[...defaultWordCatalogue.venueWord.filter(row=>row.id==='light-message'),...defaultWordCatalogue.primers.filter(row=>/^garibaldi-/.test(row.id)),...defaultWordCatalogue.reactions.filter(row=>/^told-lights/.test(row.id))];
  assert.equal(early.length,6);
  const text=JSON.stringify(early);
  assert.doesNotMatch(text,/telepath|Bester|Psi Corps|control|in his head|his mind/i);
});
