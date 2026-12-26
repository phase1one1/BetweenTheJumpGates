// Objects at Rest, retired: its nodes are the coda of 5.6 (ch5-fall.mjs). Stored runs finish on them.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour} from './standing.mjs';
import {flag,remember,credits,at,continueTo,is,timed,page} from './ch5-shared.mjs';

// The farewell flight: 7.5 km at 100 m/s (80 before the ship speed scale), far below what a White Star can do, so every spoken line is heard before she jumps.
const farewellRendezvous=landmarkPoint('epsilon','gate',{across:7154,up:300,along:-962}),farewellSpeed=80;
const frame=(title,text,voices,next,extra={})=>({title,at:at('epsilon','station'),text,...(voices&&{voices}),objective:{type:'choice'},choices:[continueTo('on',next,'Continue','The log goes on.',{record:false,...extra})]});

export const objectsAtRest={
  id:'ch5-objects-at-rest',version:14,kind:'campaign',chapter:5,retired:true,// absorbed into ch5-fall (5.6) as its coda: never offered again; stored runs finish
  canon:{event:'The old crew leave Babylon 5; Sheridan and Delenn leave for Minbar, where the Alliance moves',episode:'Objects in Motion; Objects at Rest',year:2262},
  title:'5.3 · Objects at Rest',
  contact:{name:'Delenn',role:'Interstellar Alliance',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Delenn',approach:'person'},
  premise:'The President is leaving Babylon 5 for Minbar, and the station is emptying of people you know. Delenn has asked for you.',
  brief:{job:'Fly in the escort when the President leaves Babylon 5, then come back for a last word.',
    success:'You come back to the station.',failure:'This mission cannot fail.',risks:['lasting-choices']},
  stakes:'A slow formation flight to the Epsilon gate and back, with no fighting. A Minbari hull licence on success, and one last choice.',
  requirements:{resolved:['ch5-movements'],minYear:2262,maxYear:2262},
  start:'departures',
  rewards:{credits:0,failureCredits:0,licenses:[{vendor:'minbar',level:4}]},
  nodes:{
    departures:{
      title:'The last week',at:at('epsilon','station'),
      text:'The station is emptying of people you know.\n\nG’Kar’s table at the café has a book on it and nobody at it. He left on Tuesday, with Lyta. On the screen above it the Declaration recording loops, Sheridan’s voice beginning it and G’Kar’s finishing: “We are one. No matter the blood, no matter the skin, no matter the world, no matter the star. We are one.”\n\nGaribaldi goes past with a crate that has Lise’s handwriting on it. “Mars. Can you believe it? Me, a businessman.” He looks at the crate. “Don’t answer that.”\n\nFranklin, in passing: “Earth’s offered me xenobiology. A whole department. Me, behind a desk.” He shakes his head. “I said yes before I could talk myself out of it.”',
      voices:[{speaker:'Garibaldi',text:'That thing out of the empty ship is in a locked room downstairs. The inquiry still doesn’t like what it’s finding. Neither do I.',when:is('ch5.pod','inquiry')},
        {speaker:'Garibaldi',text:'Varo’s settlement went through. Everybody got paid. I’ll never find out who for.',when:is('ch5.pod','varo')}],
      objective:{type:'choice'},
      choices:[continueTo('on','farewell','Go up to Blue Sector','Delenn is waiting.')]
    },
    farewell:{
      title:'Read it after we have gone',at:at('epsilon','station'),
      departLine:'Delenn calls after you, not loudly. “Captain. The slate. After, not before.”',
      text:'Delenn: “John and I leave for Minbar tomorrow. He asked for civilians in the escort, people who were here and were not soldiers. I said I knew one.” She gives you a slate. “And this. Read it after we have gone. Not before.”\n\nSheridan, from the doorway: “Don’t make a ceremony of it. Lochley’s already made one. There’s bunting.”',
      voices:[{speaker:'Shaal',text:'I go to Minbar with the Entil’Zha’s household. My brother would have laughed. He said I would never leave the pipes.',when:is('side.body','rite')},
        {speaker:'Delenn’s party',text:'Shaal is among them. She does not look your way.',when:is('side.body','claim')}],
      objective:{type:'choice'},
      choices:[continueTo('fly','escort','Fly in the escort','Launch and take your place beside the President’s ship.')]
    },
    escort:{
      title:'The escort',
      text:'Fly beside the President’s White Star to the rendezvous outside Epsilon’s gate traffic lane. Stay with the escort until the White Star opens its own jump point for Minbar and crosses.',
      enter:[
        {type:'spawn',group:'whitestar',systemId:'epsilon',position:landmarkPoint('epsilon','station',{up:40,along:260}),ships:[{hullId:'white-star',name:'White Star',role:'support',invulnerable:true,faction:'minbari'}],
          route:{destination:farewellRendezvous,speed:farewellSpeed,independent:true,gateDeparture:true},hostile:false,formation:'loose'},
        {type:'spawn',group:'rangers',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:-220,up:70,along:170}),ships:[{hullId:'white-star',name:'Ranger White Star',role:'support',count:2,invulnerable:true,faction:'minbari'}],hostile:false,defendGroup:'whitestar',formation:'line'},
        {type:'spawn',group:'honour-wing',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:6855,up:190,along:-860}),ships:[{hullId:'starfury',name:'Babylon 5 honour wing',role:'support',count:4,invulnerable:true,faction:'earth'}],hostile:false,formation:'line'}
      ],
      // A voice about every sixteen seconds, so a flight with no enemies has no dead air (contract item 1).
      events:[timed('cleared',2,'epsilon','Babylon 5 traffic (Lochley)','White Star, cleared to the rendezvous. All traffic stay clear of the jump point. All traffic. I don’t care who you are.'),
        timed('wing',18,'epsilon','Zack Allan, security band','Honour wing’s in position. First time I’ve seen this many Starfuries not shooting at anything.'),
        timed('lennier',34,'epsilon','Lennier, White Star bridge','Captain. The President thanks you for flying with us. We will take him the rest of the way. … Safely.'),
        timed('coffee',50,'epsilon','Sheridan, White Star channel','Five years. You know what I’ll miss? The coffee. Nobody tell Garibaldi I said that.'),
        timed('small',64,'epsilon','Delenn, White Star channel','Captain, the station looks very small from here. I had not expected that.')],
      objective:{type:'escort',group:'whitestar',systemId:'epsilon',destination:farewellRendezvous,radius:1200,minSurvivors:1},
      onSuccess:'return'
    },
    return:{
      title:'Back to the station',
      text:'The White Star crosses its jump point. The escort breaks formation as the aperture closes. Dock at Babylon 5. Delenn’s slate is still in your jacket.',
      hails:[{id:'traffic',speaker:'Babylon 5 traffic',text:'Traffic resumes. Welcome back, Captain. Your berth’s where you left it.',systemId:'epsilon',trigger:{kind:'presence'}}],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      onSuccess:'pageStart'
    },
    // ---- The ledger of lives (Delenn's slate, at the Red Sector dock desk) ----
    pageStart:page('Delenn’s slate: where you started','You read it at the Red Sector dock desk, where you started. The slate has a page for every year, in small careful handwriting.',[
      {speaker:'Gwen, New Harbor docks',text:'Got her claim. Her hand works well enough to wave.',when:is('ch1.report',true)},
      {speaker:'Gwen, New Harbor docks',text:'Never got her claim. She never forgot whose name was on the form.',when:is('ch1.report','company')},
      {speaker:'Iona Vale',text:'Teaches for the Corps. Calls once a year and never says much.',when:is('ch1.ionaRegistered',true)}],'pageStartMore'),
    pageStartMore:page('Delenn’s slate: where you started','The first page is short. It always is.',[
      {speaker:'Iona Vale',text:'Got out the hard way. Teaches children to read at Tau Ceti, and nothing else, on purpose.',when:is('ch1.ionaRegistered',false)},
      // Rusk's hearing was a retired side story (`ch4.testimony`, old saves). Without it the page reads what the pilot did with him in 1.3.
      {speaker:'Tomas Rusk, customs officer',text:'Told a hearing which crates he had stamped, and who told him to. Signed his own name. Sleeps at night.',
        when:{any:[is('ch4.testimony','full'),{all:[is('ch1.ruskHidden',true),{not:is('ch4.testimony','sanitized')}]}]}},
      {speaker:'Tomas Rusk, customs officer',text:'What he saw was cleaned out of the record. He still remembers the crates.',
        when:{any:[is('ch4.testimony','sanitized'),{all:[is('ch1.ruskHidden',false),{not:is('ch4.testimony','full')}]}]}}],'pageWar'),
    pageWar:page('Delenn’s slate: the war years','The middle pages are crowded. Some names are crossed out and written again.',[
      {speaker:'Kel’Rosh’s people',text:'All of them out. Kel’Rosh weighs ore on Narn now, on a new scale.',when:is('ch4.coopSurvivors','full')},
      {speaker:'Kel’Rosh’s people',text:'Not all of them. Kel’Rosh keeps a list of the rest and reads it out once a year.',when:{any:[is('ch4.coopSurvivors','half'),is('ch4.coopSurvivors','none')]}},
      {speaker:'Ves’Tara',text:'Common Ground’s crew were paid in public. She had the notice framed.',when:is('ch5.restitution','public')}],'pageWarMore'),
    pageWarMore:page('Delenn’s slate: the war years','Some of these names you never learned. Somebody did.',[
      {speaker:'Ves’Tara',text:'Common Ground’s crew were paid quietly. She took the money and stopped answering your messages.',when:is('ch5.restitution','family')},
      {speaker:'Ha’Rin',text:'The council read Vasca’s registry aloud for three days. Her clinic found eleven people on it.',when:is('ch4.longNight','council')},
      {speaker:'Ha’Rin',text:'The registry went to Centauri Prime with Vasca. Her clinic still keeps the beds it made up for them.',when:is('ch4.longNight','fee')}],'pageRoad'),
    pageRoad:page('Delenn’s slate: people on the road','A page of people met on the way somewhere else.',[
      {speaker:'Edda Pell',text:'Still fixing pumps. Kept the box. No word from the technomages. There never is.',when:is('side.kindness','kept')},
      {speaker:'Edda Pell',text:'Her children have the box now. No word from the technomages. There never is.',when:is('side.kindness','family')},
      {speaker:'Oren Pell',text:'Kilo’s prices are still posted on the foundry door. People still argue with them.',when:is('side.foundry','posted')}],'pageRoadMore'),
    pageRoadMore:page('Delenn’s slate: people on the road','You met most of these people once. Once was enough.',[
      {speaker:'Oren Pell',text:'The foundry came through the shortage. He says it was close. It was.',when:is('side.foundry','shortage')},
      {speaker:'Joss Harrow',text:'The lamp still buzzes. The pier is still the pier’s. The dockers tell the cutter story wrong, in your favour.',when:is('side.pier','held')},
      {speaker:'Joss Harrow',text:'The lamp still buzzes. The petition is still on file at Tau Ceti, and so is your name.',when:is('side.pier','petition')}],'pageAsked'),
    pageAsked:page('Delenn’s slate: the ones who asked','A page for the people who asked you for something.',[
      {speaker:'Neris Quill',text:'Runs the relief office at Valen’s Passage under her own name now. She doesn’t carry anyone’s messages.',when:{any:[is('ch3.patronRoute','formation'),is('ch3.patronRoute','broke')]}},
      {speaker:'Hadrik Sorel',text:'Selling ships at Gorash. Ordinary ones.',when:{all:[{any:[is('ch3.patronRoute','delivered'),is('ch3.patronRoute','turned')]},{not:is('ch3.blackGlassLost',true)}]}},
      {speaker:'Varo Senn',text:'His house got through the year. A bottle of brivari turns up at your berth every new year, with no name on it, which is how you know it’s him.',when:is('ch5.restitution','family')}],'pageAskedMore'),
    pageAskedMore:page('Delenn’s slate: the ones who asked','Nobody’s asking any more. You’ll have to ask yourself.',[
      {speaker:'The runaway',text:'At Tau Ceti under a name they picked themselves. They send nothing, which is the point.',when:is('ch5.sera','hidden')},
      {speaker:'The runaway',text:'Wears a Corps badge now. Bester signs their reviews.',when:is('ch5.sera','corps')},
      {speaker:'Unsigned',text:'Someone in a hood still knows your hull.',when:is('ch5.remnant',true)}],'pageDead'),
    pageDead:page('Delenn’s slate: your dead','The last page is in a different hand.',[
      {speaker:'Leth Oran’s list',text:'Your dead are on it, by name. Delenn copied it out.',when:is('side.remembrance','rite')},
      {speaker:'Leth Oran’s list',text:'One of your names is missing from it. Delenn has written it back in, in the margin.',when:is('side.remembrance','sold')},
      {speaker:'Byron',text:'His crystal is somewhere the Corps can’t reach. You know where.',when:is('ch5.byron','dossier')}],'pageDeadMore'),
    pageDeadMore:page('Delenn’s slate: your dead','Delenn wrote this page herself. You can tell from the hand.',[
      {speaker:'Byron',text:'Lochley’s terms are on the record. He isn’t.',when:is('ch5.byron','terms')},
      {speaker:'Last Light',text:'Everyone aboard. The ferry never made the Gorash gate.',when:is('ch3.lastLightLost',true)},
      {speaker:'Third Mercy',text:'The ones who didn’t get off. You held your place in the line.',when:is('ch3.patronRoute','formation')}],'forward'),
    forward:{
      title:'Two sets of papers',at:at('epsilon','station'),
      departLine:'Mara Venn taps the desk. “Queue, Captain. Pick one, or come back when you have.”',
      text:'Mara Venn: “Two sets of papers came for you. This one’s sealed, Minbari wax. This one’s a licence and a credit chit with more zeroes than I’ve ever stamped.” She doesn’t push either one. “I’ve been at this desk since before your first report. Pick one. I’ve got a queue.”',
      objective:{type:'choice'},
      choices:[
        {id:'who',label:'“Who I am.” Take Delenn’s sealed commission',pull:'order',consequence:'A White Star commission: you fly for the Alliance, under the Rangers’ eye.',
          next:'frame2262',effects:[flag('ch5.forward','who'),remember('canon_delenn'),...favour('ranger')]},
        {id:'want',label:'“What I want.” Take the Nial licence and the purse',pull:'ambition',consequence:'+1,500 cr and permission to buy a Nial. You fly for yourself.',
          next:'frame2262',effects:[flag('ch5.forward','want'),credits(1500),remember('mara_venn')]}
      ]
    },
    // ---- Epilogue: four frames. Narration and original speakers only; no canon character speaks and no series line is quoted. ----
    frame2262:frame('That night, the dock desk','2262. That night, at the dock desk.\n\nMara Venn puts your first report in her drawer and turns the light off.',[
      {speaker:'Mara Venn',text:'You told the truth about that loader. I’d have done the same. Probably.',when:is('ch1.report',true)},
      {speaker:'Mara Venn',text:'You signed the company’s version. I’d have done the same. That’s what bothers me.',when:is('ch1.report','company')}],'frameCoriana'),
    frameCoriana:frame('Coriana VI','2281. Coriana VI.\n\nCoriana traffic logs an old White Star outbound past the planet, alone. It doesn’t answer hails. A freighter crew report a light near it, and then it isn’t there.',[
      // Each line reads the answer given in 4.2 today, and the one an older save stored for the same fork.
      {speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that stood by it in ’61. Yours is on it.',
        when:{any:['close','center','stayed','line'].map(answer=>is('ch4.coriana',answer))}},
      {speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that stood by it in ’61. Yours has a note beside it: under somebody else’s orders.',
        when:{any:['vorlonFlank','shadowFlank','stood'].map(answer=>is('ch4.coriana',answer))}},
      {speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that stood by it in ’61. Yours has a note beside it: made a profit.',
        when:{any:['bounty','wrecks'].map(answer=>is('ch4.coriana',answer))}}],'frameStation'),
    frameStation:frame('Babylon 5','2281. Babylon 5.\n\nThe station is decommissioned. The last crews leave in shuttles, in no particular order. The charges go off and it comes apart quietly, a piece at a time. The ships that came to watch turn their running lights on.\n\nISN anchor: “Five Babylon stations. Three blew up before they were finished, one vanished, and this one lasted. Nobody’s building a sixth.”',[
      {speaker:'The watching line',text:'Your White Star is in the line, running lights on.',when:is('ch5.forward','who')},
      {speaker:'The watching line',text:'Your own hull is in the line, running lights on.',when:is('ch5.forward','want')}],'frameLast'),
    frameLast:frame('Your log','Your log. The last entry.',[
      {speaker:'Your log',text:'Asked who you are, you answered more often than not, and you meant it.',when:{all:[is('ch5.forward','who'),{pullLeads:'order'}]}},
      {speaker:'Your log',text:'Asked what you want, you answered more often than not, and you got some of it.',when:{all:[is('ch5.forward','want'),{pullLeads:'ambition'}]}},
      {speaker:'Your log',text:'You answered both questions. Most people never get asked.',when:{not:{any:[{all:[is('ch5.forward','who'),{pullLeads:'order'}]},{all:[is('ch5.forward','want'),{pullLeads:'ambition'}]}]}}}],'success',
      {epilogue:'The log ends there.'})
  }
};
