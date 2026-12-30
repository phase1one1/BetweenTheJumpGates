// 4.1 Falling Toward Apotheosis (Ventari, 2261). Script: docs/plans/ch4-apotheosis-script.md. Rules as in chapter4.mjs: canon characters direct the
// captain, every fork is ◇ order against ◆ ambition marked by canon camp, and canon ships are invulnerable.
// The flown part runs on one timetable, in seconds after the transports lift: the planet-killer comes at 6, Night Scale's drive dies at 44, the
// weapon charges from about 64 and Ventari breaks 17 s later, the radio is back 10 s after that, and its debris is where Night Scale stopped 92 s after that.
import {gateStop} from '../../packages/sim/mission-routes.mjs';
import {favour,wronged} from './standing.mjs';

const flag=(key,value)=>({type:'flag',key,value}),is=(key,equals)=>({flag:key,equals}),not=test=>({not:test}),both=(...tests)=>({all:tests}),either=(...tests)=>({any:tests});
const remember=contactId=>({type:'contact',contactId,remember:'+'}),credits=amount=>({type:'credits',amount});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const elapsed=(id,after,effects,hail,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...(hail&&{hail}),...extra});
const presence=(id,speaker,text,systemId,extra={})=>({id,speaker,text,systemId,trigger:{kind:'presence'},...extra});
const anyOf=(key,values)=>either(...values.map(value=>is(key,value)));
const eventFired=id=>({eventFired:id}),hailed=id=>({hailed:id});
const round=p=>p.map(Math.round),unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const along=(origin,...terms)=>round(terms.reduce((p,[dir,len])=>p.map((x,i)=>x+dir[i]*len),origin));
const systemId='kar_desh_belt',gate=gateStop(systemId);
// Kel’Rosh: on the radio, and by the signal lamp on the dock tower while it is dead.
const kelRosh=(text,extra={})=>({speaker:'Kel’Rosh',text,systemId,...extra}),lamp=text=>kelRosh(text,{lamp:true});

// ---- what was answered at the dock, and what it does to the bunks
const colony=(...values)=>anyOf('ch4.colony',values);
// What was aboard follows the answer at the dock, not `ch4.coopSurvivors`: a ship lost on the way halves that flag, and nobody left the others.
const halfEmpty=colony('silent','jammed','paying'),drilled=is('ch4.leakDrill',true);
// A crowd that heard about it on every band boards slowly and late: Second Shift climbs overloaded, and is longer under fire.
const slowBoarding=colony('relayed','listed');
// Whom the two sides leave alone. A Vorlon captain who has warned anybody is no longer theirs, though the compact itself ends only at the next dock.
// In a shared flight the acting pilot's compact decides: a fighter is hostile to a whole crew or to nobody.
const warnings=[is('ch4.colony','warned'),is('ch4.warnedInFlight',true)],warnedAnybody=either(...warnings);
const vorlonsSpare=both({compact:'vorlon'},...warnings.map(not)),shadowsSpare={compact:'shadow'};
const nobodySpares=[not(shadowsSpare),either(not({compact:'vorlon'}),...warnings)];// as a list, for `both`

// ---- the three transports: a long tangent lane from the lift to the gate, at their own 200 m/s
const karGate=[-150,32,3114],karTangent=unit([0.804,0,0.463]);
const liftLane=along(karGate,[karTangent,7500],[[0,1,0],250]);
const nightScale='coop-night-scale',transports={
  'coop-long-tare':{name:'Long Tare',from:along(karGate,[karTangent,11000])},
  'coop-second-shift':{name:'Second Shift',from:along(karGate,[karTangent,15000])},
  // Higher than the other two, so a wreck of theirs at the gate's outer mark does not stand in her way.
  [nightScale]:{name:'Night Scale',from:[13132,2041,11195]}
};
const coopGroups=Object.keys(transports);
const lift=group=>({type:'spawn',group,systemId,position:transports[group].from,ships:[{hullId:'cargo',name:transports[group].name,role:'passenger-ferry',faction:'narn'}],
  route:{destination:gate,independent:true,gateDeparture:true},hostile:false,formation:'loose'});
const gone=group=>either({groupDown:group},{groupDeparted:group}),flying=group=>not(gone(group)),nightScaleFlying=flying(nightScale);
const herOwnVoice=text=>({speaker:transports[nightScale].name,text,systemId,speakerGroup:nightScale});
const nightScaleTow={type:'reroute',group:nightScale,destination:gate,speed:150,
  tow:{distance:350,taken:'We feel you. Slowly. She’s old. Slowly.',lost:'You’re leaving? Pilot? …Tell me you’re coming back.'}};

// ---- the three ships out past the belt. Each is told by a pilot who comes close; one that nobody tells is lost with Ventari.
// The barge turns back for the mine's lift head, because that is what you do when the radio fails.
const mineHead=[1489,-835,6863];
const boats={
  clinic:{ship:'Clinic boat Steady Hand',short:'the clinic boat',hullId:'cargo',from:[8900,900,3700],to:[17900,900,3700],speed:45,aboard:'Thirty-four',
    speaker:'Nurse Sho’Rel, Steady Hand',answer:'I see your lights. Eleven of mine can’t be moved fast. I am going to move them fast.',missing:'The clinic boat isn’t on the plot. Thirty-four.'},
  barge:{ship:'Ore barge Deep Nine',short:'the barge',hullId:'bulk-freighter',from:[10500,-300,8300],to:mineHead,speed:15,aboard:'Sixty-one',
    speaker:'Foreman Ta’Gar, Deep Nine',answer:'Leave my ore? Two months’ digging! …Who told you this? Kel’Rosh? Then cut it loose. Cut it all loose!',missing:'The barge isn’t on the plot. Sixty-one.'},
  school:{ship:'School boat Small Lamp',short:'the school boat',hullId:'cargo',from:[6700,1500,10900],to:[6700,1500,15900],speed:5,aboard:'Forty',
    speaker:'Teacher Mi’Ral, Small Lamp',answer:'Children, this pilot is showing us a new game. Everybody holds a hand. We are going to see who can sit the stillest. …How long do we have?',missing:'The school boat isn’t on the plot. Forty.'}
};
const boatGroups=Object.keys(boats),toldFlag=group=>'ch4.told.'+group,told=group=>is(toldFlag(group),true),allTold=both(...boatGroups.map(told));
const boatOut=group=>({type:'spawn',group,systemId,position:boats[group].from,ships:[{hullId:boats[group].hullId,name:boats[group].ship,role:'passenger-ferry',faction:'narn'}],
  route:{destination:boats[group].to,speed:boats[group].speed,independent:true,departs:true},hostile:false,formation:'loose'});
// `trigger`: how she is told. She answers in her own voice and makes for the gate.
const tell=(trigger,extra=[])=>boatGroups.map(group=>({id:'told-'+group,after:0,trigger:trigger(group),
  hail:{speaker:boats[group].speaker,text:boats[group].answer,systemId,speakerGroup:group},
  effects:[flag(toldFlag(group),true),{type:'reroute',group,destination:gate,independent:true,gateDeparture:true},...extra]}));
const lostUntold=(id,after,group,extra={})=>elapsed(id,after,[{type:'cripple',group,fatal:true}],null,{when:both(not(told(group)),flying(group)),...extra});

// ---- the two sides. For every pilot four fighters come for the transports (`raid-a` for Long Tare, `raid-b` for Second Shift) and two fight those four.
// The Vorlons open jump points beyond the sun side of the lane, one after another; the Shadows climb out of the ground at the mine.
const sides={vorlon:{hullId:'vorlon-fighter',name:'Vorlon fighter',faction:'vorlon',arrival:{arrival:'vortex'}},shadow:{hullId:'shadow-fighter',name:'Shadow fighter',faction:'shadow',arrival:{}}};
const vorlonPoints=[[3898,1315,2967],[4700,1900,2400],[3300,900,2100]],shadowPoints=[mineHead,[1560,-780,6700],[1520,-800,7050]];
const fighters=(side,group,count,position,{tier='green',...extra})=>{const {arrival,...ship}=sides[side];return {type:'spawn',group,systemId,position,...arrival,ships:[{...ship,role:'attacker',count,tier}],formation:'loose',...extra};};
const raid=(side,group,target,position)=>fighters(side,group,2,position,{hostile:true,attackGroup:target,escortGraceSeconds:15});
const betweenThem=[4000,-200,6300];// between the mine and the lane
const VORLONS_AT=1,SHADOWS_AT=22;
const orders=(group,[attackGroup,...otherTargets])=>({type:'retarget',group,attackGroup,otherTargets});
const twoSides=[
  elapsed('raid-b-vorlon',VORLONS_AT,[raid('vorlon','raid-b','coop-second-shift',vorlonPoints[0])],null,{when:not(vorlonsSpare)}),
  // Theirs come head-on up the lane, so they set out later than the Shadows' pair and meet Long Tare at about the same place.
  elapsed('raid-a-vorlon',SHADOWS_AT+13,[raid('vorlon','raid-a','coop-long-tare',vorlonPoints[1])],null,{when:shadowsSpare}),
  elapsed('vorlon-friends',VORLONS_AT+3,[fighters('vorlon','vorlon-wing',2,vorlonPoints[1],{hostile:false,tier:'veteran'}),{type:'maneuver',group:'vorlon-wing',destination:betweenThem,speed:250}],null,{when:vorlonsSpare}),
  elapsed('vorlon-hunter',VORLONS_AT+3,[fighters('vorlon','duel-vorlon',1,vorlonPoints[1],{hostile:true})],null,{when:both(...nobodySpares)}),
  elapsed('raid-a-shadow',SHADOWS_AT,[raid('shadow','raid-a','coop-long-tare',shadowPoints[0])],null,{when:not(shadowsSpare)}),
  elapsed('raid-b-shadow',SHADOWS_AT,[raid('shadow','raid-b','coop-second-shift',shadowPoints[1])],null,{when:vorlonsSpare}),
  elapsed('shadow-friends',SHADOWS_AT,[fighters('shadow','shadow-wing',2,shadowPoints[2],{hostile:false,tier:'veteran'})],null,{when:shadowsSpare}),
  elapsed('shadow-hunter',SHADOWS_AT,[fighters('shadow','duel-shadow',1,shadowPoints[2],{hostile:true})],null,{when:both(...nobodySpares)}),
  elapsed('vorlon-orders',SHADOWS_AT+1,[orders('vorlon-wing',['raid-a','raid-b'])],null,{when:vorlonsSpare}),
  elapsed('shadow-orders',SHADOWS_AT+1,[orders('shadow-wing',['raid-b','raid-a'])],null,{when:shadowsSpare}),
  elapsed('shadow-orders-lane',SHADOWS_AT+14,[orders('shadow-wing',['raid-a','raid-b'])],null,{when:shadowsSpare}),
  elapsed('hunters-vorlon',SHADOWS_AT+1,[orders('duel-vorlon',['raid-a'])],null,{when:both(...nobodySpares)}),
  elapsed('hunters-shadow',SHADOWS_AT+1,[orders('duel-shadow',['raid-b'])],null,{when:both(...nobodySpares)})
];
// Raiders move down the line: when their transport jumps, dies or is left without power, they turn on the next one. Group triggers read state, so every
// step of the flight repeats the hand-offs, and a loss is told once (`hailed`). `say`: how Kel’Rosh speaks in this step.
const handOff=(raiders,from,to)=>['departed','down'].map(kind=>({id:raiders+'-'+from.slice(5)+'-'+kind,after:0,trigger:{kind,group:from},effects:[{type:'retarget',group:raiders,attackGroup:to}]}));
const lineEvents=say=>[...handOff('raid-a','coop-long-tare','coop-second-shift'),...handOff('raid-a','coop-second-shift',nightScale),...handOff('raid-b','coop-second-shift',nightScale),
  ...[['long-tare-lost','coop-long-tare','They’ve got Long Tare. She’s drifting, and nobody aboard is answering.'],['second-shift-lost','coop-second-shift','Second Shift’s stopped answering. She’s drifting. Stay with whoever’s left.']]
    .map(([id,group,text])=>({id,after:0,trigger:{kind:'down',group},when:not(hailed(id)),effects:[flag('ch4.coopSurvivors','half')],hail:say(text)})),
  {id:'night-scale-destroyed',after:0,trigger:{kind:'down',group:nightScale},effects:[flag('ch4.coopSurvivors','half')]}];
const throughTheGate=(id,group,text,say,extra=[])=>({id,...say(text),trigger:{kind:'presence'},when:both({groupDeparted:group},not(hailed(id)),...extra)});

// ---- the planet-killer comes out of its own jump point between the lane and the sun, banked so that its broad side faces the lane, and crosses the sun as
// it brakes. It goes on to a station over Ventari, comes to rest with its nose on the planet, fires, turns and leaves.
const pkArrive=[1723,872,-3049],pkStation=[-1852,2182,-1456],pkAim=[-460,-3891,8324],pkRoll=1.56;
const PK_AT=6;
// The camera stands still while it crosses, 4 km from its path, turned 12° off the sun so that the jump point is out of the picture. As the shot begins
// its bow has not reached the sun; as it ends the hull is in front of it.
const eclipseShot={camera:'frame',systemId,position:[341,1419,-2223],radius:1155,from:[687,-94,721],seconds:6,cue:'critical',line:null};
// Ventari, the weapon and its beam in one picture, from the lane's side.
const breakShot={camera:'frame',systemId,position:[-2018,782,1539],radius:1668,from:[5518,-32,1713],seconds:5,cue:'critical',line:null};
const pkComes=elapsed('pk-comes',PK_AT,[{type:'spawn',group:'pk',systemId,position:pkArrive,faces:pkStation,roll:pkRoll,arrival:'vortex',
  ships:[{hullId:'vorlon-planet-killer',name:'Vorlon planet-killer',role:'set-piece',invulnerable:true,faction:'vorlon'}],hostile:false,formation:'loose'},
  {type:'maneuver',group:'pk',destination:pkStation,speed:95,within:1,facing:pkAim,turnIn:900,blind:true}]);

const deadRadio={systemId,within:600,label:'Radio dead'};
const allLost={failWhen:both(...coopGroups.map(group=>({groupDown:group}))),onFailure:'lost'},allGone=both(...coopGroups.map(gone)),transportLost=either(...coopGroups.map(group=>({groupDown:group})));
const DEBRIS_SECONDS=117;// from the start of `run` until the front has passed the gate: it takes a ship that lies where Night Scale stopped at 92 s, and one at the gate at 96

const probeAt=[-8000,300,2000];
const probeScan={id:'probe-logged',after:0,trigger:{kind:'proximity',group:'probe',distance:600},effects:[flag('secret.ch4.probeScanned',true)],
  hail:{speaker:'Your sensor log',text:'Unregistered probe, outer belt. Hull material unmatched. Emitting on a band nobody uses. Logged.',systemId}};
// Word of mouth: the third answer on every route (Va’Leth at G’Thar tells how a Narn dock was emptied under the occupation).
const leakDrill=(pull,extra='')=>({id:'drill',label:'Ask Kel’Rosh to ring the air-leak bell',pull,
  consequence:'Eight hundred people live in sealed tunnels, and they all know what that bell means: one bag, and walk to the ships. They practise it every month. Every bunk fills, and anyone listening hears only a drill. No extra pay.'+extra,
  when:{word:'leak-drill'},requirement:'The clinic runner at G’Thar Relief Platform in Quadrant 14, one jump from Ventari, has emptied a Narn dock without raising an alarm. You can leave and come back.',
  next:'cover',effects:[flag('ch4.colony','drill'),flag('ch4.coopSurvivors','full'),flag('ch4.leakDrill',true),remember('kel_rosh'),...favour('narn')]});
const landed=(group,speaker,full,half)=>[
  {slot:group,speaker,text:half+' aboard. Did not land.',when:both(halfEmpty,{groupDown:group})},
  {slot:group,speaker,text:full+' aboard. Did not land.',when:{groupDown:group}},
  {slot:group,speaker,text:half+' aboard. Half her bunks were empty. All landed.',when:halfEmpty},
  {slot:group,speaker,text:full+' aboard. Every bunk was full. All landed.'}];
const boatLanded=group=>[{slot:group,speaker:'Manifest, '+boats[group].ship.split(' ').slice(-2).join(' '),text:boats[group].aboard+' aboard. Did not land.',when:either(not(told(group)),{groupDown:group})},
  {slot:group,speaker:'Manifest, '+boats[group].ship.split(' ').slice(-2).join(' '),text:boats[group].aboard+' aboard. All landed.'}];
const weighmasterAtWork='Kel’Rosh is the cooperative’s weighmaster, and he can speak to every shift at once over the shift channel. He is weighing ore when you walk in, and he doesn’t stop.';
const weighmasterQuestion='Kel’Rosh: “You’ve got a face like a pilot with news. Say it or buy something.”';
const decideText=weighmasterAtWork+'\n\n'+weighmasterQuestion;
const callsAfterYou='Kel’Rosh calls after you without looking up from the scale. “You came in here with news, pilot. If it’s about my people, I want to hear it before you go.”';

export const fallingTowardApotheosis={
    id:'ch4-apotheosis',version:39,kind:'campaign',chapter:4,side:'narn',quietReturn:true,
    canon:{event:'The Vorlons destroy worlds touched by the Shadows and the Shadows strike back; the Vorlon ambassador is destroyed on Babylon 5',episode:'Falling Toward Apotheosis; The Long Night',year:2261},
    title:'4.1 · Falling Toward Apotheosis',
    contact:{name:'John Sheridan',role:'Babylon 5 commanding officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'John Sheridan',approach:'person'},
    premise:'The Vorlons have stopped pretending. Worlds the Shadows have touched are being burned, and a Narn mining cooperative in Ventari is on the list.',
    brief:{job:'Reach the Ventari cooperative and cover its transports out of the system.',success:'At least one transport clears the jump gate.',failure:'All three transports are lost.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Ventari, a hold over the transport lane and a return to Babylon 5. 720 cr for each eligible pilot on success, and Narn regard if you help fill every bunk.',
    requirements:{resolved:['ch3-shadow-dancing'],minYear:2261,maxYear:2261,when:{not:{flag:'canon.ancientsDeparted',equals:true}}},
    start:'order',
    rewards:{credits:720,failureCredits:0,poolFrom:'Babylon 5 Command',
      pool:[{outfit:'regimePlating',grade:'Rare',odds:30},{outfit:'regimeMarines',grade:'Rare',odds:20},{outfit:'regimePlating',grade:'Unique',odds:25},{outfit:'railgun',grade:'Rare',odds:25}]},
    nodes:{
      order:{
        title:'Children first',
        // The Summoning (S4): Garibaldi is found and Sheridan walks back in. Both are in the station's venues again.
        enter:[flag('canon.captainAndChiefReturned',true)],
        departLine:'Ivanova is still reading, on every screen in the corridor. “Three of the places on our list of safe harbors stopped answering today. Check the list before you jump. If your harbor isn’t on it any more, don’t go and look.”',
        text:'People are sleeping in the corridor outside Command. They come from worlds the Vorlons have destroyed, and Ivanova is reading the names of those worlds on every screen. Sheridan is back from Z’ha’dum, the Shadows’ own world, where everyone thought he had died. Lorien, who is older than any people alive, came back with him and stands at the wall, watching the survey of Ventari. Garibaldi is back too. He was found in a life pod after two weeks, and he can’t remember where he was.\n\nSheridan: “Ventari. It’s a Narn mining outfit. Eight hundred people, and every breath they take comes out of a tank. The Shadows were there once, and these days that’s all it takes. The Vorlons are on their way, and I can’t stop them. Believe me, I’ve looked. So we get those people out from under it.” He hands you a slate. “Children first, then the sick, then everybody else. Anybody wants to argue about the order, they can argue with me. After they’re here.”\n\nSheridan: “One more thing. Nobody who’s had a good look at that weapon has come back to tell me about it. If you get one, record it. But I’m not trading a single one of those miners for a picture. Are we clear?”',
        voices:[{speaker:'Lorien',text:'They were gardeners once. It is a hard thing, to watch a gardener burn the garden.'}],
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Take the evacuation orders','Get the people at Ventari Cooperative to their transports.')],
        // The Shadow broker's payment for stopping the black ship is sent with his private instructions.
        branches:[{when:{compact:'vorlon'},next:'orderV'},{when:{all:[{compact:'shadow'},{flag:'secret.ch3.blackShipStopped',equals:true}]},next:'orderS',effects:[credits(100)]},{when:{compact:'shadow'},next:'orderS'}]
      },
      orderV:{
        title:'Quill’s orders',
        departLine:'Quill’s message is still open on your screen. “Say nothing to the others, Captain. That’s the job.”',
        text:'A message from Neris Quill, who speaks for the Vorlons, waits at your berth.\n\nNeris Quill: “The Shadows have been on Ventari, so the Vorlons are going to destroy it. A few of the people there work for us, and they’ll be told in time. The others won’t. When you land, say nothing to them about what is coming. That’s the job.”',
        voices:[{speaker:'Neris Quill',text:'You held your place at Sector 83 while the hospital ship Third Mercy burned. The Vorlons noticed that you obeyed.',when:{flag:'ch3.patronRoute',equals:'formation'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Fly to Ventari','Take the gate course to Ventari Cooperative.')]
      },
      orderS:{
        title:'A quiet lane',
        departLine:'The recording loops back to the code chit sliding across the bar. Someone at Gorash wants it used.',
        text:'A recording from the Gorash anchorage bar waits at your berth. A code chit lies on the bar in front of the camera.',
        voices:[{speaker:'Hadrik Sorel, by message',text:'The Shadows left a probe in the Ventari belt. The Vorlons found it, so now they’re going to burn the place down to the rock. The cooperative’s distress beacon is calling for help, and every looter in the sector can hear it. Jam it, and you’ll have fewer of them to fight.',when:{not:{flag:'ch3.blackGlassLost',equals:true}}},
          {speaker:'Hadrik Sorel, by message',text:'You carried a case for us once and didn’t ask what was in it. That’s worth more to me than good flying.',when:{all:[{flag:'ch3.mordenCase',equals:'carried'},{not:{flag:'ch3.blackGlassLost',equals:true}}]}},
          {speaker:'Hadrik Sorel, by message',text:'You’re the pilot who wouldn’t carry Morden’s case to me. He took it well, and he found somebody else. I’m giving you a second chance to be useful to us.',when:{all:[{flag:'ch3.mordenCase',equals:'refused'},{not:{flag:'ch3.blackGlassLost',equals:true}}]}},
          {speaker:'Hadrik Sorel, by message',text:'Our friends noticed what you did to one of their ships. They aren’t angry. They’re interested.',when:{all:[{flag:'secret.ch3.blackShipStopped',equals:true},{not:{flag:'ch3.blackGlassLost',equals:true}}]}},
          {speaker:'Gorash relay',text:'Hadrik Sorel left this recording. The Vorlons have found our probe in the Ventari belt, and they will destroy the place. The cooperative’s distress beacon is calling every looter in the sector. Jam it when you arrive. The codes are attached.',when:{flag:'ch3.blackGlassLost',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Fly to Ventari','Take the gate course to Ventari Cooperative.')]
      },
      belt:{
        title:'The Ventari Cooperative',
        instruction:'Jump to Ventari and dock at the Ventari Belt Cooperative.',
        text:'Take the gate course to Ventari and dock at the cooperative station.',
        enterOnArrival:'kar_desh_belt',
        hails:[presence('traffic','Ventari traffic','Ventari lane’s open. Busy, though. Everybody’s going the other way.','kar_desh_belt'),
          presence('morden-want','Morden, by message','Captain. Forgive my appearance. I was on Z’ha’dum when Sheridan’s ship came down on it. You told me once what you wanted. My associates haven’t forgotten. Do you still want it?','epsilon',{when:{all:[{compact:'shadow'},{flag:'ch1.mordenAnswer',equals:'want'}]}}),
          presence('morden-duty','Morden, by message','Captain. Forgive my appearance. I was on Z’ha’dum when Sheridan’s ship came down on it. You told me once that you only wanted to do your job. My associates have given you one at Ventari. Will you do it?','epsilon',{when:{all:[{compact:'shadow'},{flag:'ch1.mordenAnswer',equals:'duty'}]}})],
        enter:[{type:'spawn',group:'probe',systemId:'kar_desh_belt',position:probeAt,ships:[{hullId:'cargo',name:'Unregistered probe',role:'set-piece',invulnerable:true}],hostile:false,formation:'loose'}],
        events:[probeScan],
        objective:{type:'dock',systemId:'kar_desh_belt',portId:'kar_desh_belt-port'},
        branches:[{when:{compact:'vorlon'},next:'decideV'},{when:{compact:'shadow'},next:'decideS'}],
        onSuccess:'decideN'
      },
      decideV:{
        title:'Do you warn the mine?',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:callsAfterYou,
        text:[weighmasterAtWork,
          'The Vorlons are coming for Ventari. Sheridan sent me to get people out. Quill’s people already know where to board. Everyone else is still reporting for shift.',
          'Kel’Rosh can warn the whole cooperative over the shift channel. More families would make it onto the ships, and everyone listening would know where to find them. If I keep quiet, we’ll have an easier escort and empty bunks.',
          weighmasterQuestion].join('\n\n'),
        italicParagraphs:[1,2],
        objective:{type:'choice'},
        choices:[
          {id:'silent',label:'Keep silent, as Quill ordered',pull:'order',consequence:'Quill pays 240 cr and the compact stands. The relief office staff board and the shift goes on. Half the bunks fill. Kel’Rosh will count the empty ones and learn what you knew.',
            next:'cover',effects:[flag('ch4.colony','silent'),flag('ch4.coopSurvivors','half'),credits(240),remember('valens_relief_intermediary'),...wronged('narn','Kel’Rosh learned what you knew.')]},
          {id:'warn',label:'Warn the mine',pull:'ambition',consequence:'Every bunk fills. This ends your Vorlon compact. When you dock at Babylon 5 you lose the road to their homeworld and all Vorlon equipment, fitted and stored. It can’t be signed again. Their fighters won’t spare you today.',
            next:'cover',effects:[flag('ch4.colony','warned'),flag('ch4.coopSurvivors','full'),{type:'withdrawCompact',patron:'vorlon'},remember('kel_rosh'),...favour('narn')]},
          leakDrill('ambition',' Quill will suspect you, but your compact stands.')
        ]
      },
      decideS:{
        title:'The beacon',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:callsAfterYou,
        text:decideText+'\n\nThe cooperative’s distress beacon blinks on your board, broadcasting on every band.',
        objective:{type:'choice'},
        choices:[
          {id:'jam',label:'Jam the beacon, as Sorel ordered',pull:'ambition',consequence:'A quiet lane and quick boarding. The transports go out half full. 250 cr. Kel’Rosh’s logs will show who jammed the beacon.',
            next:'cover',effects:[flag('ch4.colony','jammed'),flag('ch4.coopSurvivors','half'),credits(250),remember('gorash_supply_broker'),...wronged('narn','Kel’Rosh’s logs show who jammed the beacon.')]},
          {id:'relay',label:'Pass the distress call on to other ships',pull:'order',consequence:'Two League freighters answer and take the overflow. More ships in the lane, and slower boarding. No fee from Sorel, but your compact stands.',
            next:'cover',effects:[flag('ch4.colony','relayed'),flag('ch4.coopSurvivors','full'),remember('kel_rosh'),...favour('narn')]},
          leakDrill('order')
        ]
      },
      decideN:{
        title:'Sheridan’s list',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:callsAfterYou,
        text:decideText+'\n\nFamilies are sitting on their bags along the dock. A man is waving a credit chit, asking for berths for his whole crew.',
        objective:{type:'choice'},
        choices:[
          {id:'list',label:'Board by Sheridan’s list',pull:'order',consequence:'The list boards in order. Every bunk fills. More ships in the lane, and slower boarding.',
            next:'cover',effects:[flag('ch4.colony','listed'),flag('ch4.coopSurvivors','full'),remember('canon_sheridan'),...favour('narn')]},
          {id:'paying',label:'Paying passengers first',pull:'ambition',consequence:'Paying crews board fast and quietly. Half the bunks fill. 300 cr. Narn families without the fare stay on the dock.',
            next:'cover',effects:[flag('ch4.colony','paying'),flag('ch4.coopSurvivors','half'),credits(300),remember('kel_rosh'),...wronged('narn','Families without the fare were left on the dock.')]},
          leakDrill('order')
        ]
      },
      cover:{
        title:'Over the lift lane',
        instruction:'Undock and fly into the marked ring over the transport lane.',
        text:'Undock and take station over the transport lane, inside the marked ring. The transports will climb past you to the gate.',
        hails:[{...presence('hatches','Kel’Rosh','Hatches are shut. Now I’ll tell them it wasn’t a leak. They can shout at me all the way to Tau Ceti.',systemId),when:drilled},
          {...presence('three-ships','Kel’Rosh','Three ships are out past the belt. The clinic boat, a barge, and the school. I’ll call them in.',systemId),when:not(colony('silent','jammed')),inTurn:true}],
        events:[probeScan],
        objective:{type:'travel',systemId,position:liftLane,radius:1500},
        onSuccess:'calling'
      },
      calling:{
        title:'Three ships still out',
        instruction:'Hold over the lane while Kel’Rosh calls the three ships in.',
        text:'Three small ships are still out past the belt. Kel’Rosh is calling them in from the dock.',
        enter:boatGroups.map(boatOut),
        // The next step begins in the middle of his sentence: that is the radio dying.
        events:[elapsed('called',.5,[],kelRosh('Clinic boat, this is the scale. Turn round and come to the g…'))],
        objective:{type:'wait',seconds:6},
        branches:[{when:colony('silent'),next:'warnSilent'}],
        onSuccess:'warn'
      },
      warn:{
        title:'The radio is dead',radio:deadRadio,
        instruction:'Fly within 400 m of each ship and signal with your lights.',
        text:'Every band went dead at once. Three ships are out past the belt and don’t know what is coming. Fly up to them and signal with your lights before the transports lift.',
        events:[elapsed('no-radio',3,[],lamp('Nothing but static on every channel, and I’ve tried the backup set. This isn’t a fault, pilot. We’re being jammed. Those three ships are too far out to see my lamp. Fly out and signal them with your lights. Bring them in.')),
          elapsed('loading',27,[],lamp('Long Tare’s loading. Be back over the lane when she lifts.')),
          elapsed('second-shift-queue',51,[],lamp('Second Shift’s still arguing about who goes in first. They argue about everything.'),{when:not(drilled)}),
          elapsed('second-shift-drill',51,[],lamp('Second Shift’s at the hatch already. Somebody’s brought the bell with them.'),{when:drilled}),
          // Just short of the scan's own 3 s, so the last ship answers before the step ends.
          ...tell(group=>({kind:'scanHeld',group,seconds:2.9}))],
        objective:{type:'any',objectives:[{type:'all',objectives:boatGroups.map(group=>({type:'scan',group,systemId,radius:400,duration:3,maxSpeed:400,task:{line:'Signal '+boats[group].ship,doing:'signalling '+boats[group].short}}))},{type:'wait',seconds:75,label:'the transports to lift'}]},
        clock:{seconds:75,label:'Time left to signal'},timeout:80,
        onSuccess:'eclipse',onFailure:'eclipse'
      },
      warnSilent:{
        title:'The radio is dead',radio:deadRadio,
        instruction:'You could still warn the ships: fly within 400 m of one. That would end your compact.',
        nameTags:boatGroups,
        text:'Every band went dead at once. Three ships are out past the belt and don’t know what is coming. If you fly within 400 m of one, your lights will tell her. That would end your Vorlon compact when you dock at Babylon 5, and their fighters would not spare you today.',
        events:[elapsed('no-radio',3,[],lamp('Nothing but static on every channel, and I’ve tried the backup set. This isn’t a fault, pilot. We’re being jammed. I had three ships on their way in, and now I can’t reach any of them.')),
          elapsed('loading',22,[],lamp('Long Tare’s loading. Her captain’s asking why the radio’s dead. I said the pilot might know.')),
          elapsed('on-shift',41,[],lamp('Half my people are still down the mine, and the radio was how I’d call them up. I’ve sent a runner. It’s a long way down. Pilot, if you know what this is, now would be the time to tell me.')),
          ...tell(group=>({kind:'proximity',group,distance:400}),[flag('ch4.warnedInFlight',true),{type:'withdrawCompact',patron:'vorlon'}])],
        objective:{type:'wait',seconds:60,label:'the transports to lift'},clock:{seconds:60,label:'Transports lift in'},timeout:65,
        onSuccess:'eclipse',onFailure:'eclipse'
      },
      eclipse:{
        title:'Something in front of the sun',radio:deadRadio,
        instruction:'Keep the fighters off the transports.',
        instructions:[{when:both(eventFired('raid-a-shadow'),...nobodySpares),text:'Keep both sides off the transports.'}],
        text:'Three transports are climbing from the lift to the gate, and they won’t wait for you. Jump points are opening beyond the lane. Keep the fighters off the transports.',
        alert:'If all three transports are lost, the evacuation fails.',
        enter:coopGroups.map(lift),
        nameTags:['pk'],
        events:[
          elapsed('second-shift-slow',0,[{type:'reroute',group:'coop-second-shift',destination:gate,speed:145,independent:true,gateDeparture:true,pace:true}],null,{when:slowBoarding}),
          elapsed('long-tare-up',.5,[],lamp('Long Tare’s up. Three hundred and eleven aboard. Second Shift, stop arguing and close your hatch.'),{when:not(either(halfEmpty,drilled))}),
          elapsed('long-tare-drill',.5,[],lamp('Long Tare’s up. Three hundred and eleven aboard, one bag each. Nobody’s argued. It’s the first time.'),{when:drilled}),
          elapsed('long-tare-half',.5,[],lamp('Long Tare’s up. A hundred and fifty-five aboard, and half her bunks empty. Second Shift, stop arguing and close your hatch.'),{when:halfEmpty}),
          elapsed('barge-turns',0,[{type:'reroute',group:'barge',destination:mineHead,speed:75,independent:true}],null,{when:both(not(told('barge')),flying('barge'))}),
          ...twoSides,pkComes,
          elapsed('pk-arrive',PK_AT+6,[],null,{beat:eclipseShot}),
          elapsed('no-end',PK_AT+12,[],lamp('Is that a ship? That isn’t a ship. Ships have an end.')),
          elapsed('number-four',25,[],lamp('That’s Number Four shaft. We sealed it ten years ago because the drills kept breaking. They were under us. They were under us the whole time.')),
          elapsed('barge-back',36,[],lamp('Deep Nine’s turned back for the lift. The radio fails, you come home. I taught them that.'),{when:both(not(told('barge')),flying('barge'))}),
          ...lineEvents(lamp)
        ],
        objective:{type:'wait',seconds:44},timeout:60,clockLast:1,
        ...allLost,onSuccess:'shot'
      },
      shot:{
        title:'It stops over Ventari',radio:deadRadio,
        instruction:'Keep the fighters off the transports.',
        instructions:[{when:both(eventFired('drive-out'),nightScaleFlying),text:'Tow Night Scale to the gate: stay within 350 m of her.'}],
        text:'Night Scale’s drive has died. She can’t move unless you fly in close and tow her. Above Ventari, the thing that crossed the sun is coming to a stop.',
        alert:'If all three transports are lost, the evacuation fails.',
        nameTags:['pk'],
        hails:[throughTheGate('long-tare-through','coop-long-tare','Long Tare’s through.',lamp),
          throughTheGate('second-shift-through','coop-second-shift','Second Shift’s through. That leaves Night Scale. I’ll wait for her.',lamp,[nightScaleFlying])],
        events:[
          // The last transport's drive dies. She moves only under tow (ward-tow.mjs says her two lines) and is lost with Ventari if nobody brings her to the gate.
          elapsed('drive-out',0,[nightScaleTow],{...lamp('Night Scale’s stopped. The drive’s gone. Pilot, fly in close and tow her to the gate. She can’t move without you.'),urgent:true},{when:nightScaleFlying}),
          {id:'line-on',after:0,trigger:{kind:'proximity',group:nightScale,distance:350},when:eventFired('drive-out'),effects:[]},
          // It fires once it is at rest over the planet. The charge is the warning: Kel’Rosh signals it, the client shows the strike alert and the planet's bearing, and the planet breaks 17 s later.
          elapsed('strike',0,[{type:'bodyStrike',systemId,kind:'shatter',by:'pk',chargeSeconds:10,flag:'canon.karDeshDestroyed'}],
            lamp('It’s stopped. It’s right over us, and it’s lighting up.'),{trigger:{kind:'posted',group:'pk',seconds:1}}),
          elapsed('light-behind',9,[],herOwnVoice('There’s a light on the windows. I’ve told them all to look at the floor.'),{following:'line-on',unless:'ventari-breaks',when:both(eventFired('strike'),nightScaleFlying)}),
          {id:'filmed',after:0,trigger:{kind:'scanHeld',group:'pk',seconds:9.5},effects:[flag('ch4.filmed',true)]},
          // From just before the crust parts, so that nobody misses it who is in a fight or has his back to it.
          elapsed('break-seen',16.2,[],null,{following:'strike',beat:breakShot}),
          // The barge had gone back to the lift.
          elapsed('ventari-breaks',17,[],null,{following:'strike'}),
          lostUntold('barge-lost',17,'barge',{following:'strike'}),
          elapsed('light-gone',21,[],herOwnVoice('The light’s stopped. I can’t find Ventari on the plot. I keep looking for it.'),{following:'strike',when:nightScaleFlying}),
          elapsed('radio-back',27,[],null,{following:'strike'}),
          ...lineEvents(lamp)
        ],
        // Near enough, and over soon enough, that nobody films it with Night Scale on the line. Ventari breaks as the time is up.
        optional:{id:'film',label:'Film the weapon: stay within 7 km and keep it in view for 10 seconds',objective:{type:'scan',group:'pk',systemId,radius:7000,duration:10,view:true},timeout:37},
        objective:{type:'wait',seconds:30,until:eventFired('radio-back')},timeout:120,clockLast:1,
        ...allLost,onSuccess:'run'
      },
      run:{
        title:'Ahead of the debris',radio:'clear',
        instruction:'Stay with the transports until the last one jumps.',
        instructions:[{when:nightScaleFlying,text:'Reach the gate before the debris does. Stay within 350 m of Night Scale.'}],
        text:'Ventari is gone, and the radio is back. What is left of the planet is coming up the lane. Get the last transport to the gate before it does.',
        alert:'If all three transports are lost, the evacuation fails.',
        // The weapon turns away as soon as it has fired, opens its jump point at 10 s and is through 13 s later. Nobody speaks over that.
        enter:[{type:'maneuver',group:'pk',destination:[-2350,2230,-1390],speed:60,within:1,facing:[-95,15,25],turnIn:500,blind:true}],
        nameTags:['pk'],
        // Its line lies between Ventari and the lane, and it is wide enough for both. It takes every ship it reaches, and only one without power is still there when it comes.
        debrisFront:{systemId,from:[962,-1062,8390],to:[6281,733,2214],speed:75,after:5,radius:6500,label:'Debris front',groups:[nightScale,'coop-second-shift','coop-long-tare','clinic','school'],damage:.03,warnSeconds:12},
        hails:[presence('beacon','Ventari beacon','Ventari Cooperative. Scale and dock are open. Report your ship, your weight and your berth.',systemId),
          throughTheGate('long-tare-through','coop-long-tare','Long Tare’s through.',kelRosh),
          throughTheGate('second-shift-through','coop-second-shift','Second Shift’s through. That leaves Night Scale. I’ll wait for her.',kelRosh,[nightScaleFlying]),
          throughTheGate('second-shift-last','coop-second-shift','Second Shift’s through.',kelRosh,[not(nightScaleFlying),not(hailed('second-shift-through'))]),
          throughTheGate('night-scale-through',nightScale,'Night Scale’s through. That’s the last of them.',kelRosh)],
        events:[
          elapsed('pk-goes',10,[{type:'jumpOut',group:'pk'}],null),
          // Not everybody got away, whoever filled the bunks: the later chapters ask this flag.
          elapsed('boats-untold',0,[flag('ch4.coopSurvivors','half')],null,{when:not(allTold)}),
          lostUntold('clinic-lost',6,'clinic'),lostUntold('school-lost',20,'school'),
          elapsed('behind-you',30,[],kelRosh('It’s on the lane behind you. Don’t look at it. Fly.'),{when:nightScaleFlying}),
          elapsed('how-far',56,[],herOwnVoice('Somebody’s asking how far it is. I said not far.'),{when:nightScaleFlying}),
          ...lineEvents(kelRosh),
          // The debris is past the gate. The front moves only while somebody flies here; if everybody has left, she is lost by the clock.
          elapsed('debris',DEBRIS_SECONDS,[],null),
          elapsed('left-behind',DEBRIS_SECONDS,[{type:'cripple',group:nightScale,fatal:true},flag('ch4.coopSurvivors','half')],null,{when:nightScaleFlying})
        ],
        objective:{type:'wait',seconds:14,until:either(allGone,eventFired('debris'))},timeout:DEBRIS_SECONDS+12,clockLast:1,
        ...allLost,onSuccess:'tally'
      },
      tally:{
        title:'Ventari is gone',nameTags:['pk'],
        instruction:'Wait while Kel’Rosh counts the ships.',
        text:'The transports have gone. Kel’Rosh is counting them on the open channel.',
        // His count comes a few seconds in: his line as she jumps is read first.
        // A transport that was shot down before the debris came to her is not left adrift with her people aboard: she breaks up as he counts.
        events:[...coopGroups.map((group,index)=>elapsed(group.slice(5)+'-breaks-up',2+index,[{type:'cripple',group,fatal:true}],null,{when:{groupDown:group}})),
          elapsed('count',6,[],kelRosh('…two hundred and six. Two hundred and six on Night Scale.'),{when:not(either(halfEmpty,{groupDown:nightScale}))}),
          elapsed('count-half',6,[],kelRosh('…a hundred and three. A hundred and three on Night Scale.'),{when:both(halfEmpty,not({groupDown:nightScale}))}),
          elapsed('count-lost',6,[],kelRosh('We’ve lost Night Scale. Two hundred and six. I weighed their bags myself.'),{when:both(not(halfEmpty),{groupDown:nightScale})}),
          elapsed('count-lost-half',6,[],kelRosh('We’ve lost Night Scale. A hundred and three. I weighed their bags myself.'),{when:both(halfEmpty,{groupDown:nightScale})}),
          elapsed('boats-through',14,[],kelRosh('Clinic boat’s through. The barge is through, empty, and he’s complaining. The school’s through. Forty. I counted them twice.'),{when:allTold}),
          ...boatGroups.map((group,index)=>elapsed(group+'-missing',14+4*index,[],kelRosh(boats[group].missing),{when:not(told(group))})),
          elapsed('line-open',26,[],kelRosh('I’ll keep the line open a while.'),{when:not(allTold)})],
        objective:{type:'wait',seconds:21,until:either(allTold,eventFired('line-open'))},timeout:40,clockLast:1,
        onSuccess:'home',failureBranches:[{cause:'timeout',turn:true,next:'home'}],onFailure:'home'
      },
      home:{
        title:'Home',
        instruction:'Jump to Epsilon and dock at Babylon 5 for the passenger count.',
        text:'The relief cutters are meeting the transports at Tau Ceti. Take the gate course to Epsilon and dock at Babylon 5 for the passenger count.',
        events:[elapsed('kel-rosh-leaves',12,[],kelRosh('I got off on the last cutter, pilot. I left the scale behind. I brought the list of everybody who got aboard.'),{when:not(both(colony('silent'),not(warnedAnybody)))}),
          elapsed('kel-rosh-knows',12,[],kelRosh('I got off on the last cutter, pilot. I counted the empty bunks on the way. You stood at my scale, and you knew what was coming, and you said nothing.'),{when:both(colony('silent'),not(warnedAnybody))}),
          elapsed('station-stands',25,[],kelRosh('The station’s still up. It’ll take your ore and give you a berth. Nobody who worked there is going to sleep in it.'))],
        // The messages come on the way, at Tau Ceti and New Harbor, so the flight home is not empty.
        hails:[presence('kessa','Kessa Dorn, by relay','My cutters met your transports at Tau Ceti. We’ve got blankets. We’ve got not enough blankets.','wayfarer',{when:anyOf('side.elder',['custom','passage'])}),
          presence('cutters','Tau Ceti relief control','Your transports are alongside. We’re counting heads as they come down the ramps. The station will have the list when you dock.','wayfarer',{when:not(anyOf('side.elder',['custom','passage']))}),
          presence('quill-warned','Neris Quill, by message','I’ve been told to write that your compact is over, Captain. The road is closed, and what they lent you will stop working when you dock. That’s the message, word for word. This part isn’t in it: I had a cousin on Second Shift.','new_harbor',{when:warnedAnybody}),
          presence('quill-silent','Neris Quill, by message','The Vorlons have destroyed Ventari. You didn’t warn the cooperative, as we agreed, and you’ve been paid. You never asked me how many people were still down there.','new_harbor',{when:both(colony('silent'),not(warnedAnybody))}),
          presence('quill-drill','Neris Quill, by message','Ventari is gone. I’m told the whole mine had walked to the ships for a leak drill. They hold one every month, so I’ve written down that it was the day for it. Nobody has asked me to check the calendar.','new_harbor',{when:both({compact:'vorlon'},colony('drill'))}),
          presence('sorel-relayed','Hadrik Sorel, by message','You were told to jam it and you rang the dinner bell. No fee, obviously. My employers laughed, Captain. I’ve never heard that before, and I didn’t enjoy it.','new_harbor',{when:both(colony('relayed'),not(is('ch3.blackGlassLost',true)))}),
          presence('sorel','Hadrik Sorel, by message','The Vorlons have burned a whole world. Nobody’s going to call them the good side now. That suits my employers.','new_harbor',{when:both({compact:'shadow'},not(colony('relayed')),not(is('ch3.blackGlassLost',true)))}),
          presence('relay','Gorash relay','Recorded message from Hadrik Sorel. The Ventari job is finished. Go home and wait to be called.','new_harbor',{when:both({compact:'shadow'},is('ch3.blackGlassLost',true))}),
          presence('sheridan','Sheridan, by message','Captain, I hear you got people out of that mine. I don’t need to know how right now. Just get them home safe.','new_harbor',{when:either(colony('listed','paying'),both(colony('drill'),not({compact:'vorlon'}),not({compact:'shadow'})))})],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'count'
      },
      count:{
        title:'The count',at:at('epsilon','station'),
        departLine:'The dock clerk is still reading the Tau Ceti manifest when you go. She doesn’t look up from the names.',
        text:'The Tau Ceti relief manifest is on the dock board. Somebody has written the ships’ names above it by hand. A woman is reading them with her finger on the glass.',
        // One line for each ship, so the count is right whoever was left on the dock and whichever ship was lost: 800 with every bunk full, 400 with half.
        voices:[...landed('coop-long-tare','Manifest, Long Tare','Three hundred and eleven','A hundred and fifty-five'),
          ...landed('coop-second-shift','Manifest, Second Shift','Two hundred and eighty-three','A hundred and forty-two'),
          ...landed(nightScale,'Manifest, Night Scale','Two hundred and six','A hundred and three'),
          ...boatGroups.flatMap(boatLanded)],
        objective:{type:'choice'},
        choices:[continueTo('count','report','Read the manifest','See who landed. Then report to Sheridan.')]
      },
      report:{
        title:'What you saw',at:at('epsilon','station'),
        departLine:'Sheridan has gone back to the map. The survey of Ventari is still on the wall behind him, and nobody has taken it down.',
        text:'Sheridan is alone with the wall screen in Command. The survey of Ventari is still on it.',
        // What the manifest says comes first; the film after it. Only when everybody landed is there nothing to say but thanks.
        voices:[{slot:'manifest',speaker:'Sheridan',text:'I’ve read the manifest. We lost people today. Without you we’d have lost all of them. I know that doesn’t help much tonight. It’s still true.',when:transportLost},
          {slot:'manifest',speaker:'Sheridan',text:'I’ve read the manifest. Every ship you covered got through, and I’m grateful. But half those bunks were empty, Captain. Somebody’s going to have to explain that to me.',when:halfEmpty},
          {slot:'film',speaker:'Sheridan',text:'There. See that? It stops dead before it fires. Something that size, and it has to hold still. Captain, that’s the first good news I’ve had all week.',when:is('ch4.filmed',true)},
          {slot:'film',speaker:'Sheridan',text:'You brought people home. That’s what I asked you for. The rest is my problem.',when:not(either(transportLost,halfEmpty))},
          {speaker:'Sheridan',text:'The Vorlon ambassador is off my station. We asked him nicely. Then we quit asking. So if they were wondering whose side we’re on, I’d say they’ve got their answer.'}],
        objective:{type:'choice'},
        choices:[continueTo('report','success','Leave him to it','The transports that cleared the gate have landed.',{epilogue:'Ventari is gone. The transports that cleared the gate reached Tau Ceti with everyone they carried.'})]
      },
      lost:{
        title:'None of them cleared the belt',
        text:'None of the transports cleared the belt. The cooperative’s beacon is still calling.',
        objective:{type:'choice'},
        choices:[continueTo('lost','failure','Go home','No fee.',{effects:[flag('ch4.coopSurvivors','none')],
          epilogue:'None of the transports cleared the belt. The cooperative’s beacon kept calling after there was nobody left to answer it.'})]
      }
    }
};
