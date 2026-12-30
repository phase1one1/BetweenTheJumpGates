// 5.5 Movements of Fire and Shadow (script docs/plans/scripts/ch5-movements.md, card docs/missions/ch5/ch5-movements.md).
//
// The pilot flies Franklin and Lyta to the Drazi homeworld, stops one of the crewless raiders in one piece, and carries the truth to Centauri
// Prime as the first bombs fall. Nothing the pilot does changes the war: the doors are locked, and the bombardment comes either way. What the
// pilot can do is get people out. The yard and the chase are in ch5-yard.mjs, the bombardment and the landing in ch5-burning-sky.mjs.
import {gateArrival,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,smallFavour,wronged} from './standing.mjs';
import {cargo,flag,remember,credits,at,continueTo,is,timed} from './ch5-shared.mjs';
import {nothingToShow,yardNodes,yardStandsDown} from './ch5-yard.mjs';
import {burningSky,familiesSaved,palacePort,palaceUnderFire,skyNodes} from './ch5-burning-sky.mjs';

const zhabar='zhabar',vega='meridian_spur',prime='centauri_prime',pavonis='selari_crossing',gatePoint=landmarkPoint(zhabar,'gate',{});
// The White Star in the mouth of the gate and the two Drazi before her, from the side the Drazi turn away from.
const doorView=landmarkPoint(zhabar,'gate',{across:500,up:140,along:-520}).map((value,i)=>Math.round(value-gatePoint[i])/100);
const couch=name=>name+', passenger couch';
const present=(id,systemId,speaker,text,when)=>({id,speaker,text,systemId,...(when&&{when}),trigger:{kind:'presence'}});
const spawn=(group,systemId,position,ships,extra={})=>({type:'spawn',group,systemId,position,ships,hostile:false,...extra});

// Former Shadow-sworn pilots (4.2 obeyed on a 3.3 Shadow route): the hooded figure at the court, and Sorel's message if he lived.
const shadowSworn={all:[is('ch4.patronAnswer','obeyed'),{any:[is('ch3.patronRoute','delivered'),is('ch3.patronRoute','turned')]}]};
const sorelLived={all:[shadowSworn,{not:is('ch3.blackGlassLost',true)}]};
const sorelNote={speaker:'Hadrik Sorel, by message',text:'You and I both worked for the Shadows once. I heard what was steering that raider. Somebody’s still using their tools, Captain. It isn’t me. I wanted you to know that.',when:sorelLived};
const servantsFree=is('centauri-dependents','released'),deedsLost=is('centauri-deeds-filed',false);// how The house and its dependents (culture-house) ended
const told=is('ch5.flask','told'),kept=is('ch5.flask','kept');
// The pilot picked up survivors at the Delta Pavonis gate in No Answer (`ch5-no-answer`), where Garibaldi never answered a call for ships.
const atThatGate={any:[is('ch5.gatePods','medlab'),is('ch5.gatePods','home')]};
// How many of the six family ships got away is remembered, on the steps, by Vir and in the finale.
const mostSaved={any:[familiesSaved(4),familiesSaved(5)]};
const virCounts=[
  [familiesSaved(6),'They read me the list from Delta Pavonis. Six family ships went up, and six came in. I made them read it twice. All six! Thank you. I, I don’t have a better word.'],
  [mostSaved,'They read me the list from Delta Pavonis. Not all of the family ships came in. But most of them did. I keep telling people that, most of them did. That was you, Captain. Thank you.'],
  [familiesSaved(3),'Three of the family ships got to Delta Pavonis. I’ve got the names from the other three here. I’m going to call people tonight. But three got there, Captain. Please remember that. I’m trying to.']
].map(([when,text])=>({slot:'families',speaker:'Vir Cotto, by message',text,when}));
const homeEpilogue='The raiders had no crews. Somebody grew a thing to steer them and set three peoples at each other’s throats with it. You carried Vir’s message to the palace of the Centauri, and the doors were locked. Centauri Prime is on fire. And while you were away, Delenn left Babylon 5 with Lennier, and nobody has heard from their ship since.';

export const movements={
  id:'ch5-movements',version:41,kind:'campaign',chapter:5,
  canon:{event:'The Drazi hide Centauri warships that have no crews; Franklin and Lyta find out why at the Drazi homeworld; the Regent sends the guard fleet away and switches off the defence grid, and Narn and Drazi fleets begin to bombard Centauri Prime',episode:'Movements of Fire and Shadow',year:2262},
  title:'5.5 · Movements of Fire and Shadow',
  contact:{name:'Vir Cotto',role:'Speaks for the Centauri Republic',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Vir Cotto',approach:'person'},
  premise:'The Alliance has declared war on the Centauri. The Drazi have shot down Centauri ships for weeks and won’t return one body. Vir Cotto, who speaks for the Centauri on Babylon 5, wants to know why.',
  brief:{job:'Fly Dr. Franklin and Lyta Alexander to Zhabar, the Drazi homeworld, and bring back whatever they find.',
    success:'One of the raiders is stopped in one piece, and Vir’s message reaches Centauri Prime.',failure:'The raider gets away or is destroyed, or the message never lands.',
    risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'A long run into a country at war, a chase, and a landing under fire. 1,000 cr for each eligible pilot, and one part from House stores.',
  // After No Answer. Every save from before this rule either has this mission open or done already, or can still be offered No Answer, which
  // stays open until this mission is resolved, so nobody is left without a way here (mission-movements.test.mjs).
  requirements:{resolved:['ch5-no-answer'],minYear:2262,maxYear:2262},
  start:'raids',
  rewards:{credits:1000,failureCredits:0,poolFrom:'Vir, from the House stores',
    // The three auxiliaries have no other source as an ordinary Unique.
    pool:[{outfit:'houseDrive',grade:'Unique',odds:25},{outfit:'houseReactor',grade:'Unique',odds:25},{outfit:'regulator',grade:'Unique',odds:20},{outfit:'capacitor',grade:'Unique',odds:15},{outfit:'plunder-chance',grade:'Unique',odds:15}]},
  nodes:{
    raids:{
      title:'Not one, out of forty-one',at:at('epsilon','station'),
      departLine:'Vir starts at the top of the list again. “I’ll be here. I sort of have to be here, there’s a guard. He’s very nice about it.”',
      text:'The Alliance blames the Centauri for the raids on its freighters. Three days ago the two sides fired on each other at Delta Pavonis, and President Sheridan declared war. Seven Centauri have been murdered on this station since then, and some Brakiri have already tried for Vir Cotto, so there are two guards on his door. He was an assistant here for years. Now he speaks for his whole people, because he is the one who stayed. He has a list on a slate, and his thumb has worn a clear patch in the glass.\n\nVir: “The Drazi say they’ve destroyed forty-one of our ships. I believe them! That’s not— I’m not arguing. But we all signed the same paper, and it says you send the dead home. War or no war. We do it! And the Drazi won’t send one. Not one, out of forty-one ships. There are mothers calling me, and I, I don’t know what to tell them.”\n\nDr. Stephen Franklin, who runs Medlab, already has his coat on. “There’s something about those bodies they don’t want a doctor to see. So what do you think I’m going to do? I’m a doctor.”\n\nLyta Alexander leans on the wall with nobody next to her. “Half a million credits,” she says. “For Byron’s people. They need ships. I used to do this sort of thing for a thank-you. I’m still owed the thank-yous.”',
      voices:[{speaker:'Franklin',text:'I tried Michael at his desk. He’s not picking up. Third time this week. Does that sound like Michael to you?',when:kept},
        {speaker:'Zack Allan',text:'You find anything, call the intelligence desk. Any hour. If Michael doesn’t pick up, I will. I’ve got a cot in there. He thinks it’s for my back.',when:told},
        {speaker:'Franklin',text:'Michael swears the ones at Zagros were empty. The Drazi say they were scrap. Scrap! Since when does scrap fly in formation?',when:{all:[{any:[is('ch5.convoy','clean'),is('ch5.convoy','close')]},{not:{all:[atThatGate,{any:[kept,told]}]}}]}},// makes room for Garibaldi: three voices at most
        {speaker:'Vir Cotto',text:'You sold Londo a flight recorder once, in ’58, and he wanted it to use against the Narn. I never felt right about that. This time, could we, um, find out what really happened first?',when:is('ch1.raiderLog','londo')},
        {speaker:'Garibaldi, in the corridor',text:'You were at Delta Pavonis, when that White Star called me for help and I didn’t pick up. … Did you hear it ring?',when:{all:[atThatGate,kept]}},
        {speaker:'Garibaldi, in the corridor',text:'Zack says you were at Delta Pavonis, when that White Star called me for help and I didn’t pick up. … How long did they wait? No. Don’t tell me.',when:{all:[atThatGate,told]}}],
      objective:{type:'choice'},
      choices:[continueTo('go','passage','Take them to Zhabar','Five systems out. Vir stays here, under guard.',{effects:[cargo('doctors','Dr. Franklin and Lyta Alexander (passengers)')]})]
    },
    passage:{
      title:'Five systems out',instruction:'Fly to Zhabar, the Drazi homeworld, and dock at the port.',
      text:'Fly to Zhabar, the Drazi homeworld, and dock.',
      hails:[present('hide','new_harbor',couch('Franklin'),'Forty-one ships. Call it two thousand people. You can hide a body, Captain. You can’t hide two thousand and have nobody in your whole city mention it.'),
        // Two roads lead to Zhabar, and the gate map picks one: the second pair of systems says the same lines.
        ...[[vega,'coriana','zagros',''],['wayfarer','thorn_pass','split_crest','-north']].flatMap(([first,second,third,road])=>[
          present('dossier'+road,first,couch('Lyta'),'That crystal you carried out for Byron has the real names the Corps took from its people. I’ve been calling their mothers, ten a night. Some of them hang up. I thought you’d want to know.',is('ch5.byron','dossier')),
          present('terms'+road,first,couch('Lyta'),'Byron asked you to carry a crystal out, and you left it with him. It burned. It had the real names the Corps took from its people, and now nobody has them. I’m not blaming you. If I were, you’d know.',is('ch5.byron','terms')),
          present('onions'+road,second,couch('Lyta'),'The runaway you hid at Tau Ceti is safe. They sent me one word, in case the Corps was listening. It was “onions”. I don’t get the joke. I think you do.',is('ch5.sera','hidden')),
          present('never'+road,second,couch('Lyta'),'Everyone I sent away the night Byron died gets one word to me every week, so I know they’re free. All but one. The Corps has that one. You know which.',is('ch5.sera','corps')),
          present('sleep'+road,third,couch('Franklin'),'Lyta. When did you last sleep? … I’m a doctor. I’m allowed to ask.'),
          present('loud'+road,third,couch('Lyta'),'I’m a telepath. I knew you were going to. … It’s loud when I sleep, Doctor. Leave it there.')]),
        present('permitted',zhabar,'Zhabar traffic','Medical visit is permitted. Medical visit is short. Medical visit will find nothing. Dock.')],
      objective:{type:'dock',systemId:zhabar,portId:'zhabar-port'},
      onSuccess:'denied'
    },
    denied:{
      title:'Only pieces',at:at(zhabar,'zhabar-port'),
      departLine:'The doctor sits down on a crate, all at once, like a man who has put something heavy down.',
      text:'A Drazi doctor meets them on the dock. He has washed his hands so recently that they drip.\n\n“We cannot send you the Centauri dead,” he says, as if he were reading it. “There were only pieces. It could not be known which piece belonged to which Centauri. To guess would have been an insult to them.”\n\nFranklin: “Do you know how many of your people have come through my Medlab in pieces? Nine. And every one of them went home with the right name on him. That’s what a laboratory is for, Doctor.” He waits. “Who told you to say that?”\n\nThe doctor looks at Lyta, and then can’t look away from her. She hasn’t moved. “He hasn’t seen pieces,” she says. “He hasn’t seen anybody. He’s seen ships, in the breakers’ yard, on the night side.” She smiles at him, but not very much. “There. You didn’t have to say a word.”\n\nThe doctor looks up at the clock over the dock. “The yard is being cleared today,” he says. “There will be nothing there tonight. I am sorry. That sentence is not on my card.”',
      objective:{type:'choice'},
      choices:[continueTo('yard','yard','Fly them to the breakers’ yard, now','The Drazi are already blowing up the ships.'),
        // The gossip case It isn’t them: the pilot carries the rivet that Jora Bellan gave back.
        continueTo('rivet','service','Show him a rivet like the ones in the raiders','Somebody riveted a black skin inside the raiders. If he knows that you know, he may stop lying.',{when:{case:{id:'it-isnt-them',is:'solved'}},
          requirement:'You have no such rivet yet. People in bars are arguing about whether the Shadows are back, and some have seen pieces of a raider. Work out what the rivets prove, and you’ll be given one. You can leave and come back.'})]
    },
    ...yardNodes('desk',[{when:told,next:'deskTold'}]),
    desk:{
      title:'Priority line',music:'tension',instruction:'Fly to the gate and jump to Zagros before the Drazi close it.',
      text:'Franklin has a black, wet thing the size of a man’s chest, wrapped in his coat. It is still warm, and by now it beats without her. Leave Zhabar by the gate. The Drazi are closing it.',
      enter:[yardStandsDown,
        {type:'spawn',group:'picket',systemId:zhabar,position:landmarkPoint(zhabar,'gate',{across:-1300,up:220,along:-1500}),ships:[{hullId:'sun-hawk',name:'Drazi gate picket',role:'attacker',count:3,faction:'drazi',tier:'green'}],hostile:true,awake:true,formation:'loose'}],
      hails:[present('tow',zhabar,'Drazi captain, Sun-Hawk','They have been inside that ship? Close the gate! That civilian does not leave Zhabar!')],
      events:[timed('calling',2,zhabar,'Franklin','I’m calling Alliance Intelligence. If the President sees this tonight, he can stop the war before anybody’s had breakfast. Come on, Michael. Pick up.'),
        timed('ringing',6,zhabar,'Priority line, Alliance Intelligence','Calling. … Calling. … No answer at this desk.'),
        {...timed('louder',11,zhabar,'Lyta','He’s drunk, Doctor. The captain’s known about it since Zagros, and is trying very hard not to think it. That never works. It just gets louder.'),when:kept},
        timed('fleet',16,zhabar,'Franklin','They’re already moving. Listen to the Drazi channel. That’s not a patrol, that’s a fleet.')],
      objective:{type:'travel',systemId:'zagros',position:gateArrival('zagros'),radius:2500,sameShip:true},
      branches:[{when:kept,next:'carry',effects:wronged('ranger','Garibaldi was too drunk to answer a call, and you had kept his drinking secret.')}],onSuccess:'carry',onFailure:'lostPod'
    },
    deskTold:{
      title:'Priority line',music:'tension',instruction:'Fly to the gate and jump to Zagros before the Drazi close it.',
      text:'Franklin has a black, wet thing the size of a man’s chest, wrapped in his coat. It is still warm, and by now it beats without her. Leave Zhabar by the gate. The Drazi are closing it.',
      enter:[yardStandsDown,
        spawn('gate-guard',zhabar,landmarkPoint(zhabar,'gate',{across:-60,up:140,along:-560}),[{hullId:'sun-hawk',name:'Drazi gate picket',role:'set-piece',count:2,faction:'drazi',invulnerable:true}],{formation:'line',route:{destination:landmarkPoint(zhabar,'gate',{across:-3200,up:500,along:-2400}),speed:60,independent:true},hold:true,faces:gatePoint})],
      hails:[present('tow',zhabar,'Drazi captain, Sun-Hawk','They have been inside that ship? Close the gate! That civilian does not leave Zhabar!')],
      // A quick pilot is at the gate in ten seconds and has to see who came: she stands beside it, level, a little behind.
      events:[timed('calling',2,zhabar,'Franklin','I’m calling Alliance Intelligence. If the President sees this tonight, he can stop the war before anybody’s had breakfast. Come on, Michael. Pick up.'),
        timed('running',5,zhabar,'Zack Allan, intelligence desk','Intelligence, Zack Allan. … Say that again, Doc? No, don’t. I’m already running.'),
        // She comes out of her jump point in the mouth of the gate, between it and the two Drazi, and they turn away from her.
        {...timed('door',8,zhabar,'Ranger White Star','Captain, Mr. Allan says you have a door that is closing. We will hold it open.',[
          spawn('rangers',zhabar,landmarkPoint(zhabar,'gate',{across:0,up:120,along:-240}),[{hullId:'white-star',name:'Ranger White Star',role:'set-piece',faction:'minbari',invulnerable:true}],{arrival:'vortex',hold:true,faces:landmarkPoint(zhabar,'gate',{across:-60,up:140,along:-900})})]),
          beat:{camera:'frame',focus:'rangers',with:['gate-guard'],from:doorView,seconds:7,label:true}},
        {id:'backs-away',after:3,following:'door',trigger:{kind:'elapsed'},effects:[{type:'release',groups:['gate-guard']}]},
        timed('fleet',16,zhabar,'Franklin','They’re already moving. Listen to the Drazi channel. That’s not a patrol, that’s a fleet.')],
      objective:{type:'travel',systemId:'zagros',position:gateArrival('zagros'),radius:2500,sameShip:true},
      onSuccess:'carry',onFailure:'lostPod'
    },
    lostPod:{
      title:'Glass and salt',
      text:'Your ship is gone, and the thing in the coat burned with it. A rescue tug finds your escape capsule, with Franklin and Lyta in it beside you. The Drazi have already towed Writ of Ash away, and by morning she is scrap.',
      objective:{type:'choice'},
      choices:[continueTo('report','failure','Ride home with them','No fee.',{epilogue:nothingToShow})]
    },
    carry:{
      title:'Still warm',instruction:'Fly to Vega and dock, with Franklin, Lyta and what they found.',
      text:'Dock at Vega, the last port before Centauri space.',
      hails:[present('nerves','zagros',couch('Franklin'),'That thing has nerves, Captain. It’s got nerves and no body. Who would make that?'),
        present('shadow-work','coriana',couch('Lyta'),'It’s Shadow work. I’d never seen one until today. The Vorlons left that in my head, along with everything else they left there. The Shadows are gone, Captain. So who’s still using it?')],
      objective:{type:'dock',systemId:vega,portId:'spur'},
      onSuccess:'pod'
    },
    pod:{
      title:'The thing in the coat',at:at(vega,'spur'),enter:[{type:'unload',id:'doctors'}],// the two passengers go home on the cruiser
      departLine:'Varo Senn keeps the chit held out. “The offer doesn’t improve with time, Captain. Neither does that thing.”',
      text:'Vega is the last port before Centauri space. A Minbari cruiser is waiting to take Franklin, Lyta and the thing in the coat home to Babylon 5.\n\nVir Cotto is on the dock screen, and he looks as if he has been standing in front of it since you left. “So there was nobody. All those mothers, and there was nobody.” He sits down. “Then whose sons— I mean, who have they been crying for?” After a moment he lifts his chin. “Captain, I need you to take this to Londo Mollari. He’s in the palace, and he’s my friend. Not send. Take. When I send a message, some minister answers it. Very polite. They all say that Londo is fine, and Londo has never been fine in his life. I’ll give you my own landing code. He’ll look at it, if it’s from me.”\n\nA Centauri in a good coat has been waiting for the call to finish. Varo Senn’s house sells papers that let one ship pass for another.\n\nVaro: “The Writ of Ash flew under papers I sold. I was never told that she had no crew. If that thing is shown in public, they will ask who sold her the papers, and my house ends. If it is settled in private, everybody gets paid.”',
      voices:[{speaker:'Lyta Alexander',text:'You logged a Shadow probe in the belt at Ventari last year. This is the same kind of work.',when:is('secret.ch4.probeScanned',true)},
        {speaker:'Varo Senn',text:'You once gave my clients the bunks that G’Kar wanted for his refugees, and I paid for your fuel. We understand each other, Captain.',when:is('ch2.berths','varo')},
        {speaker:'Varo Senn',text:'You once handled my house’s debts, Captain, its deeds and its servants’ contracts. We have not forgotten how that turned out.',when:{all:[{not:deedsLost},{not:servantsFree},{any:[is('centauri-deeds-filed',true),is('centauri-dependents','reciprocal'),is('centauri-dependents','assigned'),is('centauri-dependents','bounded')]}]}},
        {speaker:'Varo Senn',text:'You let my servants go, Captain. The house still stands. I have learned to pour my own brivari.',when:{all:[servantsFree,{not:deedsLost}]}},
        {speaker:'Varo Senn',text:'You once carried my house’s deeds, Captain. I am still told that they may turn up.',when:deedsLost}],
      objective:{type:'choice'},
      choices:[
        {id:'inquiry',label:'Let Franklin take it to the Alliance inquiry',pull:'order',consequence:'The proof clears the Centauri people. When the Alliance fleet has to fight these ships, Lyta will know how to shut some of them off.',
          next:'approach',effects:[flag('ch5.pod','inquiry'),remember('canon_franklin'),...favour('centauri'),cargo('vir-message','Vir Cotto’s message for Londo Mollari')]},
        {id:'varo',label:'Sell it to Varo, to settle in private',pull:'ambition',consequence:'+330 cr. Varo will hire a warship with a real crew, and it will fly beside you when the Alliance fleet has to fight these ships. The Centauri will learn that it was sold.',
          next:'approach',effects:[flag('ch5.pod','varo'),credits(330),remember('varo_senn'),...wronged('centauri','The Republic learned that its evidence was sold.'),cargo('vir-message','Vir Cotto’s message for Londo Mollari')]},
        // Word of mouth (Mova Kur, Brakir): the inquiry gets the pod either way; this one leaves Varo's house its name.
        {id:'witness',label:'Have Varo sign for it himself, as a witness',pull:'order',consequence:'The inquiry still gets it, and Lyta’s help comes with it. Varo signs before anyone accuses him and pays a fine, not his name.',
          when:{word:'first-to-declare'},requirement:'The insurance clerk at Brakiri Clearing Station, in Brakir, knows how a guilty house gets to be a witness instead. It is three jumps away. You can leave and come back.',
          next:'approach',effects:[flag('ch5.pod','inquiry'),flag('ch5.varoWitness',true),remember('canon_franklin'),remember('varo_senn'),...favour('centauri'),cargo('vir-message','Vir Cotto’s message for Londo Mollari')]}
      ]
    },
    ...skyNodes('fall',[{when:shadowSworn,next:'fall',effects:[flag('ch5.remnant',true)]}]),
    fall:{
      title:'The doors are locked',at:at(prime,palacePort),speaker:{name:'Lieutenant Drusil',role:'Palace Guard, on the palace steps',channel:'local'},
      departLine:'Drusil is already counting people off the steps. “Go and start your engines, Captain. I’ll keep the count.”',
      text:'Half the court is on fire. Lieutenant Drusil of the Palace Guard comes down the long stair at a run, with one sleeve burnt away to the elbow.\n\nDrusil: “For the Prime Minister? I’ll take it. No. No, I won’t lie to you. I’ve carried eleven messages up there tonight. The doors are locked, Captain, and we didn’t lock them. He shouted through them once, to tell me to get everybody off these steps. He hasn’t shouted since.” He puts Vir’s crystal inside his coat and buttons it. “If they open, he gets this one first.”\n\nThere are about two hundred people on the steps, and you have nineteen seats. Varo Senn, whose house sells false names to ships, left Vega ahead of you to fetch his family. He pushes through to you with his wife, two children and one bag. The Writ of Ash shot up a Narn relief ship under a name he sold, and he has the list of every other one in his hand.\n\nVaro: “Three hundred and sixty, and we go now. Only us. You know that my money is good.”',
      voices:[
        {slot:'drusil',speaker:'Lieutenant Drusil',text:'You flew a veiled lady out of this palace once. I chased you to the gate for her name, and you wouldn’t give it. I don’t need a name tonight. I only need you to take some of these people.',when:is('ch5.veil','safe')},
        {slot:'drusil',speaker:'Lieutenant Drusil',text:'I wiped your ship out of my record once, because the Prime Minister sang at me until I did. I’m writing it back in tonight. It landed. Nobody else’s did.',when:is('ch5.veil','caught')},
        {slot:'drusil',speaker:'Lieutenant Drusil',text:'I don’t know your ship, and I haven’t time to look it up. You’re the only one who has landed. How many can you carry?',when:{not:{any:[is('ch5.veil','safe'),is('ch5.veil','caught')]}}},
        {slot:'families',speaker:'A woman on the steps',text:'My sister was on the last of those family ships. We stood here and counted. Six went up, and six got away. We saw you do it!',when:familiesSaved(6)},
        {slot:'families',speaker:'A woman on the steps',text:'We stood here and counted the family ships. Most of them got away. You were the only one up there who was trying to help.',when:mostSaved},
        {slot:'families',speaker:'A woman on the steps',text:'Three of the family ships got away. My brother was on one of the others. … No, don’t say anything. Take the children first.',when:familiesSaved(3)},
        {slot:'court',speaker:'Varo Senn',text:'I signed for one ship because you asked me to, and they let me keep my name. There are forty more names on this. Nobody forgives forty.',when:is('ch5.varoWitness',true)},
        {slot:'court',speaker:'Registrar Tullio Vasca',text:'You flew me out of Narn. Now I’m running from here. I keep looking for somebody to be angry with.',when:{all:[is('ch4.longNight','fee'),{not:is('ch5.varoWitness',true)}]}},
        {slot:'court',speaker:'The far end of the court',text:'A hooded figure raises a hand to you, as if you had met. Then it is gone.',when:{all:[is('ch5.remnant',true),{not:is('ch4.longNight','fee')},{not:is('ch5.varoWitness',true)}]}}],
      objective:{type:'choice'},
      choices:[
        {id:'registry',label:'Fill your nineteen seats from the steps',pull:'order',consequence:'Nineteen strangers get out. Varo waits in the queue and hands over his list, and the Narn crew is paid in public.',
          next:'liftoff',effects:[flag('ch5.restitution','public'),remember('vestara'),...favour('civilian'),...favour('narn'),cargo('strangers','Nineteen people and a bird (passengers)')]},
        {id:'family',label:'Take Varo’s family, for his fee',pull:'ambition',consequence:'+360 cr. Four people get out, and fifteen seats go empty. His list stays closed, and the Narn crew is paid quietly.',
          next:'liftoff',effects:[flag('ch5.restitution','family'),credits(360),remember('varo_senn'),...smallFavour('centauri'),cargo('varo-family','The Senn household (passengers)')]}
      ]
    },
    liftoff:{
      title:'Out through it',music:'silent',instruction:'Fly out to the gate, jump to Delta Pavonis and dock.',
      text:'Fly your passengers out under the cruisers and jump to Delta Pavonis. It is one jump. Dock there.',
      enter:[...palaceUnderFire,spawn('lookers',prime,burningSky.points.ready[1],[{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'set-piece',faction:'drazi',count:2,invulnerable:true}],{formation:'line',route:{destination:burningSky.points.clear[0],speed:160,independent:true}})],
      hails:[{id:'pass',speaker:'Drazi Sun-Hawk',text:'Scanner says children. … Go.',systemId:prime,trigger:{kind:'proximity',group:'lookers',distance:900}},
        present('late',pavonis,'Franklin, by message','The President’s seen it. He believes every word. He asked me why it couldn’t have been here six hours ago. … I ran, Captain. I ran the whole way.',is('ch5.pod','inquiry')),
        present('late-sold',pavonis,'Franklin, by message','The President believes me. The Narn and the Drazi asked to see the thing itself, and I had to tell them it’s been sold. So what do I show them, Captain? My coat?',is('ch5.pod','varo'))],
      events:[{...timed('cousin',4,prime,'Varo Senn','My daughter asks when we may come home. I told her we are visiting a cousin. She can see out of the window, Captain.'),when:is('ch5.restitution','family'),trigger:{kind:'elapsed',since:'flight'}},
        {...timed('bird',4,prime,'A woman in the hold','There are nineteen of us in here, Captain, and a bird. I hope that’s all right, about the bird.'),when:is('ch5.restitution','public'),trigger:{kind:'elapsed',since:'flight'}},
        {...timed('next',12,prime,'Centauri Prime approach','Civilian, you’re clear. I’m still here. Who’s next, please? Who’s next?'),trigger:{kind:'elapsed',since:'flight'}}],
      objective:{type:'dock',systemId:pavonis,portId:'selari_crossing-port'},
      branches:[{when:is('ch5.restitution','public'),next:'registry'}],onSuccess:'settled'
    },
    settled:{
      title:'Delta Pavonis',at:at(pavonis,'selari_crossing-port'),
      text:'The Senns cross to a liner with their one bag. Varo pays to the last coin and doesn’t count it in front of you.',
      voices:[...virCounts,sorelNote],
      objective:{type:'choice'},
      choices:[continueTo('paid','success','See them off','The Senns are off Centauri Prime.',{epilogue:homeEpilogue})]
    },
    registry:{
      title:'Delta Pavonis',at:at(pavonis,'selari_crossing-port'),
      text:'Nineteen people cross to a liner. On the dock screen the Alliance is reading out Varo Senn’s list, one false name at a time. Varo’s family came out on a freighter an hour behind you.',
      voices:[{speaker:'Ves’Tara, Narn relief organiser, by message',text:'The Writ of Ash shot up my relief ship. Twelve of my crew can’t work. Tonight the Alliance read out who sold her those false papers, Varo Senn, and he has to pay them. You brought them that list. Thank you, Captain.'},...virCounts,sorelNote],
      objective:{type:'choice'},
      choices:[continueTo('sent','success','See them off','The register is in the Alliance’s hands.',{epilogue:homeEpilogue})]
    }
  }
};
