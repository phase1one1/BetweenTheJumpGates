// Chapter 3 · 2260 · Point of No Return (mission design plan section 4, scripts in docs/plans/chapters/ch3.md and side-stories.md S6).
// Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from content/consequences/canon-phrases.json,
// every story fork is ◇ order against ◆ ambition and names one person who remembers. Canon order (canon-check.md row 21): 3.1 is
// Severed Dreams, 3.2 Ship of Tears. Stand-ins (decisions.md row 1): Sector 83 for the Shadow Dancing battle site, Gorash for the hand-off
// to Z'ha'dum (Hadrik Sorel takes Morden's package the last legs, decision 8).
// 3.3 is one definition offered by Sheridan; its first node branches by the pilot's compact into the Vorlon, Shadow and unaligned routes.
import {missionEncounter,gatePoint,gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {favour,reputation,smallFavour,wronged} from './standing.mjs';
import {arrivalLines,battleEnds,battleNodes,distantBattle,lirenn,nesharaBurning,route,spirePort} from './shadow-dancing.mjs';

// The dockers' tugs lie across the mouth, between the pilot's ring and the cutter.
const pierMouth=landmarkPoint('new_harbor','gate',{along:-1858.2}),pierTugs=landmarkPoint('new_harbor','gate',{up:30,along:-1660});
// Barge Nine waits 900 m to the side of the lane at Tau Ceti; Plain Count draws up just short of her.
const bargeNine=landmarkPoint('wayfarer','gate',{across:900,up:40,along:-1500}),besideBarge=landmarkPoint('wayfarer','gate',{across:780,up:40,along:-1500});
// The pickup is as far as Ledger Nine flies in the time that the briefing and the clock give.
const ledgerIntercept=missionEncounter('riftwatch',['off-lane'],{offsets:{courier:[0,0,0],escort:[100,40,150],second:[-60,90,220],security:[-650,120,500],wing:[-450,60,650],pickup:[14600,0,3650]}});
const gorashEvac=missionEncounter('gorash',['off-lane'],{offsets:{screen:[-650,0,0],shadow:[-7600,80,0],sorel:[-2225,0,3700],sorelExit:[-2225,160,13200],pursuers:[-2525,150,8300],ferry:[9800,0,400],fighters:[-300,130,-350]},routes:[['sorel','sorelExit']]});
const gorashBerth=portById.get('gorash-port').approach;
const gorashScreen=[{type:'flag',key:'canon.shadowsRevealed',value:true},
  {type:'spawn',group:'evac-screen',systemId:'gorash',position:gorashEvac.points.screen,ships:[{hullId:'hyperion',name:'Convoy escort Resolute',role:'support',faction:'earth'}],hostile:false,defendGroup:'last-light',formation:'loose'},
  {type:'spawn',group:'screen-shadow',systemId:'gorash',position:gorashEvac.points.shadow,ships:[{hullId:'shadow-vessel',name:'Shadow battlecrab',role:'attacker',faction:'shadow',tier:'standard'}],hostile:true,attackGroup:'evac-screen',formation:'loose'}];
const gorashHails=[{id:'screen-launch',speaker:'Resolute',text:'Resolute to convoy. Unknown contact, closing fast on an attack vector. Black Glass, Last Light, split up.',systemId:'gorash',trigger:{kind:'presence'}},
  {id:'screen-contact',speaker:'Resolute',text:'Resolute to convoy. We’re hit! Captain, get your charge clear!',systemId:'gorash',when:{groupDamaged:'evac-screen'},trigger:{kind:'presence'}}];
// Black Glass runs 9.5 km at her own 200 m/s; the interceptors wait 4.6 km down her way: from behind or from the side they would need most of her run to catch her.
// One evacuation, two ships to cover: both branches spawn both sets, and the choice decides which ship the wing covers. The uncovered
// Black Glass flies its own route (independent, leaves at the exit); the uncovered Last Light already runs the gate on its own.
const sorelCourierSpawn=route=>({type:'spawn',group:'sorel-courier',systemId:'gorash',position:gorashEvac.points.sorel,ships:[{hullId:'cargo',name:'Sorel’s courier Black Glass',role:'freighter'}],route,hostile:false,formation:'loose'});
const sorelInterceptorsSpawn={type:'spawn',group:'sorel-interceptors',systemId:'gorash',position:gorashEvac.points.pursuers,ships:[{hullId:'salt-jackal',name:'Raider interceptor',role:'attacker',count:2,tier:'standard'}],hostile:true,attackGroup:'sorel-courier',formation:'loose'};
const lastLightSpawn=route=>({type:'spawn',group:'last-light',systemId:'gorash',position:gorashEvac.points.ferry,ships:[{hullId:'cargo',name:'Civilian ferry Last Light',role:'passenger-ferry'}],route,hostile:false,formation:'loose'});
// Escorted, Last Light waits for the gate departure; uncovered, it runs for the gate alone and leaves there.
const lastLightEscorted=lastLightSpawn({destination:gateStop('gorash'),speed:200,independent:true,gateDeparture:true});
const lastLightAlone=lastLightSpawn({destination:gateStop('gorash'),speed:200,independent:true,gateDeparture:true});
const civilianScreenSpawn={type:'spawn',group:'civilian-screen',systemId:'gorash',position:gorashEvac.points.fighters,ships:[{hullId:'starfury',name:'Resolute screen fighter',role:'support',count:2,faction:'earth'}],hostile:false,attackGroup:'screen-shadow',defendGroup:'last-light',formation:'loose'};
const gorashEvents=[{id:'switch-last-light',after:0,trigger:{kind:'damaged',group:'evac-screen'},effects:[{type:'retarget',group:'screen-shadow',attackGroup:'last-light',combatStandoff:1200}]},
  {id:'screen-break',after:1,trigger:{kind:'proximity',group:'screen-shadow',distance:2500},when:{all:[{not:{groupDisabled:'screen-shadow'}},{not:{groupDestroyed:'screen-shadow'}}]},effects:[],hail:{speaker:'Resolute',text:'Wing, break clear of our guns and stay with your charge!',systemId:'gorash'}}];
// The uncovered ship's fate in a debrief: lost when its flag was set during the escort, otherwise unconfirmed. The debrief speaker also
// answers the secret (the pilot disabled the battlecrab).
const stoppedLine={Morden:'And you stopped one of their ships. My associates noticed. They are… reconsidering you.','Michael Garibaldi':'Resolute’s log says you put that black ship dead in space. Sheridan’s gonna want to know how. So do I.'};
const unconfirmedLine={Morden:'The ferry, Last Light? Nobody knows yet if those families got out. You left them to look after Sorel. I’m not criticising. I’d just like to know, does it bother you?','Michael Garibaldi':'Sorel? Relay’s got him down as unconfirmed. In my experience that means he turns up later, at the worst possible time.'};
const gorashFate=(speaker,ship,flagKey,lostText)=>[{speaker,text:lostText,when:{flag:flagKey,equals:true}},{speaker,text:unconfirmedLine[speaker]||ship+'’s fate is unconfirmed.',when:{not:{flag:flagKey,equals:true}}},
  {speaker,text:stoppedLine[speaker],when:{flag:'secret.ch3.blackShipStopped',equals:true}}];
const glimpse=(systemId,text)=>({id:'glimpse',speaker:'Your sensor log',text,systemId,when:{flag:'ch1.shadowGlimpse',equals:true},trigger:{kind:'presence'}});
const sameShape='Contact matches a log entry from the last night of 2258: a black ship with no lights, seen outside Babylon 5 as you left for Tau Ceti. This is the same kind of ship.';
// Secret: the pilot disables the Gorash battlecrab (either branch). An event and a flag only; the tuned fight is unchanged.
const blackShipStopped={id:'black-ship-stopped',after:0,trigger:{kind:'disabled',group:'screen-shadow'},when:{not:{groupDestroyed:'screen-shadow'}},effects:[{type:'flag',key:'secret.ch3.blackShipStopped',value:true}],
  hail:{speaker:'Resolute',text:'It’s dead in space. That thing is dead in space. Somebody tell me what we just did.',systemId:'gorash'}};
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
// Interludes and Examinations: Kosh is killed between Ship of Tears (3.2) and Shadow Dancing. Every ending of 3.2 sets it, so he is gone from
// the station before 3.3 is offered.
const koshDies=flag('canon.koshDead',true);
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const psi=(amount,reason)=>({type:'psiHeat',amount,reason});
const price=(systemId,commodityId,multiplier)=>({type:'price',systemId,commodityId,multiplier});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const beacon={wayfarer:landmarkPoint('wayfarer','gate',{across:175,up:72,along:-711.6}),gthar_approach:landmarkPoint('gthar_approach','gate',{across:-175,up:72,along:-712.2})};
const leg=(systemId,title,text,next,extra={})=>({title,text,objective:{type:'travel',systemId,position:beacon[systemId],radius:400},onSuccess:next,...extra});
// The Shadow Dancing stand-in: the Army of Light's muster point inside the Sector 83 gate, and the Minbari watch platform.
const spireMuster=[-200,60,2200];
// Morden pays for the favour only if the captain took it on.
const mordenFee=next=>[{when:{not:{visited:'mordenRefusal'}},next,effects:[credits(400)]}];
// Whoever comes back to the platform reports to her, never to Sheridan: the news there is that he is missing.
const spireKeeper={name:'Sector 83 watch keeper',role:'Minbari watch platform',channel:'local'};
// "We lost two ships for every one of theirs": the pilot sees one of them go.
const sunHawkLost={id:'league-lost',after:3,trigger:{kind:'elapsed',since:'flight'},when:{not:{groupDown:'league'}},effects:[{type:'cripple',group:'league',by:'shadow-line',fatal:true}],
  beat:{camera:'frame',focus:'league',from:'side',seconds:4,label:true,cue:'critical',line:null}};
const spireBattle={allies:['army','army-wing','league'],enemies:['shadow-line']};
const yearTurns='The year turns: 2261.';
// Every ending says that Sheridan and Garibaldi are both missing: chapter 4 opens on it. At the platform the relay tells it and the epilogue only
// names them; a Gorash pilot has no relay, so the epilogue tells it.
const relayNews={speaker:'Ivanova, relay from Babylon 5',text:'Ivanova, to every ship at Sector 83. Captain Sheridan’s wife came here. She was reported dead years ago. He went with her to Z’ha’dum, the Shadows’ own world, and we’ve lost contact. The same day, Shadow ships surrounded this station. Garibaldi flew out to meet them. They left. He hasn’t come back.'};
const bothMissing='Captain Sheridan and Michael Garibaldi are both missing, and nobody on Babylon 5 knows if they are alive. '+yearTurns;
const bothGone='Captain Sheridan’s wife, reported dead years ago, came for him. He went with her to Z’ha’dum, the Shadows’ own world, and a White Star dived into the planet. Shadow ships surrounded Babylon 5. Garibaldi flew out to meet them, and then they were gone, and so was his Starfury. Neither man came back. '+yearTurns;
const guestWas='Days later you learned who the guest was. '+bothGone;
const foughtInTheOpen='The Shadows have been fought in the open, and they are not a rumour any more. '+bothMissing;
// Every ending of 3.3 also records that both men are gone, so neither stands in a venue until 4.1 opens (the `away` rows in canon-speakers.json).
const bothVanish=epilogue=>({effects:[flag('canon.captainAndChiefMissing',true)],epilogue});
// What the pilot's answer at the line cost, read from the keeper's muster list. Both are true whether or not the step was won.
const lineCost=[{speaker:'Sector 83 watch keeper',text:'This entry is Third Mercy, the hospital ship. Her boats came in after the guns stopped. She carried two hundred wounded. Eighty-three of them did not get off.',when:route('formation')},
  {speaker:'Sector 83 watch keeper',text:'This entry is the place you left in the line. Two Shadow ships came through it. The cruiser Alavar turned to meet them, and thirty-one of her people died.',when:route('broke')}];
// The ward carrier clears the station while the pilots fight on Babylon 5's defense line.
const sdNearStation=(across,up,along)=>landmarkPoint('epsilon','station',{across,up,along});
// Open Hand shelters on the station side of the planet’s solid flight shell.
const sdShelter=sdNearStation(-2108,250,803);
const sdGate=landmarkPoint('epsilon','gate',{along:-250});
// Keep the returning wing clear of the last formation's approach to the gate.
// Each destroyer has its own firing post and deck. The lead ship can switch
// targets. Later bombardment orders reserve the main guns for Babylon 5.
const sdDestroyer=(group,post,tier='standard',name='Earthforce destroyer')=>({type:'spawn',group,systemId:'epsilon',position:sdGate,post,
  ships:[{hullId:'omega',name,role:'attacker',canDisable:false,faction:'earth',tier}],
  hostile:true,arrival:'gate',formation:'line',attackPattern:'intercept'});
const sdBombard=(group,priority=false)=>({type:'bombard',systemId:'epsilon',portId:'station',group,aim:[0,0,100],...(priority&&{priority})});
const sdSiege=(group,post,tier)=>{
  const destroyer=sdDestroyer(group,post,tier);
  destroyer.ships[0].name='Earthforce siege destroyer';
  return [destroyer,sdBombard(group,true)];
};
// A siege destroyer with its turrets shot out cannot screen itself: Babylon 5 turns its whole grid on that ship, while it has one.
const gridUp={not:{gridDown:true}};
const sdExposed=(group,speaker,text,extra={})=>({id:group+'-exposed',after:0,trigger:{kind:'partOut',group,part:'turrets'},unless:'relief-near',when:gridUp,
  effects:[{type:'stationFire',systemId:'epsilon',portId:'station',group}],...sdHail(speaker,text,true),...extra});
const sdFuries=(group,carrierGroup,tiers,extra={})=>({type:'spawn',group,carrierGroup,systemId:'epsilon',position:sdGate,
  ships:tiers.map(tier=>({hullId:'starfury',name:'Earthforce Starfury',role:'attacker',canDisable:false,faction:'earth',tier})),
  hostile:true,formation:'loose',awake:true,...extra});
// Frame Babylon 5's bow in the station's axes. Leave the central docking
// approach clear: one cruiser above the station and one on each side, the White Star below them in front.
const sdBerth=landmarkPoint('epsilon','station');
const sdCruiser={hullId:'sharlin',name:'Minbari war cruiser'};
const sdMinbari=(group,x,y,z,ship=sdCruiser)=>({type:'spawn',group,systemId:'epsilon',
  position:[sdBerth[0]+x,sdBerth[1]+y,sdBerth[2]+z],ships:[{...ship,role:'support',invulnerable:true,faction:'minbari'}],
  hostile:false,arrival:'vortex',hold:true,formation:'loose'});
const sdRelief=[
  sdMinbari('minbari-fleet',0,-260,420,{hullId:'white-star',name:'White Star'}),
  sdMinbari('minbari-high',0,590,-200),
  sdMinbari('minbari-port',-570,155,60),sdMinbari('minbari-starboard',570,155,60)
];
const sdCapitalGroups=['ef-destroyer','ef-pair','ef-pair-b','earth-destroyers','ef-line-b','ef-line-c'];
const sdFighterGroups=['ef-furies','ef-second','ef-second-b','ef-third','ef-third-b','ef-third-c'];
const sdMinbariGroups=sdRelief.map(spawn=>spawn.group);
const sdTimed=(id,after,effects=[],extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...extra});
const pierHeld={flag:'side.pier',equals:'held'};
// The case `who-writes` (New Harbor's informer). Quiet: Nightwatch does not have the pilot's name. Known: a wrong answer was given, so the
// name was copied. A pilot who never answered is neither, and both missions play as they always did.
const namesSolved={case:{id:'who-writes',is:'solved'}},namesKnown={case:{id:'who-writes',is:'missed'}};
const namesQuiet={all:[namesSolved,{not:namesKnown}]},namesNeither={not:{any:[namesSolved,namesKnown]}};
const quietLookup={all:[namesQuiet,{not:pierHeld}]};
// The pier can come after 3.1: a pilot who stopped Vigil is known to every Nightwatch cutter.
const vigilStopped={any:['disabled','destroyed'].map(equals=>({flag:'ch3.cutter',equals}))};
// The target order belongs to the combat node so the shuttle stays on scene after the choice.
// Vigil can reach its post during the conversation. Only flight time counts toward the favour.
const vigilOrders=()=>({
  enter:[{type:'retarget',group:'vigil-cutter',attackGroup:'clinic-shuttle'}],
  events:[
    sdTimed('vigil-engage',0,[{type:'release',groups:['vigil-cutter']}],{when:{all:[{not:pierHeld},{not:namesQuiet}]}}),
    // A cutter that has no sheet on the pilot stops to look them up.
    sdTimed('vigil-lookup',6,[{type:'release',groups:['vigil-cutter']}],{when:quietLookup,trigger:{kind:'elapsed',since:'flight'}}),
    sdTimed('vigil-hesitate',10,[{type:'release',groups:['vigil-cutter']}],{when:pierHeld,trigger:{kind:'elapsed',since:'flight'}})
  ]
});
// Babylon 5 with the Minbari round her, for the whole exchange. The guns are silent by then. Wide enough for all four jump points before they open.
// Seen from above, behind the Minbari and to one side: past them, to the destroyers they are facing.
// The berth is at the station's bow: her hull reaches 1,200 m back from it.
const sdHull=back=>[sdBerth[0],sdBerth[1],sdBerth[2]-back];
const sdFleetShot={camera:'frame',focus:'minbari-fleet',with:['minbari-high','minbari-port','minbari-starboard'],position:sdHull(0),radius:400,from:[.6,.5,-.75],label:true};
const sdExchange=(id,following,seconds,speaker,text)=>sdTimed(id,0,[],{following,afterBeat:true,beat:{...sdFleetShot,seconds,line:{speaker,text}}});
const sdHail=(speaker,text,urgent=false)=>({hail:{speaker,text,systemId:'epsilon',...(urgent&&{urgent:true})}});
const sdEngage=(group,attackGroup)=>({type:'retarget',group,attackGroup});
const sdIvanova='Commander Susan Ivanova, Alpha Leader';
const sdCorwin='Lieutenant Corwin, Babylon 5 C&C';
const sdSheridan='Captain John Sheridan, Babylon 5';
const sdDelenn='Delenn, on the open channel';
const sdEarthCaptain='Earthforce destroyer';
const sdSmith='Captain Dexter Smith, EAS Agrippa';
// One subtitle in the shot, one durable transcript in Comms. Each sequence
// skips locally as a unit, without advancing the encounter for wingmates.
const sdShot=(sequence,focus,seconds,speaker,text,options={})=>({
  beat:{sequence,...(focus&&{focus}),seconds,line:{speaker,text},...options},
  hail:{speaker,text,systemId:'epsilon',urgent:true,logOnly:true}
});
const sdReply=(id,following,shot)=>sdTimed(id,0,[],{following,afterBeat:true,...shot});
const sdStation=(seconds,speaker,text)=>sdShot('ultimatum',undefined,seconds,speaker,text,{camera:'frame',systemId:'epsilon',position:sdHull(590),radius:400});
const sdBattle=(id,after,effects,extra)=>sdTimed(id,after,effects,{following:'grid-opens',...extra});
// An Earth destroyer that sides with the station. She holds beside the pilots' line and ends by ramming the Roanoke, which must be at its post by then.
const sdChurchill='EAS Churchill';
const sdRoanokePost=sdNearStation(-620,80,1250),sdRamSpeed=60;
const sdChurchillSpawn={type:'spawn',group:'churchill',systemId:'epsilon',position:sdNearStation(-260,170,800),
  ships:[{hullId:'omega',name:sdChurchill,role:'support',canDisable:false,scriptedHullFloor:.3,faction:'earth'}],
  hostile:false,arrival:'vortex',hold:true,anchored:true,attackGroup:'ef-destroyer',formation:'loose'};
// Her last minute is one scene: Sheridan's order, her answer, the run and the blow.
const sdLastRun={camera:'frame',focus:'churchill',with:['ef-pair-b'],from:'side',label:true};
const sdAfloat={not:{groupDown:'churchill'}},sdRoanokeUp={not:{groupDown:'ef-pair-b'}};

export const chapterThreeMissions=[
  {
    id:'ch3-severed-dreams',version:49,kind:'campaign',chapter:3,
    canon:{event:'Clark’s martial law and Nightwatch’s attempt to seize the station; Babylon 5 secedes from the Earth Alliance, Earth destroyers attack, Ivanova leads the station’s Starfuries until she has to eject, and Delenn arrives with the White Star and Minbari war cruisers',episode:'Point of No Return; Severed Dreams',year:2260},
    title:'3.1 · Severed Dreams',
    contact:{name:'Dr. Stephen Franklin',role:'Babylon 5 chief medical officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Dr. Stephen Franklin',approach:'person'},
    premise:'Martial law, Nightwatch on every deck, and word that Earth is sending ships to “restore order”. Dr. Franklin wants his clinic patients off the station before the shooting starts.',
    brief:{job:'Clear the clinic transfer lane for Franklin’s ward ship, then join Babylon 5’s defense.',
      success:'Keep Babylon 5’s defense grid online until relief arrives, then return to the station.',failure:'The defense grid goes offline before relief arrives.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Clear the clinic lane and help defend Babylon 5. The station pays 600 cr per eligible pilot on success. Earn 150 cr more each for 60 wing points in the marked area. At least 30 must come from hitting attackers. Drawing fire can cover the rest.',
    requirements:{resolved:['ch2-twilight'],minYear:2260,maxYear:2260},
    start:'transfer',
    rewards:{credits:600,failureCredits:0,poolFrom:'Dr. Franklin',
      pool:[{outfit:'defenseLaser',grade:'Rare',odds:30},{outfit:'houseReactor',grade:'Rare',odds:25},{outfit:'latticeShield',grade:'Rare',odds:20},{outfit:'regimeMarines',grade:'Rare',odds:25}]},
    nodes:{
      transfer:{
        title:'Get the patients off the station',at:at('epsilon','station'),
        departLine:'Franklin catches you at the clinic hatch, sleeves rolled to the elbow. “Nightwatch comes through and counts my patients every hour. Sooner or later they’re going to tell me nobody leaves. I’d like these people gone before that.”',
        text:'Outside the Red Sector clinic, Ada, the ward nurse, ticks names off a list as the beds roll past her toward the dock.\n\nFranklin: “President Clark’s declared martial law back on Earth. His loyalty police, Nightwatch, are in my corridors, and he’s sending warships to make it stick. Fine. They can fight over the station. They don’t get my patients. Ada’s taking them out on Open Hand, through the gate and away before Earth’s ships get here. Stay on her till they’re safe.”',
        voices:[{speaker:'Gwen',text:'Captain. Gwen, from the New Harbor docks. You told the truth about the loader that crushed my hand, and the company had to pay for it. Mara Venn said you’d be the one to ask for this. She was right last time.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Gwen',text:'You. I’m Gwen. You signed the form that said I crushed my own hand, and I paid for it myself. The docks haven’t forgotten. Get these patients out safe, and I’ll tell them you did.',when:{flag:'ch1.report',equals:'company'}}],
        objective:{type:'choice'},
        choices:[continueTo('cover','cutter','Fly cover','Launch and hold the clinic transfer lane.')]
      },
      cutter:{
        title:'The cutter at the clinic lane',
        text:'Before you can launch, a Nightwatch cutter swings across the transfer lane outside, where the last clinic shuttle is carrying patients out to Open Hand.\n\nCutter Vigil, on the open band: “Clinic shuttle, you are moving persons of interest without authorisation. Hold for boarding. Your cooperation will be noted.”\n\nIvanova, on a channel she should not be using: “Civilian, that cutter stopped taking my orders this morning. You didn’t hear this from me. Deal with it, and fast.”',
        voices:[{speaker:'Tomas Rusk, by message',text:'Captain, it’s Tomas Rusk, from Tau Ceti customs. That cutter’s orders have my stamp on them, and I never signed one. Somebody’s using my name. Her files will show who. Please don’t blow her up. I need somebody to see them.',when:{flag:'ch1.ruskHidden',equals:false}},
          {speaker:'Tomas Rusk, by message',text:'Captain, it’s Tomas Rusk. You hid me from Earthforce the night the President died. That cutter’s orders have my customs stamp on them, and I never signed one. Her files will show who did. If you can stop her without blowing her up, I can prove it wasn’t me.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'Cutter Vigil',text:'…That’s the pilot who blocked the pier at New Harbor with the dockers. Hold your fire, all of you. Give them ten seconds to leave.',when:pierHeld},
          {speaker:'Cutter Vigil',text:'Unknown ship, you’re not on our sheet. Hold where you are while we look you up.',when:quietLookup},
          {speaker:'Cutter Vigil',text:'We have your name, Captain. It’s on a list from New Harbor, last year, with four people who repair Narn ships. You keep bad company.',when:namesKnown}],
        // Vigil holds a checkpoint off the shuttle's path, leaving a clear approach from the docks.
        enter:[
          // One cutter on a light hull (a corsair frame, not a front-line Starfury), going for the last clinic shuttle as the story says. A hostile
          // with no ward orbits the pilot itself, and a Starfury pair out-shoots a starter Meridian before it can be hit. Open Hand itself
          // spawns once, in `secede`.
          {type:'spawn',group:'clinic-shuttle',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:250,up:60,along:810}),ships:[{hullId:'cargo',name:'Clinic shuttle',role:'freighter'}],formation:'loose',hostile:false},
          {type:'spawn',group:'vigil-cutter',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:900,up:120,along:-1312.7}),post:sdNearStation(800,180,1170),ships:[{hullId:'salt-jackal',name:'Nightwatch cutter Vigil',role:'attacker',faction:'earth',tier:'green'}],hostile:true,hold:true,formation:'loose'}
        ],
        objective:{type:'choice'},
        choices:[
          {id:'disable',label:'Disable it and hand the crew to security',pull:'order',consequence:'Knock out its drive and guns. Security arrests the crew, and Garibaldi gets the cutter’s files: its orders, and who signed them. If it breaks up, the crew and the files are lost.',
            next:'disable',effects:[flag('ch3.cutter','disabled'),remember('tomas_rusk'),...smallFavour('civilian')]},
          {id:'destroy',label:'Destroy it and take its strongbox',pull:'ambition',consequence:'You get 150 cr from its strongbox. The crew die, and the files that show who signed its orders burn. Earth will blame you for both.',
            next:'destroy',effects:[flag('ch3.cutter','destroyed'),credits(150),remember('tomas_rusk','-'),...wronged('earth','Earth lost a Nightwatch cutter and her crew to you.')]}
        ]
      },
      disable:{
        title:'Disable the Nightwatch cutter',
        instruction:'Disable the Nightwatch cutter Vigil. Don’t destroy her.',
        ...vigilOrders(),
        hails:[{id:'isn',speaker:'ISN',text:'…live from ISN. Earthforce troops have entered the building. They are ordering us off the air. We will stay on as long as we—',systemId:'epsilon',trigger:{kind:'presence'}}],
        text:'Disable Cutter Vigil: knock its drive and guns out without breaking it up. Security will collect the crew.',
        alert:'If the cutter breaks up, its archive goes with it.',
        objective:{type:'disable',group:'vigil-cutter'},
        failWhen:{groupDestroyed:'vigil-cutter'},
        onSuccess:'secession',onFailure:'burned'
      },
      destroy:{
        title:'Destroy the Nightwatch cutter',
        instruction:'Destroy the Nightwatch cutter Vigil.',
        ...vigilOrders(),
        hails:[{id:'isn',speaker:'ISN',text:'…live from ISN. Earthforce troops have entered the building. They are ordering us off the air. We will stay on as long as we—',systemId:'epsilon',trigger:{kind:'presence'}}],
        text:'Destroy Cutter Vigil. Its strongbox will drift free when it breaks up.',
        objective:{type:'destroy',group:'vigil-cutter'},
        onSuccess:'secession'
      },
      burned:{
        title:'The archive is ash',
        text:'Cutter Vigil came apart before its drive went dark. None of the crew got out. Whatever its archive said, nobody will read it now.',
        objective:{type:'choice'},
        choices:[continueTo('onward','secession','Back to Open Hand','The cutter is gone, with its crew and its archive.',{effects:[flag('ch3.cutter','destroyed')]})]
      },
      // The Agrippa waits until Ivanova has said that the cutter is stopped and Sheridan's call has been read: her shot takes the radio.
      secession:{
        title:'Babylon 5 leaves Earth',instruction:'Stay close to Babylon 5 and wait for Captain Sheridan’s order.',
        text:'Captain Sheridan is calling every ship that can fight to Babylon 5’s side. Stay close to the station.',
        hails:[{id:'nice-shooting',speaker:sdIvanova,text:'Vigil’s dead in space, and her crew’s still breathing. Security will pick them up. Nice shooting, Civilian. I was never on this channel.',systemId:'epsilon',when:{flag:'ch3.cutter',equals:'disabled'},trigger:{kind:'presence'},inTurn:true},
          {id:'all-ships',speaker:sdSheridan,text:'This is Captain Sheridan, Babylon 5, to all available ships. As of this moment, Babylon 5 is seceding from the Earth Alliance. Form a defense line around the station. Hold your fire until my order.',systemId:'epsilon',trigger:{kind:'presence'},inTurn:true}],
        objective:{type:'wait',seconds:1,until:{heardOut:true}},onSuccess:'secede'
      },
      secede:{
        title:'Defend Babylon 5',
        instruction:'Keep Babylon 5’s defense grid online: stop the Earthforce ships or draw their fire.',
        instructions:[{when:{not:{eventFired:'grid-opens'}},text:'Take your place off the station and hold your fire until the order comes.'},
          {when:{eventFired:'jump-points'},text:'Hold your fire and stay with the station while the ships withdraw.'}],
        text:'Sheridan’s voice carries across every channel: “As of this moment, Babylon 5 is seceding from the Earth Alliance.” Earthforce ships are coming through the gate, so Open Hand can’t leave that way. She runs for cover behind Epsilon III, the planet below. Babylon 5 calls every ship that can fight to the defense line. Draw fire away from the station or stop the attackers before they knock out the defense grid.\n\nThe siege destroyers do the most harm. Shoot out a siege destroyer’s turrets and Babylon 5 turns its whole grid on that ship. With a destroyer targeted, the apostrophe key steps through its parts.',
        alert:'If Babylon 5’s defense grid goes down before help comes, you lose the fee. Hits on the attackers earn the bonus. Shoot out a siege destroyer’s turrets to turn the grid on it.',
        clockFrom:'grid-opens',nameTags:['churchill'],
        hails:[// The grid can go before relief comes. One of them says so at once: Ivanova while she is still flying, C&C after she is hit.
          {id:'grid-gone',slot:'grid-gone',speaker:sdIvanova,text:'We’ve lost the defense grid. The one thing we were out here to protect. Every shot lands on people now, so nobody goes home. Stay on those destroyers.',systemId:'epsilon',urgent:true,trigger:{kind:'presence'},
            when:{all:[{gridDown:true},{not:{eventFired:'ivanova-hit'}}]}},
          {id:'grid-gone-late',slot:'grid-gone',speaker:sdCorwin,text:'C&C to all ships. The defense grid is down, and I can’t bring it back. They’re hitting the hull now, and there are people behind it. Please stay with us.',systemId:'epsilon',urgent:true,trigger:{kind:'presence'},
            when:{all:[{gridDown:true},{eventFired:'ivanova-hit'}]}}],
        enter:[
          flag('canon.b5Secession',true),
          {type:'spawn',group:'open-hand',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:-120,up:40,along:360}),ships:[{hullId:'bulk-freighter',name:'Ward carrier Open Hand',role:'freighter',friendGuard:true}],route:{destination:sdShelter,independent:true,departs:true},formation:'loose',hostile:false},// behind the planet she is out of the fight, and nothing can lose her
          {...sdDestroyer('ef-destroyer',sdNearStation(-1240,880,480)),hold:true,hostileOnRelease:'protected'},sdBombard('ef-destroyer'),
          {type:'spawn',group:'b5-wing',systemId:'epsilon',returnPortId:'station',position:sdNearStation(6,110,656),ships:[{hullId:'starfury',name:'Babylon 5 Starfury',role:'support',count:3,faction:'earth'}],hostile:false,attackGroup:'ef-furies',formation:'loose'},
          sdFuries('ef-furies','ef-destroyer',['standard','green'],{attackGroup:'b5-wing'}),
          {type:'spawn',group:'prize',systemId:'epsilon',position:sdNearStation(-1095,180,439),ships:[{hullId:'starfury',name:'Abandoned Earthforce Starfury',role:'freighter',disabled:true,faction:'earth'}],hostile:false,formation:'loose'}
        ],
        events:[
          {id:'destroyer',after:0,trigger:{kind:'gateArrival',group:'ef-destroyer'},effects:[],
            ...sdShot('ultimatum','ef-destroyer',8,sdSmith,'Babylon 5, Captain Dexter Smith of the Agrippa. By order of President Clark, surrender your command and prepare to be boarded.',{camera:'frame',from:'side',cue:'critical'})},
          sdReply('illegal-orders','destroyer',sdStation(6,sdSheridan,'Captain Smith, those orders are illegal. Think about what you’re doing. Those are your own people down here.')),
          sdReply('stand-down','illegal-orders',sdShot('ultimatum','ef-destroyer',4,sdSmith,'You have my orders, Captain. Stand down your defense grid.',{camera:'frame',from:'front'})),
          sdReply('refusal','stand-down',sdStation(4,sdSheridan,'No. Mr. Corwin, bring the defense grid online.')),
          // The pilot has the view back for her order, three seconds before anybody fires.
          sdReply('weapons-free','refusal',sdHail(sdIvanova,'Alpha Leader to all squadrons. Weapons free.',true)),
          {id:'grid-opens',after:3,following:'weapons-free',trigger:{kind:'gateArrival',group:'ef-destroyer',phase:'emerged'},
            effects:[{type:'release',groups:['ef-destroyer']},{type:'stationFire',systemId:'epsilon',portId:'station',group:'ef-destroyer'},sdChurchillSpawn]},
          // Franklin's order was to stay with her until she is safe. She says when that is, once the ultimatum is over.
          sdBattle('ward-clear',4,[],{when:{groupDeparted:'open-hand'},...sdHail('Ada, Open Hand','Open Hand to our escort. We’re behind the planet, and nobody’s shooting at us. Dr. Franklin told you to stay with us till we were safe. We’re safe. Go and help them.')}),
          sdBattle('churchill-joins',12,[{type:'release',groups:['churchill']}],{when:sdAfloat,...sdHail(sdChurchill,'Civilian to our port side, this is Churchill. We’re Earthforce too, and we’re staying. Come in close. We’ll take the big ones.')}),
          sdBattle('second-launch',45,[
            ...sdSiege('ef-pair',sdNearStation(-959,80,1106)),
            sdDestroyer('ef-pair-b',sdRoanokePost,'standard','EAS Roanoke'),
            sdFuries('ef-second','ef-pair',['standard','green']),
            sdFuries('ef-second-b','ef-pair-b',['green','green'])
          ]),
          {id:'second-wave',after:0,trigger:{kind:'gateArrival',group:'ef-pair'},unless:'third-wave',effects:[],
            // On the radio only, as all that comes during the fight: the pilot needs the view.
            ...sdHail('Earthforce reinforcement commander','We’ll take the grid. Keep those fighters off us.',true)},
          sdTimed('siege-warning',3,[],{following:'second-wave',...sdHail(sdIvanova,'Two more. That siege destroyer’s lining up on the grid. Shoot out his turrets, and the station will do the rest.',true)}),
          // Ivanova calls the grid's targets until she is hit. After that C&C does.
          sdExposed('ef-pair',sdIvanova,'His turrets are dark. Babylon 5, all batteries on the siege destroyer. Let’s see how he likes it.',{when:{all:[gridUp,{not:{eventFired:'ivanova-hit'}}]}}),
          sdExposed('ef-pair',sdCorwin,'C&C to all ships. The siege destroyer’s turrets are out, and every battery we have is going to him. Please don’t fly in front of them.',
            {id:'ef-pair-exposed-late',when:{all:[gridUp,{eventFired:'ivanova-hit'},{not:{eventFired:'ef-pair-exposed'}}]}}),
          sdExposed('earth-destroyers',sdCorwin,'Turrets are down on a siege destroyer, sir. One of the new ones. I’m giving him the whole grid. What’s left of it.'),
          sdExposed('ef-line-b',sdCorwin,'C&C. Turrets out on a siege destroyer. All batteries, new target. Whoever did that, thank you. Please do it again.'),
          // Too late for a line that could be read before the relief takes the radio: the station turns its guns without a word.
          sdBattle('relief-near',101),
          ...['ef-pair','earth-destroyers','ef-line-b'].map(group=>({id:group+'-exposed-silent',after:0,trigger:{kind:'partOut',group,part:'turrets'},unless:'jump-points',
            when:{all:[gridUp,{eventFired:'relief-near'},{not:{eventFired:group+'-exposed'}},...(group==='ef-pair'?[{not:{eventFired:'ef-pair-exposed-late'}}]:[])]},effects:[{type:'stationFire',systemId:'epsilon',portId:'station',group}]})),
          sdBattle('screen-second',45,[sdEngage('b5-wing','ef-second-b'),sdEngage('ef-second','b5-wing')]),
          {id:'grid-answers',after:53,following:'grid-opens',trigger:{kind:'gateArrival',group:'ef-pair',phase:'emerged'},unless:'jump-points',when:{all:[gridUp,{not:{eventFired:'ef-pair-exposed'}}]},
            effects:[{type:'stationFire',systemId:'epsilon',portId:'station',group:'ef-pair-b'}],
            ...sdHail(sdCorwin,'Batteries are on the destroyers. All fighters, please keep theirs off the grid.')},
          sdBattle('churchill-hit',56,[{type:'cripple',group:'churchill',by:'ef-pair-b',underway:true},{type:'ceaseFire',groups:['churchill']}],
            {when:sdAfloat,...sdHail(sdChurchill,'Churchill. Forward guns are gone. We’re open to space on six decks. Engines still answer.',true)}),
          // Her end waits for a pilot who has been shot down and is on the way back out, but it is over before the relief comes.
          // The Roanoke has to be near: a crowded gate can keep her. From 90 s it is too late for the run to be over before the relief.
          sdBattle('roanoke-near',45,[],{trigger:{kind:'range',group:'ef-pair-b',of:'churchill',distance:900},unless:'roanoke-late'}),
          sdBattle('roanoke-late',90,[],{unless:'roanoke-near'}),
          sdBattle('churchill-watched',61,[],{when:{any:[{eventFired:'roanoke-near'},{groupDown:'ef-pair-b'}]},stage:{group:'churchill',patience:30}}),
          sdTimed('churchill-ordered',0,[],{following:'churchill-watched',when:sdAfloat,unless:'jump-points',
            ...sdShot('churchill','churchill',4,sdSheridan,'Churchill, get out of there. You’ve done enough.',{...sdLastRun,cue:'critical'})}),
          sdReply('churchill-stays','churchill-ordered',{when:sdAfloat,unless:'jump-points',effects:[{type:'maneuver',group:'churchill',destination:sdRoanokePost,speed:sdRamSpeed}],
            ...sdShot('churchill','churchill',3,sdChurchill,'No, sir. Not yet.',sdLastRun)}),
          // Both ships stay in the picture for the blow and the fire after it, while Corwin speaks on the radio.
          sdReply('churchill-runs','churchill-stays',{when:{all:[sdAfloat,sdRoanokeUp]},unless:'jump-points',beat:{...sdLastRun,sequence:'churchill',seconds:5,line:null}}),
          {id:'churchill-rams',after:0,following:'churchill-stays',trigger:{kind:'range',group:'churchill',of:'ef-pair-b',distance:305},effects:[{type:'scriptedCollision'}]},
          // Somebody sank the Roanoke first, or the Churchill lost her engines: she is lost where she stands.
          sdBattle('churchill-lost',69,[{type:'cripple',group:'churchill',fatal:true}],{unless:'churchill-rams',when:{any:[{groupDown:'churchill'},{eventFired:'roanoke-late'},{all:[{groupDown:'ef-pair-b'},{eventFired:'churchill-watched'}]}]}}),
          sdTimed('churchill-gone',1,[],{following:'churchill-rams',...sdHail(sdCorwin,'Churchill is off my board. She, uh, she rammed the Roanoke, sir. They’re both gone. …All ships, please close the gap.',true)}),
          sdTimed('churchill-gone-alone',1,[],{following:'churchill-lost',...sdHail(sdCorwin,'Churchill is off my board. …All ships, please close the gap.',true)}),
          sdBattle('third-wave',75,[
            ...sdSiege('earth-destroyers',sdNearStation(-175,-480,1470)),
            ...sdSiege('ef-line-b',sdNearStation(190,-480,1470)),
            sdDestroyer('ef-line-c',sdNearStation(1240,-480,1390)),
            sdFuries('ef-third','earth-destroyers',['green']),
            sdFuries('ef-third-b','ef-line-b',['green']),
            sdFuries('ef-third-c','ef-line-c',['green'])
          ]),
          // Three seconds after they come: Corwin is still speaking of the Churchill.
          {id:'third-arrival',after:78,following:'grid-opens',trigger:{kind:'gateArrival',group:'earth-destroyers'},unless:'jump-points',effects:[],
            ...sdHail('Earthforce task force commander','Concentrate fire on Babylon 5. We’re taking that station.',true)},
          sdTimed('three-more',4,[],{following:'third-arrival',...sdHail(sdCorwin,'Three more destroyers at the gate, Captain. And we, uh … we’re not going to be able to do that again, sir.',true)}),
          sdBattle('screen-third',75,[sdEngage('b5-wing','ef-third'),sdEngage('ef-third','b5-wing')]),
          // Between Corwin's count and Sheridan's call: no shot holds the camera while she is hit.
          sdBattle('ivanova-hit',88,[],sdHail(sdIvanova,'Alpha Leader. I’m hit, I’m spinning, and I’ve got no thrusters. There’s a destroyer in the way.',true)),
          sdBattle('ivanova-ejects',91,[],sdHail(sdSheridan,'Ivanova, get out of there! Eject! That’s an order! … All right. We see her pod. Somebody pick her up.',true)),
          sdBattle('we-hold',98,[],sdHail(sdSheridan,'All ships, stay with us. A quarter of a million people live here. We’re all that stands between them and Clark.',true)),
          sdBattle('wings-hold',110,[{type:'ceaseFire',groups:[...sdFighterGroups,'b5-wing']}]),
          // The camera is there before the jump points open.
          sdBattle('relief-read',108.5,[],{beat:{...sdFleetShot,seconds:5.5,cue:'triumph',line:{speaker:sdCorwin,text:'Captain, I’m reading four new jump points. Right on top of us.'}}}),
          sdBattle('jump-points',110,[
            ...sdRelief,
            {type:'ceaseFire',groups:sdCapitalGroups}
          ]),
          sdExchange('more-earthforce','relief-read',3,sdSheridan,'More Earthforce?'),
          sdExchange('minbari','more-earthforce',3,sdCorwin,'Negative. Minbari.'),
          sdExchange('delenn','minbari',4,sdDelenn,'Babylon 5 is under Minbari protection. Turn back.'),
          sdExchange('earth-reply','delenn',5,sdEarthCaptain,'Ambassador, this is Earth Alliance territory. You have no authority here. Withdraw.'),
          sdExchange('black-star','earth-reply',5,sdDelenn,'Only one Earth captain faced our fleet and lived to tell of it. His name is John Sheridan.'),
          sdExchange('somewhere-else','black-star',6,sdDelenn,'He is behind me. You are in front of me. If you value your lives, be somewhere else.'),
          sdTimed('withdraw',0,[{type:'release',groups:[...sdCapitalGroups,...sdFighterGroups],depart:true}],
            {following:'somewhere-else',afterBeat:true,...sdHail(sdEarthCaptain,'All Earthforce ships, cease fire. Make for the gate.')}),
          // Delenn stays until the last of them is through the gate, or until one of them has been stuck there for a while.
          sdTimed('withdraw-late',45,[],{following:'withdraw'}),
          sdTimed('last-gone',1,[],{following:'withdraw',when:{any:[{eventFired:'withdraw-late'},{all:sdCapitalGroups.map(group=>({any:[{groupDeparted:group},{groupDown:group}]}))}]},
            beat:{...sdFleetShot,seconds:5,line:{speaker:sdSheridan,text:'White Star, this is Babylon 5. That’s the last of them. Delenn, thank you.'}}}),
          sdTimed('minbari-withdraw',0,[{type:'release',groups:sdMinbariGroups,depart:true}],{following:'last-gone',afterBeat:true,beat:{...sdFleetShot,seconds:5,line:null}}),
          {id:'minbari-clear',after:0,following:'minbari-withdraw',afterBeat:true,trigger:{kind:'fleetClear',group:'minbari-fleet'},effects:[]}
        ],
        objective:{type:'defend',groups:[...sdCapitalGroups,...sdFighterGroups],systemId:'epsilon',position:sdNearStation(-147,120,1292),radius:2450,minDamage:60,drawFireCredit:2,protectGroup:'open-hand',grid:{portId:'station',label:'B5 Defense Grid',capacity:844,unopposed:1.5,drawFireCap:30,until:'jump-points',bonusCredits:150},seconds:200,until:{eventFired:'minbari-clear'}},
        optional:{id:'prize',label:'Scan the abandoned Starfury for salvage (100 cr)',objective:{type:'scan',group:'prize',systemId:'epsilon',radius:300,duration:8},timeout:110},
        branches:[
          {when:{optionalComplete:true},next:'after',effects:[flag('ch3.lane','boarded'),credits(100)]},
          {when:{not:{optionalComplete:true}},next:'after',effects:[flag('ch3.lane','held')]}
        ],
        timeout:215,onSuccess:'after',onFailure:'defenseFailed'
      },
      defenseFailed:{
        title:'Babylon 5 held',
        text:'Delenn’s warning drove the Earthforce ships away. The defense grid went down before relief arrived. Repair crews are restoring power.',
        noRetry:true,
        objective:{type:'choice'},
        choices:[continueTo('report','failure','Acknowledge C&C','No defense fee.',{
          epilogue:'Delenn’s fleet secured Babylon 5. The defense grid went down before help arrived, so C&C withheld the defense fee.'})]
      },
      after:{
        title:'Return to Babylon 5',
        instruction:'Dock at Babylon 5 and report to Franklin.',
        events:[sdTimed('clinic-dock',32,[],sdHail('Babylon 5 Dock Control','Clinic flight, you’re cleared to dock. Leave the gate approach clear for departing traffic. Franklin’s waiting for you.'))],
        text:'The defense grid held until Delenn’s Minbari cruisers came, and the Earthforce ships are pulling out. Station security has retaken the docks with help from G’Kar’s people. Dock at Babylon 5 to report to Franklin.',
        hails:[{id:'docks-clear',speaker:'Commander Susan Ivanova, Medlab',text:'This is Ivanova. Yes, I’m alive. I’m Russian, I was surprised too. Clark’s marines got aboard, and Garibaldi and the Narn threw them back out. It cost us. Dock when you’re ready, Civilian. And next time I say there’s a destroyer in the way, somebody move it.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},
        failWhen:{groupDestroyed:'open-hand'},
        // The copy a pilot kept in 1.3 is worth something once the original has gone missing.
        branches:[{when:{flag:'ch1.ruskRecord',equals:'copy'},next:'copyAsked'}],
        onSuccess:'deported',onFailure:'wardLost'
      },
      copyAsked:{
        title:'The copy you kept',at:at('epsilon','station'),
        departLine:'Garibaldi doesn’t move out of your way. “Come on, Captain. I asked nicely. You know how often I do that?”',
        text:'Garibaldi stops you on the dock before you can find Franklin. He has a cut over one eye and an empty evidence sleeve in his hand.\n\nGaribaldi: “The cargo record you brought us the night President Santiago died. It shows somebody in Earthforce got those crates past customs. We sent it to Earth under seal, and Clark’s people say it never arrived. So now we can’t prove a thing. You strike me as somebody who keeps a copy. I’m not mad. I’m asking.”',
        voices:[{speaker:'Garibaldi',text:'It’s got Tomas Rusk’s name on it. Okay. I black that line out before anybody else sees it. The guy stamped what he was told to stamp.',when:{not:{flag:'ch1.ruskShift',equals:true}}},
          {speaker:'Garibaldi',text:'There’s a shift number on this, and no name. You did that on purpose. Good. Rusk’s got enough people looking for him.',when:{flag:'ch1.ruskShift',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('give','deported','Give him your copy','Station security pays you 150 cr for it.',{effects:[credits(150),remember('canon_garibaldi')]})]
      },
      deported:{
        title:'Security has the docks back',at:at('epsilon','station'),
        departLine:'Franklin calls after you across the docks, a tablet under his arm. “When Ada brings the ward in, come see them. They’ve been asking who flew for the station.”',
        text:'At a folding table by the transport ramp, security officers tag surrendered PPGs and black Nightwatch armbands. The armbands’ owners sit along the bulkhead under guard.\n\nFranklin: “Ada checked in. I made her count every bed over the radio. They’re all there. And this time, they have a station to come back to.”',
        // The docker's line comes first: a scene shows at most three voices.
        voices:[{speaker:'A docker at the ramp',text:'Nightwatch had a box of lists in their office. I found the one from New Harbor, with four mechanics on it and you. Somebody’s put a line through it and written ‘withdrawn’ on the top. So they weren’t looking for any of you. I thought you’d want to know.',when:namesQuiet},
          {speaker:'A docker at the ramp',text:'They had a box of lists in their office. You’re in it, last name on the page. I’ve put it in the furnace with the rest.',when:namesKnown},
          {speaker:'Garibaldi',text:'Those files you saved off the cutter are on my desk. Rusk’s stamp is on every order, and it’s a fake. I’ll tell him myself. There’s a payroll, too. I’m going to go see those people, one at a time.',when:{flag:'ch3.cutter',equals:'disabled'}},
          {speaker:'Ada, by message',text:'I heard you found something in that old Starfury. I hope it comes in handy next time somebody tries to close our docks.',when:{flag:'ch3.lane',equals:'boarded'}},
          {speaker:'A Narn guard at the ramp',text:'You flew cover when a Narn ship ran for Babylon 5. I knew people aboard. Tonight we stand on your docks. Call it even.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}}]}}],
        objective:{type:'choice'},
        choices:[continueTo('home','success','Close out the defense report','C&C confirms your wing’s contribution.',{effects:[reputation('minbari',3),reputation('earth',-2),remember('canon_franklin')],
          epilogue:'Your wing helped defend an independent Babylon 5. Delenn drove off Earthforce, the clinic patients are safe, and the Nightwatch officers are in the brig.'})]
      },
      wardLost:{
        title:'Open Hand did not make it',
        noRetry:true,
        text:'Open Hand’s transponder has gone silent. Franklin asks for the transport’s last reported position anyway. Ada’s name is already on the list in front of him.',
        objective:{type:'choice'},
        choices:[continueTo('names','failure','Go to Franklin','No fee.',{effects:[flag('canon.b5Secession',true)],
          epilogue:'The evacuation failed. The Minbari secured Babylon 5, and Franklin is still waiting for a report from Open Hand.'})]
      }
    }
  },
  {
    id:'ch3-ship-of-tears',version:45,kind:'campaign',chapter:3,
    canon:{event:'Bester asks Babylon 5 to stop a transport bound for the Shadows; the White Star seizes it in hyperspace and finds telepaths in cryogenic sleep, kept on Babylon 5; G’Kar asks to join the fight',episode:'Ship of Tears',year:2260},
    title:'3.2 · Ship of Tears',
    contact:{name:'Michael Garibaldi',role:'Babylon 5 chief of security',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Michael Garibaldi',approach:'person'},
    premise:'A Psi Cop is sitting in Garibaldi’s chair. A courier has broken away from a suspect transport, and both men want the cargo manifest aboard it.',
    brief:{job:'Catch a courier that broke away from a suspect transport, and bring back what it carries.',
      success:'The courier is disabled and boarded, and its manifest recovered.',failure:'The courier escapes, is destroyed, or the intercept expires.',
      risks:['armed-opposition','psi-attention','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sector 14, a fight and a report to Garibaldi. Each eligible pilot earns 650 cr for the manifest or 325 cr for reporting a failed intercept. Success also earns Narn regard.',
    requirements:{resolved:['ch3-severed-dreams'],minYear:2260,maxYear:2260},
    start:'bester',
    // The recorded transponder is worth the same to Garibaldi whether or not the courier was boarded.
    rewards:{credits:650,failureCredits:0,bonuses:[undefined,'failure'].map(on=>({when:{optionalComplete:'ledger-signal'},credits:100,text:'Garibaldi can use the transponder you recorded.',...(on&&{on})})),poolFrom:'Garibaldi, off the books',
      pool:[{outfit:'railgun',grade:'Rare',odds:15},{outfit:'gimbalJets',grade:'Rare',odds:30},{outfit:'focus',grade:'Rare',odds:25},{outfit:'defenseLaser',grade:'Unique',odds:20},{hull:'thunderbolt',odds:10}]},
    nodes:{
      bester:{
        title:'Bester wants a manifest',at:at('epsilon','station'),
        departLine:'Bester doesn’t turn round as you reach the door. “Take all the time you need, Captain. The courier won’t.”',
        text:'Bester is sitting in Garibaldi’s chair, gloved hands folded on the desk. He is a Psi Cop, a telepath who hunts other telepaths for the Psi Corps. Garibaldi is still standing.\n\nBester: “Captain Sheridan’s people are going after a transport. Very kind of them. A courier broke away from it at the jump point, carrying the manifest. I’d like that manifest. Bring the courier down in one piece, would you?”\n\nGaribaldi: “Board it. Copy everything before you hand anything to anybody.” He doesn’t look at Bester. “I want to know why he wants it.”\n\nG’Kar, from the doorway: “Narn pilots will fly with you. We held these docks with our blood, Captain. I would like someone to notice that we can also fly.”',
        voices:[{speaker:'Bester',text:'Two years ago you brought a telepath named Iona Vale to our liaison at Tau Ceti. Thank you. The Corps is mother, the Corps is father. It remembers who helped when asked.',when:{any:[{flag:'ch1.ionaFate',equals:'registered'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:true}]}]}},
          {speaker:'Bester',text:'Iona Vale, the telepath you escorted to Tau Ceti two years ago, arrived without her paperwork. I made a note of that, Captain. I make a lot of notes.',when:{any:[{flag:'ch1.ionaFate',equals:'free'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:false}]}]}},
          {speaker:'Bester',text:'Iona Vale, the telepath you escorted to Tau Ceti two years ago, never checked in there. Her file’s still open. So, in a manner of speaking, is yours.',when:{flag:'ch1.ionaFate',equals:'ferry-failed'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','intercept','Catch the courier','Fly to Sector 14 and intercept Ledger Nine.')]
      },
      intercept:{
        title:'Run down Ledger Nine',
        instruction:'Jump to Sector 14, disable the courier Ledger Nine and board her for the manifest.',
        instructions:[{when:{eventFired:'ledger-stopped'},text:'Stay beside Ledger Nine and send your team (Shift+B). The clock has started afresh.'}],
        enterOnArrival:'riftwatch',
        hails:[{id:'raider-log-garibaldi',speaker:'Garibaldi, by message',text:'Two years ago Londo offered you money for a flight recorder, and you gave it to me. So I’m trusting you again. Bester wants that manifest, and he won’t tell me why. Copy it for me before he gets near it.',systemId:'epsilon',when:{flag:'ch1.raiderLog',equals:'garibaldi'},trigger:{kind:'presence'}},
          {id:'raider-log-londo',speaker:'Garibaldi, by message',text:'Back in ’58 I needed that raider log, and you sold it to Londo Mollari. So I’m telling you now: when you get this list, I want to know who you give it to.',systemId:'epsilon',when:{flag:'ch1.raiderLog',equals:'londo'},trigger:{kind:'presence'}},
          {id:'archive-payroll',speaker:'Garibaldi, by message',text:'Remember the Nightwatch cutter you stopped? Her files list everybody they were paying. One of them is flying escort for Ledger Nine today. I’ve sent a Starfury to deal with him. You go after the courier.',systemId:'epsilon',when:{flag:'ch3.cutter',equals:'disabled'},trigger:{kind:'presence'}},
          {id:'narn',speaker:'Narn security wing',text:'We’ll draw one escort. Watch the other. Citizen G’Kar wants that courier whole.',systemId:'riftwatch',trigger:{kind:'presence'}},
          {id:'security-here',speaker:'Babylon 5 security Starfury',text:'Security flight to inbound. Mr. Garibaldi’s compliments. The second escort is mine. You take the courier.',systemId:'riftwatch',when:{flag:'ch3.cutter',equals:'disabled'},trigger:{kind:'presence'}}],
        text:'Take the gate course to Sector 14. Ledger Nine is running for a pickup beyond the shipping lane, with two hired escorts. The Narn wing will draw one. Watch for the other. You have two minutes and twenty seconds to stop the courier before it reaches the pickup. Then board it for the manifest. If you can, record Ledger Nine’s transponder signal before boarding.',
        alert:'If the courier is destroyed or reaches its pickup, the manifest is lost.',
        enter:[
          {type:'spawn',group:'ledger-nine',systemId:'riftwatch',position:ledgerIntercept.points.courier,ships:[{hullId:'sentri',name:'Courier Ledger Nine',role:'attacker',tier:'green',boardingRetry:true}],route:{destination:ledgerIntercept.points.pickup,speed:85,independent:true,departs:true},hostile:true,formation:'loose'},
          {type:'spawn',group:'narn-wing',systemId:'riftwatch',position:ledgerIntercept.points.wing,ships:[{hullId:'frazi',name:'Narn security wing',role:'support',faction:'narn'}],hostile:false,afterTargets:'circle',formation:'loose'},
          {type:'spawn',group:'hired-guns',systemId:'riftwatch',position:ledgerIntercept.points.escort,ships:[{hullId:'sentri',name:'Hired escort',role:'attacker',tier:'green'}],hostile:true,attackGroup:'narn-wing',formation:'loose'},
          // The second escort hunts the pilot. How Vigil ended in 3.1 decides who deals with it: Garibaldi’s Starfury, or its own nerves.
          {type:'spawn',group:'hired-second',systemId:'riftwatch',position:ledgerIntercept.points.second,ships:[{hullId:'sentri',name:'Hired escort',role:'attacker',tier:'green'}],hostile:true,awake:true,formation:'loose'},
          {type:'spawn',group:'security-fury',systemId:'riftwatch',position:ledgerIntercept.points.security,ships:[{hullId:'starfury',name:'Babylon 5 security Starfury',role:'support',faction:'earth'}],hostile:false,attackGroup:'hired-second',defendGroup:'narn-wing',defendRadius:600,afterTargets:'circle',when:{flag:'ch3.cutter',equals:'disabled'},formation:'loose'},
          // Naming the second escort too keeps the wing with the escorts when both are down: it circles the one it shot (afterTargets). Without it the wing trails the courier and blocks the pilot’s shot.
          {type:'retarget',group:'narn-wing',attackGroup:'hired-guns',otherTargets:['hired-second']}
        ],
        objective:{type:'board',group:'ledger-nine'},
        optional:{id:'ledger-signal',label:'Record Ledger Nine’s transponder signal',objective:{type:'scan',group:'ledger-nine',systemId:'riftwatch',radius:800,duration:4,maxSpeed:320}},
        events:[{id:'narn-ahead',after:14,trigger:{kind:'elapsed'},unless:'ledger-stopped',effects:[],hail:{speaker:'Narn security wing, by relay',text:'Captain, Ledger Nine was sighted at Sector 14. We’re going ahead. It’ll run when it sees us. Do not be slow.',systemId:'epsilon'}},
          {id:'second-runs',after:0,trigger:{kind:'proximity',group:'hired-second',distance:3000},when:{flag:'ch3.cutter',equals:'destroyed'},effects:[{type:'release',groups:['hired-second'],depart:true}],
            hail:{speaker:'Hired escort, on the open band',text:'I know that ship. That’s the one that blew Vigil apart with her crew aboard. Nobody’s paying me enough. Ledger Nine, you’re on your own.',systemId:'riftwatch'}},
          {id:'ledger-yields',after:0,trigger:{kind:'hull',group:'ledger-nine',fraction:.55},effects:[{type:'cripple',group:'ledger-nine',hullShown:.55}]},
          {id:'ledger-stopped',after:0,trigger:{kind:'disabled',group:'ledger-nine'},effects:[]},
          {id:'ledger-disabled-recorded',after:4,following:'ledger-stopped',unless:'ledger-disabled',trigger:{kind:'elapsed'},when:{all:[{not:{groupDestroyed:'ledger-nine'}},{optionalComplete:true}]},effects:[],hail:{speaker:'Narn security wing',text:'Ledger Nine is dead in space. Board it, and the manifest is yours.',systemId:'riftwatch'}},
          {id:'ledger-disabled',after:4,following:'ledger-stopped',unless:'ledger-disabled-recorded',trigger:{kind:'elapsed'},when:{not:{groupDestroyed:'ledger-nine'}},effects:[],hail:{speaker:'Narn security wing',text:'Ledger Nine is dead in space. Board it, and the manifest is yours. If you want its transponder too, record that first: hold within 800 metres for four seconds.',systemId:'riftwatch'}},
          // While the team is crossing: her friends from the pickup come to look for her.
          {id:'late-escorts',after:10,following:'ledger-stopped',trigger:{kind:'elapsed'},effects:[
            {type:'spawn',group:'hired-late',systemId:'riftwatch',position:ledgerIntercept.points.pickup,near:{group:'ledger-nine',offset:[4200,350,1050]},ships:[{hullId:'sentri',name:'Hired escort',role:'attacker',count:2,tier:'green'}],hostile:true,awake:true,formation:'loose'}],
            hail:{speaker:'Narn security wing',text:'Two more hired ships, coming from the pickup. We will take one. The other is yours, Captain. Do not let it near your boarding team.',systemId:'riftwatch',urgent:true}},
          {id:'narn-turn',after:1,following:'late-escorts',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'narn-wing',attackGroup:'hired-late'}]},
          // Not before his first call has been read: he can be done within seconds.
          {id:'security-done',after:13,trigger:{kind:'down',group:'hired-second'},when:{flag:'ch3.cutter',equals:'disabled'},effects:[],hail:{speaker:'Babylon 5 security Starfury',text:'Security flight. I’ve got the one who was on Nightwatch’s payroll, and he’s not going anywhere. I’ll stay with him. The courier is yours. Get aboard it and take the manifest.',systemId:'riftwatch'}},
          {id:'ledger-boarding',after:40,following:'ledger-disabled',when:{not:{optionalComplete:true}},trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Sector 14 traffic',text:'Captain, Ledger Nine is drifting. Match its speed and hold alongside for boarding. You can take the manifest without the transponder recording.',systemId:'riftwatch'}}],
        // Once she is stopped the clock starts again: nobody loses the manifest to it while their team is crossing.
        clockFrom:'ledger-stopped',timeout:140,onSuccess:'seized',onFailure:'wreckHome'
      },
      // Storyboard C4 (v14): no retry from here (Ledger Nine is gone), so the escorts are released at the node change and withdraw.
      wreckHome:{
        title:'Report the loss',instruction:'Dock at Cutter Anchorage in Tau Ceti and report to Garibaldi.',noRetry:true,
        text:'The intercept is over. You have no manifest. Dock at Cutter Anchorage in Tau Ceti and report to Garibaldi over the secure relay.',
        hails:[{id:'no-manifest',speaker:'Garibaldi, by message',text:'So there’s no manifest. Okay. Dock at Cutter Anchorage and call me on the secure relay.',systemId:'riftwatch',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},onSuccess:'wreckReport'
      },
      wreckReport:{
        title:'The manifest is lost',at:at('wayfarer','wayfarer-port'),
        text:'Garibaldi hears you out over the secure relay, rubs his eyes and authorises half the fee for the intercept.\n\nGaribaldi: “Bester’s going to say it’s your fault. Here’s what it was about. White Star took the transport, and the hold was full of telepaths, frozen. Somebody in the Corps sold them to the Shadows. That’s an old race with black ships, and they wire people like that into them, alive, to run them. Whoever did the selling was on your list.”',
        objective:{type:'choice',systemId:'wayfarer'},
        choices:[continueTo('report','failure','Report to Garibaldi','325 cr for each eligible pilot.',{
          effects:[credits(325),koshDies],epilogue:'Garibaldi records the failed intercept. Bester gets no manifest.'})]
      },
      seized:{
        title:'People in the hold',
        text:'Aboard the courier, you take the manifest, still under the sender’s seal. You scan a copy and send it to Garibaldi.\n\nGaribaldi, by message: “White Star took the transport in hyperspace. You know what was in the hold? People. Telepaths, frozen. Franklin’s waking one now.” A pause. “One of the others is a woman Bester loves. He read her name off an ID bracelet, and it was like somebody turned him off. Two years I’ve wanted to see that guy hurt. I went and stood in the hall.”',
        objective:{type:'choice'},
        choices:[continueTo('carry','return','Bring the manifest home','The sealed manifest is aboard your ship. Garibaldi has a copy to read.',{effects:[remember('canon_gkar')]})]
      },
      return:{
        title:'Home to Babylon 5',
        instruction:'Jump to Epsilon and dock at Babylon 5 with the manifest.',
        text:'Take the gate course to Epsilon. Dock at Babylon 5 with the manifest.',
        hails:[{id:'the-original',speaker:'Garibaldi, by message',text:'I’ve read your copy of the list. The original’s yours till you decide who gets it. With the seal on, it’s evidence. Without the seal, it’s just a list, and the Corps will say I typed it.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'berth',speaker:'Babylon 5 control',text:'Inbound, Babylon 5 control. Be advised, Psi Corps is waiting at your berth. She asked us to say she’s patient.',systemId:'epsilon',trigger:{kind:'presence'}}],
        // What was found in the hold is read first, then the call about the cold room, then this one.
        events:[{id:'cold-room',after:30,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Garibaldi, by message',text:'Franklin’s still in the cold room. Those people were sold to the Shadows. That’s an old race with black ships, and they wire telepaths into them, alive, to run them. Somebody in the Corps did the selling.',systemId:'riftwatch',anywhere:true}},
          {id:'transponder-used',after:46,trigger:{kind:'elapsed'},when:{optionalComplete:'ledger-signal'},effects:[],hail:{speaker:'Garibaldi, by message',text:'That transponder you recorded? Ledger Nine’s had four names this year. I’m going to go ruin somebody’s lunch.',systemId:'riftwatch',anywhere:true}}],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'manifest'
      },
      manifest:{
        title:'Who gets the manifest?',at:at('epsilon','station'),
        enter:[reputation('narn',2)],// for the sleepers brought home, whatever happens to the list
        departLine:'Tamsin Roke steps into your path at the airlock, clipboard first. “Mr Bester dislikes waiting, Captain, and so, by extension, do I.”',
        text:'A thin woman in Corps black is waiting by your airlock, gloves on, a Psi Corps badge at her collar.\n\nTamsin Roke: “Mr Bester sent me for the manifest. Every sleeper’s name is on it, and who sold them. It’s a family matter, Captain. One of the names is dearer to him than the rest. He didn’t ask me to tell you that. He’d like the list kept in the family.”\n\nShe means the sealed original. Garibaldi has your copy to read, but a copy proves nothing without the seal.',
        voices:[{speaker:'Nella Orr, by message',text:'That sealed list is the only proof the Corps ever sold its own. Don’t give it back to them.',when:{resolved:'side-missing'}},
          {speaker:'Nella Orr, by message',text:'Captain, you don’t know me. I’m Nella Orr. I work the freeport docks, and a friend of mine is a telepath hiding from the Corps. That sealed list is the only proof they ever sold their own. Don’t give it back to them.',when:{not:{resolved:'side-missing'}}},
          {speaker:'Nella Orr, by message',text:'You helped me find my friend Sera, and you never let the Corps know we were looking. This is the same, Captain. There are people like her on that list.',when:{all:[{flag:'side.missing',equals:'fixer'},{completed:'side-missing'}]}}],
        objective:{type:'choice'},
        choices:[
          {id:'bester',label:'Give Bester the sealed manifest',pull:'ambition',consequence:'The Corps learns every sleeper’s name and can claim them when they wake. Garibaldi still has a copy to read, but Nella loses the only proof with a seal on it. You get 150 cr, and the Corps watches you less closely.',
            next:'success',effects:[koshDies,flag('ch3.manifest','bester'),credits(150),remember('canon_bester'),psi(-3,'You handed the sleeper manifest to the Corps')],
            epilogue:'The sleepers are in Medlab’s cold room on Babylon 5. Bester has the sealed list: their names, and who sold them.'},
          {id:'kept',label:'Keep it out of the Corps’ hands',pull:'order',consequence:'Bester gets nothing. The sealed original goes to Nella, who will hide it from the Corps. Garibaldi still has a copy to read, and the Corps starts watching you closer.',
            next:'success',effects:[koshDies,flag('ch3.manifest','kept'),remember('nella_orr'),{...psi(13,'You kept the sleeper manifest from the Corps'),flat:true}],
            epilogue:'Tamsin Roke: “Then I shall write ‘declined’, Captain. Mr Bester reads that column himself.”\n\nThe sleepers are on Babylon 5, in Medlab’s cold room. The list of who sold them is hidden on the freeport docks, with its seal still on, and Nella Orr knows where.'},
          // Word of mouth: `ch3.manifest` keeps the value later chapters read (the names stayed out of the Corps' hands); `ch3.manifestCut` is new.
          {id:'cut',label:'Give Roke a legal copy, with the sleepers’ names cut out',pull:'order',
            when:{word:'seal-count-sender'},requirement:'The relay technician at Procyon Packet Station knows what a manifest must show to be legal, and what it need not. You can leave and come back.',
            consequence:'Bester learns who sold the sleepers, and how many there were. He does not learn who they are. Nella gets the original, and the Corps notices the holes in its copy.',
            next:'success',effects:[koshDies,flag('ch3.manifest','kept'),flag('ch3.manifestCut',true),remember('nella_orr'),{...psi(13,'You cut the sleepers’ names out of the Corps’ copy of the manifest'),flat:true}],
            epilogue:'The sleepers are on Babylon 5, in Medlab’s cold room. Tamsin Roke held your copy up to the light and counted the holes. The seal was good, the number was right, and she had to sign for it.'}
        ]
      }
    }
  },
  {
    id:'ch3-shadow-dancing',version:60,kind:'campaign',chapter:3,side:'minbari',resolutionYear:2261,
    canon:{event:'The Army of Light’s first open battle with the Shadows; then Sheridan goes to Z’ha’dum, and a White Star dives into the planet',episode:'Shadow Dancing; Z’ha’dum',year:2260},
    title:'3.3 · Shadow Dancing',
    contact:{name:'John Sheridan',role:'Babylon 5 commanding officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'John Sheridan',approach:'person'},
    premise:'The war is about to come out into the open. Everyone with a stake in it has a job for a captain like you, and the call you get depends on who you have promised yourself to.',
    brief:{job:'The fleet is going out to meet the Shadows. Somebody will ask you to be there.',success:'You do what you were asked to do, and you come back.',failure:'You fail to hold your place, or you lose the ship you were sent to look after.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices'],recommend:'Combat-capable ship recommended'},
    stakes:'Four jumps out, in legs, and a fight or a delivery at the far end. 700 cr for each eligible pilot on success. When the mission ends, the year becomes 2261.',
    requirements:{resolved:['ch3-ship-of-tears'],minYear:2260,maxYear:2260},
    start:'call',
    rewards:{credits:700,failureCredits:0,poolFrom:'the fleet stores, by Sheridan’s order',
    pool:[{outfit:'latticeShield',grade:'Rare',odds:35},{outfit:'listeningArray',grade:'Rare',odds:25},{outfit:'precisionEmitter',grade:'Rare',odds:25},{outfit:'latticeShield',grade:'Unique',odds:15}]},
    nodes:{
      call:{
        title:'Answer the call',
        instruction:'Dock at Babylon 5. The call will find you there.',
        text:'Be at Babylon 5. The call will find you there.',
        enter:[koshDies],// for a world whose 3.2 ended before its endings set it
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        branches:[{when:{compact:'vorlon'},next:'quill'},{when:{compact:'shadow'},next:'shadowBrief'}],
        onSuccess:'sheridan'
      },
      // ---- Route V (Vorlon compact): fly with the Army of Light ----
      quill:{
        title:'The Vorlons call you to battle',
        text:'A message arrives on a channel that should not exist. The woman on the screen wears a relief worker’s jacket from Valens Passage.\n\nNeris Quill: “I’m Neris Quill. I carry messages for the Vorlons, and you signed their compact. The Army of Light is going to fight the Shadows at Sector 83. The Vorlons want you there, in the line with the Minbari. I’ll call again when you’re on your way.”',
        objective:{type:'choice'},
        choices:[continueTo('muster','vmuster','Join the Army of Light','Follow the plotted course to Sector 83.')]
      },
      vmuster:{
        title:'The muster at Sector 83',instruction:'Jump to Sector 83 and fly to the marked muster point.',distantBattle,
        enterOnArrival:'silent_spire',
        text:'The Army of Light is fighting inside the Sector 83 gate. Join the line at the marked muster point.',
        enter:[
          // The cruisers hold the line while the White Stars fly interception.
          {type:'spawn',group:'army',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:375,up:118,along:-1699.808}),ships:[{hullId:'sharlin',name:'Minbari war cruiser',role:'support',invulnerable:true,faction:'minbari'},{hullId:'sharlin',name:'Minbari cruiser Alavar',role:'support',invulnerable:true,faction:'minbari'}],hostile:false,attackGroup:'shadow-line',anchored:true,formation:'line'},
          {type:'spawn',group:'shadow-line',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1440,up:341,along:-2258}),ships:[{hullId:'shadow-vessel',name:'Shadow battlecrab',role:'attacker',jumpOutAt:.34,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'army',formation:'line'},
          // A telepath holds the second where it is, as Delenn says.
          {type:'spawn',group:'shadow-line',join:true,systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-900,up:341,along:-2258}),ships:[{hullId:'shadow-vessel',name:'Shadow battlecrab',role:'attacker',jumpOutAt:.34,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'army',anchored:true,formation:'line'},
          {type:'spawn',group:'army-wing',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:175,up:118,along:-1899.808}),ships:[{hullId:'white-star',name:'White Star (Ivanova)',role:'support',invulnerable:true,faction:'minbari'},{hullId:'white-star',name:'White Star',role:'support',count:2,invulnerable:true,faction:'minbari'}],hostile:false,attackGroup:'shadow-line',formation:'line'},
          // One of the four that the Drazi captain sent. She fights ahead of the marked place and is lost there, whatever the pilot decides there.
          {type:'spawn',group:'league',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1823.1,up:200,along:-2084.8}),ships:[{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'support',faction:'drazi',canDisable:false,friendGuard:true,scriptedHullFloor:.3}],hostile:false,attackGroup:'shadow-line',formation:'line'},
          ...nesharaBurning
        ],
        // The rest of Quill's message plays on the way out, not in the scene before it.
        hails:[{id:'quill-under-way',speaker:'Neris Quill',text:'You’re on your way. Good. The Vorlons won’t fight this battle themselves, Captain. But they’re watching, and they want to see who keeps a promise. You’ll be given a place in the line. Whatever happens, stay in it.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'kosh-dead',speaker:sdSheridan,text:'Captain, it’s Sheridan. You signed with the Vorlons, so you should hear this from me. Ambassador Kosh is dead. I asked him to help us, and the Shadows killed him for it. I’m sorry.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'arrival-1',speaker:arrivalLines[0][0],text:arrivalLines[0][1],systemId:'silent_spire',trigger:{kind:'presence'}},
          glimpse('silent_spire',sameShape)],
        // Cinematic beat: the Shadow line comes into view as the pilot closes on the muster.
        // The gate is 1.8 km from the muster, so this comes as soon as Delenn's words can have been read.
        events:[{id:'neshara-burns',after:10,trigger:{kind:'elapsed',since:'flight'},effects:[],hail:{speaker:arrivalLines[0][0],text:'The cruiser burning on your scope is the Neshara. She’s finished. Her boats aren’t, and a White Star has them. Get to your place.',systemId:'silent_spire'}},
          // One call, whichever ally it was.
          ...['army','army-wing','league'].map((group,i,all)=>({id:'own-side-'+group,after:0,trigger:{kind:'friendlyFire',group,fraction:.05},when:{not:{any:all.filter(other=>other!==group).map(other=>({eventFired:'own-side-'+other}))}},effects:[],
            hail:{speaker:arrivalLines[0][0],text:'Civilian, that’s one of ours. The ones you want are black and have too many legs.',systemId:'silent_spire'}})),
          {id:'shadow-line-seen',after:0,trigger:{kind:'proximity',group:'shadow-line',distance:4000},effects:[],beat:{camera:'frame',focus:'shadow-line',from:'front',seconds:5,cue:'critical',line:null}}],
        objective:{type:'travel',systemId:'silent_spire',position:spireMuster,radius:400},
        onSuccess:'line'
      },
      line:{
        title:'The line holds or the line breaks',distantBattle,
        text:'A League hospital ship, Third Mercy, starts to burn off your flank.\n\nIvanova: “All ships, hold the line. Civilian, that includes you. Nobody breaks formation unless I say so, and I am not saying so.”\n\nDelenn: “Captain, your ship covers those behind you. Third Mercy cannot reach the platform alone. I cannot tell you which of them to leave.”',
        enter:[flag('canon.shadowsRevealed',true),
          // She lies there while the pilot decides, and waits for whoever comes.
          {type:'spawn',group:'third-mercy',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1810,up:28,along:820}),ships:[{hullId:'bulk-freighter',name:'League hospital ship Third Mercy',role:'freighter',friendGuard:true,stock:0,credits:0,battleDamage:.6}],hold:true,route:{destination:spirePort,speed:48},formation:'loose',hostile:false}],// 60 m/s: damaged, on thrusters only
        events:[{id:'mercy-burns',after:0,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'third-mercy',from:'side',seconds:5,label:true,cue:'critical',line:null}}],
        objective:{type:'choice'},
        choices:[
          {id:'formation',label:'Hold the line, as Ivanova orders',pull:'order',consequence:'Keep the ships behind you covered. Third Mercy has to find another way out. Her crew will know nobody came.',
            next:'formation',effects:[flag('ch3.patronRoute','formation'),remember('valens_relief_intermediary'),...favour('ranger','civilian','Third Mercy’s crew know nobody came.')]},
          {id:'broke',label:'Break formation to help Third Mercy',pull:'ambition',consequence:'Try to escort the hospital ship to the watch platform. Your place in the line stays empty, and Shadow ships can come through the gap at everyone behind it. The Rangers holding that line will know who left it.',
            next:'breakout',effects:[flag('ch3.patronRoute','broke'),...favour('civilian','ranger','The Rangers know who left the line.')]}
        ]
      },
      formation:{
        title:'Hold the place you were given',instruction:'Stay on the marked line and fire on the two battlecrabs until both are stopped.',distantBattle,
        text:'Fight from the marked line. Keep hitting the two Shadow battlecrabs, or make them shoot at you and not at the ships behind you. Whoever does the fighting must still be on the line when both have stopped.',
        alert:'The line breaks if nobody in your wing fights from it, or if the battlecrabs are still fighting when time runs out.',
        enter:[{type:'cripple',group:'third-mercy'}],
        events:[sunHawkLost,{id:'mercy-call',after:12,trigger:{kind:'elapsed'},stage:{group:'third-mercy',distance:4800,patience:30},effects:[],hail:{speaker:'Third Mercy',text:'This is the hospital ship Third Mercy. We have no engines and two hundred wounded. Anyone who can hear this. Anyone at all.',systemId:'silent_spire'}},
          // At the muster the choice would come over it after a second. Here the pilot has the held battlecrab in front of him.
          {id:'telepaths',after:24,trigger:{kind:'elapsed'},effects:[],hail:{speaker:arrivalLines[1][0],text:arrivalLines[1][1],systemId:'silent_spire'}}],
        battle:spireBattle,
        objective:{type:'defend',group:'shadow-line',systemId:'silent_spire',position:spireMuster,radius:2300,minDamage:60,drawFireCredit:2,seconds:20},
        timeout:90,onSuccess:'quiet',onFailure:'lineLost'
      },
      breakout:{
        title:'Bring Third Mercy out',instruction:'Protect the hospital ship Third Mercy until she reaches the Sector 83 watch platform.',distantBattle,
        text:'Fly with Third Mercy out of the battle to the Sector 83 watch platform. Her main engines are gone, so she has to make it on her docking thrusters. Stay with her until she arrives.',
        alert:'If Third Mercy is lost, or does not reach the platform within six minutes, the rescue fails.',
        enter:[{type:'release',groups:['third-mercy']},
          // The scouts come in ahead of Third Mercy, between it and the platform, so the run is a fight and not a sprint.
          {type:'spawn',group:'mercy-hunters',systemId:'silent_spire',position:landmarkPoint('silent_spire','silent_spire-port',{across:-1425,up:118,along:504}),ships:[{hullId:'shadow-scout',name:'Shadow scout',role:'attacker',count:2,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'third-mercy',escortGraceSeconds:4,formation:'loose'}],
        hails:[{id:'thrusters',speaker:'Third Mercy',text:'Third Mercy to the ship beside us. Thank you for coming. Our main engines are gone. We are moving on the small thrusters we use for docking, and this is as fast as they will push us.',systemId:'silent_spire',trigger:{kind:'presence'}},
          {id:'hunters',speaker:'Third Mercy',text:'Two small ones broke off the Shadow line. They’re coming for us. Stay close, please stay close.',systemId:'silent_spire',urgent:true,trigger:{kind:'proximity',group:'mercy-hunters',distance:3000}}],
        // A scout left to itself stands off at 2.8 km and hardly hits her. These close in, and a second pair comes from ahead.
        events:[sunHawkLost,{id:'scouts-close',after:0,trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'mercy-hunters',attackGroup:'third-mercy',combatStandoff:500,escortGraceSeconds:4}]},
          {id:'second-pair',after:14,trigger:{kind:'proximity',group:'third-mercy',distance:2500},effects:[
            {type:'spawn',group:'mercy-hunters-2',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-2175,up:228,along:-890}),ships:[{hullId:'shadow-scout',name:'Shadow scout',role:'attacker',count:2,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'third-mercy',formation:'loose'}],
            hail:{speaker:'Third Mercy',text:'There are two more, ahead of us. We can’t turn fast enough to go round them.',systemId:'silent_spire'}},
          {id:'second-pair-closes',after:1,following:'second-pair',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'mercy-hunters-2',attackGroup:'third-mercy',combatStandoff:500}]}],
        battle:spireBattle,
        objective:{type:'escort',group:'third-mercy',systemId:'silent_spire',destination:spirePort,radius:250,minSurvivors:1},
        timeout:360,onSuccess:'quiet',onFailure:'mercyLost'
      },
      vafter:{
        title:'They are not a rumour any more',at:at('silent_spire','silent_spire-port'),speaker:spireKeeper,
        departLine:'A watch keeper catches your sleeve at the platform hatch. “Stay for the relay, Captain. We are still counting ships, and yours came back.”',
        text:'You stay on the watch platform for six days, carrying water and holding lamps. The keeper has kept her muster list open, and on the sixth day she finds you to finish it. Then a relay comes in from Babylon 5, and she stops writing.',
        voices:[{speaker:'Neris Quill, by message',text:'You kept your place. They saw.',when:{flag:'ch3.patronRoute',equals:'formation'}},
          {speaker:'Delenn, by message',text:'Third Mercy’s crew asked me your name. I told them. I hope you do not mind.',when:{flag:'ch3.patronRoute',equals:'broke'}},
          ...lineCost,relayNews],
        objective:{type:'choice'},
        choices:[continueTo('vend','success','Go back to your ship',yearTurns,bothVanish(foughtInTheOpen))]
      },
      mercyLost:{
        title:'Third Mercy did not make it',at:at('silent_spire','silent_spire-port'),speaker:spireKeeper,
        text:'Third Mercy never reached the platform. The watch keeper has her two hundred wounded on a list, and she has stopped reading it out. You stay six days to help with the wounded.\n\nKeeper: “Give me your report, Captain. Then stay for the relay. It is about your station.”',
        voices:[...lineCost,relayNews],
        objective:{type:'choice'},
        choices:[continueTo('vlost','failure','Go back to your ship','No fee. '+yearTurns,bothVanish('Third Mercy did not make the platform. '+bothMissing))]
      },
      lineLost:{
        title:'The line moved on',at:at('silent_spire','silent_spire-port'),speaker:spireKeeper,noRetry:true,
        text:'At the watch platform, the keeper marks your section of the line unconfirmed. You stay six days to help with the wounded. On the sixth, a relay comes in from Babylon 5.',
        voices:[...lineCost,relayNews],
        objective:{type:'choice'},
        choices:[continueTo('lineReport','failure','Go back to your ship','No fee. '+yearTurns,bothVanish('Your section of the line went unconfirmed, and the Army of Light fought on without it. '+bothMissing))]
      },
      // ---- Route S (Shadow compact): the evacuation and Morden's favour ----
      shadowBrief:{
        title:'An evacuation at Gorash',at:at('epsilon','station'),
        departLine:'Sheridan keeps his hand flat on the chart. “Gorash, Captain. Some of those families have been waiting three days.”',
        text:'Sheridan has an evacuation chart spread across the table. One chair stands empty, and he keeps the papers clear of it.\n\nSheridan: “That was Ambassador Kosh’s place. The Shadows killed him for helping us.” He goes back to the chart. “Every warship I’ve got is headed for the fighting. That leaves the frontier with nothing but civilians and good intentions. Out at Gorash, captains are loading families and waiting for a rendezvous. They’ve got an armed screen. It won’t hold forever. Get out there and help them run.”',
        objective:{type:'choice'},
        choices:[continueTo('agree','morden','Help the evacuation','Fly to Gorash and help the civilian ships get clear.')]
      },
      morden:{
        title:'A private favour',at:at('epsilon','station'),
        departLine:'Morden taps the sealed case. “Hadrik Sorel, at Gorash. He isn’t a patient man. I am, but he isn’t.”',
        text:'A private message draws you aside after Sheridan’s briefing. Morden is at a back table in the Zócalo, a small sealed case beside his glass.\n\nMorden: “Gorash. Good, that saves time. You promised my associates a favour, remember? This is it. Take this to Hadrik Sorel at the anchorage. That’s all. Nothing dramatic.”\n\nNobody told him where Sheridan sent you.',
        voices:[{speaker:'Morden',text:'The first time we met, I asked what you wanted, and you told me. My associates can help you get it. They’d just like to see that you can do a small thing for them first.',when:{flag:'ch1.mordenAnswer',equals:'want'}},
          {speaker:'Morden',text:'The first time we met, I asked what you wanted, and you said only to do your job. I respected that. So here’s a job. It’s one case, one delivery and four hundred credits.',when:{flag:'ch1.mordenAnswer',equals:'duty'}}],
        objective:{type:'choice'},
        choices:[continueTo('listen','mordenTake','Hear him out','Listen to Morden’s request. He pays 400 cr if the case gets where it is going.',{pull:'ambition'}),
          continueTo('refuse','mordenRefusal','Tell Morden no','Refuse the favour, and give up the 400 cr it pays. You still fly to Gorash for Sheridan.',{pull:'order'})]
      },
      mordenRefusal:{title:'Somebody else will carry it',at:at('epsilon','station'),
        text:'Morden nods, as if you had told him the time.\n\nMorden: “Of course. You can always say no.” He moves the case to the other side of his glass. “Somebody else will take it, and the fee goes with them. Safe flight to Gorash, Captain. I mean that.”',
        voices:[{speaker:'Garibaldi, by message',text:'Morden offered you a job and you told him no. You know how often I get to write that down? There’s fifty credits in the informant fund. It’s yours. Tell me about the case.'}],
        objective:{type:'choice'},choices:[continueTo('continue','gorashDock','Leave the case on the table','Fly to Gorash without it. Garibaldi pays 50 cr to hear what Morden is moving.',{effects:[credits(50),flag('ch3.mordenCase','refused')]})]},
      gorashDock:{
        title:'To Gorash without the case',
        instruction:'Jump to Gorash and dock at the Gorash VII Civilian Anchorage.',
        text:'Plot a course from Babylon 5 to Gorash VII and dock at the civilian anchorage, where the evacuation is loading.',
        objective:{type:'dock',systemId:'gorash',portId:'gorash-port'},onSuccess:'otherCourier'
      },
      otherCourier:{
        title:'The case got there first',at:at('gorash','gorash-port'),speaker:{name:'Hadrik Sorel',role:'Courier for Morden’s associates',channel:'local'},
        departLine:'Sorel is already walking. “Keep up, Captain. I intend to leave this place alive.”',
        text:'Morden’s sealed case is on a crate in the docking bay, and a thin man is checking its contents against a screen. The pilot who carried it here is counting a fee and does not look at you.\n\nSorel: “Hadrik Sorel. You are the one who said no. These are rendezvous codes. Every evacuation ship out of Gorash, where it meets its escort and when.” He snaps the case shut. “My employers like to know these things. I’m flying them out myself.”\n\nHis employers are Morden’s associates, the Shadows: the enemy that Sheridan’s warships have gone to fight. With these codes they can be waiting for every family that leaves Gorash.\n\nThe screen was up long enough for you to copy the codes.',
        objective:{type:'choice'},choices:[continueTo('launch','choose','Continue','Sorel heads for his ship.')]
      },
      mordenTake:{title:'The case for Gorash',at:at('epsilon','station'),
        text:'The case is lighter than it looks. Whatever is in it doesn’t rattle.\n\nMorden: “You’re wondering what’s in it. Ask Sorel to open it in front of you. I would, in your place.”',objective:{type:'choice'},
        choices:[continueTo('take','sorel','Take the case','Carry the sealed case to Sorel at Gorash.',{effects:[cargo('morden-package','Sealed case for Gorash',{quantity:0}),flag('ch3.mordenCase','carried')]})]},
      sorel:{
        title:'Hadrik Sorel at Gorash',
        instruction:'Jump to Gorash and dock at the Gorash VII Civilian Anchorage with the case.',
        text:'Plot a course from Babylon 5 to Gorash VII and dock at the civilian anchorage with the case. Hadrik Sorel is waiting.',
        alert:'If the case is lost, the delivery fails.',
        objective:{type:'deliver',cargo:'morden-package',systemId:'gorash',portId:'gorash-port'},
        onSuccess:'sorelScene',onFailure:'packageLost'
      },
      sorelScene:{
        title:'The sealed case',at:at('gorash','gorash-port'),
        departLine:'Sorel is already walking. “Keep up, Captain. I intend to leave this place alive.”',
        text:'Sorel opens the case and checks its contents against a screen.\n\nSorel: “Rendezvous codes. Every evacuation ship out of Gorash, where it meets its escort and when.” He snaps the case shut. “My employers like to know these things. I’m flying them out myself.”\n\nHis employers are Morden’s associates, the Shadows: the enemy that Sheridan’s warships have gone to fight. With these codes they can be waiting for every family that leaves Gorash.\n\nThe screen was up long enough for you to copy the codes.',
        objective:{type:'choice'},choices:[continueTo('launch','choose','Continue','Sorel heads for his ship.')]
      },
      screen:{
        title:'Gorash evacuation convoy',
        instruction:'Undock and fly to the marked evacuation convoy.',
        text:'Undock to join the Gorash evacuation convoy.',
        objective:{type:'travel',systemId:'gorash',position:[gorashBerth.x,gorashBerth.y,gorashBerth.z],radius:800,departureActor:true},onSuccess:'launchConvoy'
      },
      launchConvoy:{title:'Gorash evacuation convoy',instruction:'Join the evacuation convoy.',text:'The convoy is under attack.',enter:gorashScreen,hails:[gorashHails[0]],objective:{type:'wait',seconds:0},branches:[{when:{flag:'ch3.patronRoute',equals:'delivered'},next:'coverSorel'}],onSuccess:'coverCivilians'},
      choose:{
        title:'Two ships, one decision',at:at('gorash','gorash-port'),departureChoice:true,
        text:'The departure light flips red. An alarm cuts through the docking bay, and the clamps stay locked.\n\nGorash Control: “All ships, unidentified contact on an attack vector. Black Glass, outer lane. Last Light, proceed to the jumpgate. Everyone else, hold for clearance.”\n\nBlack Glass is Sorel’s own ship, with Morden’s case aboard. Last Light is the evacuation ferry, with a deck full of families. You have a copy of the codes, and Garibaldi could use it to warn the rest. Two ships on two lanes, and you can cover one.',
        voices:[{speaker:'Hadrik Sorel',text:'That black ship is my employers’. It’s here for the convoy, and it will let me pass. The two raiders out there won’t. Somebody has told them what this case is worth.'},
          {speaker:'Gorash Control',text:'Last time something came in on that vector, the Narn fleet died here.',when:{flag:'canon.gorashShadowStrike',equals:true}}],
        objective:{type:'choice'},choices:[
          {id:'deliver',label:'Cover Sorel’s escape',pull:'ambition',consequence:'Escort Sorel’s ship, Black Glass, and the case. The Shadows get the codes. The ferry Last Light must escape without your cover. Her passengers will see you leave.',next:'screen',effects:[flag('ch3.patronRoute','delivered'),remember('canon_morden'),...wronged('civilian','Last Light’s passengers saw you leave with another ship.')]},
          {id:'turn',label:'Protect Last Light and send the codes',pull:'order',consequence:'Escort the ferry and send the codes to Garibaldi. Sorel, in Black Glass, must escape without your cover.',next:'screen',effects:[flag('ch3.patronRoute','turned'),remember('canon_garibaldi'),remember('canon_morden','-'),...favour('civilian')]}
        ]
      },
      coverSorel:{
        title:'Cover Sorel',instruction:'Protect Sorel’s courier Black Glass until it reaches the marked escape point.',text:'Stay with Sorel’s courier Black Glass until it reaches the escape point. Two raiders want his case: keep them off him. The Shadow ship is on Sorel’s side and has come for the convoy.',
        alert:'Black Glass must reach the escape point within six minutes.',
        enter:[sorelCourierSpawn({destination:gorashEvac.points.sorelExit}),{...sorelInterceptorsSpawn,escortGraceSeconds:4},lastLightAlone,civilianScreenSpawn],
        events:[...gorashEvents,{id:'last-light-lost',after:0,trigger:{kind:'destroyed',group:'last-light'},effects:[flag('ch3.lastLightLost',true)]},blackShipStopped],
        hails:[gorashHails[1],glimpse('gorash',sameShape),{id:'target-black-glass',speaker:'Resolute',text:'Raiders, two of them, going for Black Glass. Captain, stay with the courier!',systemId:'gorash',trigger:{kind:'proximity',group:'sorel-interceptors',distance:3000}}],
        objective:{type:'escort',group:'sorel-courier',systemId:'gorash',destination:gorashEvac.points.sorelExit,radius:250,minSurvivors:1},timeout:360,onSuccess:'sorelEscaped',onDisabled:'recoverSorelCase',onFailure:'sorelLost'
      },
      recoverSorelCase:{title:'Recover the case',instruction:'Select Black Glass. Within 150 m, at 12 m/s or less, press Recover shipment (Shift+B).',text:'Black Glass is disabled. Select the courier, come within 150 m at 12 m/s or less and press Recover shipment (Shift+B). Sorel hands over the sealed case. The boarding pilot needs one free hold unit and an empty mission-cargo slot.',
        alert:'Recover the case before Black Glass is destroyed.',
        hails:[{id:'recover-case',speaker:'Resolute',text:'Black Glass is disabled. Captain, get alongside. Sorel can hand the case across at the hatch.',systemId:'gorash',trigger:{kind:'presence'}}],
        objective:{type:'recover',group:'sorel-courier',cargo:{id:'sorel-recovered-case',name:'Sorel’s sealed case and codes',quantity:1}},onSuccess:'deliverSorelCase',onFailure:'sorelLost'},
      deliverSorelCase:{title:'Deliver the recovered case',instruction:'Carry the recovered case to Babylon 5 and dock.',text:'The boarding pilot must carry the recovered case and codes to Babylon 5. Plot a course and dock there.',
        alert:'If the case is lost, the delivery fails.',
        objective:{type:'deliver',cargo:'sorel-recovered-case',systemId:'epsilon',portId:'station'},branches:mordenFee('sorelRecoveryDebrief'),onSuccess:'sorelRecoveryDebrief',onFailure:'sorelLost'},
      sorelRecoveryDebrief:{title:'The case returns',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.'),text:'Morden has his coat on and a bag by his stool. He sets the recovered case beside it without opening it. Black Glass was disabled, and nobody has heard from Sorel.\n\nMorden: “Thank you for going back for it. Most people wouldn’t. I have a few minutes. Then I have to go. We’re expecting a guest at home, and I’d hate to be late.”',objective:{type:'choice'},
        choices:[continueTo('send','success','Let him go','The recovered case reached Morden. '+yearTurns,bothVanish('The case and its evacuation codes reached Morden. Sorel’s fate remains unconfirmed. '+guestWas))]},
      coverCivilians:{
        title:'Protect Last Light',instruction:'Protect the civilian ferry Last Light until it reaches the Gorash jumpgate.',text:'Protect the civilian ferry Last Light until it is through the Gorash jumpgate. The Shadow ship has come for the convoy. The two raiders are after Sorel’s case, not the ferry.',
        alert:'Last Light must escape through the jumpgate within six minutes.',
        enter:[lastLightEscorted,civilianScreenSpawn,sorelCourierSpawn({destination:gorashEvac.points.sorelExit,independent:true,departs:true}),sorelInterceptorsSpawn],
        hails:[gorashHails[1],glimpse('gorash',sameShape),{id:'target-last-light',speaker:'Resolute',text:'That black ship has turned from us onto Last Light. Captain, stay with the ferry!',systemId:'gorash',when:{all:[{groupTargets:{group:'screen-shadow',attackGroup:'last-light'}},{not:{groupDisabled:'screen-shadow'}},{not:{groupDestroyed:'screen-shadow'}}]},trigger:{kind:'presence'}}],
        events:[...gorashEvents,{id:'black-glass-lost',after:0,trigger:{kind:'destroyed',group:'sorel-courier'},effects:[flag('ch3.blackGlassLost',true)]},blackShipStopped],
        objective:{type:'escort',group:'last-light',systemId:'gorash',destination:gatePoint('gorash'),radius:250,minSurvivors:1},timeout:360,onSuccess:'civiliansEscaped',onFailure:'civiliansLost'
      },
      sorelEscaped:{title:'Return to Babylon 5',instruction:'Return to Babylon 5, dock and report to Morden.',text:'Black Glass escaped with the case. Return to Babylon 5 and report to Morden.',hails:[{id:'outcome',speaker:'Sorel',text:'Black Glass is clear. My thanks, Captain. Mr Morden will be waiting at Babylon 5.',systemId:'gorash',trigger:{kind:'presence'},when:{not:{visited:'mordenRefusal'}}},
        {id:'outcome-no-fee',speaker:'Sorel',text:'Black Glass is clear. My thanks, Captain. You turned the favour down, so there is no fee in it for you. Mr Morden will still want to hear this from you, at Babylon 5.',systemId:'gorash',trigger:{kind:'presence'},when:{visited:'mordenRefusal'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},branches:mordenFee('sorelDebrief'),onSuccess:'sorelDebrief'},
      sorelDebrief:{title:'Black Glass gets clear',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.'),text:'Morden has his coat on and a bag by his stool. He nods along to your report as if you were describing the weather. Black Glass reached the escape point with the case and its codes.\n\nMorden: “Good. I have a few minutes. Then I have to go. We’re expecting a guest at home, and I’d hate to be late.”',objective:{type:'choice'},
        choices:[continueTo('send','success','Let him go','Black Glass escaped with the codes. '+yearTurns,bothVanish('Black Glass escaped with Sorel and the evacuation codes. '+guestWas))]},
      civiliansEscaped:{title:'Return to Babylon 5',instruction:'Return to Babylon 5, dock and report to Garibaldi.',text:'Last Light escaped. Return to Babylon 5 and report to Garibaldi.',hails:[{id:'outcome',speaker:'Resolute',text:'Last Light is clear. Return to Babylon 5 and report to Garibaldi.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'civilianDebrief'},
      civilianDebrief:{title:'Last Light gets clear',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Michael Garibaldi',role:'Babylon 5 security chief',channel:'local'},voices:gorashFate('Michael Garibaldi','Sorel','ch3.blackGlassLost','Black Glass broke up off Gorash with Sorel aboard. Relay confirms it. I’m not gonna pretend I’ll miss him.'),text:'Garibaldi reads the rendezvous codes twice before he says anything. Last Light got out through the jumpgate.\n\nGaribaldi: “Every ship. Every meeting point. They’d have just sat there and waited.” He copies the list to somebody, fast. “Okay. New codes in an hour. You did good. Don’t let it go to your head, I’m gonna need you again.”',objective:{type:'choice'},
        choices:[continueTo('tend','success','Leave him to it','Last Light escaped; Garibaldi received the codes. '+yearTurns,bothVanish('Last Light escaped, and Garibaldi changed every code before the Shadows could use one. Days later '+bothGone))]},
      sorelLost:{title:'Return to Babylon 5',instruction:'Return to Babylon 5, dock and report to Morden.',text:'The case is lost, and Morden will want to know why. Return to Babylon 5 and report to him.',hails:[{id:'outcome',speaker:'Resolute',text:'The case is lost. Return to Babylon 5 and report.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'sorelLostDebrief'},
      sorelLostDebrief:{title:'The case was lost',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:[{speaker:'Morden',text:'It really was a small favour. What do you think I should tell my associates?',when:{not:{visited:'mordenRefusal'}}},
        {speaker:'Morden',text:'You said no to the case, and then you flew beside it. I’m curious, Captain. What changed your mind?',when:{visited:'mordenRefusal'}},
        ...gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.')],text:'Morden has his coat on and a bag by his stool. He listens to the end. The case never got where he was sending it, and nobody has heard from Sorel.\n\nMorden: “That’s a shame.” He looks at the clock. “We’ll talk about it when I’m back. I have a guest to meet.”',objective:{type:'choice'},choices:[continueTo('lost','failure','Report the loss','No fee. '+yearTurns,bothVanish('The case never reached the Shadows, and nobody has heard from Sorel. '+guestWas))]},
      civiliansLost:{title:'Return to Babylon 5',instruction:'Return to Babylon 5, dock and report to Garibaldi.',text:'Last Light was lost. Return to Babylon 5 and report to Garibaldi.',hails:[{id:'outcome',speaker:'Resolute',text:'Last Light is gone. Return to Babylon 5 and report to Garibaldi.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'civilianLostDebrief'},
      civilianLostDebrief:{title:'Last Light was lost',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Michael Garibaldi',role:'Babylon 5 security chief',channel:'local'},voices:gorashFate('Michael Garibaldi','Sorel','ch3.blackGlassLost','Black Glass broke up off Gorash with Sorel aboard. Relay confirms it. I’m not gonna pretend I’ll miss him.'),text:'Garibaldi takes the codes and doesn’t read them yet. Last Light and everyone aboard her were lost.\n\nGaribaldi: “Sit down a second.” He doesn’t say anything else for a while. “There’s thirty more ships on this list. They get new codes tonight, because of you. I know. It doesn’t help.”',objective:{type:'choice'},choices:[continueTo('lost','failure','Report the loss','No fee. '+yearTurns,bothVanish('Last Light was lost, but Garibaldi changed the codes for every other ship. Days later '+bothGone))]},
      packageLost:{
        title:'Return to Babylon 5',
        instruction:'Return to Babylon 5, dock and report to Morden.',
        text:'The case was lost on the way. Return to Babylon 5 and report to Morden.',
        noRetry:true,
        objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'packageLostDebrief'
      },
      packageLostDebrief:{
        title:'The package never arrived',
        at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},
        text:'Morden has his coat on and a bag by his stool. He looks at your empty hands first, and then at you.\n\nMorden: “I asked you for one thing.”',
        objective:{type:'choice'},
        choices:[continueTo('slost','failure','Tell Morden','No fee. '+yearTurns,bothVanish('The package never arrived. Morden is disappointed, and says so very kindly. Days later '+bothGone))]
      },
      // ---- Route N (no compact): rescue or salvage ----
      sheridan:{
        title:'They can’t stop',at:at('epsilon','station'),
        departLine:'Sheridan looks up from the table as you reach the door. “Captain. Those pods won’t have much air. Don’t stop for anything.”',
        text:'Sheridan has turned a conference room into a war room. There are still water glasses on the table, and one empty chair that nobody has taken.\n\nSheridan: “That’s Ambassador Kosh’s chair. I asked him to help us. He did, and the Shadows killed him for it.” He looks at it a moment longer. “So we’re taking the fight to them. In the open, for once. Minbari, Drazi, everybody who’ll come.” He puts a finger on the chart. “Sector 83. Ships are going to break up out there, Captain. People will get out in lifepods, and my captains can’t stop in the middle of a battle to pick them up. You can. Come in behind us, find them, and bring them to the Minbari watch platform.”',
        objective:{type:'choice'},
        choices:[continueTo('go','field','Follow the fleet','Fly to Sector 83 behind Sheridan’s fleet. You are there for the lifepods, not to win the battle.')]
      },
      ...battleNodes,
      nafter:{
        title:'He did not come back',at:at('silent_spire','silent_spire-port'),speaker:spireKeeper,
        departLine:'The watch keeper calls after you across the platform. “Wait. It is about your station. You will want to hear it here.”',
        text:'The watch platform has eleven beds and more wounded than anyone has counted. You stay. You carry water, and hold lamps for the surgeon, and learn how to say “you are safe” in Minbari. On the sixth day a relay comes in from Babylon 5, and the watch keeper asks you to hear it with her.',
        voices:[{speaker:'Lirenn',text:'I am Lirenn, from the Neshara. I counted the boats for you. Your ship is smaller than I thought. Two hundred and thirty-eight of us left the Neshara alive, because you gave us the time. I wished to tell you that myself.',when:{all:[route('rescue'),lirenn('home')]}},
          {speaker:'Sector 83 watch keeper',text:'The people from the Neshara are asking for Lirenn, the woman who counted the boats for you. She was in the last boat, and it was destroyed. I have not told them yet.',when:{all:[route('rescue'),lirenn('lost')]}},
          {speaker:'Sector 83 watch keeper',text:'The people from the Neshara asked me who brought them in, and I told them your name. They also asked for Lirenn, who counted the boats. She was still aboard when the ship broke up. I think that they know.',when:{all:[route('rescue'),{not:lirenn('home')},{not:lirenn('lost')}]}},
          {speaker:'Ivanova, by message',text:'You were working a wreck while the lifeboats drifted. I know. I have an excellent memory and a very long list, and now you’re on it.',when:route('salvage')},
          {speaker:'Sector 83 watch keeper',text:'The White Star brought in what was left of Neshara’s boats. I have the list of who was not in them. It is there if you want to read it.',when:route('salvage')},
          relayNews],
        objective:{type:'choice'},
        choices:[continueTo('nend','success','Go back to your ship',yearTurns,bothVanish(foughtInTheOpen))]
      },
      podsLost:{
        title:'The rescue fell short',at:at('silent_spire','silent_spire-port'),speaker:spireKeeper,
        text:'The keeper asks you for your last readings and writes each one down. You stay on the platform, and help with the wounded from the other ships. On the sixth day a relay comes in from Babylon 5.\n\nKeeper: “Stay for the relay, Captain. It is about your station.”',
        voices:[{speaker:'Sector 83 watch keeper',text:'No boat from the Neshara reached the platform.',when:route('rescue')},
          {speaker:'Sector 83 watch keeper',text:'The wreck closed over before you could scan it, so the Drazi have nothing to study. Their captain is not answering your calls.',when:route('salvage')},
          relayNews],
        events:[battleEnds],
        objective:{type:'choice'},
        choices:[continueTo('nlost','failure','Go back to your ship','No fee. '+yearTurns,bothVanish('Sector 83 was held, and you came home with nothing to show for it. '+bothMissing))]
      }
    }
  },
  {
    id:'side-pier',version:18,kind:'arc',chapter:3,
    canon:{event:'Clark’s martial law, and the Nightwatch taking over station and port security',episode:'Point of No Return',year:2260},
    title:'Holding the Pier',
    contact:{name:'Joss Harrow',role:'Pier warden',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Joss Harrow',approach:'bar'},
    premise:'Under martial law, Nightwatch wants every lease on New Harbor’s pier re-registered with a crew list attached. Joss Harrow wants an answer on record before they finish counting.',
    brief:{job:'Help the New Harbor dockers refuse to give Nightwatch a list of their names.',success:'The council’s answer stands.',failure:'The pier is signed over.',
      risks:['cargo-inspection','lasting-choices','faction-standing']},
    stakes:'One jump to Tau Ceti and back, or a standoff at the pier. 260 cr on success, and civilian regard.',
    // Best played before 3.1 (its held pier makes the Vigil hesitate), but kept open into 2261 so it is never missed: Nightwatch holds
    // Earth's ports until the civil war ends.
    requirements:{resolved:['ch2-twilight'],minYear:2260,maxYear:2261},
    start:'annex',
    rewards:{credits:260,failureCredits:0,poolFrom:'Joss Harrow',
      pool:[{hull:'aurora',odds:55},{hull:'starfury',odds:30},{hull:'thunderbolt',odds:15}]},
    nodes:{
      annex:{
        title:'Nightwatch wants every name',at:at('new_harbor','harbor'),
        departLine:'Joss Harrow’s lamp buzzes louder as you get up. “Nightwatch is counting while we talk, pilot. Sit back down and help me decide what they find.”',
        text:'Joss Harrow keeps his bench at the pier head, under a lamp that has buzzed for as long as anyone remembers.\n\nHarrow: “It’s Nightwatch, Earth’s loyalty police. They want a name for every hand on this pier. Miss one and they freeze the lease. Then it’s their people on the gates and ours on the dole. Way I see it, we file an objection at Tau Ceti, all proper. Every hand here has signed it, so mind Nightwatch doesn’t read it first. Or we take the tugs out and sit on the pier mouth till they blink. Either way, the leaseholders vote on it after: sign Nightwatch’s paper, or don’t.”',
        voices:[{speaker:'Joss Harrow',text:'The dockers remember Mara’s report had your name on it. They’ll stand with you.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Joss Harrow',text:'The dockers remember whose name was on the company form. They’ll stand. Not next to you.',when:{flag:'ch1.report',equals:'company'}},
          {speaker:'Joss Harrow',text:'Last year somebody here was selling our names to Nightwatch, at thirty credits each. You found out who, and it stopped. So this time they’ve had to come and ask us for the list. That’s your doing, that is.',when:namesSolved},
          {speaker:'Joss Harrow',text:'They’ve some of our names from last year. We never did find out who. So mind what you say in here.',when:{all:[namesKnown,{not:namesSolved}]}}],
        objective:{type:'choice'},
        choices:[
          {id:'petition',label:'Take a formal objection to Tau Ceti',pull:'order',consequence:'The petition goes on record at Tau Ceti. It is slow, and it is lawful. Machine spares get 5% cheaper at New Harbor.',
            next:'petition',effects:[flag('side.pier','petition'),cargo('pier-petition','Pier council petition',{quantity:0}),price('new_harbor','machine-spares',.95),remember('pier_warden'),...smallFavour('civilian')]},
          {id:'hold',label:'Hold the pier with the dockers',pull:'ambition',consequence:'You and the dockers block the pier. Nightwatch has to decide whether to fire. It films every ship there for Earth. Preserved food gets 5% cheaper at New Harbor.',
            next:'mouth',effects:[flag('side.pier','held'),price('new_harbor','preserved-food',.95),remember('pier_warden'),...favour('civilian','earth','Nightwatch filmed your ship at the pier.')]},
          // Word of mouth: `side.pier` keeps the value later chapters read (it is filed with the petition); `side.pierList` is what this answer adds.
          {id:'names',label:'File every name the pier has ever had',pull:'order',
            when:{word:'every-towman'},requirement:'The tow dispatcher at Krindar Carrier Hall was once asked for every name, and he found a way to answer. You can leave and come back.',
            consequence:'Sixty years of dockers go to Tau Ceti with the petition, the living mixed in with the dead. Nobody can say one was left out, and Nightwatch has to check them all. Machine spares get 5% cheaper at New Harbor.',
            next:'petition',effects:[flag('side.pier','petition'),flag('side.pierList',true),cargo('pier-petition','Pier council petition',{quantity:0}),price('new_harbor','machine-spares',.95),remember('pier_warden'),...favour('civilian')]}
        ]
      },
      petition:{
        title:'Take the petition to Tau Ceti',
        instruction:'Stay outside the Nightwatch cutter’s scan rings and dock at Cutter Anchorage in Tau Ceti.',
        text:'Fly to Tau Ceti, one jump, and deliver the petition to Teodora Marsh at Cutter Anchorage. Nightwatch has a cutter inside the gate there. Stay outside its scan rings and dock.',
        alert:'If the cutter finishes a scan, it has every name, and the petition is lost.',
        enterOnArrival:'wayfarer',
        enter:[{type:'spawn',group:'names-cutter',systemId:'wayfarer',position:landmarkPoint('wayfarer','gate',{up:40,along:-1500}),ships:[{hullId:'artemis',name:'Nightwatch cutter Plain Count',role:'customs-checkpoint',faction:'earth',stock:0,credits:0}],hostile:false,formation:'loose'},
          // A pilot with no name on any sheet: Pia Costa sits out there in a barge and asks to be inspected, and the cutter leaves the lane for her.
          {type:'spawn',group:'barge-nine',systemId:'wayfarer',position:bargeNine,ships:[{hullId:'cargo',name:'Barge Nine',role:'freighter'}],hostile:false,formation:'loose',background:true,when:namesQuiet}],
        hails:[{id:'heave-to',slot:'heave-to',speaker:'Plain Count',text:'Vessel from New Harbor, heave to. You’re carrying a list of names. We’ll have that.',systemId:'wayfarer',when:namesNeither,trigger:{kind:'presence'}},
          {id:'heave-to-quiet',slot:'heave-to',speaker:'Pia Costa, Barge Nine',text:'Plain Count, this is Pia Costa on Barge Nine, out of New Harbor. I’ve a hundred and forty crates here and I’d like every one of them checked. No, leave that other ship. I was first. I’ll wait. I’m paid by the week.',systemId:'wayfarer',when:namesQuiet,trigger:{kind:'presence'}},
          {id:'heave-to-known',slot:'heave-to',speaker:'Plain Count',text:'Vessel from New Harbor, heave to. We know that ship. You’re in a report from last year, Captain. We’ll have the list you’re carrying.',systemId:'wayfarer',when:namesKnown,trigger:{kind:'presence'}},
          {id:'reading-hold',speaker:'Plain Count',text:'Reading your hold now. Hold still.',systemId:'wayfarer',trigger:{kind:'scanWarning',group:'names-cutter'}},
          {id:'berth-two',speaker:'Teodora Marsh, Cutter Anchorage',text:'I can see you, Captain. Berth two. Bring it straight up, and don’t stop to be polite.',systemId:'wayfarer',trigger:{kind:'port',portId:'wayfarer-port',distance:1100,clearOf:'names-cutter'}}],
        events:[{id:'drawn-off',after:2,trigger:{kind:'elapsed'},when:namesQuiet,effects:[{type:'maneuver',group:'names-cutter',destination:besideBarge,speed:120}]},
          {id:'go-round',after:4,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Joss Harrow, by relay',text:'They’ve no right to stop you out there, pilot, and they know it. All they can do is scan you. Go round them.',systemId:'wayfarer'}}],
        objective:{type:'smuggle',cargo:'pier-petition',systemId:'wayfarer',portId:'wayfarer-port',mustAvoidDetection:true,detectorGroup:'names-cutter',detectionRadius:420,pursuitStartFactor:2,scannerLabel:'Nightwatch cutter'},
        onSuccess:'cosign',onFailure:'lost'
      },
      cosign:{
        title:'Co-signed and filed',at:at('wayfarer','wayfarer-port'),
        departLine:'Teodora Marsh calls you back from the door with a raised pen. “It isn’t worth much sitting in this office, Captain. Joss is waiting on it.”',
        text:'Teodora Marsh reads every name before she signs under them.\n\nMarsh: “Co-signed and filed. They can’t say nobody objected.”',
        objective:{type:'choice'},
        choices:[continueTo('back','vote','Back to New Harbor','Joss Harrow is waiting for the vote.',{effects:[remember('wayfarer_steward')]})]
      },
      mouth:{
        title:'Out to the pier mouth',
        instruction:'Undock and fly into the marked ring at the pier mouth.',
        text:'Undock and take station at the pier mouth, inside the marked ring, with the dockers’ tugs.',
        enter:[{type:'spawn',group:'pier-tugs',systemId:'new_harbor',position:pierTugs,ships:['First Shift','Low Tide','Paid Friday'].map(name=>({hullId:'cargo',name:'Dock tug '+name,role:'set-piece',faction:'civilian',invulnerable:true})),hostile:false,formation:'loose'}],
        objective:{type:'travel',systemId:'new_harbor',position:pierMouth,radius:300},
        onSuccess:'standoff'
      },
      standoff:{
        title:'A long minute',stays:['pier-tugs'],
        instruction:'Stay inside the marked ring at the pier mouth for 60 seconds.',
        text:'A Nightwatch cutter comes in from the gate and holds station across the pier mouth, guns cold. Hold your place for a minute and see who blinks.',
        enter:[{type:'spawn',group:'plain-count',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:200,up:60,along:-1258.2}),ships:[{hullId:'artemis',name:'Nightwatch cutter Plain Count',role:'inspector',faction:'earth'}],hostile:false,formation:'loose'}],
        events:[
          {id:'clear-mouth',after:17,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Plain Count',text:'Tugs at the pier mouth, clear the channel. We have an inspection order.',systemId:'new_harbor'}},
          {id:'you-stopped-vigil',after:27,trigger:{kind:'elapsed'},when:{all:[vigilStopped,{not:namesKnown}]},effects:[],hail:{speaker:'Plain Count',text:'The ship with the tugs. We know you. You stopped one of our cutters at Babylon 5, the Vigil. We have not forgotten her.',systemId:'new_harbor'}},
          {id:'who-is-that',after:27,trigger:{kind:'elapsed'},when:{all:[namesQuiet,{not:vigilStopped}]},effects:[],hail:{speaker:'Plain Count',text:'The ship with the tugs. You’re not on our sheet. Identify yourself. … Would somebody find out who that is?',systemId:'new_harbor'}},
          {id:'we-know-you',after:27,trigger:{kind:'elapsed'},when:namesKnown,effects:[],hail:{speaker:'Plain Count',text:'The ship with the tugs. We don’t need to ask who you are. We’ve had your name since last year.',systemId:'new_harbor'}},
          {id:'tugs-hold',after:39,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Joss Harrow',text:'They’ve asked for every name on the pier. Let them read the names off our bows. Stay put, pilot.',systemId:'new_harbor'}},
          // The blink: she comes in close, and then she turns for the gate. On the hold's own clock, so a pilot who drifts out of the ring still sees it.
          {id:'last-warning',after:46,trigger:{kind:'elapsed',since:'hold'},effects:[{type:'maneuver',group:'plain-count',destination:landmarkPoint('new_harbor','gate',{across:120,up:60,along:-1500}),speed:40}],hail:{speaker:'Plain Count',text:'Last warning. We are coming in. Clear the channel, or we will clear it.',systemId:'new_harbor'}},
          {id:'she-turns',after:55,trigger:{kind:'elapsed',since:'hold'},effects:[{type:'release',groups:['plain-count'],depart:true}],hail:{speaker:'Plain Count',text:'All stop. … Not with this many people watching. Bring her about. We are leaving.',systemId:'new_harbor'}}],
        objective:{type:'wait',seconds:60,systemId:'new_harbor',position:pierMouth,radius:300},
        onSuccess:'vote'
      },
      vote:{
        title:'The count at the pier',at:at('new_harbor','harbor'),
        departLine:'Harrow waves you back to the pier steps. “They’re reading the count, pilot. You were part of it. Stand here and hear it.”',
        text:'The leaseholders have voted: sign Nightwatch’s paper, or keep the leases as they are. Now they are about to read the count from the pier steps.',
        voices:[{speaker:'Joss Harrow',text:'Every tug we own was sitting in front of that cutter. They wanted the leases, they’d have had to shoot through our crews. They didn’t.',when:{flag:'side.pier',equals:'held'}},
          {speaker:'Joss Harrow',text:'Tau Ceti filed it. While the board chews it over, our crews stay on the leases. Could take them years. I hope it does.',when:{all:[{flag:'side.pier',equals:'petition'},{not:{flag:'side.pierList',equals:true}}]}},
          {speaker:'Joss Harrow',text:'Nine thousand names, all filed and stamped. Nightwatch has had to send to Earth for ten more clerks. We’ve offered them bunks. We’re charging.',when:{flag:'side.pierList',equals:true}},
          {speaker:'Pia Costa',text:'I had the tug on the left, right at the front. Joss said I didn’t have to. But I’m the one who sold them our names last year, Captain. You know that. I wanted to be the first thing they’d have to shoot at.',when:{all:[namesSolved,{flag:'side.pier',equals:'held'}]}},
          {speaker:'Len Tarrow',text:'Good evening, Captain. There’s soup, if you’d like some. You told Joss that I’d sold those names to Nightwatch, and I was questioned for a day. I hadn’t done it. So I hope you’ll understand if I don’t sit with you.',when:{remembers:{id:'len_tarrow',remember:'-'}}}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','Stay for the count','Joss Harrow has kept you a place on the steps.',{effects:[reputation('civilian',2)],epilogue:'Nobody voted to sign Nightwatch’s paper, and the dockers keep their leases. Harrow’s bench is full tonight.'})]
      },
      lost:{
        title:'The petition was lost',
        text:'Plain Count finished its scan. Nightwatch had every name before the petition was filed.',
        objective:{type:'choice'},
        choices:[continueTo('tell','failure','Tell Joss Harrow','No fee.',{epilogue:'The petition was lost. The leases were signed over by morning.'})]
      }
    }
  }
];
