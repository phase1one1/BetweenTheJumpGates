// Chapter 4 · 2261 · No Surrender, No Retreat (mission design plan section 4; design cards in docs/plans/chapters/ch4.md, arc notes and
// coordinator answers in docs/plans/chapters/arc-threads-ch4-ch5.md sections 5-7; engine contract items 1-7 of 2026-12-03).
// Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from content/consequences/canon-phrases.json (one
// pivot per mission), every story fork is ◇ order against ◆ ambition marked by canon camp, and canon ships are invulnerable.
// The order: 4.1 Falling Toward Apotheosis, then The Long Night (a story arc that closes when Narn is free or the ancients leave),
// 4.2 Into the Fire, 4.3 No Surrender, 4.4 Between the Darkness and the Light, 4.5 Endgame.
// 4.1 and 4.2 are single definitions whose route follows the pilot's compact (branches on a node, as 3.3 does). A definition has one offer,
// so 4.1 is offered by Sheridan in Command and the patron's order reaches a sworn pilot as a message there.
// Morden is registered only to 2260 (his Zócalo presence keys on that entry), so his 2261 messages are hails, never scene voices.
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {intoTheFire} from './coriana.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {favour,greatFavour,reputation,wronged} from './standing.mjs';

const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const elapsed=(id,after,effects,hail,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...(hail&&{hail}),...extra});
const presence=(id,speaker,text,systemId,extra={})=>({id,speaker,text,systemId,trigger:{kind:'presence'},...extra});
const anyOf=(key,values)=>({any:values.map(value=>({flag:key,equals:value}))});
// Geometry around the shared planet body (planet-flight.mjs): points on a lane that leaves the planet's limb, in whole metres.
const round=p=>p.map(Math.round);
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const along=(origin,...terms)=>round(terms.reduce((p,[dir,len])=>p.map((x,i)=>x+dir[i]*len),origin));

// ---------------- 4.1 Falling Toward Apotheosis (Ventari) ----------------
// The transports climb a long tangent lane to the gate at their own 200 m/s (10, 14 and 13 km). Long Tare and Second Shift jump about 74 and 93 s after
// the first lift, the gate's own lane and jump included. Night Scale, the last, loses her drive 42 s in and moves on only under a pilot's tow, as the
// planet-killer lights up off her bow at 80 s.
const karGate=[-150,32,3114],karTangent=unit([0.804,0,0.463]);
const coopStart={'coop-long-tare':along(karGate,[karTangent,11000]),'coop-second-shift':along(karGate,[karTangent,15000]),
  // Higher than the other two, so a wreck of theirs at the gate's outer mark does not stand in her way.
  'coop-night-scale':along(karGate,[karTangent,14100],[[0,1,0],1800])};
const liftLane=along(karGate,[karTangent,7500],[[0,1,0],250]);
const coopNames={'coop-long-tare':'Cooperative transport Long Tare','coop-second-shift':'Cooperative transport Second Shift','coop-night-scale':'Cooperative transport Night Scale'};
const coopSpawn=group=>({type:'spawn',group,systemId:'kar_desh_belt',position:coopStart[group],ships:[{hullId:'cargo',name:coopNames[group],role:'passenger-ferry',faction:'narn'}],
  route:{destination:gateStop('kar_desh_belt'),independent:true,gateDeparture:true},hostile:false,formation:'loose'});
const coopGroups=Object.keys(coopStart);
const flying=group=>({not:{any:[{groupDown:group},{groupDeparted:group}]}}),nightScale='coop-night-scale',nightScaleFlying=flying(nightScale);
const nightScaleTow={type:'reroute',group:nightScale,destination:gateStop('kar_desh_belt'),speed:150,
  tow:{distance:350,taken:'We feel you. Slowly. She’s old. Slowly.',lost:'We’ve lost you! Come back, come back!'}};
const looterShips=count=>[{hullId:'salt-jackal',name:'Belt looter',role:'attacker',count,tier:'standard'}];
// The planet-killer comes out of its own jump point beyond the limb, crosses slowly to its firing station and leaves through another at the
// end of its route (contract items 3 and 4), a few seconds into `strike`.
const pkArrive=[-7300,-800,-1900],pkStation=[-5714,-1709,750];
const pkArrives={speaker:'Ventari traffic',text:'Something just came through a jump point of its own, right above us. It’s enormous, and it isn’t answering. All transports, keep climbing!',systemId:'kar_desh_belt'};
// Seen from behind and above, with Ventari ahead of it.
const pkSeenFrom=[-.35,.4,-.85];
const probeAt=[-8000,300,2000];
const probeScan={id:'probe-logged',after:0,trigger:{kind:'proximity',group:'probe',distance:600},effects:[flag('secret.ch4.probeScanned',true)],
  hail:{speaker:'Your sensor log',text:'Unregistered probe, outer belt. Hull material unmatched. Emitting on a band nobody uses. Logged.',systemId:'kar_desh_belt'}};
// Looters move down the line: when their transport jumps, dies or is left without power, they turn on the next one (contract item 2 `departed`).
// The line's events for one node (8): each hand-off, and each loss halving the bunks. Hails only where the node passes them.
const lineEvents=({nightScaleHail}={})=>[
  {id:'long-tare-departed',after:0,trigger:{kind:'departed',group:'coop-long-tare'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-second-shift'}]},
  {id:'long-tare-destroyed',after:0,trigger:{kind:'down',group:'coop-long-tare'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-second-shift'}]},
  // The count is its own event: a retarget is skipped once the first looters are gone, and the second pair can still take a ship.
  {id:'long-tare-lost',after:0,trigger:{kind:'down',group:'coop-long-tare'},effects:[flag('ch4.coopSurvivors','half')],hail:{speaker:'Ventari traffic',text:'Escort, traffic. The looters got Long Tare. She’s drifting, and nobody aboard is answering.',systemId:'kar_desh_belt'}},
  {id:'second-shift-lost',after:0,trigger:{kind:'down',group:'coop-second-shift'},effects:[flag('ch4.coopSurvivors','half')],hail:{speaker:'Ventari traffic',text:'Second Shift’s stopped answering. She’s drifting. Escort, stay with whoever’s left.',systemId:'kar_desh_belt'}},
  {id:'second-shift-departed',after:0,trigger:{kind:'departed',group:'coop-second-shift'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-night-scale'}]},
  {id:'second-shift-destroyed',after:0,trigger:{kind:'down',group:'coop-second-shift'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-night-scale'}]},
  {id:'night-scale-destroyed',after:0,trigger:{kind:'down',group:'coop-night-scale'},effects:[flag('ch4.coopSurvivors','half')]},
  ...(nightScaleHail?[{id:'night-scale-departed',after:0,trigger:{kind:'departed',group:'coop-night-scale'},effects:[],hail:nightScaleHail}]:[])];
// Word of mouth: the third answer on every route (Va’Leth at G’Thar tells how a Narn dock was emptied under the occupation). Nothing goes
// out on the open band, so the second looters never come.
const leakDrill=(pull,extra='')=>({id:'drill',label:'Ask Kel’Rosh to call a leak drill',pull,
  consequence:'The whole colony walks to the ships with a bag each, as it does every month. Every bunk fills, and looters listening in hear only a drill. No extra pay.'+extra,
  when:{word:'leak-drill'},requirement:'The clinic runner at G’Thar Relief Platform in Quadrant 14, one jump from Ventari, has emptied a Narn dock without raising an alarm. You can leave and come back.',
  next:'cover',effects:[flag('ch4.colony','drill'),flag('ch4.coopSurvivors','full'),flag('ch4.leakDrill',true),remember('kel_rosh'),...favour('narn')]});
const noisy=anyOf('ch4.colony',['warned','relayed','listed']);
// What was aboard follows the answer at the dock, not `ch4.coopSurvivors`: a ship lost on the way halves that flag, and nobody left the others.
const halfEmpty=anyOf('ch4.colony',['silent','jammed','paying']);
const landed=(group,speaker,full,half)=>[
  {slot:group,speaker,text:half+' aboard. Did not land.',when:{all:[halfEmpty,{groupDown:group}]}},
  {slot:group,speaker,text:full+' aboard. Did not land.',when:{groupDown:group}},
  {slot:group,speaker,text:half+' aboard. Half her bunks were empty. All landed.',when:halfEmpty},
  {slot:group,speaker,text:full+' aboard. Every bunk was full. All landed.'}];
const weighmasterAtWork='Kel’Rosh is the cooperative’s weighmaster, and he can speak to every shift at once over the shift channel. He is weighing ore when you walk in, and he doesn’t stop.';
const weighmasterQuestion='Kel’Rosh: “You’ve got a face like a pilot with news. Say it or buy something.”';
const decideText=weighmasterAtWork+'\n\n'+weighmasterQuestion;

// ---------------- The Long Night (Narn), story arc ----------------
const nightSide=landmarkPoint('narn','narn-port',{across:-1500,up:-182,along:1060});
// Where the picket lies for each scan ring: far enough from the gate that a pilot who has just come in has about ten seconds to turn back or to go
// round the rings, with the way round open on the night side. One Sentri of it sits closer to the anchorage, on the straight way in and clear of the berth.
const picketAt={
  600:{main:landmarkPoint('narn','gate',{across:1000,up:28,along:-2100}),inner:landmarkPoint('narn','narn-port',{across:250,up:-4,along:822})},
  800:{main:landmarkPoint('narn','gate',{across:1100,up:28,along:-2300}),inner:landmarkPoint('narn','narn-port',{across:250,up:-4,along:1045})}
};
// Where the picket gathers once the Emperor is dead, in sight of a pilot who undocks. The Frazi climb past it.
const picketLeaves=landmarkPoint('narn','narn-port',{across:600,up:150,along:1500}),pastPicket=(east,up,north)=>round([picketLeaves[0]+east,picketLeaves[1]+up,picketLeaves[2]+north]);
// Beside the gate's throat, which the traffic keeps clear.
const lineTransport=landmarkPoint('narn','gate',{across:520,up:60,along:-600});
const narnControl={speaker:'Narn traffic control',text:'All vessels, this is Narn traffic control. The Centauri are leaving. There are Narns at this desk for the first time in two years.',systemId:'narn'};
const picketNode=({count,radius,flank})=>({
  title:'Past the occupation picket',
  instruction:'Jump to Narn, stay outside the picket’s scan rings and dock at the Relief Anchorage.',
  text:'Jump to Narn and dock at the Narn Relief Anchorage with the crate. Most of the picket sits halfway from the gate, and one Sentri close to the anchorage. Their scan rings show on your display. Stay outside them.'+(flank?' Dar’Keth’s marker runs down the night side.':''),
  alert:'If the picket completes a scan, the crate is seized.',
  hails:[presence('harin-ahead','Ha’Rin','I go ahead on the relief boat, with empty hands. They search me every time. This time they can search all they like.','copper_exchange',{inTurn:true}),
    presence('buoy','Cooperative buoy, by relay','Ventari Cooperative. Survivors at Tau Ceti. Do not salvage here. Some of this was people’s houses.','copper_exchange',{inTurn:true,when:{all:[{flag:'canon.karDeshDestroyed',equals:true},{not:{flag:'ch4.coopSurvivors',equals:'none'}}]}}),
    presence('registry','Cooperative buoy, by relay','This is the Ventari Cooperative, colony registry K-D-four-one-one. Our dock is open to all ships. This is the Ventari Cooperative…','copper_exchange',{inTurn:true,when:{all:[{flag:'canon.karDeshDestroyed',equals:true},{flag:'ch4.coopSurvivors',equals:'none'}]}}),
    flank?presence('darketh','Dar’Keth, resistance band','Human, I am Dar’Keth. Two years ago I flew with the raiders at Narn, and you stopped my ship without killing me. My mother still tells people about it. Follow me down the night side of the planet. The picket does not watch it.','narn'):
      presence('resistance','Narn resistance, by band','Picket’s doubled since the last run. Good luck. We mean it.','narn'),
    {id:'manifest',speaker:'Occupation Sentri',text:'Inbound ship, transmit manifest. Inbound ship, I am talking to you.',systemId:'narn',trigger:{kind:'scanWarning',group:'picket'}}],
  enter:[{type:'spawn',group:'picket',systemId:'narn',position:picketAt[radius].main,ships:[{hullId:'octurion',name:'Occupation cruiser',role:'customs-checkpoint',faction:'centauri',invulnerable:true,stock:0,credits:0},
    {hullId:'sentri',name:'Occupation Sentri',role:'customs-checkpoint',count,faction:'centauri',stock:0,credits:0}],hostile:false,formation:'screen'},
    {type:'spawn',group:'picket',join:true,systemId:'narn',position:picketAt[radius].inner,ships:[{hullId:'sentri',name:'Occupation Sentri',role:'customs-checkpoint',faction:'centauri',stock:0,credits:0}],hostile:false,formation:'loose'},
    ...(flank?[{type:'spawn',group:'darketh-guide',systemId:'narn',position:landmarkPoint('narn','gate',{across:-375,up:72,along:-512.2}),ships:[{hullId:'frazi',name:'Resistance Frazi',role:'support',faction:'narn'}],
      route:{destination:nightSide,speed:60,independent:true},hostile:false,formation:'loose'}]:[])],
  enterOnArrival:'narn',
  ...(flank&&{optional:{id:'night-side',label:'Follow Dar’Keth down the night side',navigateFirst:true,objective:{type:'travel',systemId:'narn',position:nightSide,radius:300}}}),
  objective:{type:'smuggle',cargo:'clinic-medicine',systemId:'narn',portId:'narn-port',mustAvoidDetection:true,detectorGroup:'picket',detectionRadius:radius,pursuitStartFactor:2,scannerLabel:'occupation picket'},
  onSuccess:'clinic',onFailure:'seized'
});

export const stagingLine={systemId:'sol',points:{hybrids:landmarkPoint('sol','gate',{across:-600,up:500,along:10300}),rear:landmarkPoint('sol','gate',{across:900,up:700,along:10900}),spine:landmarkPoint('sol','gate',{across:-1800,up:650,along:11000}),wing:landmarkPoint('sol','gate',{across:900,up:800,along:9900}),wing2:landmarkPoint('sol','gate',{across:-1200,up:900,along:10200}),wing3:landmarkPoint('sol','gate',{across:-900,up:900,along:9600})}};
// Proxima's rear screen, fleet line and rescue lane share the inner gate frame.
const proxima='proxima';
const proximaPoint=(across,up,along)=>landmarkPoint(proxima,'gate',{across,up,along});
export const proximaBlockade={systemId:proxima,points:{
  heracles:proximaPoint(1300,280,-2900),pollux:proximaPoint(-1050,450,-3550),
  nemesis:proximaPoint(-1550,150,-4150),vesta:proximaPoint(2060,450,-3550),
  juno:proximaPoint(960,640,-4230),furies:proximaPoint(2270,160,-4740),
  loyal:proximaPoint(1170,190,-2590),reinforcements:proximaPoint(-950,350,-3280),
  rescueAttackers:proximaPoint(1280,260,-3080),marrow:proximaPoint(920,120,-4200)
}};
const proximaFleet=proximaBlockade.points;
const rearScreen=proximaPoint(200,150,-1900);
const rescueStart=proximaPoint(-50,75,-1850),rescueEnd=proximaPoint(-100,75,-4200),alphaPod=proximaPoint(-58,75,-2500),earthforcePod=proximaPoint(-100,75,-3230);
// Mercy Bell flies at her own speed and stands still beside each pod until it is aboard (POD_HATCH seconds). `seconds` is the longest she waits, for a pod that was shot.
const POD_HATCH=5,podStop=(position,name,hail)=>({position,seconds:12,name,hail});
const alphaPods={groupDeparted:'alpha-pods'},earthforcePods={groupDeparted:'earthforce-pods'};
const fleetHail=(speaker,text)=>({speaker,text,systemId:proxima});
const proximaSpawn=(group,position,hullId,name,options={})=>{
  const {role='set-piece',faction='earth',count,tier,invulnerable,disabled,stock,credits,toughness,boardingRetry,sectorGuard,partsRecover,...orders}=options;
  return {type:'spawn',group,systemId:proxima,position,ships:[{
    hullId,name,role,faction,...(count&&{count}),...(tier&&{tier}),...(invulnerable&&{invulnerable}),
    ...(disabled&&{disabled}),...(stock!==undefined&&{stock}),...(credits!==undefined&&{credits}),
    ...(toughness&&{toughness}),...(boardingRetry&&{boardingRetry}),...(sectorGuard&&{sectorGuard}),...(partsRecover&&{partsRecover})
  }],formation:'line',...orders};
};
const omega=(group,name,orders={})=>proximaSpawn(group,proximaFleet[group],'omega',name,{invulnerable:true,...orders});
// A destroyer that fights: no pilot can sink her, but her parts can be silenced for a time.
const firingOmega=(group,name,orders={})=>omega(group,name,{hostile:true,awake:true,hold:true,attackGroup:'whitestars',partsRecover:45,...orders});
const whiteStars=(group,position,attackGroup)=>proximaSpawn(group,position,'white-star','White Star',{
  count:2,invulnerable:true,faction:'minbari',arrival:'vortex',attackGroup,hold:true
});
const loyalFighters=(group,position,options={})=>proximaSpawn(group,position,'starfury','Clark-loyal Starfury',{
  role:'attacker',count:2,tier:'green',hostile:true,...options
});
const depart=(...groups)=>({type:'release',groups,depart:true});
const holdFire=(...groups)=>({type:'ceaseFire',groups});
const launch=(...groups)=>({type:'release',groups});
const closeTo=(id,group,of,distance,effects,more={})=>({id,after:0,trigger:{kind:'range',group,of,distance},effects,...more});
export const marsJam={systemId:'sol',points:{
  wing:landmarkPoint('sol','mars',{across:-2000,up:600,along:5700}),
  lead:landmarkPoint('sol','mars',{across:-2300,up:520,along:6000}),
  third:landmarkPoint('sol','mars',{across:-1850,up:680,along:5800}),fury:landmarkPoint('sol','mars',{across:-5300,up:380,along:8800}),
  cutter:landmarkPoint('sol','mars',{across:-5650,up:240,along:8850}),
  secondBell:landmarkPoint('sol','mars',{across:-5180,up:240,along:9000}),longHandle:landmarkPoint('sol','mars',{across:-5800,up:400,along:9050})
}};
// The crane drivers of Air for Mars (side-mars-air), for a pilot who flew it: both boats, or one if the bomb was left in the crates.
const airFlown={completed:'side-mars-air'},airTold={all:[airFlown,{flag:'side.marsAir',equals:'told'}]},airDropped={all:[airFlown,{flag:'side.marsAir',equals:'dropped'}]};
// Three sectors on the gate-facing hemisphere. Relative radius and arc angle keep the separate fights clear of Earth.
const earth=systemBodies('sol').find(body=>body.id==='earth'),earthCenter=[earth.x,earth.y,earth.z];
const earthNormal=unit(earthCenter.map(x=>-x)),earthTangent=unit([earthNormal[2],0,-earthNormal[0]]);
const earthOrbit=(angle,altitude)=>along(earthCenter,[earthNormal,(earth.radius+altitude)*Math.cos(angle)],[earthTangent,(earth.radius+altitude)*Math.sin(angle)]);
const RAM_SPEED=42;
export const earthGrid={systemId:'sol',points:{
  approach:earthOrbit(0,3700),grid:earthOrbit(0,1300),alliance:earthOrbit(-.09,2660),localScreen:earthOrbit(.10,2320),
  west:earthOrbit(-.68,1380),westWing:earthOrbit(-.78,3060),westScreen:earthOrbit(-.69,2100),
  east:earthOrbit(.63,1320),eastWing:earthOrbit(.79,3000),northScreen:earthOrbit(.64,2100),
  // Aim through the platform. At RAM_SPEED the bow must still be short of it three seconds after the Apollo hits, when its reactor goes.
  final:earthOrbit(.47,1250),flagship:earthOrbit(.47,3300),ram:earthOrbit(.47,900),apollo:earthOrbit(.58,2700),ramWing:earthOrbit(.43,2000),ramSecond:earthOrbit(.52,2000)
}};
const gridPoints=earthGrid.points,platformGroups=['grid','grid-west','grid-east','grid-final'];
const gridAllies=['alliance','defectors','earth-screen','flagship'],gridEnemies=[...platformGroups,'grid-wing','west-screen','north-screen'];
const earthSpawn=(group,position,ships,options={})=>({type:'spawn',group,systemId:'sol',position,ships,formation:'line',...options});
const defencePlatforms=(group,position,name,count,attackGroup,guards={})=>earthSpawn(group,position,
  [{hullId:'grid-satellite',name,role:'platform',faction:'earth',count,noBoarding:true,...guards}],{hostile:true,attackGroup});
const earthFighter=(name,count=1,tier='standard')=>({hullId:'starfury',name,role:'support',faction:'earth',count,tier});
const ramPair=[{...earthFighter('Loyalist Starfury',2,'green'),role:'attacker',canDisable:false,sectorGuard:true}];
const reliefShips=(name,count)=>({hullId:'white-star',name,role:'support',faction:'minbari',count,tier:'veteran'});
const endgameSignal=(speaker,text)=>({speaker,text,systemId:'sol'});
const eventFired=id=>({eventFired:id});
const sectorDown=(id,group,text,effects=[])=>({id,after:0,trigger:{kind:'down',group},effects,when:eventFired('scorched-earth'),hail:endgameSignal('Fleet control',text)});
const clearGridAirspace=()=>[holdFire(...gridEnemies,...gridAllies,'apollo'),holdFire('ram-wing'),depart(...gridAllies,'grid-wing','west-screen','north-screen','ram-wing','apollo')];
const outwardSeconds=18,inwardSeconds=142;
// The canon that 4.5 sets on every exit, success or failure (chapter 5 reads the same history either way).
const canonEndgame=[flag('canon.earthLiberated',true),flag('canon.clarkDead',true),flag('canon.marcusDied',true)];
// Sheridan is taken between 4.3 and 4.4: it closes every ending of 4.3, won or lost. Who gave him up is the first scene of 4.4 (`taken`).
const sheridanTaken='\n\nWeeks later there is news from Mars. President Clark’s people have captured Sheridan. Ivanova is asking for you at Babylon 5.';
// The two reports that reach a pilot on the long way home from Sol (4.4).
const solNews=[presence('sheridan-free','Sheridan, by message','I’m out, Captain. Garibaldi, Franklin and Lyta walked into Clark’s prison and got me. When Garibaldi turned me in, he wasn’t himself. Bester, the Psi Corps telepath, got into his head and changed it, and he thought it was his own idea. Don’t hold it against him. Now, tell me how Susan is.','proxima')];
// A pilot whose 4.4 failed never flies home through those reports, so both failed endings tell the same news.
const sheridanFreed='\n\nMarcus Cole brought Commander Ivanova home critically wounded. The same day, Garibaldi, Franklin and the telepath Lyta got Sheridan out of Clark’s prison on Mars. Garibaldi had not been himself when he handed Sheridan over: Bester, a Psi Corps telepath, had got into his head and changed it, and Garibaldi believed it was all his own idea.';
const vigil=elapsed('marcus-vigil',35,[],{speaker:'Marcus, by message',text:'The Commander’s alive. The doctors keep using the word “critical”. The fleet will want me on a bridge when it leaves for Earth. Until then, I’m sitting with her.',systemId:'sol'},{when:{not:{flag:'canon.marcusDied',equals:true}}});
// The evacuation lane is an authored site at the planet's limb; the pacing sweep checks hostile spawns against it.
export const chapterFourMissions=[
  {
    id:'ch4-apotheosis',version:32,kind:'campaign',chapter:4,side:'narn',quietReturn:true,
    canon:{event:'The Vorlons destroy worlds touched by the Shadows and the Shadows strike back; the Vorlon ambassador is destroyed on Babylon 5',episode:'Falling Toward Apotheosis; The Long Night',year:2261},
    title:'4.1 · Falling Toward Apotheosis',
    contact:{name:'John Sheridan',role:'Babylon 5 commanding officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'John Sheridan',approach:'person'},
    premise:'The Vorlons have stopped pretending. Worlds the Shadows have touched are being burned, and a Narn cooperative world in Ventari is on the list.',
    brief:{job:'Reach the Ventari cooperative and cover its transports out of the system.',success:'At least one transport clears the jump gate.',failure:'All three transports are lost.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Ventari, a hold over the transport lane and a return to Babylon 5. 720 cr for each eligible pilot on success, and Narn regard if you help fill every bunk.',
    requirements:{resolved:['ch3-shadow-dancing'],minYear:2261,maxYear:2261,when:{not:{flag:'canon.ancientsDeparted',equals:true}}},
    start:'call',
    rewards:{credits:720,failureCredits:0,poolFrom:'Babylon 5 Command',
      pool:[{outfit:'regimePlating',grade:'Rare',odds:30},{outfit:'regimeMarines',grade:'Rare',odds:20},{outfit:'regimePlating',grade:'Unique',odds:25},{outfit:'railgun',grade:'Rare',odds:25}]},
    nodes:{
      call:{
        title:'Word about Ventari',
        instruction:'Dock at Babylon 5 and report to Command for the Ventari evacuation.',
        text:'Sheridan is back aboard Babylon 5. Report to Command for the Ventari evacuation.',
        // The Summoning (S4): Garibaldi is found and Sheridan walks back in. Both are in the station's venues again.
        enter:[flag('canon.captainAndChiefReturned',true)],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'order'
      },
      order:{
        title:'Children first',
        departLine:'Sheridan is already turning back to the map. “Children, then the sick, then everyone else. Don’t let them argue about it.”',
        text:'Sheridan is back from Z’ha’dum, the Shadows’ own world, where everyone thought he had died. Lorien stands beside him in Command, watching the Ventari survey on the wall. He is older than any people alive, and he came back with Sheridan. Garibaldi is back too. He was found in a life pod after two weeks, and he can’t remember where he was.\n\nSheridan: “The Vorlons were supposed to be on our side. Lorien says they’ve stopped pretending. They’re killing whole worlds now, anywhere their old enemies the Shadows have touched. Ventari is next and I can’t stop it.” He hands you a slate. “I can get people off. Children first, then the sick, then everyone else. That’s the list.”',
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
        title:'Do you warn the colony?',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “You came in here with news, pilot. If it’s about my people, I want to hear it before you go.”',
        text:[weighmasterAtWork,
          'The Vorlons are coming for Ventari. Sheridan sent me to get people out. Quill’s people already know where to board. Everyone else is still reporting for shift.',
          'Kel’Rosh can warn the whole cooperative over the shift channel. More families would make it onto the ships, and every looter listening would know where to find them. If I keep quiet, we’ll have an easier escort and empty bunks.',
          weighmasterQuestion].join('\n\n'),
        italicParagraphs:[1,2],
        objective:{type:'choice'},
        choices:[
          {id:'silent',label:'Keep silent, as Quill ordered',pull:'order',consequence:'Quill pays 240 cr. The relief office staff board and the shift goes on. Half the bunks fill. Kel’Rosh will count the empty ones and learn what you knew.',
            next:'cover',effects:[flag('ch4.colony','silent'),flag('ch4.coopSurvivors','half'),credits(240),remember('valens_relief_intermediary'),...wronged('narn','Kel’Rosh learned what you knew.')]},
          {id:'warn',label:'Warn the colony',pull:'ambition',consequence:'Every bunk fills. The noise will bring more looters, and Quill will know before you leave the dock.',
            next:'cover',effects:[flag('ch4.colony','warned'),flag('ch4.coopSurvivors','full'),remember('kel_rosh'),...favour('narn')]},
          leakDrill('ambition',' Quill will work out afterwards what you did.')
        ]
      },
      decideS:{
        title:'The beacon',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “You came in here with news, pilot. If it’s about my people, I want to hear it before you go.”',
        text:decideText+'\n\nThe cooperative’s distress beacon blinks on your board, broadcasting on every band.',
        objective:{type:'choice'},
        choices:[
          {id:'jam',label:'Jam the beacon, as Sorel ordered',pull:'ambition',consequence:'A quiet lane and fewer looters. The transports go out half full. 250 cr. Kel’Rosh’s logs will show who jammed the beacon.',
            next:'cover',effects:[flag('ch4.colony','jammed'),flag('ch4.coopSurvivors','half'),credits(250),remember('gorash_supply_broker'),...wronged('narn','Kel’Rosh’s logs show who jammed the beacon.')]},
          {id:'relay',label:'Pass the distress call on to other ships',pull:'order',consequence:'Two League freighters answer and take the overflow. So do more looters.',
            next:'cover',effects:[flag('ch4.colony','relayed'),flag('ch4.coopSurvivors','full'),remember('kel_rosh'),...favour('narn')]},
          leakDrill('order')
        ]
      },
      decideN:{
        title:'Sheridan’s list',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “You came in here with news, pilot. If it’s about my people, I want to hear it before you go.”',
        text:decideText+'\n\nFamilies are sitting on their bags along the dock. A man is waving a credit chit, asking for berths for his whole crew.',
        objective:{type:'choice'},
        choices:[
          {id:'list',label:'Board by Sheridan’s list',pull:'order',consequence:'The list boards in order, slowly. Every bunk fills, and the noise brings more looters.',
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
        events:[probeScan],
        objective:{type:'travel',systemId:'kar_desh_belt',position:liftLane,radius:1500},
        onSuccess:'gate'
      },
      gate:{
        title:'Hold the lane',
        instruction:'Keep the looters off the three transports until the last one jumps.',
        text:'Three transports are climbing from the lift to the gate, and they won’t wait for you. Keep the looters off them until the last one jumps.',
        alert:'If all three transports are lost, the evacuation fails.',
        enter:[...coopGroups.map(coopSpawn),
          {type:'spawn',group:'looters',systemId:'kar_desh_belt',position:landmarkPoint('kar_desh_belt','gate',{across:195,up:420,along:5130}),ships:looterShips(2),hostile:true,attackGroup:'coop-long-tare',escortGraceSeconds:15,formation:'loose'}],
        hails:[presence('long-tare-up','Kel’Rosh','Long Tare’s up. Three hundred and eleven aboard. Second Shift, stop arguing and close your hatch.','kar_desh_belt',{when:{not:halfEmpty}}),
          presence('long-tare-half','Kel’Rosh','Long Tare’s up. A hundred and fifty-five aboard, and half her bunks empty. Second Shift, stop arguing and close your hatch.','kar_desh_belt',{when:halfEmpty})],
        // The climb is two nodes: `gate` (0-30 s) and `burn` (30-134 s); each has a timeout past its wait so a failed node resolves. Group triggers read state, so
        // `burn` repeats the hand-offs without hails (an event whose condition already holds fires again on entry).
        events:[
          elapsed('contacts',1,[],{speaker:'Ventari traffic',text:'Escort, traffic. Two contacts off the belt, low, not squawking.',systemId:'kar_desh_belt'}),
          ...lineEvents()
        ],
        // One clock for both halves: it runs to the last jump, not to each node's own limit.
        objective:{type:'wait',seconds:30},clock:{seconds:134,label:'Debris reaches lane in'},timeout:60,
        failWhen:{all:coopGroups.map(group=>({groupDown:group}))},
        onSuccess:'burn',onFailure:'lost'
      },
      burn:{
        title:'Hold the lane',
        instruction:'Stay with the transports until the last one jumps.',
        instructions:[{when:{all:[eventFired('drive-out'),nightScaleFlying]},text:'Tow Night Scale to the gate: stay within 350 m of her, and keep the looters off.'},
          {when:{any:[{not:{groupDown:'looters'}},{all:[noisy,{not:{groupDown:'looters2'}}]}]},text:'Keep the looters off the transports until the last one jumps.'}],
        text:'Something has come out of nowhere above Ventari. Stay with the transports until the last one jumps.',
        alert:'If all three transports are lost, the evacuation fails.',
        enter:[{type:'spawn',group:'pk',systemId:'kar_desh_belt',position:pkArrive,arrival:'vortex',ships:[{hullId:'vorlon-planet-killer',name:'Vorlon planet-killer',role:'set-piece',invulnerable:true,faction:'vorlon'}],
          route:{destination:pkStation,speed:32,independent:true},hostile:false,formation:'loose'}],
        nameTags:['pk'],
        hails:[
          // A hail of its own: the hand-off event above never fires once the looters are down, and the line must play either way.
          presence('long-tare-through','Kel’Rosh','Long Tare’s through.','kar_desh_belt',{when:{groupDeparted:'coop-long-tare'}}),
          presence('second-shift-through','Kel’Rosh','Second Shift’s through. That leaves Night Scale. I’ll wait for her.','kar_desh_belt',{when:{all:[{groupDeparted:'coop-second-shift'},nightScaleFlying]}})],
        events:[
          // One look at it, named, before the drive dies. Kel’Rosh waits until the traffic desk has been heard.
          elapsed('pk-arrive',1,[],{...pkArrives,logOnly:true},{beat:{camera:'frame',focus:'pk',from:pkSeenFrom,label:true,seconds:5,cue:'critical',line:{speaker:pkArrives.speaker,text:pkArrives.text}}}),
          elapsed('pk-climb',8,[],{speaker:'Kel’Rosh',text:'Keep climbing. Don’t look at it. Climb.',systemId:'kar_desh_belt'}),
          ...lineEvents({nightScaleHail:{speaker:'Kel’Rosh',text:'Night Scale’s through. That’s the last of them.',systemId:'kar_desh_belt'}}),
          elapsed('looters-two',20,[{type:'spawn',group:'looters2',systemId:'kar_desh_belt',position:landmarkPoint('kar_desh_belt','gate',{across:-1400,up:900,along:6600}),ships:looterShips(2),hostile:true,attackGroup:'coop-night-scale',escortGraceSeconds:15,formation:'loose'}],
            {speaker:'Ventari traffic',text:'Two more. They heard the beacon too.',systemId:'kar_desh_belt'},{when:noisy}),
          // The charge is the warning: traffic calls it, the client shows the strike alert and the planet's bearing, and the planet breaks 18 s later.
          elapsed('strike',50,[{type:'bodyStrike',systemId:'kar_desh_belt',kind:'shatter',by:'pk',chargeSeconds:14,flag:'canon.karDeshDestroyed'}],
            {speaker:'Ventari traffic',text:'It’s stopped over the planet. It’s lighting up. All transports, burn for the gate and don’t look back.',systemId:'kar_desh_belt'}),
          // The last transport's drive dies. She moves only under tow (ward-tow.mjs says her two lines) and is lost with Ventari if nobody brings her to the gate.
          elapsed('drive-out',12,[nightScaleTow],{speaker:'Kel’Rosh',text:'Night Scale’s stopped. The drive’s gone. Pilot, fly in close and tow her to the gate. She can’t move without you.',systemId:'kar_desh_belt',urgent:true},{when:nightScaleFlying}),
          {id:'line-on',after:12,trigger:{kind:'proximity',group:nightScale,distance:350},when:eventFired('drive-out'),effects:[]},
          elapsed('light-behind',15,[],{speaker:coopNames[nightScale],text:'There’s a light on the windows. I’ve told them all to look at the floor.',systemId:'kar_desh_belt'},
            {following:'line-on',unless:'ventari-breaks',when:{all:[eventFired('strike'),nightScaleFlying]}}),
          // Ventari breaks at 64 s; nobody speaks of the light after that. The next line is true on the line or off it, and splits the quiet before she jumps.
          elapsed('ventari-breaks',64,[],null),
          elapsed('light-gone',79,[],{speaker:coopNames[nightScale],text:'The light’s stopped. I can’t find Ventari on the plot. I keep looking for it.',systemId:'kar_desh_belt'},{when:nightScaleFlying}),
          // The clock is out. A ship still under her own power flies on; one without a drive is lost.
          elapsed('debris',104,[],null),
          elapsed('left-behind',104,[{type:'cripple',group:nightScale,fatal:true},flag('ch4.coopSurvivors','half')],null,{when:nightScaleFlying})
        ],
        objective:{type:'wait',seconds:84,until:{any:[{all:coopGroups.map(group=>flying(group).not)},eventFired('debris')]}},clock:{seconds:104,label:'Debris reaches lane in'},timeout:114,
        failWhen:{all:coopGroups.map(group=>({groupDown:group}))},
        onSuccess:'strike',onFailure:'lost'
      },
      strike:{
        title:'Ventari is gone',nameTags:['pk'],
        instruction:'Stay clear until the thing that destroyed Ventari has gone.',
        text:'The thing that killed Ventari turns, slowly, opens a hole in space, and goes.',
        // It goes near the end of the step, so nobody waits for a ship that has already gone. His count comes a few seconds in: his line as she jumps is read first.
        events:[elapsed('pk-goes',12,[{type:'jumpOut',group:'pk'}],null),elapsed('count',6,[],{speaker:'Kel’Rosh',text:'…two hundred and six. Two hundred and six on Night Scale.',systemId:'kar_desh_belt'},{when:{not:{any:[halfEmpty,{groupDown:'coop-night-scale'}]}}}),
          elapsed('count-half',6,[],{speaker:'Kel’Rosh',text:'…a hundred and three. A hundred and three on Night Scale.',systemId:'kar_desh_belt'},{when:{all:[halfEmpty,{not:{groupDown:'coop-night-scale'}}]}}),
          elapsed('count-lost',6,[],{speaker:'Kel’Rosh',text:'We’ve lost Night Scale. Two hundred and six. I weighed their bags myself.',systemId:'kar_desh_belt'},{when:{all:[{not:halfEmpty},{groupDown:'coop-night-scale'}]}}),
          elapsed('count-lost-half',6,[],{speaker:'Kel’Rosh',text:'We’ve lost Night Scale. A hundred and three. I weighed their bags myself.',systemId:'kar_desh_belt'},{when:{all:[halfEmpty,{groupDown:'coop-night-scale'}]}})],
        objective:{type:'wait',seconds:20},
        onSuccess:'home'
      },
      home:{
        title:'Home',
        instruction:'Jump to Epsilon and dock at Babylon 5 for the passenger count.',
        text:'The relief cutters are meeting the transports at Tau Ceti. Take the gate course to Epsilon and dock at Babylon 5 for the passenger count.',
        events:[elapsed('kel-rosh-leaves',12,[],{speaker:'Kel’Rosh',text:'I got off on the last cutter, pilot. I left the scale behind. I brought the list of everybody who got aboard.',systemId:'kar_desh_belt'},{when:{not:{flag:'ch4.colony',equals:'silent'}}}),
          elapsed('kel-rosh-knows',12,[],{speaker:'Kel’Rosh',text:'I got off on the last cutter, pilot. I counted the empty bunks on the way. You stood at my scale, and you knew what was coming, and you said nothing.',systemId:'kar_desh_belt'},{when:{flag:'ch4.colony',equals:'silent'}}),
          elapsed('station-stands',25,[],{speaker:'Kel’Rosh',text:'The station’s still up. It’ll take your ore and give you a berth. Nobody who worked there is going to sleep in it.',systemId:'kar_desh_belt'})],
        // The messages come on the way, at Tau Ceti and New Harbor, so the flight home is not empty.
        hails:[presence('kessa','Kessa Dorn, by relay','My cutters met your transports at Tau Ceti. We’ve got blankets. We’ve got not enough blankets.','wayfarer',{when:anyOf('side.elder',['custom','passage'])}),
          presence('cutters','Tau Ceti relief control','Your transports are alongside. We’re counting heads as they come down the ramps. The station will have the list when you dock.','wayfarer',{when:{not:anyOf('side.elder',['custom','passage'])}}),
          presence('quill-silent','Neris Quill, by message','The Vorlons have destroyed Ventari. You didn’t warn the colony, as we agreed, and you’ve been paid. You never asked me how many people were still down there.','new_harbor',{when:{flag:'ch4.colony',equals:'silent'}}),
          presence('quill-warned','Neris Quill, by message','The Vorlons have destroyed Ventari, Captain. I told you not to warn the colony, and you warned them. I won’t forget it.','new_harbor',{when:{flag:'ch4.colony',equals:'warned'}}),
          presence('quill-drill','Neris Quill, by message','Ventari is gone. I’m told that the whole colony had walked to the ships for a leak drill. There was no leak, Captain. You found a way to warn them.','new_harbor',{when:{all:[{compact:'vorlon'},{flag:'ch4.colony',equals:'drill'}]}}),
          presence('sorel','Hadrik Sorel, by message','The Vorlons have burned a whole world. Nobody’s going to call them the good side now. That suits my employers.','new_harbor',{when:{all:[{compact:'shadow'},{not:{flag:'ch3.blackGlassLost',equals:true}}]}}),
          presence('relay','Gorash relay','Recorded message from Hadrik Sorel. The Ventari job is finished. Go home and wait to be called.','new_harbor',{when:{all:[{compact:'shadow'},{flag:'ch3.blackGlassLost',equals:true}]}}),
          presence('sheridan','Sheridan, by message','Captain, I hear you got people off that colony. I don’t need to know how right now. Just get them home safe.','new_harbor',{when:{any:[anyOf('ch4.colony',['listed','paying']),{all:[{flag:'ch4.colony',equals:'drill'},{not:{compact:'vorlon'}},{not:{compact:'shadow'}}]}]}})],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'count'
      },
      count:{
        title:'The count',at:at('epsilon','station'),
        departLine:'The dock clerk is still reading the Tau Ceti manifest when you go. She doesn’t look up from the names.',
        text:'The Tau Ceti relief manifest is on the dock board. Somebody has written the transports’ names above it by hand.',
        // One line for each ship, so the count is right whoever was left on the dock and whichever ship was lost: 800 with every bunk full, 400 with half.
        voices:[...landed('coop-long-tare','Manifest, Long Tare','Three hundred and eleven','A hundred and fifty-five'),
          ...landed('coop-second-shift','Manifest, Second Shift','Two hundred and eighty-three','A hundred and forty-two'),
          ...landed(nightScale,'Manifest, Night Scale','Two hundred and six','A hundred and three')],
        objective:{type:'choice'},
        choices:[continueTo('count','success','Read the manifest','See who landed.',{epilogue:'Ventari is gone. The transports that cleared the gate reached Tau Ceti with everyone they carried.'})]
      },
      lost:{
        title:'None of them cleared the belt',
        text:'None of the transports cleared the belt. The cooperative’s beacon is still calling.',
        objective:{type:'choice'},
        choices:[continueTo('lost','failure','Go home','No fee.',{effects:[flag('ch4.coopSurvivors','none')],
          epilogue:'None of the transports cleared the belt. The cooperative’s beacon kept calling after there was nobody left to answer it.'})]
      }
    }
  },
  {
    id:'ch4-long-night',version:26,kind:'arc',chapter:4,side:'narn',
    canon:{event:'Emperor Cartagia dies on Narn, where he has come to watch G’Kar executed; the occupation forces withdraw and Narn is free',episode:'The Long Night',year:2261},
    title:'The Long Night',
    contact:{name:'Ha’Rin',role:'Clinic organiser',systemId:'copper_exchange',portId:'copper_exchange-port'},
    offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Ha’Rin',approach:'bar'},
    premise:'The occupation has banned the clinic’s medicine on Narn. Ha’Rin has a crate at Mokafa and needs it on the ground.',
    brief:{job:'Get the clinic’s medicine down to Narn without being stopped.',success:'The crate reaches the clinic.',failure:'The crate is seized.',
      risks:['cargo-inspection','legal-exposure','war-lane','lasting-choices','faction-standing']},
    stakes:'Five jumps by the gate course through Ventari and Quadrant 14, a run past a scan picket, and a call to make at Narn. 760 cr for each eligible pilot on success.',
    requirements:{resolved:['ch4-apotheosis'],minYear:2261,maxYear:2261,when:{all:[{not:{flag:'canon.narnFreed',equals:true}},{not:{flag:'canon.ancientsDeparted',equals:true}}]}},
    start:'crates',
    rewards:{credits:760,failureCredits:0,poolFrom:'Ha’Rin',
      pool:[{hull:'frazi',odds:30},{outfit:'heavyLauncher',grade:'Unique',odds:70}]},
    nodes:{
      crates:{
        title:'One crate',at:at('copper_exchange','copper_exchange-port'),
        departLine:'Ha’Rin takes her boots off the crate. “You’re leaving without it, Captain. The clinic can’t get this medicine any other way.”',
        text:'Ha’Rin has a crate under the canteen table and her boots on it.\n\nHa’Rin: “Antibiotics, burn gel, one crate. The occupation banned all of it for the clinic last month.” She lowers her voice. “And their Emperor is on Narn. Cartagia. The guards drop their voices when they say his name, and they’re on his side. He’s come to watch them kill G’Kar. They caught G’Kar while he was out looking for Garibaldi, who’d gone missing. So every patrol they own is awake.”',
        voices:[{speaker:'Ha’Rin',text:'We’re still open. Just.',when:{flag:'ch2.clinicOpen',equals:true}},
          {speaker:'Ha’Rin',text:'We’re in a cellar now. It’s dry, mostly.',when:{not:{flag:'ch2.clinicOpen',equals:true}}},
          {speaker:'Ha’Rin',text:'You smuggled a crate past the Centauri for me once. This is the same job.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[continueTo('load','picket','Load the crate','The crate of clinic medicine goes into your hold.',{effects:[cargo('clinic-medicine','Clinic medicine',{contraband:true,inspection:'patrol'})]})],
        branches:[
          {when:{all:[{not:{flag:'secret.ch2.deserterSpared',equals:true}},{flag:'ch2.lane',equals:'warLane'}]},next:'picketWatchedFiled'},
          {when:{not:{flag:'secret.ch2.deserterSpared',equals:true}},next:'picketWatched'},
          {when:{flag:'ch2.lane',equals:'warLane'},next:'picketFiled'}]
      },
      // The night side is open when Dar'Keth lives (two Sentri, his marker); a third Sentri watches it otherwise. A war-lane hull is on file,
      // so the picket scans it from 800 m instead of 600 m.
      picket:picketNode({count:2,radius:600,flank:true}),
      picketFiled:picketNode({count:2,radius:800,flank:true}),
      picketWatched:picketNode({count:3,radius:600,flank:false}),
      picketWatchedFiled:picketNode({count:3,radius:800,flank:false}),
      clinic:{
        title:'The back room',at:at('narn','narn-port'),
        departLine:'Ha’Rin doesn’t look round. “Go and see, Captain. I want somebody I trust to tell me it’s true.”',
        enter:[{type:'maneuver',group:'picket',destination:picketLeaves,speed:140}],
        text:'Ha’Rin checks the crate twice. Someone runs past the door shouting in Narn. Then someone else.\n\nHa’Rin: “What is that? What’s—” She stops and listens. “Cartagia. They’re saying the Emperor’s dead. He came here to watch G’Kar die, and he’s dead.”',
        // What the anchorage did with Ta’Ren’s news (content/systems/word/ch4.mjs, gkar-in-chains). One person was told, so only one can apply.
        voices:[{speaker:'Ha’Rin',text:'They brought me eleven people from the anchorage this morning. They’d stopped work for G’Kar, and the guards beat them. They keep asking me if it did any good.',when:{wordTold:{id:'gkar-in-chains',to:'Keth’Var'}}},
          {speaker:'Ha’Rin',text:'The anchorage hasn’t sent me anyone today. Mar’Tesh told people about G’Kar a few at a time, and nobody ran at the guards.',when:{all:[{wordTold:{id:'gkar-in-chains',to:'Mar’Tesh'}},{not:{wordTold:{id:'gkar-in-chains',to:'Keth’Var'}}}]}}],
        objective:{type:'choice'},
        choices:[continueTo('look','undock','Go and look','Undock into Narn orbit.',{effects:[remember('ha_rin')]})]
      },
      // The news and the Frazi wait for a pilot who is out there to hear and see them.
      undock:{
        title:'Go and look',
        instruction:'Undock into Narn orbit.',
        text:'Undock into Narn orbit.',
        objective:{type:'travel',systemId:'narn',position:landmarkPoint('narn','narn-port'),radius:2500},
        onSuccess:'rising'
      },
      rising:{
        title:'Narn traffic control',
        instruction:'Hold in orbit over Narn and listen to the channel.',
        text:'The picket stops scanning. Then it turns and goes home. Hold in Narn orbit and listen.',
        enter:[flag('canon.narnFreed',true),
          {type:'spawn',group:'narn-rising',systemId:'narn',position:pastPicket(-121,-200,-435),ships:[{hullId:'frazi',name:'Narn Frazi',role:'support',count:3,faction:'narn'}],route:{destination:pastPicket(-250,1300,-380),speed:45,independent:true},hostile:false,formation:'loose'}],
        // The occupation leaves before the pilot's eyes. Seen from the gate's side, with Narn behind them: the shot is there first, then the ships turn and go.
        events:[elapsed('control',3,[],{...narnControl,logOnly:true},{beat:{camera:'frame',systemId:'narn',position:picketLeaves,radius:300,from:[-.4,.12,-.9],seconds:10,cue:'triumph',line:{speaker:narnControl.speaker,text:narnControl.text}}}),
          elapsed('picket-goes',5,[{type:'release',groups:['picket'],depart:true}],null),
          elapsed('again',14,[],{speaker:'Narn traffic control',text:'Say it again for the log. This is Narn traffic control.',systemId:'narn'}),
          elapsed('frazi',19,[],{speaker:'Narn Frazi',text:'Frazi wing, climbing. Nobody’s stopping us. Nobody’s even asking.',systemId:'narn'})],
        objective:{type:'wait',seconds:25},
        onSuccess:'stranded'
      },
      stranded:{
        title:'Pale Coin',
        instruction:'Reach Pale Coin before the Narn Frazi fire on it. Come alongside, slow down and board it.',
        text:'A Centauri shuttle is drifting four kilometres off the port with its drive out. Three Narn Frazi are circling it, closer each time. They won’t fire with you alongside. Get there first, slow down and board it.',
        enter:[{type:'spawn',group:'shuttle',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:2800,up:268,along:2860}),ships:[{hullId:'cargo',name:'Centauri shuttle Pale Coin',role:'freighter',faction:'centauri',disabled:true,boardingRetry:true}],hostile:false,formation:'loose'},
          {type:'spawn',group:'coin-watch',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:2380,up:300,along:2440}),ships:[{hullId:'frazi',name:'Narn Frazi',role:'support',count:3,faction:'narn'}],hostile:false,attackGroup:'shuttle',afterTargets:'circle',closesIn:{from:600,to:120,seconds:120},formation:'loose'}],
        // The race: they close in and fire at the end of the clock, unless a pilot has come alongside.
        events:[elapsed('coin-circled',1,[],null,{beat:{camera:'frame',focus:'shuttle',with:['coin-watch'],from:'side',seconds:5,label:true,cue:'critical',line:null}}),
          elapsed('pale-coin-case',25,[],{speaker:'Pale Coin',text:'There is a case aboard. Records. If they board me first, it goes out the airlock and so do I.',systemId:'narn'}),
          elapsed('pale-coin-hatch',50,[],{speaker:'Pale Coin',text:'The hatch is on the dorsal side. It sticks. Kick it.',systemId:'narn'}),
          elapsed('pale-coin-frazi',80,[],{speaker:'Pale Coin',text:'One of the Frazi just went past close enough to read my name. Please. I can see your running lights.',systemId:'narn'}),
          {id:'alongside',after:0,trigger:{kind:'proximity',group:'shuttle',distance:1000},effects:[]},
          elapsed('frazi-warn',115,[],{speaker:'Narn Frazi',text:'Centauri shuttle, this is Frazi wing. Shuttles like yours took our families to the labour camps. There is nobody left at Narn to stop us.',systemId:'narn'},{unless:'alongside'}),
          elapsed('coin-lost',145,[{type:'cripple',group:'shuttle',by:'coin-watch',fatal:true}],null,{unless:'alongside'}),
          // The pilot is there and doesn't board: he brings himself, so the next scene has him aboard however it began.
          elapsed('pale-coin-crosses',138,[],{speaker:'Pale Coin',text:'You are close enough, so I am coming to you. I have a spacesuit, and I have the case with the records.',systemId:'narn',urgent:true},{when:eventFired('alongside')})],
        hails:[presence('pale-coin','Pale Coin','You! The human ship! My drive is gone and those Frazi are not here to help me. I have a family on Centauri Prime. I have money.','narn')],
        objective:{type:'board',group:'shuttle',rescue:true},
        clock:{seconds:145,label:'The Frazi fire in'},timeout:150,onSuccess:'registry',onFailure:'clinicOnly',
        // With a pilot alongside the shuttle is still whole when the boarding window closes, and he crosses by himself.
        failureBranches:[{cause:'timeout',when:{groupDisabled:'shuttle'},next:'registry'}]
      },
      clinicOnly:{
        title:'The names we have',
        text:'Ha’Rin lays the clinic receipt on the table. Beside it is a sheet of paper headed “Missing”. There are only three names on it.\n\nHa’Rin: “We lost Pale Coin. Whatever was in that case went with her.” She uncaps her pen. “These three had family at the clinic today. I’ll start with them.”',
        objective:{type:'choice'},
        choices:[continueTo('done','success','File the clinic receipt','The medicine reached the clinic. The registry was lost.',{epilogue:'Narn is free. The clinic got its medicine. With the registry lost aboard Pale Coin, families began putting the list together one name at a time.'})]
      },
      // He rode over with the pilot. The talk waits until the ship is docked, so it has the scene to itself.
      registry:{
        title:'The registrar',at:at('narn','narn-port'),speaker:{name:'Registrar Vasca',role:'Centauri registry clerk',channel:'aboard'},
        departLine:'Vasca is strapped into the seat behind yours, the case on his knees. “Captain? You haven’t said where you’re taking me.”',
        text:'You are docked at the anchorage with the hatch shut. A thin Centauri in a clerk’s coat, hair half pinned up, holds a data case as if it might bite.\n\nRegistrar Vasca: “Every Narn sent to the labour camps. Names, camps, dates. It’s all in here.” He doesn’t let go of it. “If they take me, they take this too. If you fly me to the Centauri line, I’ll pay you well and they’ll get it someday. Probably.”',
        voices:[{speaker:'Vir Cotto, on a borrowed channel',text:'Captain? It’s, um. It’s Vir. Please don’t ask where I am. There’s a clerk with you. Vasca. He wrote it all down, what we did, and he never stopped it, and I know that. I know. Only there’s been enough of it today. If he could just… live. That’s all. If one person could.'},
          {speaker:'Dar’Keth',text:'The Centauri took my brother to a labour camp. That case can tell me which one.',when:{flag:'secret.ch2.deserterSpared',equals:true}}],
        objective:{type:'choice'},
        choices:[
          {id:'council',label:'Hand him and his registry to the Narn council',pull:'order',consequence:'The registry starts finding people. Vir asked for Vasca’s life, but what happens to him is Narn business. Centauri Prime will hear who handed him over.',
            next:'council',effects:[flag('ch4.longNight','council'),remember('ha_rin'),...greatFavour('narn','centauri','Centauri Prime heard who handed Vasca over.')]},
          {id:'fee',label:'Take his fee and fly him to the Centauri line',pull:'ambition',consequence:'Vasca lives, as Vir asked. The registry goes to Centauri Prime with him. 200 cr. The Narn council will know who took it away.',
            next:'lineRun',effects:[flag('ch4.longNight','fee'),credits(200),remember('tullio_vasca'),...greatFavour('centauri','narn','The Narn council knows who took the registry away.')]}
        ]
      },
      council:{
        title:'The council',radio:'clear',
        instruction:'Land on the planet Narn, not at the anchorage in orbit. The council is meeting there.',
        text:'Take Vasca and his case down to Narn. The council is meeting in the open, in a square in the old city. Land beside it, on the planet, not at the anchorage in orbit.',
        objective:{type:'dock',systemId:'narn',portId:'narn-surface'},
        onSuccess:'councilEnd'
      },
      councilEnd:{
        title:'Read aloud',at:at('narn','narn-surface'),
        departLine:'Somebody at the council table has started reading names. You can still hear it at your ramp.',
        text:'Two council guards lead Vasca away, not roughly. Ha’Rin sets the case on a table in the square.\n\nHa’Rin: “This morning they offered G’Kar the old throne. He told them no. So we do it this way, with a table and a list. We’ll start with the camps nearest home. Then the rest.”',
        objective:{type:'choice'},
        choices:[continueTo('done','success','Leave them to it','The crate reached the clinic.',{epilogue:'Narn is free. The occupation went home in the night, and the clinic got its crate. The council read the registry aloud for three days.'})]
      },
      lineRun:{
        title:'The Centauri line',radio:'clear',
        instruction:'Fly Vasca to the marker by the Narn jumpgate, where a Centauri transport is waiting.',
        text:'Fly Vasca to the Narn jump gate. A Centauri transport is holding just inside it for whoever got out.',
        enter:[{type:'spawn',group:'line-transport',systemId:'narn',position:lineTransport,ships:[{hullId:'bulk-freighter',name:'Centauri transport',role:'set-piece',faction:'centauri',invulnerable:true}],hostile:false,formation:'loose'}],
        objective:{type:'travel',systemId:'narn',position:lineTransport,radius:800},
        onSuccess:'lineEnd'
      },
      lineEnd:{
        title:'Vasca goes home',stays:['line-transport'],
        text:'Vasca crosses to the Centauri transport with the case under his coat. He pays you at the hatch and counts it twice.',
        objective:{type:'choice'},
        choices:[continueTo('done','success','Turn for home','The crate reached the clinic.',{epilogue:'Narn is free. The occupation went home in the night, and the clinic got its crate. Vasca is on Centauri Prime. So is the list.'})]
      },
      seized:{
        title:'The picket took the crate',
        text:'The picket matched your manifest and took the crate off you at the anchorage.\n\nBefore the paperwork is done, the port comms fill up with shouting. The Centauri Emperor is dead, and the picket has been called home.',
        // The Emperor dies on Narn whoever carried the medicine: losing the crate doesn't keep a world occupied.
        enter:[flag('canon.narnFreed',true)],
        objective:{type:'choice'},
        choices:[continueTo('seized','failure','Tell Ha’Rin','No fee.',{epilogue:'The picket took the crate. By morning the occupation had gone home and Narn was free. The clinic made do.'})]
      }
    }
  },
  intoTheFire,
  {
    id:'side-proxima',version:33,kind:'campaign',chapter:4,sideHelp:'holds',// Proxima's own patrols saved Mercy Bell for a pilot who never fired
    canon:{event:'Sheridan breaks the blockade of Proxima III; a White Star collides with the Pollux; surviving destroyers choose their course; Ivanova announces the liberation',episode:'No Surrender, No Retreat',year:2261},
    title:'4.3 · No Surrender, No Retreat',
    contact:{name:'Susan Ivanova',role:'Babylon 5 executive officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Susan Ivanova',approach:'person'},
    premise:'Clark has shut off food and water to Proxima III. Sheridan is taking the White Stars in, and Ivanova wants you on the rear screen.',
    brief:{job:'Fly rear screen with Alpha Wing, then escort the rescue cutter at Proxima.',success:'The cutter makes a pickup and clears the fight. Dock at Proxima.',failure:'The rear screen isn’t clear in time, the cutter is lost, or nobody is recovered.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Four jumps to Proxima, a fleet engagement and a rescue run. 600 cr for each eligible pilot on success. How the fight ends decides Earth’s regard. 100 cr more for shooting out the launchers of the destroyer Heracles.',
    requirements:{resolved:['ch4-into-the-fire'],minYear:2261,maxYear:2261},
    start:'call',
    rewards:{credits:600,failureCredits:0,gearWhen:{flag:'side.proxima',equals:'prize'},poolFrom:'a captured ship’s armory',
      pool:[{outfit:'gridTurret',grade:'Rare',odds:35},{outfit:'lumenTurret',grade:'Rare',odds:30},{outfit:'gridTurret',grade:'Unique',odds:15},{outfit:'defenseLaser',grade:'Rare',odds:20}]},
    nodes:{
      call:{
        title:'The blockade of Proxima',at:at('epsilon','station'),
        departLine:'Ivanova looks up from her console. “That was a question, Civilian. Proxima. Yes or no.”',
        text:'President Clark’s censors decide what Earth hears, so Babylon 5 has begun its own news broadcast, the Voice of the Resistance. The screen by the Command door is repeating the first one. On it, Ivanova speaks to Clark: “You can kill us, you can bomb our colonies, destroy our ships, murder innocent civilians, but you cannot kill the truth.”\n\nMichael Garibaldi won’t be flying with you. He resigned as head of security soon after the Shadow War. Then he went on Earth’s news to say that people treat Sheridan like a god, hit him in front of a crowd, and left for a job on Mars.\n\nInside, Ivanova pushes a blockade plot across her console. Six Earthforce transponders sit between Proxima III and its jumpgate.\n\nIvanova: “The Shadow War is over. Apparently nobody told President Clark that was our cue to stop killing people. Proxima is running out of food and water. Ten thousand people tried to get out on refugee ships. His destroyers killed them.\n\n“Sheridan is taking back Earth. He starts at Proxima. Civilian, fly rear screen with Alpha Wing. Clear the loyalist fighters off the White Stars’ backs. When the rescue cutter launches, you’re its cover. Get it in to the pods and out again. I want names from both sides on the list of people we bring home.”',
        // Conflicts of Interest (S4): Garibaldi works on Mars from here on, and is in no venue until Earth is free.
        enter:[flag('canon.garibaldiOnMars',true)],
        objective:{type:'choice'},
        choices:[continueTo('go','blockade','Fly to Proxima','Take the gate course to Proxima and join Alpha on the rear screen.')]
      },
      blockade:{
        title:'Rear screen with Alpha',
        instruction:'Stay inside the marked screen at Proxima and shoot down the Starfurys from Heracles.',
        text:'Fly to the rear screen at Proxima. On Sheridan’s order, stop the Starfurys launching from Heracles. The White Stars have the destroyers. Stay inside the marked screen and do your share of the shooting. The rescue cutter can wait 3 minutes 40 seconds for you, counted from your arrival. Then she goes in with somebody else.\n\nYou can’t sink a destroyer, but you can silence one. Shoot out Heracles’ launchers and the White Stars will close in on her. With a destroyer targeted, the apostrophe key steps through its parts.',
        alert:'Shoot Clark-loyal Starfurys inside the marked screen before the cutter’s time runs out. Drawing their fire counts too, but you have to hit something. Bonus: shoot out Heracles’ launchers before she surrenders for 100 cr.',
        enterOnArrival:'proxima',
        // Narn is free by the end of 4.2 on every route; this is the word of it for a pilot who never flew The Long Night. Every course to Proxima passes Vega.
        hails:[presence('company','Ivanova, Babylon 5 command','Go, Civilian. Alpha would appreciate some company that shoots back.','epsilon'),
          presence('narn-free','Narn, open band','This is Narn, on every band. The Centauri have gone. Their Emperor, Cartagia, died here, on our world, and his soldiers went home. If you have a Narn aboard, wake them and tell them. We are free.','meridian_spur')],
        enter:[
          whiteStars('whitestars',proximaPoint(2680,345,-2240),'heracles'),
          firingOmega('heracles','EAS Heracles',{anchored:true}),
          firingOmega('pollux','EAS Pollux',{anchored:true}),
          firingOmega('nemesis','EAS Nemesis'),
          firingOmega('vesta','EAS Vesta'),
          omega('juno','EAS Juno',{hold:true}),omega('furies','EAS Furies',{hold:true})
        ],
        events:[
          elapsed('flank-arrival',5,[whiteStars('whitestars-flank',proximaPoint(-2800,420,-3820),'pollux')]),
          elapsed('stand-down-hail',11,[],fleetHail('Sheridan, fleet channel','Earthforce destroyers, clear the Proxima lane. You can leave with your crews and your ships. Open fire and we will answer.')),
          elapsed('heracles-opens-fire',17,[launch('heracles')],fleetHail('Alpha 7','Heracles is firing. I have contacts warming up in her bays.')),
          elapsed('fleet-returns-fire',19,[
            launch('whitestars','whitestars-flank','pollux','nemesis','vesta'),
            {type:'retarget',group:'nemesis',attackGroup:'whitestars-flank'},
            loyalFighters('loyal',proximaFleet.loyal,{carrierGroup:'heracles'}),
            proximaSpawn('alpha',proximaPoint(0,120,-1550),'starfury','Alpha 7',{invulnerable:true,attackGroup:'loyal',afterTargets:'stay'})
          ],
            fleetHail('Sheridan, fleet channel','Return fire. Alpha, keep the rear clear. Civilian, stay with them.')),
          elapsed('pollux-launch',26,[loyalFighters('loyal-reinforcements',proximaFleet.reinforcements,{carrierGroup:'pollux',attackGroup:'alpha',awake:true})],
            fleetHail('Alpha 7','Second launch from Pollux. Take the Starfurys first. If you get a clean run at Heracles, go for her launchers.')),
          {id:'heracles-silenced',after:0,trigger:{kind:'partOut',group:'heracles',part:'launchers'},
            effects:[{type:'retarget',group:'whitestars',attackGroup:'heracles',combatStandoff:400}],
            hail:fleetHail('Sheridan, fleet channel','Heracles’ launchers are out. That was the civilian. White Stars, get in close while she can’t answer.')},
          {id:'alpha-turns',after:26,unless:'pollux-impact',trigger:{kind:'down',group:'loyal'},
            effects:[{type:'retarget',group:'alpha',attackGroup:'loyal-reinforcements'}]},
          // Alpha leaves a fighter he has worn down to the pilot (SUPPORT_FINISH_FLOOR), and says so once the destroyers have had their say.
          {id:'alpha-spares',after:60,unless:'first-wing-down',trigger:{kind:'hull',group:'loyal',fraction:.35},effects:[],
            hail:fleetHail('Alpha 7','He’s hurt and he’s yours, Civilian. Finish him before his shield comes back.')},
          elapsed('furies-neutral',31,[],fleetHail('Sheridan, fleet channel','Furies is holding her fire. Give her plenty of room.')),
          elapsed('collision-approach',33,[proximaSpawn('whitestar-hit',proximaPoint(-2300,450,-3550),'white-star','White Star, damaged',{
            faction:'minbari',invulnerable:true,route:{destination:proximaPoint(-420,450,-3550),speed:180,independent:true,departs:true}
          })]),
          elapsed('vesta-stands-down',48,[holdFire('vesta')],
            fleetHail('Proxima fleet relay','Vesta’s crew has retaken the bridge. Guns are cold.')),
          elapsed('juno-withdraws',52,[depart('juno')],fleetHail('Alpha 7','Juno’s heading for the gate. Let her go.')),
          closeTo('white-star-crippled','whitestar-hit','pollux',430,[{type:'cripple',group:'whitestar-hit',by:'pollux'}],{
            beat:{camera:'frame',focus:'whitestar-hit',with:['pollux'],from:'side',label:true,seconds:5,cue:'critical',line:{speaker:'Alpha 7',text:'White Star’s drive is out. She’s drifting straight into Pollux.'}}
          }),
          closeTo('pollux-impact','whitestar-hit','pollux',285,[{type:'scriptedCollision'}],{
            following:'white-star-crippled',hail:{...fleetHail('Alpha 7','Pollux and the White Star are gone. No beacons from either hull.'),urgent:true}
          }),
          elapsed('flank-turns',0,[{type:'retarget',group:'whitestars-flank',attackGroup:'nemesis'}],null,
            {following:'pollux-impact',unless:'nemesis-surrenders'}),
          elapsed('nemesis-surrenders',57,[{type:'cripple',group:'nemesis',by:'whitestars-flank'},holdFire('nemesis'),
            {type:'retarget',group:'whitestars-flank',attackGroup:'heracles'}],
            fleetHail('Proxima fleet relay','Nemesis has lost her drive and is signaling surrender.')),
          // While the pilot's part is unfinished there is somebody to fight. Alpha can shoot down both wings alone, so a last wing follows
          // that only the pilots can hurt. Heracles gives up in `recall`, once the pilot has done their share.
          // It waits on Pollux, not on her wing: those fighters leave when she blows up, and a group that left never counts as down.
          {id:'first-wing-down',after:26,trigger:{kind:'down',group:'loyal'},effects:[]},
          {id:'wings-down',after:24,following:'pollux-impact',trigger:{kind:'elapsed'},when:eventFired('first-wing-down'),effects:[],
            hail:fleetHail('Alpha 7','That’s both wings. Don’t relax, Civilian. Heracles always keeps a patrol out.')},
          elapsed('last-launch',4,[loyalFighters('loyal-last',proximaFleet.rescueAttackers,{attackGroup:'alpha',awake:true,sectorGuard:true})],
            fleetHail('Alpha 7','And here it is, coming round her stern. These two are yours, Civilian. I’m down to a few rounds.'),{following:'wings-down'}),
          elapsed('cutter-calls',105,[],fleetHail('Mercy Bell','Civilian, Mercy Bell. I can see two beacons from here. Tell me when it’s safe to go and get them.')),
          elapsed('cutter-waiting',160,[],fleetHail('Mercy Bell','Civilian, Mercy Bell again. People are running out of air in those pods. One more minute, then I go in with whoever’s free.'))
        ],
        objective:{type:'defend',group:'loyal',creditGroups:['loyal-reinforcements','loyal-last'],protectGroup:'alpha',drawFireCredit:.5,drawFireCap:9,
          systemId:proxima,position:rearScreen,radius:2500,minDamage:12,seconds:70,until:{groupDestroyed:'pollux'}},
        clockFrom:'arrival',clockLabel:'Cutter can wait',timeout:220,timeoutImpact:'The rescue cutter couldn’t wait any longer for you to clear the rear screen.',
        onSuccess:'recall',onFailure:'drivenOff',
        branches:[{when:eventFired('heracles-silenced'),effects:[credits(100)],next:'recall'}],
        failureBranches:[{cause:'timeout',when:{groupDestroyed:'pollux'},next:'missedScreen'}]
      },
      recall:{
        title:'Heracles stands down',
        instruction:'Hold your position while Sheridan calls on Heracles to surrender.',
        text:'The rear screen held, and Heracles has nobody left behind her. Sheridan is calling for her surrender.',
        enter:[holdFire('whitestars','whitestars-flank','heracles','alpha')],
        hails:[presence('sheridan-recall','Sheridan, fleet channel','Heracles, the lane is lost. Recall your fighters and hand Proxima back to its government.',proxima)],
        events:[elapsed('heracles-recalls',11,[depart('loyal','loyal-reinforcements','loyal-last')],
          fleetHail('Heracles bridge','Commander Levitt has relieved Captain Hall. Heracles surrenders. All fighters, return to your ships.'))],
        objective:{type:'wait',seconds:18},
        onSuccess:'rescue'
      },
      rescue:{
        title:'Mercy Bell',
        instruction:'Protect the rescue cutter Mercy Bell and stop the two fighters still attacking.',
        text:'Protect the rescue cutter Mercy Bell as she picks up pilots from both sides. Stay with her until she clears the lane. Two fighters are still ignoring the recall.',
        alert:'Mercy Bell must clear the lane with at least one pod recovered.',
        enter:[
          proximaSpawn('rescue-cutter',rescueStart,'bulk-freighter','Mercy Bell',{role:'freighter',faction:'civilian',toughness:1.4,route:{destination:rescueEnd,stop:podStop(alphaPod,'the Alpha pod','I’ve stopped for the Alpha pod. Hatch is open. Give me a few seconds here.')}}),
          proximaSpawn('alpha-pods',alphaPod,'cargo','Alpha escape pod',{role:'passenger-ferry',stock:0,credits:0,hold:true}),
          proximaSpawn('earthforce-pods',earthforcePod,'cargo','Earthforce escape pod',{role:'passenger-ferry',stock:0,credits:0,hold:true}),
          loyalFighters('rescue-attackers',proximaFleet.rescueAttackers,{attackGroup:'rescue-cutter',awake:true,escortGraceSeconds:8})
        ],
        hails:[presence('launch','Mercy Bell','Two beacons on the lane. Alpha and Earthforce. I’m taking both if you can keep the guns off me.',proxima)],
        events:[
          closeTo('alpha-pickup','alpha-pods','rescue-cutter',155,[{type:'collect'}],{after:POD_HATCH,
            hail:fleetHail('Mercy Bell','Alpha pod aboard. Two alive.')}),
          closeTo('earthforce-pickup','earthforce-pods','rescue-cutter',155,[{type:'collect'}],{after:POD_HATCH,
            hail:fleetHail('Mercy Bell','Earthforce pod aboard. Three alive.')}),
          // With a pod aboard she leaves at once for the next, or for the end of the lane.
          {id:'to-earthforce-pod',after:0,trigger:{kind:'departed',group:'alpha-pods'},effects:[{type:'reroute',group:'rescue-cutter',destination:rescueEnd,stop:podStop(earthforcePod,'the Earthforce pod','I’ve stopped for the Earthforce pod. Same again, a few seconds.')}]},
          {id:'to-lane-end',after:0,trigger:{kind:'departed',group:'earthforce-pods'},effects:[{type:'reroute',group:'rescue-cutter',destination:rescueEnd}]}
        ],
        objective:{type:'all',objectives:[
          {type:'escort',group:'rescue-cutter',systemId:proxima,destination:rescueEnd,radius:250,minSurvivors:1},
          {type:'wait',seconds:0,until:{any:[alphaPods,earthforcePods]}},
          {type:'down',group:'rescue-attackers'}
        ]},
        failWhen:{all:[{groupDestroyed:'alpha-pods'},{groupDestroyed:'earthforce-pods'}]},
        timeout:150,onSuccess:'frigate',onFailure:'rescueLost'
      },
      frigate:{
        title:'Marrow Point',
        instruction:'Disable Marrow Point before she reaches the colony lane. Don’t destroy her.',
        text:'Marrow Point is breaking away after the recall. Her bridge hasn’t answered. Disable her drive before she takes the colony lane.',
        alert:'If Marrow Point breaks up, there is nobody left to surrender.',
        hails:[presence('marrow-runs','Sheridan, fleet channel','Civilian, Mercy Bell is clear. Marrow Point is making for the colony. Take out her drive if you can. Give her crew a chance to come home.',proxima)],
        enter:[proximaSpawn('stray',proximaFleet.marrow,'artemis','Earthforce frigate Marrow Point',{
          role:'attacker',tier:'green',boardingRetry:true,sectorGuard:true,hostile:true,unopposed:true,
          route:{destination:proximaPoint(450,120,-6250),speed:50,independent:true,departs:true}
        })],
        objective:{type:'disable',group:'stray'},
        timeout:300,onSuccess:'surrender',onFailure:'wrecked'
      },
      surrender:{
        title:'Marrow Point surrenders',
        text:'Lt. Cmdr. Okafor, on an open channel: “This is the executive officer of Marrow Point. I’ve relieved my captain, and we’re standing down.” A breath. “Please don’t fire on us.”\n\nSheridan, on the fleet channel: “Take the surrender, Civilian. They put their guns down. Every crew still following Clark is watching what we do with this one. Let them choose where they go.”',
        objective:{type:'choice'},
        choices:[
          {id:'accept',label:'Accept the surrender, as Sheridan orders',pull:'order',consequence:'Her crew choose to fly home. Sheridan logs your hull.',
            next:'standDown',effects:[flag('side.proxima','surrendered'),remember('canon_sheridan'),...favour('earth')]},
          {id:'prize',label:'Claim her as a prize',pull:'ambition',consequence:'Board Marrow Point for one of her weapons and 200 cr of salvage. If you lose her first, you still earn the rescue fee. She has already surrendered, and her crew will tell Earth who took her.',
            next:'prize',effects:[remember('dana_okafor','-'),...wronged('earth','Marrow Point had already surrendered when you took her.')]}
        ]
      },
      standDown:{
        title:'Her crew choose',
        instruction:'Hold your fire near Marrow Point while her crew take a vote.',
        text:'Hold off Marrow Point while her crew take the vote.',
        events:[elapsed('vote',19,[],{speaker:'Lt. Cmdr. Okafor',text:'Marrow Point. We’ve voted, and we’re going home. You could have fired on us, and you didn’t. Thank you.',systemId:'proxima'})],
        objective:{type:'wait',seconds:20},
        onSuccess:'colony'
      },
      prize:{
        title:'Board Marrow Point',
        instruction:'Come alongside Marrow Point, slow down and send your marines across.',
        text:'Get alongside Marrow Point, slow to boarding speed and send your marines across.',
        // The boarding itself runs about half a minute with no progress text to change: Okafor's voice breaks the silence (storyboard 2026-12-03, dead air 39 s).
        events:[elapsed('marines-across',15,[],{speaker:'Lt. Cmdr. Okafor',text:'My people are waiting on the hangar deck. Tell your marines their hands are empty.',systemId:'proxima'})],
        objective:{type:'board',group:'stray'},
        branches:[{when:{groupDisabled:'stray'},next:'colony',effects:[flag('side.proxima','prize'),credits(200)]}],
        onSuccess:'colony',onFailure:'wrecked'
      },
      wrecked:{
        title:'Marrow Point is gone',
        text:'Marrow Point has dropped off the plot. Proxima control clears you to land and file the rescue tally.',
        objective:{type:'choice'},
        choices:[continueTo('on','colony','Fly on to Proxima','Proxima has cleared you to land.')]
      },
      colony:{
        title:'Proxima',
        instruction:'Dock at the Proxima III Freight Ring.',
        text:'Dock at the Proxima colony port.',
        objective:{type:'dock',systemId:'proxima',portId:'proxima-port'},
        onSuccess:'welcome'
      },
      welcome:{
        title:'Proxima is open',at:at('proxima','proxima-port'),
        departLine:'The dock officer waves you off with a coffee cup. “Come back when there’s something to celebrate. Soon, maybe.”',
        text:'The arrivals board at Proxima III lights up for the first time since the blockade. The rescue crew brings its stretcher tags to the dock office. The clerk has one list for both uniforms.\n\nProxima dock: “Furies is staying to cover us. Vesta and Nemesis signed on with Sheridan. Word is Clark’s got new destroyers. Black ones.”',
        voices:[{speaker:'Ivanova, Voice of the Resistance',text:'This is Commander Ivanova. The blockade at Proxima Three is over. The colony is free to feed its people again. There are empty chairs on our ships tonight and on theirs. To the crews still getting orders from Clark: there is room on this frequency for you.'},
          {speaker:'Proxima dock',text:'Marrow Point flew home. Her executive officer asked us to write down your ship’s name, as the one that let them go.',when:{flag:'side.proxima',equals:'surrendered'}},
          {speaker:'Proxima dock',text:'Marrow Point’s crew are ashore, and they’re telling everybody that they’d already surrendered when you took their ship. Your marines have the weapon you took off her.',when:{flag:'side.proxima',equals:'prize'}},
          // The Corps stand-down form a pilot signed is kept on Roke's own record of them, and Proxima is where she has her office.
          {speaker:'Tamsin Roke, by message',text:'Captain. The Corps has finished the audit of your ship. All the clerk found was one crate of undeclared coffee. I’m keeping the file, though. If we ever need a reason to stop you, one crate is enough.',when:{contactFlag:{id:'psi_liaison_tamsin_roke',key:'standDownAudit',equals:true}}},
          {speaker:'Tamsin Roke, by message',text:'Captain. You signed our statement, so your name is still on the public board as somebody who cooperates with the Corps. Last week somebody wrote an insult under it. I had the insult washed off. I left your name up.',when:{contactFlag:{id:'psi_liaison_tamsin_roke',key:'standDownStatement',equals:true}}}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','File the rescue tally','Proxima III is free.',{
          epilogue:'Proxima III is free. The colony’s dock is open.'+sheridanTaken,
          epilogues:[
            {when:{all:[alphaPods,earthforcePods]},text:'Mercy Bell brought five pilots home alive: two Alpha and three Earthforce. Proxima III is free.'+sheridanTaken},
            {when:alphaPods,text:'Mercy Bell brought two Alpha pilots home alive. Proxima III is free.'+sheridanTaken},
            {when:earthforcePods,text:'Mercy Bell brought three Earthforce pilots home alive. Proxima III is free.'+sheridanTaken}
          ]
        })]
      },
      rescueLost:{
        title:'The rescue lane goes quiet',
        text:'Mercy Bell didn’t bring survivors out of the lane. Over the open band, Proxima control tells the next boat where to look.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','File the loss','No rescue fee.',{epilogue:'The liberation held. Mercy Bell brought no survivors safely clear of the lane.'+sheridanTaken})]
      },
      missedScreen:{
        title:'The fleet has moved on',
        text:'Ivanova is calling from Babylon 5.',
        voices:[{speaker:'Ivanova',text:'Mercy Bell went in with somebody else. My wing did your shooting for you, Civilian. I asked for company, not an audience.',when:{groupDown:'loyal'}},
          {speaker:'Ivanova',text:'Mercy Bell went in with somebody else. When her time ran out there was still a Starfury flying back there. That one was yours, Civilian.',when:{not:{groupDown:'loyal'}}}],
        hails:[{...presence('times-up','Mercy Bell','That’s time. I can’t leave them out there any longer.',proxima),urgent:true}],
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Head home','No fee.',{epilogue:'The fleet broke the blockade. Another ship flew cover for the rescue.'+sheridanTaken})]
      },
      drivenOff:{
        title:'Driven off',
        text:'The rear screen closed before you could finish the assignment. Proxima control has sent another escort with the rescue cutter.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Head home','No fee.',{epilogue:'The White Stars took Proxima without you.'+sheridanTaken})]
      }
    }
  },
  {
    id:'side-endgame',version:13,kind:'arc',chapter:4,side:'minbari',retired:true,// never offered again; stored runs still resolve the hearing
    canon:{event:'Ivanova’s White Stars against Clark’s Shadow-hybrid destroyers; Earth is liberated; the Interstellar Alliance is coming',episode:'Between the Darkness and the Light; Endgame',year:2261},
    title:'Endgame',
    contact:{name:'Tomas Rusk',role:'Former customs officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Tomas Rusk',approach:'person'},
    premise:'When Clark falls there will be a hearing on the inspections. Tomas Rusk signed some of them, and he needs the orders that came with them.',
    brief:{job:'Bring back the records Tomas Rusk needs for his hearing, from a wreck on the liberation fleet’s staging lane.',success:'The records are scanned and filed.',failure:'You are driven off before the scan is done.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Two jumps to Vega, a scan under fire, and a hearing at Babylon 5. 650 cr for each eligible pilot on success, and Earth regard. Open until you take the first job of 2262.',
    requirements:{resolved:['ch4-into-the-fire'],minYear:2261,maxYear:2261},
    start:'rusk',
    rewards:{credits:650,failureCredits:0},
    nodes:{
      rusk:{
        title:'Rusk wants to testify',at:at('epsilon','station'),
        departLine:'Rusk calls after you, then lowers his voice. “The stamps are on the second page. Mine’s the crooked one.”',
        text:'Rusk is in a charcoal suit now, no badge. He looks older than one year should make anybody.',
        voices:[{speaker:'Tomas Rusk',text:'You hid me the night the President died. I’m done hiding. When Clark falls there’ll be a hearing on the Nightwatch’s inspections. I signed some of them, and I’m going to say so. I need the orders that came with them, and they’re in a wreck at Vega.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'Tomas Rusk',text:'You handed me to Earthforce once, and they locked me up. I’m still asking. When Clark falls there’ll be a hearing on the Nightwatch’s inspections, and my stamp is on some of them. The orders that came with them are in a wreck at Vega. I need them.',when:{not:{flag:'ch1.ruskHidden',equals:true}}}],
        objective:{type:'choice'},
        choices:[continueTo('go','records','Fly to the staging lane','Take the gate course to Vega and scan the wreck.')]
      },
      records:{
        title:'Death Incarnate',
        instruction:'Stay within 500 m of the Nightwatch wreck, at 60 m/s or slower, until the scan ends.',
        text:'At Vega, get within 500 m of the Nightwatch wreck, below 60 m/s, and hold for the scan. The destroyer’s guns are not on you. They’re on the White Stars. Ivanova, on the open channel: “I am Death Incarnate, and the last living thing that you are ever going to see.” Your scanner fills with orders, and the stamp on half of them is Rusk’s.',
        alert:'If you are driven off, the orders stay in the wreck.',
        enterOnArrival:'meridian_spur',
        enter:[{type:'spawn',group:'hulk',systemId:'meridian_spur',position:landmarkPoint('meridian_spur','gate',{across:700,up:42,along:-988.2}),ships:[{hullId:'starfury',name:'Nightwatch picket Ledger Hold',role:'freighter',disabled:true,faction:'earth'}],hostile:false,formation:'loose'},
          {type:'spawn',group:'whitestars',systemId:'meridian_spur',position:landmarkPoint('meridian_spur','spur',{across:2700,up:382,along:1930}),ships:[{hullId:'white-star',name:'White Star',role:'support',count:3,invulnerable:true,faction:'minbari'}],hostile:false,formation:'line'},
          {type:'spawn',group:'hybrid',systemId:'meridian_spur',position:landmarkPoint('meridian_spur','spur',{across:3900,up:482,along:730}),ships:[{hullId:'omega',name:'Earthforce destroyer',role:'set-piece',invulnerable:true,faction:'earth'}],hostile:false,attackGroup:'whitestars',formation:'loose'},
          {type:'spawn',group:'loyal',systemId:'meridian_spur',position:landmarkPoint('meridian_spur','gate',{across:-1800,up:100,along:-2015}),ships:[{hullId:'starfury',name:'Clark-loyal Starfury',role:'attacker',count:2,faction:'earth',tier:'standard'}],hostile:true,awake:true,formation:'loose'}],
        hails:[presence('wreck','Tomas Rusk','Somebody else wants those orders to stay lost. They’re coming for you.','meridian_spur')],
        objective:{type:'scan',group:'hulk',systemId:'meridian_spur',radius:500,duration:40,maxSpeed:60},
        timeout:240,onSuccess:'hearing',onFailure:'noOrders'
      },
      hearing:{
        title:'The hearing',
        instruction:'Dock at Babylon 5 for the hearing.',
        text:'It is some weeks later. Earth is free and Clark is gone. Dock at Babylon 5 for Rusk’s hearing.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'testimony'
      },
      testimony:{
        title:'The record',at:at('epsilon','station'),
        departLine:'The inquiry clerk is already filing. “Next witness in ten minutes, Captain. You’re welcome to stay.”',
        text:'In an inquiry room off Command, Rusk sets his case on the table. A lawyer for Varo Senn, the Centauri, has brought a different record. It leaves out every official who gave Rusk his orders, and he will pay you to file that one instead.\n\nSheridan, by message: “File all of it, Captain. Everything Rusk did and everything he was ordered to do, even the parts that embarrass Earth. If we hide any of it, nobody will believe the rest.”',
        voices:[{speaker:'Inquiry clerk',text:'The Nightwatch cutter’s archive is in the case too. His stamp is on every order.',when:{flag:'ch3.cutter',equals:'disabled'}},
          {speaker:'Tomas Rusk',text:'You kept a copy of my customs record, the night the President died. I always wondered. Today we can use it.',when:{flag:'ch1.ruskRecord',equals:'copy'}}],
        objective:{type:'choice'},
        choices:[
          {id:'full',label:'File Rusk’s full record, as Sheridan asks',pull:'order',consequence:'He signs beside the names of the officials who gave the orders, and beside his own. Those officials still have friends in Earth’s government.',
            next:'success',effects:[flag('ch4.testimony','full'),remember('tomas_rusk'),...favour('civilian','earth','The officials named in the record still have friends in Earth’s government.')],epilogue:'Earth is free. The hearing has its record, and Rusk’s name is in it beside the names of the people who gave him his orders.'},
          {id:'sanitized',label:'File the sanitised record Varo’s counsel pays for',pull:'ambition',consequence:'The hearing closes neatly. Clark’s officials are not in it. 200 cr. The dock families know what is missing.',
            next:'success',effects:[flag('ch4.testimony','sanitized'),credits(200),remember('varo_senn'),...favour('earth','civilian','The dock families know what is missing from the record.')],epilogue:'Earth is free. The hearing closed neatly, and Clark’s officials are not in the record.'}
        ]
      },
      noOrders:{
        title:'The orders stayed in the wreck',
        text:'You never got the scan. The wreck drifts on the staging lane with the orders still in it.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Tell Rusk','No fee.',{epilogue:'You never got the orders. Rusk testified anyway, to an empty gallery.'})]
      }
    }
  },
  // ---------------- 4.4 Between the Darkness and the Light (Sol) ----------------
  // Plan docs/plans/chapters/ch4-civil-war.md. The lead pair holds for Ivanova's challenge. Their first shot takes White Star Six
  // out of the fight. The rear pair comes in after the lead ships are down, and the last hybrid is crippled into a derelict.
  {
    id:'ch4-darkness-light',version:23,kind:'campaign',chapter:4,
    canon:{event:'Ivanova leads the White Star fleet against Earthforce destroyers built with Shadow technology; her White Star is crippled and she is gravely wounded; Sheridan is freed from Clark’s people the same day',episode:'Between the Darkness and the Light',year:2261},
    title:'4.4 · Between the Darkness and the Light',
    contact:{name:'Susan Ivanova',role:'Babylon 5 executive officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Susan Ivanova',approach:'person'},
    premise:'The Mars Resistance is moving to free Sheridan. Clark has set an ambush for the fleet advancing on Earth, and Ivanova is taking the White Stars to Sol to hit it first.',
    brief:{job:'Hold a scan lock on a destroyer for six seconds to mark it for the fleet. Then cover Ivanova’s flagship on its way out.',success:'The enemy line breaks and Ivanova’s ship jumps clear.',failure:'The fleet line breaks or Ivanova’s ship comes under too much fire.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sol, a fleet battle beyond the gate, and home. 1000 cr for each eligible pilot on success, and Minbari and Earth regard.',
    requirements:{resolved:['side-proxima'],minYear:2261,maxYear:2261},
    start:'taken',
    rewards:{credits:1000,failureCredits:0,poolFrom:'Ivanova’s fleet',
      pool:[{outfit:'defenseLaser',grade:'Unique',odds:30},{outfit:'fusionReactor',grade:'Unique',odds:30},{outfit:'gridTurret',grade:'Rare',odds:25},{outfit:'railgun',grade:'Unique',odds:15}]},
    nodes:{
      taken:{
        title:'The man who called',at:at('epsilon','station'),
        departLine:'Ivanova is still looking at the dark screen. “Don’t go far, Civilian. I need you.”',
        text:'The big screen in C&C is showing Earth’s news with the sound off. Two soldiers hold Captain Sheridan up between them. His face is bruised, and he can’t lift his head. The caption says that the traitor Sheridan has been captured on Mars.\n\nIvanova: “President Clark’s people arrested his father. Then somebody called and offered to help get him out. All the Captain had to do was come to a bar on Mars, alone. I told him it was a trap. He told me who was asking.”\n\nShe turns the sound up. The announcer thanks the loyal citizen who made the arrest possible: Mr. Michael Garibaldi, formerly of Babylon 5.\n\nIvanova turns it off. “He was our head of security. He stood in this room every morning for three years. He knew the Captain would come, because he was the one who called.”',
        voices:[
          // Who heard about the message of lights (content/systems/word/ch4.mjs, light-message). One person was told, so only one can apply.
          {speaker:'Ivanova',text:'You told me Garibaldi got a message that was nothing but coloured lights, the day before he quit. I searched the records and it was already gone, so I let it go. I shouldn’t have. Somebody had got to him, and you’d told me.',when:{all:[{wordTold:{id:'light-message',to:'Susan Ivanova'}},{not:{flag:'canon.ivanovaWounded',equals:true}}]}},
          {speaker:'Franklin, by message from Mars',text:'You told me Michael got a message that was only coloured lights, and then forgot it. I asked him about it, twice. He said it was nothing, and I wanted it to be nothing. What kind of doctor does that? I’m on Mars now. When I find him, I’m asking again.',when:{all:[{wordTold:{id:'light-message',to:'Dr. Stephen Franklin'}},{not:{wordTold:{id:'light-message',to:'Susan Ivanova'}}}]}}],
        objective:{type:'choice'},
        choices:[continueTo('ask','muster','Ask her what happens now','She has a chart of Sol up on the table.')]
      },
      muster:{
        title:'Clark’s ambush',at:at('epsilon','station'),
        departLine:'Ivanova is already calling the roster. “White Star Two, you’re with me. Everybody else, pairs. Civilian, don’t be late.”',
        text:'The chart in C&C has two pins. One is on Mars. The other sits on the liberation fleet’s approach to Earth.\n\nIvanova: “The Mars Resistance is going in to get him out. We’re not. We have this.”\n\nShe taps the second pin. “We pulled an officer out of an escape pod at Beta Nine. He says Clark knows where the fleet’s meeting. New destroyers. Shadow technology. Our allies’ ships haven’t got the speed to fight those things. The White Stars have. We get there first, his trap closes on us.”\n\nShe pushes the flight plan across the table. “Civilian, fly out from the Sol gate with us. Select a destroyer. Keep it in front of you and hold the lock for six seconds. My ships will hit the weak point you mark. When we pull out, you cover my White Star.”',
        voices:[{speaker:'Ivanova',text:'You held the line with us when Earth attacked Babylon 5. Same job. Bigger line.',when:{all:[{flag:'ch3.lane',equals:'held'},{not:{flag:'canon.ivanovaWounded',equals:true}}]}},
          {speaker:'Ivanova',text:'There\'s always a boom tomorrow. Today, actually. Fuel up, Civilian. I want your ship ready before the dock crew thinks of another form for you to sign.',when:{not:{flag:'canon.ivanovaWounded',equals:true}}}],
        objective:{type:'choice'},
        choices:[continueTo('go','leg','Fly with the fleet','The gate course to Sol, then out past the gate to the staging point.')]
      },
      leg:{
        title:'The staging point',
        instruction:'Jump to Sol and fly to the staging marker. The White Stars will join you there.',
        text:'Take the gate course to Sol and fly out past the gate to the staging marker. The White Stars will join you there.',
        hails:[presence('marcus','Marcus, fleet channel','Captain, welcome aboard, in the loose sense. The Commander asks that you fly where she can see you. Ideally somewhere I can see you as well, so I know whom to thank.','sol')],
        objective:{type:'travel',systemId:'sol',position:landmarkPoint('sol','gate',{up:400,along:6900}),radius:1500},
        onSuccess:'line'
      },
      line:{
        music:'battle',title:'Mark the lead destroyers',
        instruction:'Mark a destroyer: keep it ahead of you within 2.5 km for 6 seconds. Stop both lead ships.',
        text:'The White Stars intercept the fighters first, then turn on the destroyers. Their fire slides off that black hull unless somebody marks its weak point. Select a destroyer within 2.5 km and keep it ahead for six seconds. For the next 25 seconds the whole fleet can hurt it. Disable or destroy both lead ships.',
        alert:'The fleet can only hurt a destroyer you have marked. Fleet strength below 30% loses the battle.',
        // Spawn the battle together so Retry Step can restore the opposing line and the White Stars.
        enter:[{type:'spawn',group:'fleet',systemId:'sol',position:landmarkPoint('sol','gate',{across:-300,up:400,along:7000}),ships:[{hullId:'white-star',name:'White Star',role:'support',count:5,faction:'minbari',tier:'veteran',toughness:2}],hostile:false,hold:true,attackGroup:'wing',defendGroup:'flagship',formation:'line'},
          {type:'spawn',group:'screen',systemId:'sol',position:landmarkPoint('sol','gate',{across:700,up:400,along:7850}),ships:[{hullId:'white-star',name:'White Star Six',role:'support',faction:'minbari'}],hostile:false,hold:true,formation:'loose'},
          {type:'spawn',group:'flagship',systemId:'sol',position:landmarkPoint('sol','gate',{across:200,up:450,along:6800}),ships:[{hullId:'white-star',name:'White Star (Ivanova)',role:'support',faction:'minbari',invulnerable:true}],hostile:false,hold:true,attackGroup:'hybrids',formation:'loose'},
          {type:'spawn',group:'hybrids',systemId:'sol',position:stagingLine.points.hybrids,ships:['EAS Dauntless','EAS Marathon'].map(name=>({hullId:'omega-hybrid',name,role:'attacker',faction:'earth',markGuard:true})),hostile:true,attackGroup:'fleet',awake:true,hold:true,formation:'line'},
          {type:'spawn',group:'wing',systemId:'sol',position:stagingLine.points.wing,ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',count:3,faction:'earth',tier:'green'}],hostile:true,attackGroup:'fleet',awake:true,hold:true,formation:'loose'},
          // Earned support: Marrow Point's crew went home from Proxima and came back.
          {type:'spawn',group:'support',systemId:'sol',position:landmarkPoint('sol','gate',{across:900,up:350,along:7200}),arrival:'gate',ships:[{hullId:'artemis',name:'Earthforce frigate Marrow Point',role:'support',faction:'earth',tier:'veteran'}],hostile:false,hold:true,defendGroup:'flagship',defendFightersOnly:true,formation:'loose',when:{flag:'side.proxima',equals:'surrendered'}}],
        hails:[presence('okafor','Lt. Cmdr. Okafor','Marrow Point. You let us go home. We came back. Don’t make a speech about it.','sol',{when:{flag:'side.proxima',equals:'surrendered'}})],
        battle:{allies:['fleet','flagship','screen','support'],enemies:['hybrids','wing','wing2']},
        designation:{groups:['hybrids'],lockSeconds:6,holdSeconds:25,multiplier:2.5},
        events:[
          elapsed('hybrid-reveal',0,[],null,{expect:'success',beat:{camera:'frame',focus:'hybrids',from:'front',label:true,seconds:8,cue:'critical',line:{speaker:'Ivanova, open channel',text:'I am Death Incarnate, and the last living thing that you are ever going to see.'}}}),
          // Intercept the fighters first. A mark can pull the fleet off the screen early.
          elapsed('opening-shot',8,[{type:'release',groups:['hybrids','wing','fleet','flagship','support']},{type:'cripple',group:'screen',by:'hybrids',fatal:true}],
            {speaker:'Marcus, fleet channel',text:'White Star Six is gone. The near one is the Dauntless, the far one’s the Marathon. Six seconds on either, Captain. I’d rather we all shot at the same one.',systemId:'sol'},{following:'hybrid-reveal'}),
          {id:'screen-clear',after:8,trigger:{kind:'down',group:'wing'},effects:[{type:'retarget',group:'fleet',attackGroup:'hybrids'}]},
          {id:'marked',after:8,trigger:{kind:'designated',group:'hybrids'},effects:[{type:'retarget',group:'fleet',attackGroup:'hybrids'}],
            hail:{speaker:'Ivanova, fleet channel',text:'I have your mark. White Stars, in pairs. Hit it.',systemId:'sol'}},
          elapsed('no-mark',45,[],{speaker:'Marcus, fleet channel',text:'We’re hitting them, Captain, and they don’t seem to have noticed. We need a weak point to aim at. Keep one of them in front of you, if you’d be so kind.',systemId:'sol'},{unless:'marked'}),
          elapsed('second-wing',90,[{type:'spawn',group:'wing2',systemId:'sol',position:stagingLine.points.wing2,ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',count:3,faction:'earth',tier:'green'}],hostile:true,attackGroup:'flagship',awake:true,formation:'loose'}],
            {speaker:'Marcus, fleet channel',text:'Three more fighters off the buoy. Persistent, you have to give them that.',systemId:'sol'}),
          elapsed('burning',0,[],{speaker:'Marcus, fleet channel',text:'The line’s taking hits. Captain, we’d be grateful for another mark.',systemId:'sol'},{when:{battleBelow:{side:'allies',fraction:.75}}}),
          elapsed('losing',0,[],{speaker:'Ivanova, fleet channel',text:'We’re losing hulls. Mark faster, Civilian, or I start taking it personally.',systemId:'sol'},{when:{battleBelow:{side:'allies',fraction:.5}}})],
        // `down`, not `destroy`: the White Stars disable destroyers and then stop firing on them, so a destroy objective sat on two
        // disabled hulks until the timeout broke the line (storyboard 2026-12-05, White Star fit).
        objective:{type:'all',objectives:[{type:'down',group:'hybrids'},{type:'wait',seconds:10}]},
        failWhen:{battleBelow:{side:'allies',fraction:.3}},
        timeout:480,onSuccess:'cover',onFailure:'broken'
      },
      cover:{
        music:'battle',title:'Commander’s down',
        instruction:'Stop the wing leader and the Ajax, which hit Ivanova. Disable the Cadiz, don’t destroy it.',
        text:'Three fighters are going for Ivanova’s ship. Their leader slips every shot the fleet takes at him, so he is yours. Two more destroyers are behind them, the Ajax and the Cadiz. Mark them for the fleet from beyond 1.5 km: closer in, their guns turn on whoever hits them. Stop the Ajax, which hit her, and disable the Cadiz without destroying it.',
        alert:'Only you can hurt the wing leader. Mark the destroyers from beyond 1.5 km: closer in, they fire on you. Keep flagship strain below 100% and fleet strength at or above 30%.',
        enter:[{type:'spawn',group:'rear',systemId:'sol',position:stagingLine.points.rear,ships:[{hullId:'omega-hybrid',name:'EAS Ajax',role:'attacker',faction:'earth',markGuard:true}],hostile:true,attackGroup:'flagship',awake:true,hold:true,formation:'loose'},
          {type:'spawn',group:'spine',systemId:'sol',position:stagingLine.points.spine,ships:[{hullId:'omega-hybrid',name:'EAS Cadiz',role:'attacker',faction:'earth',markGuard:true,noBoarding:true}],hostile:true,attackGroup:'fleet',awake:true,hold:true,formation:'loose'},
          {type:'release',groups:['fleet','flagship','support']},flag('canon.ivanovaWounded',true),flag('ch4.flagshipCovered','clean'),
          // Covering her is the pilot's job: only the pilots can hurt the leader (sectorGuard), and the step needs him down.
          {type:'spawn',group:'wing3-lead',systemId:'sol',position:stagingLine.points.wing3,ships:[{hullId:'starfury',name:'Clark-loyal wing leader',role:'attacker',faction:'earth',tier:'standard',sectorGuard:true}],hostile:true,attackGroup:'flagship',awake:true,hold:true,formation:'loose'},
          {type:'spawn',group:'wing3',systemId:'sol',position:stagingLine.points.wing3,ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',count:2,faction:'earth',tier:'standard'}],hostile:true,attackGroup:'flagship',awake:true,hold:true,formation:'loose'}],
        battle:{allies:['fleet','flagship','screen','support'],enemies:['hybrids','rear','spine','wing','wing2','wing3','wing3-lead']},
        designation:{groups:['rear','spine'],lockSeconds:6,holdSeconds:25,multiplier:2.5},
        ward:{group:'flagship',strain:5000},
        // The opening wing turns on the flagship. Later fighter wings already have orders to attack her.
        events:[
          // The beam strikes in the picture. Five seconds and no more: the first wing may still be shooting.
          elapsed('flagship-hit',0,[{type:'cripple',group:'flagship',by:'rear'}],null,{expect:'success',beat:{camera:'frame',focus:'flagship',from:'side',label:true,seconds:5,cue:'critical',line:{speaker:'Marcus, fleet channel',text:'The Commander’s down. I have the conn. She’s breathing. Keep those fighters off us.'}}}),
          elapsed('they-come',6,[{type:'release',groups:['rear','spine','wing3','wing3-lead']}],
            {speaker:'Marcus, fleet channel',text:'Their leader slips everything we fire at him, Captain. I’d be grateful if you took him personally. And do mark those destroyers from a distance. They resent it up close.',systemId:'sol'},{following:'flagship-hit'}),
          elapsed('wing-turns',0,[{type:'retarget',group:'wing',attackGroup:'flagship'}]),
          // Both destroyers are on the fleet's list, so a mark on either one brings every White Star onto it.
          elapsed('fleet-on-rear',0,[{type:'retarget',group:'fleet',attackGroup:'rear',otherTargets:['spine']}]),
          {id:'rear-down',after:0,trigger:{kind:'down',group:'rear'},effects:[{type:'retarget',group:'fleet',attackGroup:'spine'}],
            hail:{speaker:'Marcus, fleet channel',text:'That was the Ajax, Captain, the destroyer that hit Ivanova’s ship. It won’t be hitting anyone else. That leaves the Cadiz, and I want that one in one piece.',systemId:'sol'},when:{not:{groupDown:'spine'}}},
          {id:'rear-down-last',after:0,trigger:{kind:'down',group:'rear'},effects:[],hail:{speaker:'Marcus, fleet channel',text:'That was the Ajax, Captain, the destroyer that hit Ivanova’s ship. It won’t be hitting anyone else.',systemId:'sol'},unless:'rear-down',when:{groupDown:'spine'}},
          {id:'spine-dead',after:0,trigger:{kind:'hull',group:'spine',fraction:.35},effects:[{type:'cripple',group:'spine',hullShown:.2}],
            hail:{speaker:'Marcus, fleet channel',text:'The Cadiz is dead in the water. Leave it be. My scanner says something aboard is still alive.',systemId:'sol'}},
          elapsed('close',0,[flag('ch4.flagshipCovered','close')],{speaker:'Marcus, fleet channel',text:'Captain, they’re inside our guns. I’d be grateful. Eternally, possibly briefly.',systemId:'sol'},{when:{wardStrained:{group:'flagship',fraction:.5}}})],
        objective:{type:'all',objectives:[{type:'down',group:'wing3-lead'},{type:'down',group:'rear'},{type:'disable',group:'spine'},{type:'wait',seconds:10}]},
        failWhen:{any:[{battleBelow:{side:'allies',fraction:.3}},{wardStrained:'flagship'}]},
        failureBranches:[{cause:'condition',when:{wardStrained:'flagship'},next:'overrun'}],
        timeout:300,onSuccess:'withdraw',onFailure:'broken'
      },
      withdraw:{
        title:'Cover Ivanova’s withdrawal',
        instruction:'Stop the two Thunderbolts attacking Ivanova’s White Star so that she can jump away.',
        text:'Break up the Thunderbolts attacking Ivanova’s White Star. Once the way is clear, the surviving White Stars will open their jump points.',
        alert:'Stop the last wave of Thunderbolts. Keep flagship strain below 100% until Ivanova jumps.',
        // Her pursuers of the step before may all be down, so the withdrawal has a pair of its own, close enough for the pilot. Only a pilot can hurt the first of them (sectorGuard). What is left of the old one breaks off.
        enter:[{type:'spawn',group:'wing4',systemId:'sol',position:stagingLine.points.wing3,near:{group:'flagship',offset:[1500,500,2100]},ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',faction:'earth',tier:'standard',sectorGuard:true},{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',faction:'earth',tier:'standard'}],hostile:true,attackGroup:'flagship',awake:true,formation:'loose'},
          depart('wing3')],
        ward:{group:'flagship',strain:5000},
        battle:{allies:['fleet','flagship','screen','support'],enemies:['wing','wing2','wing4']},
        hails:[presence('clear-the-lane','Marcus, fleet channel','Captain, clear the fighters off us. We can make the jump if the drive holds. I’d rather ask it once.','sol')],
        events:[
          {id:'jump-clear',after:0,trigger:{kind:'down',group:'wing4'},effects:[depart('support')],
            beat:{camera:'frame',focus:'flagship',from:'side',label:true,seconds:6,cue:null,line:{speaker:'Marcus, fleet channel',text:'Jump drives on. Stay on my wing. Captain, you have our thanks.'}}},
          // Two seconds later, so that the picture is there before she goes.
          elapsed('jump-away',2,[{type:'jumpOut',group:'fleet'},{type:'jumpOut',group:'flagship'}],null,{following:'jump-clear'}),
          elapsed('close',0,[flag('ch4.flagshipCovered','close')],null,{when:{wardStrained:{group:'flagship',fraction:.5}}})],
        objective:{type:'all',objectives:[{type:'down',group:'wing4'},{type:'wait',seconds:0,until:{groupExited:{group:'flagship',kind:'jump'}}}]},
        failWhen:{wardStrained:'flagship'},timeout:240,onSuccess:'wreck',onFailure:'broken',
        failureBranches:[{cause:'condition',when:{wardStrained:'flagship'},next:'overrun'}]
      },
      wreck:{
        title:'Alive in the wreck',radio:'clear',
        instruction:'Fly to the wreck of the Cadiz. Hold within 400 m while your boarding team goes in.',
        text:'The White Stars have jumped. The Cadiz drifts with its guns cold, and your scanner still reads one life sign, deep in the ship’s spine. Fly up to the wreck, slow to 60 m/s and hold within 400 m. Your boarding team will go in and get whoever it is out.',
        alert:'Don’t fire on the wreck. Somebody is alive in there.',
        enter:[depart('wing','wing2','wing3')],// what is left of the earlier wings goes home: she is cut free in peace
        hails:[presence('life-sign','Your boarding team','One life sign, Captain, right in the middle of that destroyer. It hasn’t moved since the crew ran for the escape pods. Put us alongside and we’ll go in with cutters.','sol')],
        events:[
          // One look at her on the way in, well before the hold, where nobody is left to shoot at the pilot.
          elapsed('cadiz',0,[],null,{stage:{group:'spine',distance:1800,patience:120},beat:{camera:'frame',focus:'spine',from:'side',label:true,seconds:4,cue:null,line:null}}),
          {id:'inside',after:0,trigger:{kind:'scanHeld',group:'spine',seconds:1},effects:[],
            hail:endgameSignal('Your boarding team','We’re in. The walls are black and warm, Captain. People didn’t build this part.')},
          {id:'found',after:0,trigger:{kind:'scanHeld',group:'spine',seconds:6},effects:[],
            hail:endgameSignal('Your boarding team','It’s a woman. They’ve wired her into the ship, by her arms and the back of her neck. We’re cutting her out. Hold steady.')}],
        // The team’s two lines are cut to be read inside the hold: the next scene takes the radio over.
        objective:{type:'scan',group:'spine',systemId:'sol',radius:400,duration:15,maxSpeed:60,keeps:true,task:{line:'Get the survivor out of the EAS Cadiz',doing:'Boarding team at work'}},
        onSuccess:'pod',onFailure:'wreckLost'
      },
      wreckLost:{
        title:'The Cadiz breaks up',radio:'clear',
        text:'The Cadiz breaks up, and the life sign goes off your scanner. Nobody came out.',
        objective:{type:'choice'},
        choices:[continueTo('on','homeward','Fly home','The fleet is on its way to Babylon 5.')]
      },
      pod:{
        title:'The woman in the spine',radio:'clear',
        text:'Your boarding team brings her across in a rescue pod, with the cut cables still in her arms. She is breathing, and her eyes are open. There is a Psi Corps badge on her collar. Two channels open at once.',
        voices:[{speaker:'Bester, by Corps relay',text:'That is a Corps telepath, Captain. Clark put her in that coffin without asking us. I want her back. All of them. You’ll find the Corps knows how to say thank you.'},
          {speaker:'Franklin, by message from Mars',text:'Get her to Medlab. I’ll be on the next transport. I don’t care whose badge she wore. We get her out of that thing, and then she decides who she belongs to.'}],
        objective:{type:'choice'},
        choices:[
          {id:'franklin',label:'Get her to Medlab, as Franklin asks',pull:'order',consequence:'You keep her aboard. Dock at Babylon 5; she chooses for herself when she wakes. The free clinics will hear who brought her in.',
            next:'franklin',effects:[flag('ch4.darkness','franklin'),remember('canon_franklin'),...favour('civilian')]},
          {id:'corps',label:'Hand her to Bester’s transport',pull:'ambition',consequence:'A Corps transport jumps in and takes the pod. The Corps says thank you. 300 cr.',
            next:'corps',effects:[flag('ch4.darkness','corps'),credits(300),remember('canon_bester')]}
        ]
      },
      franklin:{
        title:'Medlab',
        instruction:'Dock at Babylon 5 with the pod. Medlab has a team waiting.',
        // Mission cargo is loaded only at a berth, so nothing goes into the hold: the dock is the delivery.
        text:'Fly home to Babylon 5 with the pod aboard and dock. Medlab has a team waiting at the bay; Franklin is still on Mars.',
        events:[vigil],
        hails:[...solNews,presence('bay','Medlab orderly, by message','Bay six, Captain. We’ve got a surgical team and a gurney. Doctor Franklin left instructions. Long ones.','new_harbor')],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'home'
      },
      corps:{
        title:'The Corps takes her',
        instruction:'Wait while the Corps transport takes the pod and leaves through the gate.',
        text:'A Corps transport comes out of the gate, takes the pod aboard with a tractor beam and turns for home. Hold while it goes.',
        enter:[{type:'spawn',group:'corpsShip',systemId:'sol',arrival:'gate',position:landmarkPoint('sol','gate',{across:-1500,up:500,along:7600}),ships:[{hullId:'hyperion',name:'Psi Corps transport Ninth Hour',role:'support',faction:'earth',invulnerable:true}],
          hostile:false,formation:'loose'}],
        events:[{id:'ninth-arrives',trigger:{kind:'gateArrival',group:'corpsShip',phase:'emerged'},after:0,effects:[]},
          elapsed('handoff',5,[depart('corpsShip')],endgameSignal('Bester, by Corps relay','Ninth Hour has her, Captain. I’ve made a note of your kindness. We keep very good records.'),{following:'ninth-arrives'})],
        objective:{type:'wait',seconds:0,until:{groupExited:{group:'corpsShip',kind:'gate'}}},
        onSuccess:'homeward'
      },
      homeward:{
        title:'Home',
        instruction:'Fly home to Babylon 5 and dock.',
        text:'Fly home to Babylon 5 and dock.',
        events:[vigil],
        hails:solNews,
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'home'
      },
      home:{
        title:'Fewer than they left',at:at('epsilon','station'),
        departLine:'The news crawl has started over from the top. Somebody in the corridor is cheering; somebody else is telling them to shut up.',
        text:'The White Stars broke Clark’s ambush at Sol. White Star Six and her crew were lost. A hybrid beam crippled the flagship and critically wounded Commander Susan Ivanova. Marcus took command and brought the surviving ships home while you covered their withdrawal. Ivanova is in Medlab.\n\nWhile the White Stars were fighting at Sol, Garibaldi, Franklin and Lyta got Sheridan out of Clark’s prison on Mars.',
        voices:[{speaker:'Medlab orderly',text:'The telepath you cut out of the Cadiz is in Medlab. She’s breathing without the ship. Doctor Franklin will take over when he’s back from Mars.',when:{flag:'ch4.darkness',equals:'franklin'}},
          {speaker:'Dock clerk',text:'The Psi Corps transport Ninth Hour left Sol with the telepath from the hybrid destroyer. Bester’s signed for her.',when:{flag:'ch4.darkness',equals:'corps'}}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','Stand down','The fleet is home.',{effects:[reputation('minbari',3),reputation('earth',2)],
          epilogues:[{when:{flag:'ch4.flagshipCovered',equals:'close'},text:'Loyalist fighters nearly cut off the flagship’s escape. Marcus brought it home. Commander Ivanova is critically wounded and in Medlab. Sheridan is free.'}],
          epilogue:'The destroyers are broken. Marcus brought the flagship home. Commander Ivanova is critically wounded and in Medlab. Sheridan is free.'})]
      },
      overrun:{
        title:'The flagship’s screen broke',
        text:'Too much fire got through to Ivanova’s ship. Marcus has recalled the White Stars to get her out. The rest of the fleet has lost its cover.',
        objective:{type:'choice'},
        choices:[continueTo('run','failure','Withdraw','No fee.',{epilogue:'The White Stars had to break formation to cover Ivanova’s escape.'+sheridanFreed})]
      },
      broken:{
        title:'The line broke',
        text:'The White Star line broke. What is left of the fleet is running for the gate.',
        objective:{type:'choice'},
        choices:[continueTo('run','failure','Run with them','No fee.',{epilogue:'The White Star line broke. The fleet ran for the gate, and Clark’s destroyers own the sky.'+sheridanFreed})]
      }
    }
  },
  // ---------------- 4.5 Endgame (Mars, then Earth) ----------------
  // The grid's two phases share a node so both use the same ships, and an ordinary retry resets the whole engagement.
  {
    id:'ch4-endgame',version:31,kind:'campaign',chapter:4,
    canon:{event:'The Mars Resistance and Lyta disable Clark’s destroyers; Clark turns the planetary defence grid on Earth and takes his own life; Sheridan’s fleet and Lefcourt’s Apollo destroy the platforms; Marcus gives his life to save Ivanova',episode:'Endgame',year:2261},
    title:'4.5 · Endgame',
    contact:{name:'Delenn',role:'Minbari ambassador',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Delenn',approach:'person'},
    premise:'The fleet is going home to Earth, by way of Mars. Delenn would like you with it.',
    brief:{job:'Fly with Sheridan’s fleet to Mars, then on to Earth.',success:'The fleet reaches Earth and Earth is safe.',failure:'You are driven off at Mars, or the fleet fails at Earth.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sol, Mars at the edge of the system, then Earth. Report back to Babylon 5 for the debrief. 1200 cr for each eligible pilot on success, and Earth and Minbari regard.',
    requirements:{resolved:['ch4-darkness-light'],minYear:2261,maxYear:2261},
    start:'fleet',
    rewards:{credits:1200,failureCredits:0,poolFrom:'the Mars resistance',
      pool:[{outfit:'listeningArray',grade:'Unique',odds:35},{outfit:'houseDrive',grade:'Rare',odds:35},{outfit:'regimeMarines',grade:'Unique',odds:30}]},
    nodes:{
      fleet:{
        title:'The fleet leaves for Earth',at:at('epsilon','station'),
        departLine:'Delenn turns back to the window. The last White Star is going out. “Go well, Captain.”',
        text:'The fleet is leaving. Delenn stands at the window with her hands folded, watching the White Stars go out one at a time.\n\nDelenn: “John is taking us to Earth. First Mars, where Mr. Garibaldi’s people have waited a long time for help. Then home, for him.” She turns. “I would like you there, Captain. You have been with us since before the Shadow War, and I would like our friends to be there when he goes home.”',
        voices:[{speaker:'Delenn',text:'The telepath whom you brought to Medlab has asked about you. She wishes to know whether you are coming back.',when:{flag:'ch4.darkness',equals:'franklin'}},
          {speaker:'Tu’Rel, Narn volunteer',text:'I was a prisoner in a Centauri mine. The council read my name from the clerk’s registry, and my cousin heard which mine it was. I am told that the clerk offered you money, and you gave his registry to us. I have asked to serve on a ship near yours.',when:{flag:'ch4.longNight',equals:'council'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','mars','Fly with the fleet','The gate course to Sol, then out to Mars.')]
      },
      mars:{
        title:'Mars',
        instruction:'Jump to Sol and fly to the marker on the approach to Mars.',
        text:'Take the gate course to Sol and fly out to the marker on the approach to Mars, far out in the system.',
        enter:[{type:'spawn',group:'mars-hybrids',systemId:'sol',position:landmarkPoint('sol','mars',{across:-400,up:400,along:1200}),ships:[{hullId:'omega-hybrid',name:'Loyalist destroyer · Lyta’s target',role:'set-piece',count:2,faction:'earth',invulnerable:true}],hostile:false,formation:'line'}],
        nameTags:['mars-hybrids'],
        hails:[presence('garibaldi','Garibaldi, resistance channel','Captain, Garibaldi. You’re late, everybody’s late, Mars is used to it. Two destroyers over the domes. Don’t waste your shots on the destroyers. Can’t hurt ’em. Lyta’s got a better idea.','sol'),
          presence('lyta','Lyta, by message','Captain, there are frozen telepaths on two transports. The Shadows altered them to run warships. Get them close to those destroyers. I’ll wake them from here, and they can shut the ships down.','sol')],
        objective:{type:'travel',systemId:'sol',position:landmarkPoint('sol','mars',{across:-5225,up:300,along:8760}),radius:1500},
        onSuccess:'chorus'
      },
      chorus:{
        title:'Escort the telepath transports',
        instruction:'Stop the lead Nightwatch Starfury and get at least one transport to the marked point.',
        text:'Two supply ships are climbing toward the destroyers with frozen telepaths in their holds: the sleepers Franklin has kept on Babylon 5 since last year. The Shadows built them to run warships. Lyta can wake them, once they are close. Disable or destroy the lead Nightwatch Starfury and escort at least one transport to the marked point.',
        alert:'Four minutes to stop the lead interceptor and get one transport through. If both transports go down, the mission is lost.',
        enter:[{type:'spawn',group:'chorus',systemId:'sol',position:landmarkPoint('sol','mars',{across:-5500,up:300,along:9000}),ships:[{hullId:'cargo',name:'Telepath transport Long Quiet',role:'passenger-ferry'},{hullId:'cargo',name:'Telepath transport Open Hand',role:'passenger-ferry'}],
            route:{destination:landmarkPoint('sol','mars',{up:300,along:4200})},hostile:false,formation:'convoy'},
          {type:'spawn',group:'mars-lead',systemId:'sol',position:marsJam.points.lead,ships:[{hullId:'starfury',name:'Nightwatch lead interceptor',role:'attacker',faction:'earth',tier:'green',sectorGuard:true}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'chorus',escortGraceSeconds:12,formation:'loose'},
          {type:'spawn',group:'mars-wing',systemId:'sol',position:marsJam.points.wing,ships:[{hullId:'starfury',name:'Nightwatch Starfury',role:'attacker',count:2,faction:'earth',tier:'green'}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'chorus',escortGraceSeconds:12,formation:'loose'},
          // The 4.4 fork decides who is out here: Garibaldi's Starfury (the woman went to Medlab), or one hunter fewer (she went to Bester).
          {type:'spawn',group:'mars-third',systemId:'sol',position:marsJam.points.third,ships:[{hullId:'starfury',name:'Nightwatch Starfury Gray Seven',role:'attacker',faction:'earth',tier:'green'}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'chorus',escortGraceSeconds:12,formation:'loose'},
          {type:'spawn',group:'mars-fury',systemId:'sol',position:marsJam.points.fury,ships:[{hullId:'starfury',name:'Mars Resistance Starfury',role:'support',faction:'earth',tier:'standard'}],hostile:false,defendGroup:'chorus',formation:'loose',when:{flag:'ch4.darkness',equals:'franklin'}},
          // A pilot who kept the sleepers' names from the Corps (3.2) is met by the woman who carries the list.
          {type:'spawn',group:'late-shift',systemId:'sol',position:marsJam.points.cutter,ships:[{hullId:'salt-jackal',name:'Freeport cutter Late Shift',role:'support',faction:'civilian',tier:'green'}],hostile:false,defendGroup:'chorus',formation:'loose',when:{flag:'ch3.manifest',equals:'kept'}},
          {type:'spawn',group:'second-bell',systemId:'sol',position:marsJam.points.secondBell,ships:[{hullId:'salt-jackal',name:'Second Bell',role:'support',faction:'civilian',tier:'green'}],hostile:false,defendGroup:'chorus',formation:'loose',when:airFlown},
          {type:'spawn',group:'long-handle',systemId:'sol',position:marsJam.points.longHandle,ships:[{hullId:'salt-jackal',name:'Long Handle',role:'support',faction:'civilian',tier:'green'}],hostile:false,defendGroup:'chorus',formation:'loose',when:airTold}],
        hails:[presence('patient','Franklin, resistance channel','Captain, the woman you brought to Medlab woke up. She was inside that destroyer when Clark’s people planned this ambush, and she made my staff write down every word. Garibaldi’s sent a Starfury out to you. Use it.','sol',{when:{flag:'ch4.darkness',equals:'franklin'}})],
        nameTags:['mars-hybrids'],
        // Garibaldi speaks as they break: two lines in the same second left his with one second on the screen.
        events:[elapsed('nightwatch-break',6,[launch('mars-lead','mars-wing','mars-third')],endgameSignal('Garibaldi, resistance channel','Nightwatch fighters, coming for the transports. Somebody tell ’em they’re not invited.')),
          elapsed('corps-recall',12,[holdFire('mars-third'),depart('mars-third')],{speaker:'Bester, by Corps relay',text:'One of the pilots in front of you belongs to the Corps, Captain. I’ve told him to go home. You returned one of ours, and I don’t care to be in anyone’s debt.',systemId:'sol'},{when:{flag:'ch4.darkness',equals:'corps'}}),
          elapsed('nella',21,[],{speaker:'Nella Orr, aboard the Late Shift',text:'Captain, it’s Nella Orr. I’ve still got the list of telepaths you gave me. The woman flying this ship found her sister’s name on it, and her sister is asleep on one of those transports. She isn’t much of a pilot, but she won’t leave her.',systemId:'sol'},{when:{flag:'ch3.manifest',equals:'kept'}}),
          elapsed('both-boats',27,[],{speaker:'Dot Kowalczyk, Long Handle',text:'Long Handle and Second Bell, on your left. We’ve new boats, with guns on. There was a vote. You lead and we’ll follow, same as any load.',systemId:'sol'},{when:airTold}),
          elapsed('one-boat',27,[],{speaker:'Reyes, Second Bell',text:'Second Bell. It’s just me. Dot won’t fly with you, because of what was in that crate. I’m supposed to be on your left. Is this left?',systemId:'sol'},{when:airDropped}),
          elapsed('halfway',33,[],{speaker:'Telepath transport channel',text:'Cargo’s steady. Thirty people, and the only sound is the coolers. Keep us moving, Captain.',systemId:'sol'})],
        objective:{type:'all',objectives:[
          {type:'escort',group:'chorus',systemId:'sol',destination:landmarkPoint('sol','mars',{up:300,along:4200}),radius:600,minSurvivors:1},
          {type:'down',group:'mars-lead'}
        ]},
        timeout:240,onSuccess:'wake',onFailure:'chorusLost'
      },
      // The victory over Mars, seen before the paymaster's box covers the view.
      wake:{
        title:'The sleepers wake',
        instruction:'Watch the destroyers. Lyta is waking the telepaths.',
        text:'On Mars, Lyta reaches out, and the sleepers wake all at once. Your comm screams in a voice that isn’t sound. The destroyers’ running lights stutter, their guns go cold, and they drift.',
        events:[elapsed('reaches-out',0,[],null,{beat:{camera:'frame',focus:'mars-hybrids',from:'side',label:true,seconds:5,cue:'triumph',line:null}}),
          elapsed('lights-out',1,[{type:'cripple',group:'mars-hybrids'}],endgameSignal('Lyta, open channel','The destroyers have stopped, Captain. The sleepers have them.')),
          elapsed('dark',6,[])],
        objective:{type:'wait',seconds:0,until:eventFired('dark')},
        onSuccess:'paymaster'
      },
      paymaster:{
        title:'Clean Ledger',
        text:'The destroyers hang dark over Mars, and their guns are cold.\n\nOn the edge of the fight hangs a shuttle of the Nightwatch, Clark’s loyalty police, with its drive out. Its pilot is calling you on a private band.',
        enter:[flag('canon.marsFreed',true),
          {type:'spawn',group:'shuttle',systemId:'sol',position:landmarkPoint('sol','mars',{across:900,up:350,along:4600}),ships:[{hullId:'starfury',name:'Nightwatch shuttle Clean Ledger',role:'freighter',faction:'earth',disabled:true}],hostile:false,formation:'loose'}],
        voices:[{speaker:'Nightwatch paymaster, Clean Ledger',text:'Pilot. I’ve got the Mars payroll in this hull. Give me ninety seconds to wipe the names and half the payroll is yours. Nobody ever has to know.'},
          {speaker:'Garibaldi, resistance channel',text:'That guy signed off on every family on Mars that got a knock on the door. I want him in a room with a lawyer. Your call. I know which one I’d make.'},
          {speaker:'Number One, Mars resistance',text:'There are four hundred filters running down here with your name on them. That man paid my neighbours to inform on each other. I want to know which ones. I’m asking you, and I don’t ask.',when:airTold},
          {speaker:'Number One, Mars resistance',text:'There was a bomb in with those filters, and I found it with four minutes left on it. You took money to say nothing. There’s a lot more money in that shuttle, pilot.',when:airDropped}],
        objective:{type:'choice'},
        choices:[
          {id:'hold',label:'Hold the shuttle for Garibaldi’s people',pull:'order',consequence:'Resistance marines take him. His list goes to the Mars provisional council, and every family on it will hear who kept it.',
            next:'earth',effects:[flag('ch4.mars','held'),remember('canon_garibaldi'),...favour('civilian')]},
          {id:'payroll',label:'Take half the payroll and look away',pull:'ambition',consequence:'The paymaster erases the list. 400 cr. Mars finds it gone, and half the pay with it.',
            next:'earth',effects:[flag('ch4.mars','payroll'),credits(400),...wronged('civilian','Mars found the list gone and half the pay missing.')]}
        ]
      },
      earth:{
        title:'Form up off Earth',
        instruction:'Fly to the marker off Earth and form up on the White Stars.',
        text:'Fly to the marked approach off Earth. The Agamemnon is leading three wings in on separate headings. Form on the White Stars in the centre.',
        // The ships of the Mars step go home: over Earth their names would only cover the fight.
        enter:[depart('chorus','mars-wing','mars-third','mars-fury','late-shift','second-bell','long-handle')],
        hails:[presence('sheridan','Sheridan, EAS Agamemnon','All wings, hold to your assigned sector. Earthforce ships coming across, stand clear of our approach or take a flank. Either way, we’re going home.','sol')],
        objective:{type:'travel',systemId:'sol',position:gridPoints.approach,radius:1050},
        onSuccess:'grid'
      },
      grid:{
        music:'critical',title:'Earth’s defence grid',
        instruction:'Attack the two centre defence platforms and protect the White Stars.',
        text:'Break the incoming salvos or cover the White Stars against the fighter screen. Hit either centre platform or hold a four-second scan lock. Your White Stars will join the attack and focus on marked targets. Earthforce covers the west and north sectors. Leave the inner platform to the fleet.',
        alert:'Hit a centre platform, or hold it in your sights for four seconds. Clear both before time runs out.',
        enter:[
          earthSpawn('alliance',gridPoints.alliance,[reliefShips('Centre wing White Star',3)],{hostile:false,attackGroup:'grid-wing'}),
          earthSpawn('defectors',gridPoints.westWing,[{hullId:'omega',name:'West wing Earthforce destroyer',role:'support',faction:'earth',count:2,tier:'veteran'},earthFighter('West wing Starfury',2)],{hostile:false,attackGroup:'west-screen'}),
          earthSpawn('earth-screen',gridPoints.eastWing,[earthFighter('North America wing Starfury',5,'elite'),reliefShips('North America wing White Star',2)],{hostile:false,attackGroup:'north-screen'}),
          earthSpawn('flagship',gridPoints.flagship,[{hullId:'omega',name:'EAS Agamemnon',role:'support',invulnerable:true,faction:'earth'}],{hostile:false,attackGroup:'north-screen',anchored:true}),
          defencePlatforms('grid',gridPoints.grid,'Centre defence platform',2,'alliance',{sectorGuard:true}),
          defencePlatforms('grid-west',gridPoints.west,'West defence platform',2,'defectors'),
          defencePlatforms('grid-east',gridPoints.east,'North America outer platform',1,'earth-screen'),
          defencePlatforms('grid-final',gridPoints.final,'North America inner platform · Fleet finish',1,'flagship',{sectorGuard:true,canDisable:false,scriptedHullFloor:.1}),
          earthSpawn('grid-wing',gridPoints.localScreen,[earthFighter('Loyalist Starfury',3)],{hostile:true,attackGroup:'alliance',awake:true}),
          earthSpawn('west-screen',gridPoints.westScreen,[earthFighter('Loyalist Starfury',2)],{hostile:true,attackGroup:'defectors',awake:true}),
          earthSpawn('north-screen',gridPoints.northScreen,[earthFighter('Loyalist Starfury',2)],{hostile:true,attackGroup:'earth-screen',awake:true})
        ],
        hails:[presence('incoming','Sheridan, EAS Agamemnon','Missiles up from the grid. Fighters, break the salvos. Earthforce, keep the outer wings clear. Centre wing, stay with your White Stars.','sol',{urgent:true})],
        guard:['alliance'],nameTags:['flagship'],
        battle:{allies:gridAllies,enemies:gridEnemies},
        designation:{groups:['grid'],lockSeconds:4,holdSeconds:25,multiplier:1.6},
        events:[
          elapsed('scorched-earth',outwardSeconds,platformGroups.map(group=>({type:'chargeBeam',group,seconds:inwardSeconds})),
            {...endgameSignal('Senator Crosby, EarthDome','Captain Sheridan, Clark is dead. His last order turned the platform beams on Earth. We’ve lost the override. Please get those guns off the planet.'),urgent:true},
            // From outside and a little to one side: Earth is behind the platforms.
            {beat:{camera:'frame',focus:'grid',from:[8,4,-9],label:true,seconds:5,cue:'critical',line:null}}),
          elapsed('west-engage',0,[{type:'retarget',group:'defectors',attackGroup:'grid-west'}],null,{following:'scorched-earth'}),
          elapsed('north-engage',0,[{type:'retarget',group:'earth-screen',attackGroup:'grid-east'}],null,{following:'scorched-earth'}),
          {id:'centre-fire',after:0,trigger:{kind:'designated',group:'grid'},when:eventFired('scorched-earth'),
            effects:[{type:'retarget',group:'alliance',attackGroup:'grid',combatStandoff:900}],hail:endgameSignal('Centre wing','We have your mark. White Stars, take that platform.')},
          // Sector guard admits only pilot fire until the wing receives this order or the designation above.
          elapsed('centre-assist',0,[{type:'retarget',group:'alliance',attackGroup:'grid',combatStandoff:900}],
            endgameSignal('Centre wing','We see your hits. White Stars, move in on the centre platforms.'),
            {following:'scorched-earth',when:{all:[{groupDamaged:'grid'},{not:eventFired('centre-fire')},{not:{groupDown:'grid'}}]}}),
          sectorDown('centre-dark','grid','Centre sector dark. Both platforms are down.',[{type:'retarget',group:'alliance',attackGroup:'grid-wing'}]),
          sectorDown('west-dark','grid-west','West sector dark. Earthforce confirms both platforms are down.'),
          sectorDown('north-outer-dark','grid-east','North America outer platform is down. The north wing has the inner platform.',[{type:'retarget',group:'earth-screen',attackGroup:'grid-final',combatStandoff:900}]),
          sectorDown('inner-disabled','grid-final','Inner platform disabled. Its stored charge can still fire. Stand clear for the fleet to finish it.'),
          elapsed('break-contact',outwardSeconds+inwardSeconds-.5,[holdFire(...gridEnemies)],
            endgameSignal('Fleet control','Centre wing, break off. The fleet will cover your withdrawal.'),
            {when:{not:{all:['grid','grid-west','grid-east'].map(groupDown=>({groupDown}))}}})
        ],
        objective:{type:'all',objectives:[{type:'down',group:'grid'},
          {type:'wait',seconds:0,until:{all:[eventFired('scorched-earth'),{groupDown:'grid-west'},{groupDown:'grid-east'}]}}]},
        timeoutImpact:'Your wing ran out of time. The defence grid fired on Earth. Orbital beams struck residential districts and killed civilians.',
        timeout:outwardSeconds+inwardSeconds,onSuccess:'closing',onFailure:'glassed'
      },
      closing:{
        title:'The last platform',
        instruction:'Keep the fighters off the Agamemnon until the last platform is down.',
        alert:'Keep the fighters off the Agamemnon. Break off before she hits. If the platform fires, the eastern seaboard is lost.',
        text:'All three wings have cleared their sectors. The inner platform is still charging. Keep the fighters off the Agamemnon. Break off before she hits.',
        // The platform's own fighters go for her engines, and only the pilots can stop them. She is safe either way, and the Apollo always comes in time.
        // They come in two pairs, one from each side, so there is work until Lefcourt calls: the second waits by the platform until `second-pair`.
        enter:[earthSpawn('ram-wing',gridPoints.ramWing,ramPair,{hostile:true,attackGroup:'flagship',awake:true,formation:'loose'}),
          earthSpawn('ram-wing',gridPoints.ramSecond,ramPair,{hostile:true,attackGroup:'flagship',awake:true,hold:true,join:true,formation:'loose'})],
        optional:{id:'engines',label:'Keep the fighters off the Agamemnon',objective:{type:'destroy',group:'ram-wing'}},
        guard:['flagship'],
        battle:{allies:gridAllies,enemies:gridEnemies},
        events:[
          elapsed('last-charge',0,[{type:'chargeBeam',group:'grid-final',seconds:42}]),
          elapsed('ramming',1,[{type:'maneuver',group:'flagship',destination:gridPoints.ram,speed:RAM_SPEED}],
            endgameSignal('Sheridan, EAS Agamemnon','Our forward guns are gone. The inner platform is still bearing on the eastern seaboard. Helm, put the bow on it. Give me every engine.'),
            {beat:{camera:'frame',focus:'flagship',from:'behind',label:true,seconds:5,cue:'critical',line:null}}),
          // Each call has the time it takes to read before the next one comes.
          elapsed('engines-needed',10,[],endgameSignal('Sheridan, EAS Agamemnon','Captain, they’re going for my engines. Give me twenty more seconds and you can have what’s left of them.'),{when:{not:{groupDown:'ram-wing'}}}),
          elapsed('second-pair',10,[launch('ram-wing')],null,{when:{not:{groupDown:'ram-wing'}}}),
          elapsed('second-pair-called',17,[],endgameSignal('Fleet control','Two more fighters, on the Agamemnon’s other side.'),{when:{not:{groupDown:'ram-wing'}}}),
          {id:'engines-holding',after:8,unless:'engine-lost',trigger:{kind:'down',group:'ram-wing'},effects:[],
            hail:endgameSignal('Sheridan, EAS Agamemnon','Engines are holding. Thank you. Now get clear. There’s no sense in both of us doing this.')},
          elapsed('engine-lost',22,[],endgameSignal('Sheridan, EAS Agamemnon','We’ve lost one. Keep her straight. …Captain, that’s close enough. Get clear.'),{unless:'engines-holding'}),
          // Keep Lefcourt's warning intact and fire while Agamemnon is still closing.
          elapsed('apollo-arrives',25,[earthSpawn('apollo',gridPoints.apollo,[{hullId:'omega',name:'EAS Apollo',role:'support',invulnerable:true,faction:'earth'}],{hostile:false,attackGroup:'grid-final'})],
            endgameSignal('General Lefcourt, EAS Apollo','Agamemnon, get clear. I have a firing line on the platform.'),{following:'ramming',beat:{camera:'frame',focus:'apollo',from:'side',label:true,seconds:5,cue:null,line:null}}),
          // The pilot already cleared the sectors. Drift during the approach must not cost the win.
          elapsed('apollo-shot',5,[{type:'cripple',group:'grid-final',by:'apollo',fatal:true}],null,
            // Both in one picture: the platform goes, and the Agamemnon is almost on it.
            {following:'apollo-arrives',beat:{camera:'frame',focus:'grid-final',with:['flagship'],from:'side',seconds:5,cue:'triumph',line:null}}),
          elapsed('grid-dark',5,[],endgameSignal('General Lefcourt, EAS Apollo','Clear shot. The platform is gone. Good to have you back, John.'),{following:'apollo-shot'})
        ],
        objective:{type:'wait',seconds:0,until:eventFired('grid-dark')},
        timeoutImpact:'The last platform fired on Earth before the fleet could silence it. Civilians on the ground were killed.',
        clock:{seconds:42,label:'Last platform fires in'},clockLabel:'Last platform fires in',timeout:65,onSuccess:'quiet',onFailure:'glassed'
      },
      glassed:{
        title:'Earth took the hit',
        enter:[...clearGridAirspace(),...platformGroups.map(group=>({type:'cripple',group,fatal:true}))],
        text:'The first calls from Earth come in while the grid is still firing. A hospital has lost power. A rescue crew needs the firing to stop so they can get into a collapsed apartment block. Then the channel goes dead.\n\nOver North America, Sheridan turns the Agamemnon onto a collision course. The Apollo draws alongside and destroys the last platform. Fleet control orders your wing clear.',
        objective:{type:'choice'},
        // Failure does not decide canon (review 2026-12-05): the fleet still silences the grid, Earth is freed and Clark dies, without you.
        choices:[continueTo('home','failure','Head home','You left Earth orbit while rescue crews searched the ruins.',{effects:canonEndgame,
          epilogue:'By the time Apollo destroyed the last platform, whole apartment blocks on Earth had collapsed. Rescue crews worked through the night, listening for people trapped under the concrete.\n\nClark is dead and Earth is free. When the casualty lists reached Babylon 5, families crowded the arrivals hall to read them. The lists kept changing for days.\n\nThen word came from Medlab. Susan Ivanova had been dying of her wounds. Marcus Cole used an alien machine that moves life from one person to another, and gave her all of his. She will live.'})]
      },
      quiet:{
        title:'Grid’s dark',
        text:'The Apollo’s shot ends the grid attack. Nobody on the fleet channel says anything for a while. Then ISN, Earth’s news channel, comes back on air. Earthforce has ordered every ship to cease fire.',
        // The fleet stays over Earth until the debrief, so it doesn't queue at the gate ahead of the pilot. Marcus's debrief names it below:
        // a group a later step still names is not sent home.
        enter:[holdFire(...gridEnemies,...gridAllies,'apollo'),holdFire('ram-wing'),depart('grid-wing','west-screen','north-screen','ram-wing'),flag('canon.earthLiberated',true),flag('canon.clarkDead',true)],
        voices:[{speaker:'Sheridan, fleet channel',text:'We did it. Clark is gone, and we’re home. A lot of people died to get us here. Let’s make sure it was worth it.'}],
        objective:{type:'choice'},
        choices:[continueTo('home','weeks','Fly home','Back to Babylon 5.')]
      },
      weeks:{
        title:'Return to Babylon 5',
        instruction:'Dock at Babylon 5 for the fleet debrief.',
        text:'Dock at Babylon 5 for the fleet debrief. The reports from Mars and Earth are coming in on the way.',
        // The fleet reports play in flight. Franklin's private message waits at the dock.
        events:[elapsed('mars-report',20,[],{speaker:'Garibaldi, Resistance recording',text:'We took the bunkers. Clark’s officers came out with their hands up. Number One’s got the new provisional council in one room, and they’re already yelling at each other. So Mars has a government again.',systemId:'sol'})],
        hails:[presence('grid-report','Delenn, fleet debrief','General Lefcourt, who commands the Apollo, was John’s teacher at the Academy. This morning Clark sent him to stop us. This afternoon he saved John’s life. I have thanked him, Captain. I wish to thank you as well.','proxima')],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'marcus'
      },
      marcus:{
        title:'After the fleet came home',at:at('epsilon','station'),speaker:{name:'Dr. Stephen Franklin',role:'Medlab',channel:'message'},
        departLine:'The dock lights are still on for the ships coming home.',
        text:'The report from EarthDome says that Clark took his own life before he could be arrested. The note on his desk read Scorched Earth. If he couldn’t keep the planet, he meant to leave nothing on it. That is why the platforms turned.\n\nAfter the report, there is a private message from Medlab about Marcus Cole.',
        voices:[
          {speaker:'Franklin, private message',text:'He was with the fleet, Captain. He left it while we were still fighting and flew back to Babylon 5, to Susan. She was dying, and there was nothing I could do for her. When I worked out what he was planning I tried to warn Medlab, but Clark’s jammers were up.'},
          {speaker:'Franklin, private message',text:'There’s an alien machine on the station that moves life out of one person and into another. I’ve kept it locked away for years, so nobody could do what he did. He gave her all of his. Susan’s going to live. I have to tell her how.'}
        ],
        objective:{type:'choice'},
        choices:[continueTo('done','success','Close the debrief','End the mission.',{effects:[holdFire(...gridAllies,'apollo'),flag('canon.marcusDied',true),reputation('earth',4),reputation('minbari',2)],
          epilogue:'Mars is free. Earth is free. Clark is dead, and the grid is dark. Marcus Cole is dead. Ivanova lives.'})]
      },
      chorusLost:{
        title:'Mars is still dark',
        text:'The telepaths missed their chance. The destroyers still hold the sky over the domes.',
        objective:{type:'choice'},
        choices:[continueTo('on','failure','Head home','No fee.',{effects:[flag('canon.marsFreed',true),...canonEndgame],
          epilogue:'The window over Mars closed. Garibaldi’s people found another way, and Mars rose anyway. The fleet went on to Earth, silenced the grid and freed it; Clark is dead. Then word comes from Medlab. Susan Ivanova was dying of her wounds, and Marcus Cole used an alien machine that moves life from one person to another. He gave her all of his.'})]
      }
    }
  }
];
