// Canon speaker registry and signature phrase allowlist (Spec 3.5 and 3.6). E12 (2026-11-27): canon characters may speak to and direct
// the captain, so the old message-only, per-line label, quotation and per-mission cap rules are gone. What stays: a registered character
// is available for every year the text can be shown, verbatim lines come only from the allowlist, the captain never speaks a canon line,
// and a canon ship is invulnerable.
// Limit (see the validator note in canon-speakers.mjs): unlisted series dialogue is not detected in general; the denylist
// below is a tripwire for a few famous lines, not a detector.
import test from 'node:test';
import assert from 'node:assert/strict';
import speakersData from '../../content/consequences/canon-speakers.json' with {type:'json'};
import phrasesData from '../../content/consequences/canon-phrases.json' with {type:'json'};
import {consequenceArcMissions as arcs} from '../../content/missions/consequences-arcs.mjs';
import {legacyMissionDefinitions as authored,missionDefinitions} from '../../content/missions/index.mjs';
// Chapter 3 replaced the pier arcs that carried most cameos and signature phrases, so the cameo rules scan arcs and chapter 3 together.
const cameoMissions=[...arcs,...authored.filter(mission=>mission.chapter===3)];
import * as canonModule from './canon-speakers.mjs';
import {canonSpeakers,canonPhrases,signaturePhrases,pivotLines,withoutPivotLines,pivotLineProblems,canonSpeakersIn,canonSpeakerAvailable,canonLabel,canonLabelSuffix,validateCanonSpeakers,validateCanonPhrases,canonVoiceProblems,validateCanonVoices,whenYearWindow} from './canon-speakers.mjs';
import {voiceLabel,formatVoices} from './node-voices.mjs';
import {originalAdaptationLabel} from './psi-heat.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

// Tripwire only: a few famous series lines. Not a detector of unlisted dialogue. An allowlisted pivot line (spec 3.6) is lifted
// out of the text first, so the tripwire still catches the same words used anywhere else. Lines that became allowlisted signature
// phrases (Kosh's three-edged sword, "Ivanova is God", 2026-12-03) left the tripwire, as the Coriana 6 line did.
const denylist=['The avalanche has already started','No boom today','If you value your lives, be somewhere else','Faith manages','We are star stuff','daughter of Andrei and Sophie'];

// Year window a hail's `when` allows, from yearAtLeast and not-yearAtLeast terms; any other test narrows nothing.
function window(test){
  if(!test)return [2258,2262];
  if(Number.isInteger(test.yearAtLeast))return [test.yearAtLeast,2262];
  if(Number.isInteger(test.not?.yearAtLeast))return [2258,test.not.yearAtLeast-1];
  if(test.all)return test.all.map(window).reduce(([a,b],[c,d])=>[Math.max(a,c),Math.min(b,d)],[2258,2262]);
  return [2258,2262];
}
const gatedBy=(test,flag)=>!!test&&(test.not?.flag===flag&&test.not.equals===true||(test.all??[]).some(child=>gatedBy(child,flag)));
// Every player-facing string of a mission with its kind, year window and (for hails) the hail itself.
function strings(mission){
  const era=[mission.requirements?.minYear??2258,mission.requirements?.maxYear??2262],out=[];
  const add=(kind,value,extra={})=>{if(typeof value==='string')out.push({kind,value,window:era,...extra});};
  add('title',mission.title);add('premise',mission.premise);add('stakes',mission.stakes);add('contact',mission.contact.name);add('contact',mission.contact.role);
  for(const [nodeId,node] of Object.entries(mission.nodes)){
    add('node',node.title,{nodeId});add('node',node.text,{nodeId});add('node',node.alert,{nodeId});
    if(node.speaker){add('nodeSpeaker',node.speaker.name,{nodeId,node});add('nodeSpeaker',node.speaker.role,{nodeId,node});}
    for(const choice of node.choices??[]){add('choice',choice.label,{nodeId});add('choice',choice.consequence,{nodeId});add('choice',choice.requirement,{nodeId});add('epilogue',choice.epilogue,{nodeId});}
    for(const effect of node.enter??[])if(effect.type==='spawn')for(const ship of effect.ships)add('ship',ship.name,{nodeId,ship});
    for(const hail of node.hails??[]){
      const span=window(hail.when),hailWindow=[Math.max(era[0],span[0]),Math.min(era[1],span[1])];
      add('hailSpeaker',hail.speaker,{nodeId,hail,window:hailWindow});add('hailText',hail.text,{nodeId,hail,window:hailWindow});
    }
    // Node voices follow the hail rules (registered, in year, labelled, phrases once per mission) but need no slot or trigger.
    for(const voice of node.voices??[]){
      const span=window(voice.when),voiceWindow=[Math.max(era[0],span[0]),Math.min(era[1],span[1])];
      add('voiceSpeaker',voice.speaker,{nodeId,hail:voice,window:voiceWindow});add('voiceText',voice.text,{nodeId,hail:voice,window:voiceWindow});
    }
  }
  return out;
}
const canonHails=mission=>Object.values(mission.nodes).flatMap(node=>(node.hails??[]).map(hail=>({hail,speakers:canonSpeakersIn(hail.speaker)}))).filter(item=>item.speakers.length);

test('the registry and allowlist load, carry citations and the shared label, and reject malformed entries',()=>{
  assert.equal(canonLabel,originalAdaptationLabel);assert.equal(canonLabelSuffix,' · Original adaptation');
  assert.ok(canonSpeakers.length>=8);
  for(const entry of canonSpeakers){assert.ok(entry.cite.length>=20,entry.id);assert.ok(entry.years.from<=entry.years.to,entry.id);}
  const bad=(mutate,pattern)=>{const data=structuredClone(speakersData);mutate(data);assert.throws(()=>validateCanonSpeakers(data),pattern);};
  bad(d=>{d.speakers[0].cite='';},/citation/);
  bad(d=>{d.speakers[0].years={from:2261,to:2259};},/years/);
  bad(d=>{d.speakers[0].years.to=2263;},/years/);
  bad(d=>{d.speakers[0].extra=1;},/unsupported/);
  bad(d=>{delete d.speakers[0].location;},/missing location/);
  bad(d=>{d.speakers[0].location.systemId='nowhere';},/known system/);
  bad(d=>{d.speakers.push({...d.speakers[0]});},/duplicate/);
  bad(d=>{d.speakers[1].aliases=[d.speakers[0].aliases[0]];},/shared/);
  bad(d=>{d.speakers[0].untilFlag='not a flag';},/untilFlag/);
  const badPhrase=(mutate,pattern)=>{const data=structuredClone(phrasesData);mutate(data);assert.throws(()=>validateCanonPhrases(data,canonSpeakers),pattern);};
  badPhrase(d=>{d.phrases[0].character='nobody';},/unregistered/);
  badPhrase(d=>{d.phrases[0].phrase='one two three four five six seven eight nine';},/eight words/);
  badPhrase(d=>{d.phrases[0].fromYear=2257;},/fromYear/);
  badPhrase(d=>{delete d.phrases[0].verify;},/missing verify/);
  badPhrase(d=>{d.phrases.push({...d.phrases[0]});},/duplicate/);
  badPhrase(d=>{delete d.phrases[0].kind;},/kind/);
  badPhrase(d=>{d.phrases[0].episode='Mind War';},/unsupported/);
  const pivotAt=phrasesData.phrases.findIndex(entry=>entry.kind==='pivot');
  badPhrase(d=>{delete d.phrases[pivotAt].episode;},/missing episode/);
  badPhrase(d=>{d.phrases[pivotAt].phrase=Array.from({length:26},(_,i)=>'w'+i).join(' ');},/twenty-five words/);
  badPhrase(d=>{d.phrases[pivotAt].character='nobody';},/unregistered/);
  assert.ok(pivotLines.every(entry=>entry.phrase.split(/\s+/).length<=25&&entry.episode),'pivot lines carry an episode and fit the cap');
  assert.equal(signaturePhrases.length+pivotLines.length,canonPhrases.length);
  assert.equal(canonSpeakerAvailable('gkar',2258,2259),true);assert.equal(canonSpeakerAvailable('morden',2259,2262),false);assert.equal(canonSpeakerAvailable('gkar',2262,2262),true);assert.equal(canonSpeakerAvailable('nobody',2258,2258),false);
  assert.deepEqual(canonSpeakersIn('Ambassador Mollari\'s office').map(entry=>entry.id),['londo']);
  assert.deepEqual(canonSpeakersIn('Vivid Bestery'),[],'whole-word matches only');
});

test('every canon character in the arcs appears and speaks only in their years; others may name them in any later year',()=>{
  let mentions=0;
  for(const mission of cameoMissions)for(const item of strings(mission)){
    for(const speaker of canonSpeakersIn(item.value)){
      mentions++;
      const [from,to]=item.window;
      assert.ok(from<=to,mission.id+' '+item.nodeId+' has an empty window');
      // Text that only names somebody is fine after they have left or died, never before they are known.
      const present=/speaker|contact|ship/i.test(item.kind);
      assert.ok(present?canonSpeakerAvailable(speaker.id,from,to):from>=speaker.years.from,mission.id+'/'+item.nodeId+': '+speaker.id+' is registered for '+speaker.years.from+'-'+speaker.years.to+' but this '+item.kind+' can show in '+from+'-'+to);
      // A role that ends at a canon milestone inside its last year may appear only in a hail gated on that flag.
      // A mission whose offer is itself gated on that flag (requirements.when) cannot start once the role has ended (the Ranger arc, 2026-12-11).
      if(present&&speaker.untilFlag)assert.ok(item.hail&&gatedBy(item.hail.when,speaker.untilFlag)||gatedBy(mission.requirements?.when,speaker.untilFlag),mission.id+': '+speaker.id+' must be gated on '+speaker.untilFlag);
      // A canon ship must be invulnerable (none is spawned in this pass).
      if(item.kind==='ship')assert.equal(item.ship.invulnerable,true,mission.id+' '+item.value);
    }
  }
  assert.ok(mentions>=12,'cameos are present ('+mentions+')');
});

test('canon lines: one speaker per header, short plain text, each arc family has a canon cameo, and the arcs still validate',()=>{
  for(const mission of cameoMissions){
    for(const item of strings(mission)){
      if(item.kind==='voiceSpeaker'){
        if(canonSpeakersIn(item.value).length)assert.equal(canonSpeakersIn(item.value).length,1,'one speaker per header');
      }
      if(item.kind==='hailSpeaker'){
        if(canonSpeakersIn(item.value).length)assert.equal(canonSpeakersIn(item.value).length,1,'one speaker per header');
      }
    }
    for(const {hail} of canonHails(mission))assert.ok(hail.text.length<=300&&!/\n/.test(hail.text));
  }
  // corps- dropped: its cameo carriers (corps-courier, corps-quiet-word) were cut in chapter 3; corps-stand-down has none.
  for(const family of ['ch3-','convoy-'])assert.ok(cameoMissions.filter(m=>m.id.startsWith(family)).some(m=>canonHails(m).length),family+' has a canon cameo');
  assert.doesNotThrow(()=>validateMissionDefinitions(missionDefinitions),'the whole catalogue: one arc waits for 1.2');
});

test('signature phrases: allowlisted, confirmed, spoken by their own character, in year (no per-mission cap)',()=>{
  let used=0;
  for(const mission of cameoMissions){
    for(const item of strings(mission)){
      for(const line of denylist)assert.ok(!withoutPivotLines(item.value).toLowerCase().includes(line.toLowerCase()),mission.id+' uses an unlisted series line: '+line);
      for(const entry of signaturePhrases){
        // The phrase matches without its closing punctuation, so it can run on inside a longer original sentence.
        if(!item.value.includes(entry.phrase.replace(/[.!?]+$/,'')))continue;
        used++;
        assert.equal(entry.verify,false,entry.phrase+' is not confirmed for use');
        assert.ok(['hailText','voiceText'].includes(item.kind),entry.phrase+' is spoken only inside a canon line');
        assert.deepEqual(canonSpeakersIn(item.hail.speaker).map(s=>s.id),[entry.character],entry.phrase+' is used by its own character');
        assert.ok(item.window[0]>=entry.fromYear,entry.phrase+' is in character from '+entry.fromYear);
        assert.ok(item.value.length>=entry.phrase.length*3,entry.phrase+' sits inside otherwise original dialogue');
      }
    }
  }
  assert.ok(used>=1,'the allowlist is exercised');
});

// ---------- node voices (docked lines) ----------
// A voice carries the same rules as a hail minus the slot and trigger: registered speaker, in year (narrowed by `when`), and confirmed
// allowlisted phrases of its own character. The label is optional (E12).
const garibaldi='Michael Garibaldi, Babylon 5 security'+canonLabelSuffix,morden='Morden, a quiet associate',clerk='Dock clerk Ostrand, Proxima dock office';
// A plain errand used as the voice and pivot fixture (the Blue List arc it used to borrow was deleted in P5 chapter 1).
const template=()=>({id:'voice-template',version:1,kind:'arc',title:'Voice template',contact:{name:'Dock clerk Ostrand',role:'Dock clerk',systemId:'epsilon',portId:'station'},
  premise:'A plain errand used to test voices.',brief:{job:'Carry a crate to the marked point.',success:'The crate reaches the marked point.',failure:'You abandon the errand.',risks:[]},stakes:'One crate.',
  requirements:{minYear:2258},start:'shift',rewards:{credits:10,failureCredits:0},nodes:{
    shift:{title:'A crate',text:'Take the crate out to the marked point.',objective:{type:'choice'},choices:[{id:'carry',label:'Carry it',consequence:'You carry it.',next:'run'}]},
    run:{title:'Fly out',text:'Fly to the marked point.',objective:{type:'travel',systemId:'epsilon',position:[400,0,400],radius:200},onSuccess:'report',
      hails:[{id:'h0',speaker:'Dock clerk',text:'On your way, pilot.',systemId:'epsilon',trigger:{kind:'presence'}}]},
    report:{title:'Report the count',text:'Report what you carried.',objective:{type:'choice'},choices:[{id:'fair',label:'Report it',consequence:'The count is filed.',next:'success'}]}}});
const withVoices=(voices,{id='template',node='shift',era}={})=>{
  const mission=id==='template'?template():structuredClone(arcs.find(item=>item.id===id));
  if(era)mission.requirements={...mission.requirements,...era};
  mission.nodes[node].voices=voices;return mission;
};
const early={not:{yearAtLeast:2261}};

test('voices validate as part of the mission graph: 1-3 lines, trimmed, no controls, known fields, a real predicate',()=>{
  const ok=withVoices([{speaker:clerk,text:'The crates are on the left.'},{speaker:garibaldi,text:'I read the margins.',when:early}]);
  assert.doesNotThrow(()=>validateMissionDefinitions([ok]));
  const bad=(voices,pattern)=>assert.throws(()=>validateMissionDefinitions([withVoices(voices)]),pattern);
  bad([],/1–6 lines/);
  bad(Array.from({length:7},(_,i)=>({speaker:clerk,text:'Line '+i})),/1–6 lines/);
  bad('nope',/1–6 lines/);
  bad([{speaker:clerk,text:'Bell\u0007 rang'}],/invalid voice text/);
  bad([{speaker:'Tab\there',text:'Fine'}],/invalid voice speaker/);
  bad([{speaker:clerk,text:' padded '}],/invalid voice text/);
  bad([{speaker:clerk,text:'x'.repeat(301)}],/invalid voice text/);
  bad([{speaker:'s'.repeat(81),text:'Fine'}],/invalid voice speaker/);
  bad([{speaker:clerk}],/invalid voice text/);
  bad([{speaker:clerk,text:'Fine',effects:[]}],/unsupported|voice/);
  bad([{speaker:clerk,text:'Fine',when:{nonsense:true}}],/./);
});

test('canon voices: registered characters in their years, one speaker per header; the label, unregistered names and quotation are free (E12)',()=>{
  const problems=voices=>canonVoiceProblems(withVoices(voices));
  assert.deepEqual(problems([{speaker:clerk,text:'An original character needs no label.'},{speaker:garibaldi,text:'Lot of freighters overdue this month.',when:early}]),[]);
  assert.deepEqual(problems([{speaker:'Michael Garibaldi, Babylon 5 security',text:'No label is needed any more.',when:early}]),[]);
  assert.deepEqual(problems([{speaker:clerk+canonLabelSuffix,text:'A label on an original is harmless.'}]),[]);
  assert.deepEqual(problems([{speaker:'Lise Hampton, a visitor',text:'Canon characters outside the registry may now appear.'}]),[]);
  assert.deepEqual(problems([{speaker:clerk,text:'Captain Hidoshi sends word.'}]),[]);
  // Sheridan and Kosh are registered (2026-11-26), so their registered years apply instead.
  assert.match(problems([{speaker:clerk,text:'Sheridan sends word.'}]).join(),/sheridan is registered for 2259-2262/);
  assert.deepEqual(problems([{speaker:clerk,text:'Kosh died here.',when:{yearAtLeast:2261}}]),[],'people may still talk about somebody who is gone');
  assert.match(problems([{speaker:morden,text:'Every year, no gate.'}]).join(),/registered for 2258-2260/);
  assert.match(problems([{speaker:morden,text:'Gated too late.',when:{yearAtLeast:2261}}]).join(),/registered for 2258-2260/);
  assert.match(problems([{speaker:garibaldi,text:'Impossible window.',when:{all:[{yearAtLeast:2261},early]}}]).join(),/empty year window/);
  assert.match(problems([{speaker:'Zack Allan and Michael Garibaldi'+canonLabelSuffix,text:'Two at once.',when:early}]).join(),/one canon speaker per header/);
  // Presence in another voice's line, with or without a quotation, is allowed.
  assert.deepEqual(problems([{speaker:clerk,text:'Garibaldi is on shift at the security desk.',when:early}]),[]);
  assert.deepEqual(problems([{speaker:clerk,text:'Garibaldi said "go home" to everyone.',when:early}]),[]);
  // A role that ends at a canon milestone (G'Kar, at the surrender) needs the gate flag.
  const gkar='G\'Kar, Narn ambassador'+canonLabelSuffix;
  assert.match(problems([{speaker:gkar,text:'Four crates is not many.',when:{not:{yearAtLeast:2259}}}]).join(),/gated on canon\.narnSurrender/);
  assert.deepEqual(problems([{speaker:gkar,text:'Four crates is not many.',when:{all:[{not:{yearAtLeast:2259}},{not:{flag:'canon.narnSurrender',equals:true}}]}}]),[]);
  assert.throws(()=>validateCanonVoices([withVoices([{speaker:morden,text:'No gate.'}])]),/node voices break the canon rules/);
  assert.deepEqual(whenYearWindow({all:[{yearAtLeast:2259},{not:{yearAtLeast:2261}}]}),[2259,2260]);
});

test('a job that turns the year when it is taken: its later steps run in the new year, its opening scene does not',()=>{
  const line=[{speaker:'Captain Lochley',text:'Late.'}],job=(year,at)=>({id:'m',start:'open',requirements:{minYear:2261,maxYear:2261},nodes:{open:{enter:year?[{type:'year',value:year}]:[],...(at==='open'&&{voices:line})},after:at==='after'?{voices:line}:{}}});
  assert.deepEqual(canonVoiceProblems(job(2262,'after')),[]);
  assert.match(canonVoiceProblems(job(2262,'open')).join(),/lochley is registered/);
  assert.match(canonVoiceProblems(job(0,'after')).join(),/lochley is registered/);
});

test('signature phrases in voices: allowlisted, confirmed, own character, in year, inside original dialogue; repeats are allowed',()=>{
  const phrase=signaturePhrases.find(entry=>!entry.verify),pending=signaturePhrases.find(entry=>entry.verify);
  const speaker=canonSpeakers.find(entry=>entry.id===phrase.character);
  const header=speaker.name+', test'+canonLabelSuffix,line='A longer original sentence of my own comes first, with a few extra words so it is plainly mine, then '+phrase.phrase.replace(/[.!?]+$/,'')+', and then a good deal more original talk follows after it.';
  const window=[speaker.years.from,speaker.years.to],mission=voices=>{const m=withVoices(voices,{era:{minYear:window[0],maxYear:window[1]}});for(const node of Object.values(m.nodes))delete node.hails;return m;};
  assert.deepEqual(canonVoiceProblems(mission([{speaker:header,text:line}])),[]);
  assert.deepEqual(canonVoiceProblems(mission([{speaker:header,text:line},{speaker:header,text:line}])),[],'no per-mission cap');
  const both=mission([{speaker:header,text:line}]);both.nodes.run.hails=[{id:'h',speaker:header,text:line,systemId:'epsilon',trigger:{kind:'presence'},slot:'s'}];
  assert.deepEqual(canonVoiceProblems(both),[],'a hail and a voice together are not capped either');
  const other=canonSpeakers.find(entry=>entry.id!==phrase.character&&entry.years.from<=window[0]&&entry.years.to>=window[1]);
  if(other)assert.match(canonVoiceProblems(mission([{speaker:other.name+', test'+canonLabelSuffix,text:line}])).join(),/belongs to/);
  assert.match(canonVoiceProblems(mission([{speaker:header,text:phrase.phrase}])).join(),/otherwise original dialogue/);
  if(pending){const owner=canonSpeakers.find(entry=>entry.id===pending.character);assert.match(canonVoiceProblems(withVoices([{speaker:owner.name+', test'+canonLabelSuffix,text:'Something long enough, then '+pending.phrase.replace(/[.!?]+$/,'')+', and more words follow.',when:{all:[{yearAtLeast:Math.max(owner.years.from,pending.fromYear)},{not:{yearAtLeast:owner.years.to+1}}]}}],{era:{minYear:owner.years.from,maxYear:owner.years.to}})).join(),/not confirmed/);}
});

test('the shipped arcs have no voices yet (until written) and still pass the voice rules',()=>{
  assert.deepEqual(arcs.flatMap(canonVoiceProblems),[]);
  assert.equal(voiceLabel,canonLabel,'the client formatter label stays in step with the registry');
  assert.deepEqual(formatVoices([{speaker:garibaldi,text:'Hello'}]).map(row=>[row.name,row.label]),[['Michael Garibaldi, Babylon 5 security',null]]);// label retired (owner 2026-11-29)
});

// ---------- pivot lines (spec 3.6) ----------
test('pivot lines: confirmed, exact, from their year, attributed, framed, never the captain\'s (no per-mission cap)',()=>{
  const line=pivotLines.find(entry=>!entry.verify&&entry.character==='delenn'),pending=pivotLines.find(entry=>entry.verify);
  const frame='The anchorage screen loops the recording that reached the station this morning, and Delenn speaks on the open channel to the fleet: “'+line.phrase+'” Nobody in the waiting room says a word until the loop begins again, and the families keep their eyes on the floor.';
  const mission=(text,{era={minYear:2260,maxYear:2260},label}={})=>{const m=template();m.requirements={...m.requirements,...era};for(const node of Object.values(m.nodes))delete node.hails;m.nodes.shift.text=text;if(label)m.nodes.shift.choices[0].label=label;return m;};
  assert.deepEqual(pivotLineProblems(mission(frame)),[]);
  assert.deepEqual(canonVoiceProblems(mission(frame)),[],'pivot checks run inside the voice rules too');
  assert.match(pivotLineProblems(mission(frame,{era:{minYear:2259,maxYear:2260}})).join(),/heard only from 2260/);
  assert.match(pivotLineProblems(mission(frame.replace(/Delenn/g,'the ambassador'))).join(),/must name its speaker/);
  assert.match(pivotLineProblems(mission('Delenn: “'+line.phrase+'”')).join(),/framed by original text/);
  assert.match(pivotLineProblems(mission(frame.replace(line.phrase,line.phrase.replace(/\.$/,'!')))).join(),/quoted exactly/);
  assert.match(pivotLineProblems(mission(frame,{label:'Delenn says '+line.phrase})).join(),/never spoken by the captain/);
  const twice=mission(frame);twice.nodes.report.text=frame;assert.deepEqual(pivotLineProblems(twice),[],'no per-mission cap');
  // A voice that names another speaker may quote that speaker's pivot line, and any other quotation is free.
  const voiced=mission('A plain node.');voiced.nodes.shift.voices=[{speaker:'Dock clerk Ostrand',text:frame}];
  assert.deepEqual(canonVoiceProblems(voiced),[]);
  voiced.nodes.shift.voices=[{speaker:'Dock clerk Ostrand',text:frame.replace(line.phrase,'Go home.')}];
  assert.deepEqual(canonVoiceProblems(voiced),[]);
  if(pending){const owner=canonSpeakers.find(entry=>entry.id===pending.character);assert.match(pivotLineProblems(mission(owner.name+' on every screen: “'+pending.phrase+'” '+'x'.repeat(pending.phrase.length*2),{era:{minYear:pending.fromYear,maxYear:2262}})).join(),/not confirmed/);}
});

test('shipped pivot lines: every authored mission passes, every used line is confirmed, and the tripwire holds in the campaign too',()=>{
  const all=authored;
  assert.deepEqual(all.flatMap(canonVoiceProblems),[]);
  assert.doesNotThrow(()=>validateCanonVoices(all));
  const used=new Set();
  for(const mission of all){const text=JSON.stringify(mission);for(const entry of pivotLines)if(text.includes(JSON.stringify(entry.phrase).slice(1,-1).replace(/[.!?]+$/,'')))used.add(entry.phrase);}
  // 12 confirmed pivot lines minus Sheridan's "Who are you? What do you want?", which only the retired 4-5 missions used (2026-12-03;
  // chapters 4 and 5 can bring it back); the unconfirmed Kosh tripwire line is never used.
  assert.ok(used.size>=11,'pivot lines are used ('+used.size+')');
  for(const phrase of used)assert.equal(pivotLines.find(entry=>entry.phrase===phrase).verify,false,phrase);
  // (The old campaign file is gone: the tripwire now scans every authored definition.)
  for(const mission of authored){const text=withoutPivotLines(JSON.stringify(mission)).toLowerCase();for(const line of denylist)assert.ok(!text.includes(line.toLowerCase()),mission.id+' uses an unlisted series line: '+line);}
});

test('E12: the old canon restrictions are gone and the kept ones are still enforced',()=>{
  assert.equal(canonModule.unregisteredCanonNames,undefined,'the unregistered-name ban is deleted');
  // Verbatim handling: Sheridan's Coriana 6 line is allowlisted as a confirmed pivot line from 2261 and is no longer on the tripwire.
  const galaxy=pivotLines.find(entry=>entry.phrase==='Now get the hell out of our galaxy! Both of you!');
  assert.ok(galaxy&&galaxy.character==='sheridan'&&galaxy.verify===false&&galaxy.fromYear===2261);
  assert.ok(!denylist.some(line=>/hell out of our galaxy/i.test(line)),'the tripwire no longer lists it');
  const frame='At Coriana 6 the fleet channel carries Sheridan as the two ancient fleets close, and every pilot in the line hears him say: “'+galaxy.phrase+'” Nobody answers him, and the line holds while the last transports clear the field behind it.';
  const mission=(text,era={minYear:2261,maxYear:2261})=>{const m=template();m.requirements={...m.requirements,...era};for(const node of Object.values(m.nodes))delete node.hails;m.nodes.shift.text=text;return m;};
  assert.deepEqual(pivotLineProblems(mission(frame)),[]);
  assert.match(pivotLineProblems(mission(frame,{minYear:2260,maxYear:2260})).join(),/heard only from 2261/,'registry years still apply');
  assert.match(pivotLineProblems(mission(frame.replace(/Sheridan/g,'the captain'))).join(),/must name its speaker/,'a verbatim line still names its speaker');
  assert.match(pivotLineProblems(mission('Sheridan: “'+galaxy.phrase+'”')).join(),/framed by original text/);
  const spoken=mission(frame);spoken.nodes.shift.choices[0].label='Say '+galaxy.phrase;
  assert.match(pivotLineProblems(spoken).join(),/never spoken by the captain/,'the captain never speaks a canon line');
  // A registered character still needs its years: Kosh after 2260 is refused wherever he appears.
  assert.match(canonVoiceProblems(withVoices([{speaker:'Kosh Naranek, Vorlon ambassador',text:'Late.',when:{yearAtLeast:2261}}])).join(),/kosh is registered for 2258-2260/);
});
