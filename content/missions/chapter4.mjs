// Chapter 4 · 2261 · No Surrender, No Retreat (mission design plan section 4; design cards in docs/plans/chapters/ch4.md, arc notes and
// coordinator answers in docs/plans/chapters/arc-threads-ch4-ch5.md sections 5-7; engine contract items 1-7 of 2026-12-03).
// Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from content/consequences/canon-phrases.json (one
// pivot per mission), every story fork is ◇ order against ◆ ambition marked by canon camp, and canon ships are invulnerable.
// 4.1 and 4.3 are single definitions whose route follows the pilot's compact (branches on a node, as 3.3 does). A definition has one offer,
// so 4.1 is offered by Sheridan in Command and the patron's order reaches a sworn pilot as a message there.
// Morden is registered only to 2260 (his Zócalo presence keys on that entry), so his 2261 messages are hails, never scene voices.
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {intoTheFire} from './coriana.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';

const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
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
// The transports climb a long tangent lane to the gate at their own 200 m/s (10, 14 and 16.5 km). Long Tare starts nearest and Night Scale farthest, so
// they jump about 74, 93 and 106 s after the first lift, the gate's own lane and jump included. Night Scale is still climbing when the planet-killer lights up at 80 s.
const karGate=[-150,32,3114],karTangent=unit([0.804,0,0.463]);
const coopStart={'coop-long-tare':along(karGate,[karTangent,11000]),'coop-second-shift':along(karGate,[karTangent,15000]),'coop-night-scale':along(karGate,[karTangent,17600])};
const liftLane=along(karGate,[karTangent,7500],[[0,1,0],250]);
const coopNames={'coop-long-tare':'Cooperative transport Long Tare','coop-second-shift':'Cooperative transport Second Shift','coop-night-scale':'Cooperative transport Night Scale'};
const coopSpawn=group=>({type:'spawn',group,systemId:'kar_desh_belt',position:coopStart[group],ships:[{hullId:'cargo',name:coopNames[group],role:'passenger-ferry',faction:'narn'}],
  route:{destination:gateStop('kar_desh_belt'),independent:true,gateDeparture:true},hostile:false,formation:'loose'});
const coopGroups=Object.keys(coopStart);
const looterShips=count=>[{hullId:'salt-jackal',name:'Belt looter',role:'attacker',count,tier:'standard'}];
// The planet-killer comes out of its own jump point beyond the limb, crosses slowly to its firing station and leaves through another at the
// end of its route (contract items 3 and 4), a few seconds into `strike`.
const pkArrive=[-7300,-800,-1900],pkStation=[-5714,-1709,750];
const probeAt=[-8000,300,2000];
const probeScan={id:'probe-logged',after:0,trigger:{kind:'proximity',group:'probe',distance:600},effects:[flag('secret.ch4.probeScanned',true)],
  hail:{speaker:'Your sensor log',text:'Unregistered probe, outer belt. Hull material unmatched. Emitting on a band nobody uses. Logged.',systemId:'kar_desh_belt'}};
// Looters move down the line: when their transport jumps, dies or is left without power, they turn on the next one (contract item 2 `departed`).
// The line's events for one node (6): each hand-off, and each loss halving the bunks. Hails only where the node passes them.
const lineEvents=({nightScaleHail}={})=>[
  {id:'long-tare-departed',after:0,trigger:{kind:'departed',group:'coop-long-tare'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-second-shift'}]},
  {id:'long-tare-destroyed',after:0,trigger:{kind:'down',group:'coop-long-tare'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-second-shift'},flag('ch4.coopSurvivors','half')]},
  {id:'second-shift-departed',after:0,trigger:{kind:'departed',group:'coop-second-shift'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-night-scale'}]},
  {id:'second-shift-destroyed',after:0,trigger:{kind:'down',group:'coop-second-shift'},effects:[{type:'retarget',group:'looters',attackGroup:'coop-night-scale'},flag('ch4.coopSurvivors','half')]},
  {id:'night-scale-destroyed',after:0,trigger:{kind:'down',group:'coop-night-scale'},effects:[flag('ch4.coopSurvivors','half')]},
  ...(nightScaleHail?[{id:'night-scale-departed',after:0,trigger:{kind:'departed',group:'coop-night-scale'},effects:[],hail:nightScaleHail}]:[])];
// Word of mouth: the third answer on every route (Va’Leth at G’Thar tells how a Narn dock was emptied under the occupation). Nothing goes
// out on the open band, so the second looters never come.
const leakDrill=(pull,extra='')=>({id:'drill',label:'Ask Kel’Rosh to call a leak drill',pull,
  consequence:'The whole colony walks to the ships with a bag each, as it does every month. Every bunk fills, and looters listening in hear only a drill. No extra pay.'+extra,
  when:{word:'leak-drill'},requirement:'The clinic runner at G’Thar Relief Platform in Quadrant 14, one jump from Ventari, has emptied a Narn dock without raising an alarm. You can leave and come back.',
  next:'cover',effects:[flag('ch4.colony','drill'),flag('ch4.coopSurvivors','full'),flag('ch4.leakDrill',true),reputation('narn',2),remember('kel_rosh')]});
const noisy=anyOf('ch4.colony',['warned','relayed','listed']);
const weighmasterAtWork='Kel’Rosh is weighing ore on a scale older than he is. He doesn’t stop.';
const weighmasterQuestion='Kel’Rosh: “You’ve got a face like a pilot with news. Say it or buy something.”';
const decideText=weighmasterAtWork+'\n\n'+weighmasterQuestion;

// ---------------- 4.2 The Long Night (Narn) ----------------
const nightSide=landmarkPoint('narn','narn-port',{across:-1500,up:-182,along:1060});
const picketNode=({count,radius,flank})=>({
  title:'Past the occupation picket',
  text:'Jump to Narn and dock at the Narn Relief Anchorage with the crate. The picket’s scan rings show on your display. Stay outside them.'+(flank?' Dar’Keth’s marker runs down the night side.':''),
  alert:'If the picket completes a scan, the crate is seized.',
  hails:[presence('buoy','Cooperative buoy, by relay','Ventari Cooperative. Survivors at Tau Ceti. Do not salvage here. Some of this was people’s houses.','copper_exchange',{when:{all:[{flag:'canon.karDeshDestroyed',equals:true},{not:{flag:'ch4.coopSurvivors',equals:'none'}}]}}),
    presence('registry','Cooperative buoy, by relay','Colony registry K-D-four-one-one. Colony registry K-D-four-one-one.','copper_exchange',{when:{all:[{flag:'canon.karDeshDestroyed',equals:true},{flag:'ch4.coopSurvivors',equals:'none'}]}}),
    flank?presence('darketh','Dar’Keth, resistance band','Human. You shot my drive out two years ago and let me walk. My mother’s on the clinic list. Follow me down the night side. They don’t watch it.','narn'):
      presence('resistance','Narn resistance, by band','Picket’s doubled since the last run. Good luck. We mean it.','narn'),
    {id:'manifest',speaker:'Occupation Sentri',text:'Inbound freighter, transmit manifest. Inbound freighter, I am talking to you.',systemId:'narn',trigger:{kind:'scanWarning',group:'picket'}}],
  enter:[{type:'spawn',group:'picket',systemId:'narn',position:landmarkPoint('narn','gate',{up:28,along:-1558.2}),ships:[{hullId:'sentri',name:'Occupation Sentri',role:'customs-checkpoint',count,faction:'centauri',stock:0,credits:0},
    {hullId:'octurion',name:'Occupation cruiser',role:'customs-checkpoint',faction:'centauri',invulnerable:true,stock:0,credits:0}],hostile:false,formation:'screen'},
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
  const {role='set-piece',faction='earth',count,tier,invulnerable,disabled,stock,credits,toughness,boardingRetry,sectorGuard,...orders}=options;
  return {type:'spawn',group,systemId:proxima,position,ships:[{
    hullId,name,role,faction,...(count&&{count}),...(tier&&{tier}),...(invulnerable&&{invulnerable}),
    ...(disabled&&{disabled}),...(stock!==undefined&&{stock}),...(credits!==undefined&&{credits}),
    ...(toughness&&{toughness}),...(boardingRetry&&{boardingRetry}),...(sectorGuard&&{sectorGuard})
  }],formation:'line',...orders};
};
const omega=(group,name,orders={})=>proximaSpawn(group,proximaFleet[group],'omega',name,{invulnerable:true,...orders});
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
  lead:landmarkPoint('sol','mars',{across:-2300,up:520,along:6000})
}};
// Three sectors on the gate-facing hemisphere. Relative radius and arc angle keep the separate fights clear of Earth.
const earth=systemBodies('sol').find(body=>body.id==='earth'),earthCenter=[earth.x,earth.y,earth.z];
const earthNormal=unit(earthCenter.map(x=>-x)),earthTangent=unit([earthNormal[2],0,-earthNormal[0]]);
const earthOrbit=(angle,altitude)=>along(earthCenter,[earthNormal,(earth.radius+altitude)*Math.cos(angle)],[earthTangent,(earth.radius+altitude)*Math.sin(angle)]);
export const earthGrid={systemId:'sol',points:{
  approach:earthOrbit(0,3700),grid:earthOrbit(0,1300),alliance:earthOrbit(-.09,2660),localScreen:earthOrbit(.10,2320),
  west:earthOrbit(-.68,1380),westWing:earthOrbit(-.78,3060),westScreen:earthOrbit(-.69,2100),
  east:earthOrbit(.63,1320),eastWing:earthOrbit(.79,3000),northScreen:earthOrbit(.64,2100),
  // Aim through the platform. Leave room for the Omega's bow and another
  // 630 m at full speed during the three-second reactor warning after Apollo hits.
  final:earthOrbit(.47,1250),flagship:earthOrbit(.47,3300),ram:earthOrbit(.47,900),apollo:earthOrbit(.58,2700)
}};
const gridPoints=earthGrid.points,platformGroups=['grid','grid-west','grid-east','grid-final'];
const gridAllies=['alliance','defectors','earth-screen','flagship'],gridEnemies=[...platformGroups,'grid-wing','west-screen','north-screen'];
const earthSpawn=(group,position,ships,options={})=>({type:'spawn',group,systemId:'sol',position,ships,formation:'line',...options});
const defencePlatforms=(group,position,name,count,attackGroup,guards={})=>earthSpawn(group,position,
  [{hullId:'grid-satellite',name,role:'platform',faction:'earth',count,...guards}],{hostile:true,attackGroup});
const earthFighter=(name,count=1,tier='standard')=>({hullId:'starfury',name,role:'support',faction:'earth',count,tier});
const reliefShips=(name,count)=>({hullId:'white-star',name,role:'support',faction:'minbari',count,tier:'veteran'});
const endgameSignal=(speaker,text)=>({speaker,text,systemId:'sol'});
const eventFired=id=>({eventFired:id});
const sectorDown=(id,group,text,effects=[])=>({id,after:0,trigger:{kind:'down',group},effects,when:eventFired('scorched-earth'),hail:endgameSignal('Fleet control',text)});
const clearGridAirspace=()=>[holdFire(...gridEnemies,...gridAllies,'apollo'),depart(...gridAllies,'grid-wing','west-screen','north-screen','apollo')];
const outwardSeconds=18,inwardSeconds=142;
// The canon that 4.4 sets on every exit, success or failure (chapter 5 reads the same history either way).
const canonEndgame=[flag('canon.earthLiberated',true),flag('canon.clarkDead',true),flag('canon.marcusDied',true)];
// The evacuation lane is an authored site at the planet's limb; the pacing sweep checks hostile spawns against it.
export const chapterFourMissions=[
  {
    id:'ch4-apotheosis',version:14,kind:'arc',chapter:4,side:'narn',
    canon:{event:'The Vorlons destroy worlds touched by the Shadows and the Shadows strike back; the Vorlon ambassador is destroyed on Babylon 5',episode:'Falling Toward Apotheosis; The Long Night',year:2261},
    title:'Falling Toward Apotheosis',
    contact:{name:'John Sheridan',role:'Babylon 5 commanding officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'John Sheridan',approach:'person'},
    premise:'The Vorlons have stopped pretending. Worlds the Shadows have touched are being burned, and a Narn cooperative world in Ventari is on the list.',
    brief:{job:'Reach the Ventari cooperative and cover its transports out of the system.',success:'At least one transport clears the jump gate.',failure:'All three transports are lost.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Ventari, a hold over the transport lane and a return to Babylon 5. 720 cr for each eligible pilot on success, and Narn regard.',
    requirements:{resolved:['ch3-shadow-dancing'],minYear:2261,maxYear:2261,when:{not:{flag:'canon.ancientsDeparted',equals:true}}},
    start:'call',
    rewards:{credits:720,failureCredits:0},
    nodes:{
      call:{
        title:'Word about Ventari',
        text:'Sheridan is back aboard Babylon 5. Report to Command for the Ventari evacuation.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'order'
      },
      order:{
        title:'Children first',
        departLine:'Sheridan is already turning back to the map. “Children, then the sick, then everyone else. Don’t let them argue about it.”',
        text:'Sheridan is back from Z’ha’dum, the Shadows’ own world, where everyone thought he had died. Lorien stands beside him in Command, watching the Ventari survey on the wall. He is older than any people alive, and he came back with Sheridan.\n\nSheridan: “The Vorlons were supposed to be on our side. Lorien says they’ve stopped pretending. They’re killing whole worlds now, anywhere their old enemies the Shadows have touched. Ventari is next and I can’t stop it.” He hands you a slate. “I can get people off. Children first, then the sick, then everyone else. That’s the list.”',
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Take the evacuation orders','Get the people at Ventari Cooperative to their transports.')],
        // The Shadow broker's payment for stopping the black ship is sent with his private instructions.
        branches:[{when:{compact:'vorlon'},next:'orderV'},{when:{all:[{compact:'shadow'},{flag:'secret.ch3.blackShipStopped',equals:true}]},next:'orderS',effects:[credits(100)]},{when:{compact:'shadow'},next:'orderS'}]
      },
      orderV:{
        title:'Two cups of tea',
        departLine:'Quill’s message ends on her hand, turning the cup a quarter turn. The channel closes before you can answer.',
        text:'A message from Valens Passage waits at your berth. Neris Quill has poured two cups and is drinking neither.\n\nNeris Quill: “Ventari has been touched. It will be cleansed. A few of the people there work for us, and they’ll be told in time.” She turns her cup a quarter turn. “You won’t tell the others sooner. That’s the job.”',
        voices:[{speaker:'Neris Quill',text:'You held a line once when it cost a ship. They noticed.',when:{flag:'ch3.patronRoute',equals:'formation'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Fly to Ventari','Take the gate course to Ventari Cooperative.')]
      },
      orderS:{
        title:'A quiet lane',
        departLine:'The recording loops back to the code chit sliding across the bar. Someone at Gorash wants it used.',
        text:'A recording from the Gorash anchorage bar waits at your berth. A code chit lies on the bar in front of the camera.',
        voices:[{speaker:'Hadrik Sorel, by message',text:'There’s a probe in the Ventari belt. Ours, as it happens. The Vorlons found it, so now they’re going to burn the place down to the rock. The co-op’s beacon calls every looter in the sector. Jam it and you’ll have a quiet lane.',when:{not:{flag:'ch3.blackGlassLost',equals:true}}},
          {speaker:'Hadrik Sorel, by message',text:'Our friends noticed what you did to one of their ships. They aren’t angry. They’re interested.',when:{all:[{flag:'secret.ch3.blackShipStopped',equals:true},{not:{flag:'ch3.blackGlassLost',equals:true}}]}},
          {speaker:'Gorash relay',text:'Sorel’s stool is empty. Recorded instruction follows. Probe, Ventari outer belt. Cooperative beacon, jam on arrival. Codes attached.',when:{flag:'ch3.blackGlassLost',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('go','belt','Fly to Ventari','Take the gate course to Ventari Cooperative.')]
      },
      belt:{
        title:'The Ventari Cooperative',
        text:'Take the gate course to Ventari and dock at the cooperative station.',
        enterOnArrival:'kar_desh_belt',
        hails:[presence('traffic','Ventari traffic','Ventari lane’s open. Busy, though. Everybody’s going the other way.','kar_desh_belt'),
          presence('morden-want','Morden, by message','Captain. You told me once what you wanted. I hope you still want it.','epsilon',{when:{all:[{compact:'shadow'},{flag:'ch1.mordenAnswer',equals:'want'}]}}),
          presence('morden-duty','Morden, by message','Captain. You told me once you only wanted to do your job. You said duty. Let’s see whose.','epsilon',{when:{all:[{compact:'shadow'},{flag:'ch1.mordenAnswer',equals:'duty'}]}})],
        enter:[{type:'spawn',group:'probe',systemId:'kar_desh_belt',position:probeAt,ships:[{hullId:'cargo',name:'Unregistered probe',role:'set-piece',invulnerable:true}],hostile:false,formation:'loose'}],
        events:[probeScan],
        objective:{type:'dock',systemId:'kar_desh_belt',portId:'kar_desh_belt-port'},
        branches:[{when:{compact:'vorlon'},next:'decideV'},{when:{compact:'shadow'},next:'decideS'}],
        onSuccess:'decideN'
      },
      decideV:{
        title:'What the weighmaster isn’t told',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “Whatever it is, pilot, it weighs the same if you carry it out the door.”',
        text:[weighmasterAtWork,
          'The Vorlons are coming for Ventari. Sheridan sent me to get people out. Quill’s people already know where to board. Everyone else is still reporting for shift.',
          'Kel’Rosh can warn the whole cooperative over the shift channel. More families would make it onto the ships, and every looter listening would know where to find them. If I keep quiet, we’ll have an easier escort and empty bunks.',
          weighmasterQuestion].join('\n\n'),
        italicParagraphs:[1,2],
        objective:{type:'choice'},
        choices:[
          {id:'silent',label:'Keep silent, as Quill ordered',pull:'order',consequence:'The relief office staff board and the shift goes on. Half the bunks fill.',
            next:'cover',effects:[flag('ch4.colony','silent'),flag('ch4.coopSurvivors','half'),remember('valens_relief_intermediary')]},
          {id:'warn',label:'Warn the colony',pull:'ambition',consequence:'Every bunk fills. The noise will bring more looters, and Quill will know before you leave the dock.',
            next:'cover',effects:[flag('ch4.colony','warned'),flag('ch4.coopSurvivors','full'),reputation('narn',2),remember('kel_rosh')]},
          leakDrill('ambition',' Quill will work out afterwards what you did.')
        ]
      },
      decideS:{
        title:'The beacon',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “Whatever it is, pilot, it weighs the same if you carry it out the door.”',
        text:decideText+'\n\nThe cooperative’s distress beacon blinks on your board, broadcasting on every band.',
        objective:{type:'choice'},
        choices:[
          {id:'jam',label:'Jam the beacon, as Sorel ordered',pull:'ambition',consequence:'A quiet lane and fewer looters. The transports go out half full. 250 cr.',
            next:'cover',effects:[flag('ch4.colony','jammed'),flag('ch4.coopSurvivors','half'),credits(250),remember('gorash_supply_broker')]},
          {id:'relay',label:'Relay it, as the lanes’ rule says',pull:'order',consequence:'Two League freighters answer and take the overflow. So do more looters.',
            next:'cover',effects:[flag('ch4.colony','relayed'),flag('ch4.coopSurvivors','full'),reputation('narn',2),remember('kel_rosh')]},
          leakDrill('order')
        ]
      },
      decideN:{
        title:'Sheridan’s list',at:at('kar_desh_belt','kar_desh_belt-port'),
        departLine:'Kel’Rosh calls after you without looking up from the scale. “Whatever it is, pilot, it weighs the same if you carry it out the door.”',
        text:decideText+'\n\nFamilies are sitting on their bags along the dock. A man is waving a credit chit, asking for berths for his whole crew.',
        objective:{type:'choice'},
        choices:[
          {id:'list',label:'Board by Sheridan’s list',pull:'order',consequence:'The list boards in order, slowly. Every bunk fills, and the noise brings more looters.',
            next:'cover',effects:[flag('ch4.colony','listed'),flag('ch4.coopSurvivors','full'),reputation('narn',2),remember('canon_sheridan')]},
          {id:'paying',label:'Paying passengers first',pull:'ambition',consequence:'Paying crews board fast and quietly. Half the bunks fill. 200 cr.',
            next:'cover',effects:[flag('ch4.colony','paying'),flag('ch4.coopSurvivors','half'),credits(200),remember('kel_rosh')]},
          leakDrill('order')
        ]
      },
      cover:{
        title:'Over the lift lane',
        text:'Undock and take station over the transport lane, inside the marked ring. The transports will climb past you to the gate.',
        events:[probeScan],
        objective:{type:'travel',systemId:'kar_desh_belt',position:liftLane,radius:1500},
        onSuccess:'gate'
      },
      gate:{
        title:'Hold the lane',
        text:'Three transports are climbing from the lift to the gate, and they won’t wait for you. Keep the looters off them until the last one jumps.',
        alert:'If all three transports are lost, the evacuation fails.',
        enter:[...coopGroups.map(coopSpawn),
          {type:'spawn',group:'looters',systemId:'kar_desh_belt',position:landmarkPoint('kar_desh_belt','gate',{across:195,up:420,along:5130}),ships:looterShips(2),hostile:true,attackGroup:'coop-long-tare',escortGraceSeconds:15,formation:'loose'}],
        hails:[presence('long-tare-up','Kel’Rosh','Long Tare’s up. Three hundred and eleven aboard. Second Shift, stop arguing and close your hatch.','kar_desh_belt')],
        // A node takes at most 8 events, so the climb is two nodes: `gate` (0-30 s) and `burn` (30-120 s); each has a timeout past its wait so a failed node resolves. Group triggers read state, so
        // `burn` repeats the hand-offs without hails (an event whose condition already holds fires again on entry).
        events:[
          elapsed('contacts',10,[],{speaker:'Ventari traffic',text:'Escort, traffic. Two contacts off the belt, low, not squawking.',systemId:'kar_desh_belt'}),
          ...lineEvents()
        ],
        objective:{type:'wait',seconds:30},timeout:60,
        failWhen:{all:coopGroups.map(group=>({groupDown:group}))},
        onSuccess:'burn',onFailure:'lost'
      },
      burn:{
        title:'Hold the lane',
        text:'Something has come out of nowhere above Ventari. Keep the looters off the transports until the last one jumps.',
        alert:'If all three transports are lost, the evacuation fails.',
        enter:[{type:'spawn',group:'pk',systemId:'kar_desh_belt',position:pkArrive,arrival:'vortex',ships:[{hullId:'vorlon-planet-killer',name:'Vorlon planet-killer',role:'set-piece',invulnerable:true,faction:'vorlon'}],
          route:{destination:pkStation,speed:32,independent:true},hostile:false,formation:'loose'}],
        hails:[presence('pk-arrive','Ventari traffic','Unknown contact. No gate. It opened its own.','kar_desh_belt'),
          presence('pk-climb','Kel’Rosh','Keep climbing. Don’t look at it. Climb.','kar_desh_belt'),
          // A hail of its own: the hand-off event above never fires once the looters are down, and the line must play either way.
          presence('long-tare-through','Kel’Rosh','Long Tare’s through.','kar_desh_belt',{when:{groupDeparted:'coop-long-tare'}})],
        events:[
          ...lineEvents({nightScaleHail:{speaker:'Kel’Rosh',text:'Night Scale’s through. That’s the count. That’s all of it.',systemId:'kar_desh_belt'}}),
          elapsed('looters-two',15,[{type:'spawn',group:'looters2',systemId:'kar_desh_belt',position:landmarkPoint('kar_desh_belt','gate',{across:-1400,up:900,along:6600}),ships:looterShips(2),hostile:true,attackGroup:'coop-night-scale',escortGraceSeconds:15,formation:'loose'}],
            {speaker:'Ventari traffic',text:'Two more. They heard the beacon too.',systemId:'kar_desh_belt'},{when:noisy}),
          // The charge is the warning: traffic calls it, the client shows the strike alert and the planet's bearing, and the planet breaks 18 s later.
          elapsed('strike',50,[{type:'bodyStrike',systemId:'kar_desh_belt',kind:'shatter',by:'pk',chargeSeconds:14,flag:'canon.karDeshDestroyed'}],
            {speaker:'Ventari traffic',text:'It’s stopped over the planet. It’s lighting up. All transports, burn for the gate and don’t look back.',systemId:'kar_desh_belt'})
        ],
        objective:{type:'wait',seconds:90},timeout:120,
        failWhen:{all:coopGroups.map(group=>({groupDown:group}))},
        onSuccess:'strike',onFailure:'lost'
      },
      strike:{
        title:'Ventari is gone',
        text:'The thing that killed Ventari turns, slowly, opens a hole in space, and goes.',
        enter:[{type:'jumpOut',group:'pk'}],
        hails:[presence('count','Kel’Rosh','…two hundred and six. Two hundred and six on Night Scale.','kar_desh_belt',{when:{not:{groupDown:'coop-night-scale'}}}),
          presence('count-lost','Kel’Rosh','Leave the Night Scale column blank. I need the manifests from the other ships.','kar_desh_belt',{when:{groupDown:'coop-night-scale'}}),
          presence('quill-silent','Neris Quill, by message','It’s done. You did as you were asked.','kar_desh_belt',{when:{flag:'ch4.colony',equals:'silent'}}),
          presence('quill-warned','Neris Quill, by message','It’s done. You did as you liked. I’ll remember which.','kar_desh_belt',{when:{flag:'ch4.colony',equals:'warned'}}),
          presence('quill-drill','Neris Quill, by message','It’s done. I’m told there was a leak. There was no leak, Captain.','kar_desh_belt',{when:{all:[{compact:'vorlon'},{flag:'ch4.colony',equals:'drill'}]}}),
          presence('sorel','Hadrik Sorel, by message','Now everybody’s seen what the Vorlons are. Funny how that works.','kar_desh_belt',{when:{all:[{compact:'shadow'},{not:{flag:'ch3.blackGlassLost',equals:true}}]}}),
          presence('relay','Gorash relay','Recorded instruction, Hadrik Sorel. Account noted. Return to your registered berth.','kar_desh_belt',{when:{all:[{compact:'shadow'},{flag:'ch3.blackGlassLost',equals:true}]}}),
          presence('sheridan','Sheridan, by message','Get them home. However those bunks got filled, I’ll hear about it soon enough. Right now, just get them home.','kar_desh_belt',{when:{any:[anyOf('ch4.colony',['listed','paying']),{all:[{flag:'ch4.colony',equals:'drill'},{not:{compact:'vorlon'}},{not:{compact:'shadow'}}]}]}})],
        objective:{type:'wait',seconds:20},
        onSuccess:'home'
      },
      home:{
        title:'Home',
        text:'The relief cutters are meeting the transports at Tau Ceti. Take the gate course to Epsilon and dock at Babylon 5 for the passenger count.',
        hails:[presence('kessa','Kessa Dorn, by relay','My cutters met your transports at Tau Ceti. We’ve got blankets. We’ve got not enough blankets.','epsilon',{when:anyOf('side.elder',['custom','passage'])})],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'count'
      },
      count:{
        title:'The count',at:at('epsilon','station'),
        departLine:'The dock clerk is still reading the Tau Ceti manifest when you go. She doesn’t look up from the names.',
        text:'The Tau Ceti relief manifest is on the dock board. Somebody has written the transports’ names above it by hand.',
        voices:[{speaker:'Tau Ceti relief manifest',text:'Ventari Cooperative. Every bunk was full. About eight hundred aboard, all landed.',when:{flag:'ch4.coopSurvivors',equals:'full'}},
          {speaker:'Tau Ceti relief manifest',text:'Ventari Cooperative. About four hundred aboard. The rest of the list is marked “not boarded”.',when:{flag:'ch4.coopSurvivors',equals:'half'}}],
        objective:{type:'choice'},
        choices:[continueTo('count','success','Read the manifest','The transports reached Tau Ceti.',{epilogue:'Ventari is gone. The transports that cleared the gate reached Tau Ceti with everyone they carried.'})]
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
    id:'ch4-long-night',version:12,kind:'arc',chapter:4,side:'narn',
    canon:{event:'Cartagia dies on Centauri Prime and Narn is freed; the occupation forces withdraw',episode:'The Long Night',year:2261},
    title:'The Long Night',
    contact:{name:'Ha’Rin',role:'Clinic organiser',systemId:'copper_exchange',portId:'copper_exchange-port'},
    offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Ha’Rin',approach:'bar'},
    premise:'The occupation has banned the clinic’s medicine on Narn. Ha’Rin has a crate at Mokafa and needs them on the ground.',
    brief:{job:'Get the clinic’s medicine down to Narn without being stopped.',success:'The crate reaches the clinic.',failure:'The crate is seized.',
      risks:['cargo-inspection','legal-exposure','war-lane','lasting-choices','faction-standing']},
    stakes:'Three jumps by the gate course through Ventari and Quadrant 14, a run past a scan picket, and a call to make at Narn. 760 cr for each eligible pilot on success.',
    requirements:{resolved:['ch4-apotheosis'],minYear:2261,maxYear:2261,when:{all:[{not:{flag:'canon.narnFreed',equals:true}},{not:{flag:'canon.ancientsDeparted',equals:true}}]}},
    start:'crates',
    rewards:{credits:760,failureCredits:0},
    nodes:{
      crates:{
        title:'One crate',at:at('copper_exchange','copper_exchange-port'),
        departLine:'Ha’Rin taps the crate lid twice as you go. “Antibiotics on top. If they open it, they open that one.”',
        text:'Ha’Rin has a crate under the canteen table and her boots on it.\n\nHa’Rin: “Antibiotics, burn gel, one crate. The occupation banned all of it for the clinic last month.”',
        voices:[{speaker:'Ha’Rin',text:'We’re still open. Just.',when:{flag:'ch2.clinicOpen',equals:true}},
          {speaker:'Ha’Rin',text:'We’re in a cellar now. It’s dry, mostly.',when:{not:{flag:'ch2.clinicOpen',equals:true}}},
          {speaker:'Ha’Rin',text:'You know how this is done. Don’t make me explain it twice.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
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
        text:'Ha’Rin checks the crate twice. Someone runs past the door shouting in Narn. Then someone else.\n\nHa’Rin: “What is that? What’s—” She stops and listens. “Cartagia’s dead. They’re saying the Emperor’s dead.”',
        objective:{type:'choice'},
        choices:[continueTo('look','rising','Go and look','Undock into Narn orbit.',{effects:[remember('ha_rin')]})]
      },
      rising:{
        title:'Narn traffic control',
        text:'The picket stops scanning. Then it turns and goes home. Hold in Narn orbit and listen.',
        enter:[flag('canon.narnFreed',true),
          {type:'spawn',group:'narn-rising',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:300,up:-232,along:260}),ships:[{hullId:'frazi',name:'Narn Frazi',role:'support',count:3,faction:'narn'}],route:{destination:landmarkPoint('narn','gate',{across:1200,up:368,along:-658.2}),speed:70,independent:true},hostile:false,formation:'loose'}],
        hails:[presence('control','Narn traffic control','All vessels. This is Narn traffic control. Narn traffic control.','narn')],
        events:[elapsed('again',15,[],{speaker:'Narn traffic control',text:'Say it again for the log. This is Narn traffic control.',systemId:'narn'}),
          elapsed('frazi',30,[],{speaker:'Narn Frazi',text:'Frazi wing, climbing. Nobody’s stopping us. Nobody’s even asking.',systemId:'narn'})],
        objective:{type:'wait',seconds:40},
        onSuccess:'stranded'
      },
      stranded:{
        title:'Pale Coin',
        text:'A Centauri shuttle is drifting four kilometres off the port with its drive out, and the Frazi are circling it. Get alongside, slow down and board it.',
        enter:[{type:'spawn',group:'shuttle',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:2800,up:268,along:2860}),ships:[{hullId:'cargo',name:'Centauri shuttle Pale Coin',role:'freighter',faction:'centauri',disabled:true,boardingRetry:true}],hostile:false,formation:'loose'}],
        events:[elapsed('pale-coin-frazi',15,[],{speaker:'Pale Coin',text:'One of the Frazi just went past close enough to read my name. Please. I can see your running lights.',systemId:'narn'}),
          elapsed('pale-coin-case',35,[],{speaker:'Pale Coin',text:'There is a case aboard. Records. If they board me first, it goes out the airlock and so do I.',systemId:'narn'}),
          elapsed('pale-coin-hatch',60,[],{speaker:'Pale Coin',text:'The hatch is on the dorsal side. It sticks. Kick it.',systemId:'narn'})],
        hails:[presence('pale-coin','Pale Coin','Freighter! Human freighter. My drive is gone and those Frazi are not here to help me. I have a family on Centauri Prime. I have money.','narn')],
        objective:{type:'board',group:'shuttle'},
        timeout:150,onSuccess:'registry',onFailure:'clinicOnly',
        // A surviving shuttle can hail us even when the boarding window closes.
        failureBranches:[{cause:'timeout',when:{groupDisabled:'shuttle'},next:'registry'}]
      },
      clinicOnly:{
        title:'The names we have',
        text:'Ha’Rin lays the clinic receipt on the table. Beside it is a sheet of paper headed “Missing”. There are only three names on it.\n\nHa’Rin: “We lost Pale Coin. Whatever was in that case went with her.” She uncaps her pen. “These three had family at the clinic today. I’ll start with them.”',
        objective:{type:'choice'},
        choices:[continueTo('done','success','File the clinic receipt','The medicine reached the clinic. The registry was lost.',{epilogue:'Narn is free. The clinic got its medicine. With the registry lost aboard Pale Coin, families began putting the list together one name at a time.'})]
      },
      registry:{
        title:'The registrar',
        text:'A thin Centauri in a clerk’s coat, hair half pinned up, holds a data case as if it might bite.\n\nRegistrar Vasca: “Every Narn sent to the labour camps. Names, camps, dates. It’s all in here.” He doesn’t let go of it. “If they take me, they take this too. If you fly me to the Centauri line, I’ll pay you well and they’ll get it someday. Probably.”',
        voices:[{speaker:'Dar’Keth',text:'That case has my brother in it somewhere.',when:{flag:'secret.ch2.deserterSpared',equals:true}}],
        objective:{type:'choice'},
        choices:[
          {id:'council',label:'Hand him and his registry to the Narn council',pull:'order',consequence:'The registry starts finding people. What happens to Vasca is Narn business.',
            next:'council',effects:[flag('ch4.longNight','council'),reputation('narn',3),remember('ha_rin')]},
          {id:'fee',label:'Take his fee and fly him to the Centauri line',pull:'ambition',consequence:'Vasca lives. The registry goes to Centauri Prime with him. 300 cr.',
            next:'lineRun',effects:[flag('ch4.longNight','fee'),credits(300),reputation('narn',-2),reputation('centauri',1),remember('tullio_vasca')]}
        ]
      },
      council:{
        title:'The council',
        text:'Dock at the Narn Relief Anchorage with Vasca and his case. The council is meeting in the port.',
        objective:{type:'dock',systemId:'narn',portId:'narn-port'},
        onSuccess:'councilEnd'
      },
      councilEnd:{
        title:'Read aloud',at:at('narn','narn-port'),
        departLine:'Somebody at the council table has started reading names. You can still hear it at the airlock.',
        text:'Two council guards take Vasca by the elbows, not roughly. Ha’Rin takes the case.\n\nHa’Rin: “We’ll start with the camps nearest home. Then the rest.”',
        objective:{type:'choice'},
        choices:[continueTo('done','success','Leave them to it','The crate reached the clinic.',{epilogue:'Narn is free. The occupation went home in the night, and the clinic got its crate. The council read the registry aloud for three days.'})]
      },
      lineRun:{
        title:'The Centauri line',
        text:'Fly Vasca to the Narn jump gate. A Centauri transport is holding just inside it for whoever got out.',
        objective:{type:'travel',systemId:'narn',position:landmarkPoint('narn','gate',{along:-358.2}),radius:800},
        onSuccess:'lineEnd'
      },
      lineEnd:{
        title:'Probably',
        text:'Vasca crosses to the Centauri transport with the case under his coat. He pays you at the hatch and counts it twice.',
        objective:{type:'choice'},
        choices:[continueTo('done','success','Turn for home','The crate reached the clinic.',{epilogue:'Narn is free. The occupation went home in the night, and the clinic got its crate. Vasca is on Centauri Prime. So is the list.'})]
      },
      seized:{
        title:'The picket took the crate',
        text:'The picket matched your manifest and took the crate off you at the anchorage.',
        objective:{type:'choice'},
        choices:[continueTo('seized','failure','Tell Ha’Rin','No fee.',{epilogue:'The picket took the crate. Narn was free by morning anyway, and the clinic made do.'})]
      }
    }
  },
  intoTheFire,
  {
    id:'side-proxima',version:21,kind:'campaign',chapter:4,sideHelp:'holds',// Proxima's own patrols saved Mercy Bell for a pilot who never fired
    canon:{event:'Sheridan breaks the blockade of Proxima III; a White Star collides with the Pollux; surviving destroyers choose their course; Ivanova announces the liberation',episode:'No Surrender, No Retreat',year:2261},
    title:'4.2 · No Surrender, No Retreat',
    contact:{name:'Susan Ivanova',role:'Babylon 5 executive officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Susan Ivanova',approach:'person'},
    premise:'Clark has shut off food and water to Proxima III. Sheridan is taking the White Stars in, and Ivanova wants you on the rear screen.',
    brief:{job:'Fly rear screen with Alpha Wing, then escort the rescue cutter at Proxima.',success:'The cutter makes a pickup and clears the fight. Dock at Proxima.',failure:'The screen breaks, the cutter is lost, or nobody is recovered.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Four jumps to Proxima, a fleet engagement and a rescue run. 600 cr for each eligible pilot on success, and Earth regard.',
    requirements:{resolved:['ch4-into-the-fire'],minYear:2261,maxYear:2261},
    start:'call',
    rewards:{credits:600,failureCredits:0,rewardFamily:'weapon',gearWhen:{flag:'side.proxima',equals:'prize'}},
    nodes:{
      call:{
        title:'Minding the store',at:at('epsilon','station'),
        departLine:'Ivanova is back at her console. “Go, Civilian. Alpha would appreciate some company that shoots back.”',
        text:'Ivanova pushes a blockade plot across her console. Six Earthforce transponders sit between Proxima III and its jumpgate.\n\nIvanova: “The Shadow War is over. Apparently nobody told President Clark that was our cue to stop killing people. Proxima is running out of food and water. Ten thousand people tried to get out on refugee ships. His destroyers killed them.\n\n“Sheridan is taking back Earth. He starts at Proxima. Civilian, fly rear screen with Alpha Wing. Clear the loyalist fighters off the White Stars’ backs. When the rescue cutter launches, you’re its cover. Get it in to the pods and out again. I want names from both sides on the list of people we bring home.”',
        objective:{type:'choice'},
        choices:[continueTo('go','blockade','Fly to Proxima','Take the gate course to Proxima and join Alpha on the rear screen.')]
      },
      blockade:{
        title:'Rear screen with Alpha',
        text:'Fly to the rear screen at Proxima. On Sheridan’s order, stop the Starfurys launching from Heracles. The White Stars have the destroyers. Stay inside the screen until the rescue cutter calls.',
        alert:'Target Clark-loyal Starfurys. Hit either wing, draw fire or protect Alpha. Hold the marked screen through the recall.',
        enterOnArrival:'proxima',
        enter:[
          whiteStars('whitestars',proximaPoint(2680,345,-2240),'heracles'),
          omega('heracles','EAS Heracles',{hostile:true,awake:true,hold:true,attackGroup:'whitestars'}),
          omega('pollux','EAS Pollux',{hostile:true,awake:true,hold:true,anchored:true,attackGroup:'whitestars'}),
          omega('nemesis','EAS Nemesis',{hostile:true,awake:true,hold:true,attackGroup:'whitestars'}),
          omega('vesta','EAS Vesta',{hostile:true,awake:true,hold:true,attackGroup:'whitestars'}),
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
            proximaSpawn('alpha',proximaPoint(0,120,-1550),'starfury','Alpha 7',{invulnerable:true,attackGroup:'loyal'})
          ],
            fleetHail('Sheridan, fleet channel','Return fire. Alpha, keep the rear clear. Civilian, stay with them.')),
          elapsed('pollux-launch',26,[loyalFighters('loyal-reinforcements',proximaFleet.reinforcements,{carrierGroup:'pollux',attackGroup:'alpha',awake:true})],
            fleetHail('Alpha 7','Second launch from Pollux. Take the Starfurys. Leave the destroyers to the White Stars.')),
          {id:'alpha-turns',after:26,unless:'pollux-impact',trigger:{kind:'down',group:'loyal'},
            effects:[{type:'retarget',group:'alpha',attackGroup:'loyal-reinforcements'}]},
          elapsed('furies-neutral',31,[],fleetHail('Sheridan, fleet channel','Furies is holding her fire. Give her plenty of room.')),
          elapsed('collision-approach',33,[proximaSpawn('whitestar-hit',proximaPoint(-2300,450,-3550),'white-star','White Star, damaged',{
            faction:'minbari',invulnerable:true,route:{destination:proximaPoint(-420,450,-3550),speed:180,independent:true,departs:true}
          })]),
          elapsed('vesta-stands-down',38,[holdFire('vesta')],
            fleetHail('Proxima fleet relay','Vesta’s crew has retaken the bridge. Guns are cold.')),
          elapsed('juno-withdraws',42,[depart('juno')],fleetHail('Alpha 7','Juno’s heading for the gate. Let her go.')),
          closeTo('white-star-crippled','whitestar-hit','pollux',430,[{type:'cripple',group:'whitestar-hit',by:'pollux'}],{
            beat:{focus:'whitestar-hit',seconds:7,cue:'critical',line:{speaker:'Alpha 7',text:'White Star’s drive is out. She’s drifting straight into Pollux.'}}
          }),
          closeTo('pollux-impact','whitestar-hit','pollux',285,[{type:'scriptedCollision'}],{
            following:'white-star-crippled',hail:fleetHail('Alpha 7','Pollux and the White Star are gone. No beacons from either hull.')
          }),
          elapsed('flank-turns',0,[{type:'retarget',group:'whitestars-flank',attackGroup:'nemesis'}],null,
            {following:'pollux-impact',unless:'nemesis-surrenders'}),
          elapsed('nemesis-surrenders',54,[{type:'cripple',group:'nemesis',by:'whitestars-flank'},
            {type:'retarget',group:'whitestars-flank',attackGroup:'heracles'}],
            fleetHail('Proxima fleet relay','Nemesis has lost her drive and is signaling surrender.')),
          elapsed('sheridan-recall-order',60,[holdFire('whitestars','whitestars-flank','heracles')],
            fleetHail('Sheridan, fleet channel','Heracles, the lane is lost. Recall your fighters and hand Proxima back to its government.')),
          elapsed('heracles-recalls',67,[holdFire('alpha'),depart('loyal','loyal-reinforcements')],
            fleetHail('Heracles bridge','Commander Levitt has relieved Captain Hall. Heracles surrenders. All fighters, return to your ships.'))
        ],
        objective:{type:'defend',group:'loyal',creditGroups:['loyal-reinforcements'],protectGroup:'alpha',drawFireCredit:.5,
          systemId:proxima,position:rearScreen,radius:2500,minDamage:12,seconds:70,until:{groupDestroyed:'pollux'}},
        clockFrom:'arrival',timeout:220,onSuccess:'rescue',onFailure:'drivenOff',
        failureBranches:[{cause:'timeout',when:{groupDestroyed:'pollux'},next:'missedScreen'}]
      },
      rescue:{
        title:'Mercy Bell',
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
        text:'Marrow Point is breaking away after the recall. Her bridge hasn’t answered. Disable her drive before she takes the colony lane.',
        alert:'If Marrow Point breaks up, there is nobody left to surrender.',
        hails:[presence('marrow-runs','Sheridan, fleet channel','Civilian, Mercy Bell is clear. Marrow Point is making for the colony. Take out her drive if you can. Give her crew a chance to come home.',proxima)],
        enter:[proximaSpawn('stray',proximaFleet.marrow,'artemis','Earthforce frigate Marrow Point',{
          role:'attacker',tier:'green',boardingRetry:true,sectorGuard:true,hostile:true,
          route:{destination:proximaPoint(450,120,-6250),speed:50,independent:true,departs:true}
        })],
        objective:{type:'disable',group:'stray'},
        timeout:300,onSuccess:'surrender',onFailure:'wrecked'
      },
      surrender:{
        title:'Please don’t',
        text:'Lt. Cmdr. Okafor, on an open channel: “Marrow Point. This is the XO. I’ve relieved my captain. We’re standing down.” A breath. “Please don’t.”\n\nSheridan, on the fleet channel: “Take the surrender, Civilian. They put their guns down. Every crew still following Clark is watching what we do with this one. Let them choose where they go.”',
        objective:{type:'choice'},
        choices:[
          {id:'accept',label:'Accept the surrender, as Sheridan orders',pull:'order',consequence:'Her crew choose to fly home. Sheridan logs your hull.',
            next:'standDown',effects:[flag('side.proxima','surrendered'),reputation('earth',3),remember('canon_sheridan')]},
          {id:'prize',label:'Claim her as a prize',pull:'ambition',consequence:'Board Marrow Point to claim her hardware. If you lose her first, you still earn the rescue fee.',
            next:'prize',effects:[reputation('earth',1),remember('dana_okafor','-')]}
        ]
      },
      standDown:{
        title:'Her crew choose',
        text:'Hold off Marrow Point while her crew take the vote.',
        events:[elapsed('vote',19,[],{speaker:'Lt. Cmdr. Okafor',text:'Marrow Point. We’ve voted. We’re going home. Thank you for not making it the other thing.',systemId:'proxima'})],
        objective:{type:'wait',seconds:20},
        onSuccess:'colony'
      },
      prize:{
        title:'Board Marrow Point',
        text:'Get alongside Marrow Point, slow to boarding speed and send your marines across.',
        // The boarding itself runs about half a minute with no progress text to change: Okafor's voice breaks the silence (storyboard 2026-12-03, dead air 39 s).
        events:[elapsed('marines-across',15,[],{speaker:'Lt. Cmdr. Okafor',text:'My people are waiting on the hangar deck. Tell your marines their hands are empty.',systemId:'proxima'})],
        objective:{type:'board',group:'stray'},
        branches:[{when:{groupDisabled:'stray'},next:'colony',effects:[flag('side.proxima','prize')]}],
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
        text:'Dock at the Proxima colony port.',
        objective:{type:'dock',systemId:'proxima',portId:'proxima-port'},
        onSuccess:'welcome'
      },
      welcome:{
        title:'Not trying to shoot us',at:at('proxima','proxima-port'),
        departLine:'The dock officer waves you off with a coffee cup. “Come back when there’s something to celebrate. Soon, maybe.”',
        text:'The arrivals board at Proxima III lights up for the first time since the blockade. The rescue crew brings its stretcher tags to the dock office. The clerk has one list for both uniforms.\n\nProxima dock: “Furies is staying to cover us. Vesta and Nemesis signed on with Sheridan. Word is Clark’s got new destroyers. Black ones.”',
        voices:[{speaker:'Ivanova, Voice of the Resistance',text:'This is Commander Ivanova. The blockade at Proxima Three is over. The colony is free to feed its people again. There are empty chairs on our ships tonight and on theirs. To the crews still getting orders from Clark: there is room on this frequency for you.'},
          {speaker:'Proxima dock',text:'Marrow Point flew home. Her XO asked us to log your hull.',when:{flag:'side.proxima',equals:'surrendered'}},
          {speaker:'Proxima dock',text:'Marrow Point’s crew came ashore in their shirtsleeves. Your marines have her hardware.',when:{flag:'side.proxima',equals:'prize'}}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','File the rescue tally','Proxima III is free.',{
          epilogue:'Proxima III is free. The colony’s dock is open.',
          epilogues:[
            {when:{all:[alphaPods,earthforcePods]},text:'Mercy Bell brought five pilots home alive: two Alpha and three Earthforce. Proxima III is free.'},
            {when:alphaPods,text:'Mercy Bell brought two Alpha pilots home alive. Proxima III is free.'},
            {when:earthforcePods,text:'Mercy Bell brought three Earthforce pilots home alive. Proxima III is free.'}
          ]
        })]
      },
      rescueLost:{
        title:'The rescue lane goes quiet',
        text:'Mercy Bell didn’t bring survivors out of the lane. Over the open band, Proxima control tells the next boat where to look.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','File the loss','No rescue fee.',{epilogue:'The liberation held. Mercy Bell brought no survivors safely clear of the lane.'})]
      },
      missedScreen:{
        title:'The fleet has moved on',
        text:'Pollux is gone. Alpha needed you inside the marked screen with combat credit and the first wing stopped. The deadline passed before all three were confirmed. Another ship is covering the cutter.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Head home','No fee.',{epilogue:'The fleet broke the blockade. Another ship flew cover for the rescue.'})]
      },
      drivenOff:{
        title:'Driven off',
        text:'The rear screen closed before you could finish the assignment. Proxima control has sent another escort with the rescue cutter.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Head home','No fee.',{epilogue:'The White Stars took Proxima without you.'})]
      }
    }
  },
  {
    id:'side-endgame',version:9,kind:'arc',chapter:4,side:'minbari',retired:true,// never offered again; stored runs still resolve the hearing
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
        title:'The opposite',at:at('epsilon','station'),
        departLine:'Rusk calls after you, then lowers his voice. “The stamps are on the second page. Mine’s the crooked one.”',
        text:'Rusk is in a charcoal suit now, no badge. He looks older than one year should make anybody.',
        voices:[{speaker:'Tomas Rusk',text:'You hid me once. I’m asking you to do the opposite. When Clark falls there’ll be a hearing on the inspections. I signed some of them. I’m going to say so, and I need the orders that came with them. They’re in a wreck on the staging lane.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'Tomas Rusk',text:'You handed me over once. You know what it cost. I’m asking anyway. The orders that came with my stamp are in a wreck on the staging lane. I need them for the hearing.',when:{not:{flag:'ch1.ruskHidden',equals:true}}}],
        objective:{type:'choice'},
        choices:[continueTo('go','records','Fly to the staging lane','Take the gate course to Vega and scan the wreck.')]
      },
      records:{
        title:'Death Incarnate',
        text:'At Vega, get within 500 m of the Nightwatch wreck, below 60 m/s, and hold for the scan. The destroyer’s guns are not on you. They’re on the White Stars, which is worse to watch. Ivanova, on the open channel: “I am Death Incarnate, and the last living thing that you are ever going to see.” Your scanner fills with orders, and the stamp on half of them is Rusk’s.',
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
        title:'Weeks pass',
        text:'Weeks pass in a line of text. Earth is free. Clark is gone. Fly home and dock at Babylon 5 for the hearing.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'testimony'
      },
      testimony:{
        title:'The record',at:at('epsilon','station'),
        departLine:'The inquiry clerk is already filing. “Next witness in ten minutes, Captain. You’re welcome to stay.”',
        text:'In an inquiry room off Command, Rusk sets his case on the table. Varo Senn’s counsel has a cleaner version ready: officials absent, nobody in the room to blame, a fee for whoever files it.\n\nSheridan, by message: “I want the whole thing. The parts that make him look small and the parts that make us look worse.”',
        voices:[{speaker:'Inquiry clerk',text:'The Nightwatch cutter’s archive is in the case too. His stamp is on every order.',when:{flag:'ch3.cutter',equals:'disabled'}},
          {speaker:'Tomas Rusk',text:'You kept a copy, that night. I always wondered. Well. Now’s when it counts.',when:{flag:'ch1.ruskRecord',equals:'copy'}}],
        objective:{type:'choice'},
        choices:[
          {id:'full',label:'File Rusk’s full record, as Sheridan asks',pull:'order',consequence:'He signs beside the names of the officials who gave the orders, and beside his own.',
            next:'success',effects:[flag('ch4.testimony','full'),reputation('earth',2),remember('tomas_rusk')],epilogue:'Earth is free. The hearing has its record, and Rusk’s name is in it beside the names of the people who gave him his orders.'},
          {id:'sanitized',label:'File the sanitised record Varo’s counsel pays for',pull:'ambition',consequence:'The hearing closes neatly. Clark’s officials are not in it. 200 cr.',
            next:'success',effects:[flag('ch4.testimony','sanitized'),credits(200),reputation('earth',2),remember('varo_senn')],epilogue:'Earth is free. The hearing closed neatly, and Clark’s officials are not in the record.'}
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
  // ---------------- 4.3 Between the Darkness and the Light (Sol) ----------------
  // Plan docs/plans/chapters/ch4-civil-war.md. The lead pair holds for Ivanova's challenge. Their first shot takes White Star Six
  // out of the fight. The rear pair comes in after the lead ships are down, and the last hybrid is crippled into a derelict.
  {
    id:'ch4-darkness-light',version:9,kind:'campaign',chapter:4,
    canon:{event:'Ivanova leads the White Star fleet against Earthforce destroyers built with Shadow technology; her White Star is crippled and she is gravely wounded; Sheridan is freed from Clark’s people the same day',episode:'Between the Darkness and the Light',year:2261},
    title:'4.3 · Between the Darkness and the Light',
    contact:{name:'Susan Ivanova',role:'Babylon 5 executive officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Susan Ivanova',approach:'person'},
    premise:'The Mars Resistance is moving to free Sheridan. Clark has set an ambush for the fleet advancing on Earth, and Ivanova is taking the White Stars to Sol to hit it first.',
    brief:{job:'Hold a scan lock on a destroyer for six seconds to mark it for the fleet. Then cover Ivanova’s flagship on its way out.',success:'The enemy line breaks and Ivanova’s ship jumps clear.',failure:'The fleet line breaks or Ivanova’s ship comes under too much fire.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sol, a fleet battle beyond the gate, and home. 1000 cr for each eligible pilot on success, and Minbari and Earth regard.',
    requirements:{resolved:['side-proxima'],minYear:2261,maxYear:2261},
    start:'muster',
    rewards:{credits:1000,failureCredits:0},
    nodes:{
      muster:{
        title:'Boom tomorrow',at:at('epsilon','station'),
        departLine:'Ivanova is already calling the roster. “White Star Two, you’re with me. Everybody else, pairs. Civilian, don’t be late.”',
        text:'The chart in C&C has two pins. Mars is where Clark’s people are holding Sheridan. The Mars Resistance is moving to get him out. The second pin sits on the liberation fleet’s approach to Earth.\n\nIvanova taps the second pin. “We pulled an officer out of an escape pod at Beta Nine. He says Clark knows where the fleet’s meeting. New destroyers. Shadow technology. Our allies’ ships haven’t got the speed to fight those things. The White Stars have. We get there first, his trap closes on us.”\n\nShe pushes the flight plan across the table. “Civilian, fly out from the Sol gate with us. Select a destroyer. Keep it in front of you and hold the lock for six seconds. My ships will hit the weak point you mark. When we pull out, you cover my White Star.”',
        voices:[{speaker:'Ivanova',text:'You held a line for me once, at the gate. Same job. Bigger line.',when:{all:[{flag:'ch3.lane',equals:'held'},{not:{flag:'canon.ivanovaWounded',equals:true}}]}},
          {speaker:'Ivanova',text:'There\'s always a boom tomorrow. Today, actually. Fuel up, Civilian. I want your ship ready before the dock crew thinks of another form for you to sign.',when:{not:{flag:'canon.ivanovaWounded',equals:true}}}],
        objective:{type:'choice'},
        choices:[continueTo('go','leg','Fly with the fleet','The gate course to Sol, then out past the gate to the staging point.')]
      },
      leg:{
        title:'The staging point',
        text:'Take the gate course to Sol and fly out past the gate to the staging marker, where the White Stars are forming up.',
        hails:[presence('marcus','Marcus, fleet channel','Captain, welcome aboard, in the loose sense. The Commander asks that you fly where she can see you. Ideally somewhere I can see you as well, so I know whom to thank.','sol')],
        objective:{type:'travel',systemId:'sol',position:landmarkPoint('sol','gate',{up:400,along:6900}),radius:1500},
        onSuccess:'line'
      },
      line:{
        music:'battle',title:'Mark the lead destroyers',
        text:'Ivanova will engage the destroyers while the other White Stars intercept their fighters. Select a destroyer within 2.5 km and keep it ahead for six seconds. Your mark concentrates the fleet’s fire on its weak point for 25 seconds. Disable or destroy both lead ships.',
        alert:'Mark a destroyer for six seconds within 2.5 km. Fleet strength below 30% loses the battle.',
        // Spawn the battle together so Retry Step can restore the opposing line and the White Stars.
        enter:[{type:'spawn',group:'fleet',systemId:'sol',position:landmarkPoint('sol','gate',{across:-300,up:400,along:7000}),ships:[{hullId:'white-star',name:'White Star',role:'support',count:5,faction:'minbari',tier:'veteran',toughness:2}],hostile:false,hold:true,attackGroup:'wing',defendGroup:'flagship',formation:'line'},
          {type:'spawn',group:'screen',systemId:'sol',position:landmarkPoint('sol','gate',{across:700,up:400,along:7850}),ships:[{hullId:'white-star',name:'White Star Six',role:'support',faction:'minbari'}],hostile:false,hold:true,formation:'loose'},
          {type:'spawn',group:'flagship',systemId:'sol',position:landmarkPoint('sol','gate',{across:200,up:450,along:6800}),ships:[{hullId:'white-star',name:'White Star (Ivanova)',role:'support',faction:'minbari',invulnerable:true}],hostile:false,hold:true,attackGroup:'hybrids',formation:'loose'},
          {type:'spawn',group:'hybrids',systemId:'sol',position:stagingLine.points.hybrids,ships:[{hullId:'omega-hybrid',name:'Earthforce destroyer',role:'attacker',count:2,faction:'earth'}],hostile:true,attackGroup:'fleet',awake:true,hold:true,formation:'line'},
          {type:'spawn',group:'wing',systemId:'sol',position:stagingLine.points.wing,ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',count:3,faction:'earth',tier:'green'}],hostile:true,attackGroup:'fleet',awake:true,hold:true,formation:'loose'},
          // Earned support: Marrow Point's crew went home from Proxima and came back.
          {type:'spawn',group:'support',systemId:'sol',position:landmarkPoint('sol','gate',{across:900,up:350,along:7200}),arrival:'gate',ships:[{hullId:'artemis',name:'Earthforce frigate Marrow Point',role:'support',faction:'earth',tier:'veteran'}],hostile:false,hold:true,defendGroup:'flagship',defendFightersOnly:true,formation:'loose',when:{flag:'side.proxima',equals:'surrendered'}}],
        hails:[presence('okafor','Lt. Cmdr. Okafor','Marrow Point. You let us go home. We came back. Don’t make a speech about it.','sol',{when:{flag:'side.proxima',equals:'surrendered'}})],
        battle:{allies:['fleet','flagship','screen','support'],enemies:['hybrids','wing','wing2']},
        designation:{groups:['hybrids'],lockSeconds:6,holdSeconds:25,multiplier:2.5},
        events:[
          elapsed('hybrid-reveal',0,[],null,{expect:'success',beat:{focus:'hybrids',seconds:8,cue:'critical',line:{speaker:'Ivanova, open channel',text:'I am Death Incarnate, and the last living thing that you are ever going to see.'}}}),
          // Intercept the fighters first. A mark can pull the fleet off the screen early.
          elapsed('opening-shot',8,[{type:'release',groups:['hybrids','wing','fleet','flagship','support']},{type:'cripple',group:'screen',by:'hybrids',fatal:true}],
            {speaker:'Marcus, fleet channel',text:'White Star Six is gone. Captain, six seconds on a destroyer, if you would. I’d rather we all shot at the same one.',systemId:'sol'},{following:'hybrid-reveal'}),
          {id:'screen-clear',after:8,trigger:{kind:'down',group:'wing'},effects:[{type:'retarget',group:'fleet',attackGroup:'hybrids'}]},
          {id:'marked',after:8,trigger:{kind:'designated',group:'hybrids'},effects:[{type:'retarget',group:'fleet',attackGroup:'hybrids'}],
            hail:{speaker:'Ivanova, fleet channel',text:'I have your mark. White Stars, in pairs. Hit it.',systemId:'sol'}},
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
        text:'Stop the rear destroyer. Disable the other one intact. Keep the fighters off Ivanova’s ship. Marcus needs time to get her ship out.',
        alert:'Keep flagship strain below 100% and fleet strength at or above 30%.',
        enter:[{type:'spawn',group:'rear',systemId:'sol',position:stagingLine.points.rear,ships:[{hullId:'omega-hybrid',name:'Earthforce destroyer',role:'attacker',faction:'earth'}],hostile:true,attackGroup:'flagship',awake:true,formation:'loose'},
          {type:'spawn',group:'spine',systemId:'sol',position:stagingLine.points.spine,ships:[{hullId:'omega-hybrid',name:'Earthforce destroyer',role:'attacker',faction:'earth'}],hostile:true,attackGroup:'fleet',awake:true,formation:'loose'},
          {type:'release',groups:['fleet','flagship','support']},{type:'cripple',group:'flagship',by:'rear'},flag('canon.ivanovaWounded',true),flag('ch4.flagshipCovered','clean'),
          {type:'spawn',group:'wing3',systemId:'sol',position:stagingLine.points.wing3,ships:[{hullId:'starfury',name:'Clark-loyal Thunderbolt',role:'attacker',count:3,faction:'earth',tier:'standard'}],hostile:true,attackGroup:'flagship',awake:true,formation:'loose'}],
        battle:{allies:['fleet','flagship','screen','support'],enemies:['hybrids','rear','spine','wing','wing2','wing3']},
        designation:{groups:['rear','spine'],lockSeconds:6,holdSeconds:25,multiplier:2.5},
        ward:{group:'flagship',strain:5000},
        // The opening wing turns on the flagship. Later fighter wings already have orders to attack her.
        events:[
          elapsed('flagship-hit',0,[],null,{expect:'success',beat:{focus:'flagship',seconds:6,cue:'critical',line:{speaker:'Marcus, fleet channel',text:'The Commander’s down. I have the conn. She’s breathing. Keep those fighters off us.'}}}),
          elapsed('wing-turns',0,[{type:'retarget',group:'wing',attackGroup:'flagship'}]),
          elapsed('fleet-on-rear',0,[{type:'retarget',group:'fleet',attackGroup:'rear'}]),
          {id:'rear-down',after:0,trigger:{kind:'down',group:'rear'},effects:[{type:'retarget',group:'fleet',attackGroup:'spine'}],
            hail:{speaker:'Marcus, fleet channel',text:'That’s the one that shot her. Gone. One more, and I want it in one piece.',systemId:'sol'}},
          {id:'spine-dead',after:0,trigger:{kind:'hull',group:'spine',fraction:.35},effects:[{type:'cripple',group:'spine',hullShown:.2}],
            hail:{speaker:'Marcus, fleet channel',text:'That one’s dead in the water. Leave it be. My scanner says something aboard is still alive.',systemId:'sol'}},
          elapsed('close',0,[flag('ch4.flagshipCovered','close')],{speaker:'Marcus, fleet channel',text:'Captain, they’re inside our guns. I’d be grateful. Eternally, possibly briefly.',systemId:'sol'},{when:{wardStrained:{group:'flagship',fraction:.5}}})],
        objective:{type:'all',objectives:[{type:'down',group:'rear'},{type:'disable',group:'spine'},{type:'wait',seconds:10}]},
        failWhen:{any:[{battleBelow:{side:'allies',fraction:.3}},{wardStrained:'flagship'}]},
        failureBranches:[{cause:'condition',when:{wardStrained:'flagship'},next:'overrun'}],
        timeout:300,onSuccess:'withdraw',onFailure:'broken'
      },
      withdraw:{
        title:'Cover Ivanova’s withdrawal',
        text:'Break up the Thunderbolts attacking Ivanova’s White Star. Once the way is clear, the surviving White Stars will open their jump points.',
        alert:'Stop the last wave of Thunderbolts. Keep flagship strain below 100% until Ivanova jumps.',
        enter:[{type:'retarget',group:'fleet',attackGroup:'wing3'}],
        ward:{group:'flagship',strain:5000},
        battle:{allies:['fleet','flagship','screen','support'],enemies:['wing','wing2','wing3']},
        hails:[presence('clear-the-lane','Marcus, fleet channel','Captain, clear the fighters off us. We can make the jump if the drive holds. I’d rather ask it once.','sol')],
        events:[
          {id:'jump-clear',after:0,trigger:{kind:'down',group:'wing3'},effects:[{type:'jumpOut',group:'fleet'},{type:'jumpOut',group:'flagship'},depart('support')],
            beat:{focus:'flagship',seconds:4,cue:null,line:{speaker:'Marcus, fleet channel',text:'Jump drives on. Stay on my wing. Captain, you have our thanks.'}}},
          elapsed('close',0,[flag('ch4.flagshipCovered','close')],null,{when:{wardStrained:{group:'flagship',fraction:.5}}})],
        objective:{type:'all',objectives:[{type:'down',group:'wing3'},{type:'wait',seconds:0,until:{groupExited:{group:'flagship',kind:'jump'}}}]},
        failWhen:{wardStrained:'flagship'},timeout:240,onSuccess:'pod',onFailure:'broken',
        failureBranches:[{cause:'condition',when:{wardStrained:'flagship'},next:'overrun'}]
      },
      pod:{
        title:'The woman in the spine',
        text:'The White Stars have jumped. The last destroyer drifts with its guns cold.\n\nYour scanner picks up a life sign in the derelict’s spine. A woman is wired into the ship and still breathing. Two channels open at once.',
        voices:[{speaker:'Bester, by Corps relay',text:'That is a Corps telepath, Captain. Clark put her in that coffin without asking us. I want her back. All of them. You’ll find the Corps knows how to say thank you.'},
          {speaker:'Franklin, by message from Mars',text:'Get her to Medlab. I’ll be on the next transport. I don’t care whose badge she wore. We get her out of that thing, and then she decides who she belongs to.'}],
        objective:{type:'choice'},
        choices:[
          {id:'franklin',label:'Get her to Medlab, as Franklin asks',pull:'order',consequence:'The pod goes into your tow. Dock at Babylon 5; she chooses for herself when she wakes.',
            next:'franklin',effects:[flag('ch4.darkness','franklin'),remember('canon_franklin')]},
          {id:'corps',label:'Hand her to Bester’s transport',pull:'ambition',consequence:'A Corps transport jumps in and takes the pod. The Corps says thank you. 300 cr.',
            next:'corps',effects:[flag('ch4.darkness','corps'),credits(300),remember('canon_bester')]}
        ]
      },
      franklin:{
        title:'Medlab',
        // Mission cargo is loaded only at a berth, so the pod rides in tow: the dock is the delivery.
        text:'Fly home to Babylon 5 with the pod in tow and dock. Medlab has a team waiting at the bay; Franklin is still on Mars.',
        hails:[presence('bay','Medlab orderly, by message','Bay six, Captain. We’ve got a cutting team and a gurney. Doctor Franklin left instructions. Long ones.','epsilon')],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'home'
      },
      corps:{
        title:'Ninth Hour',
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
        text:'Fly home to Babylon 5 and dock.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'home'
      },
      home:{
        title:'Fewer than they left',at:at('epsilon','station'),
        departLine:'The news crawl has started over from the top. Somebody in the corridor is cheering; somebody else is telling them to shut up.',
        text:'The White Stars broke Clark’s ambush at Sol. White Star Six and her crew were lost. A hybrid beam crippled the flagship and critically wounded Commander Susan Ivanova. Marcus took command and brought the surviving ships home while you covered their withdrawal. Ivanova is in Medlab.\n\nWhile the White Stars were fighting at Sol, the Mars Resistance got Sheridan out of Clark’s prison.',
        voices:[{speaker:'Marcus, by message',text:'The Commander’s alive. The doctors say the injuries are critical. I’m staying with her.',when:{not:{flag:'canon.marcusDied',equals:true}}},
          {speaker:'Medlab orderly',text:'The telepath you pulled from the hybrid destroyer is in Medlab. We got her out of the pod. Doctor Franklin will take over when he’s back from Mars.',when:{flag:'ch4.darkness',equals:'franklin'}},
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
        choices:[continueTo('run','failure','Withdraw','No fee.',{epilogue:'The White Stars had to break formation to cover Ivanova’s escape.'})]
      },
      broken:{
        title:'The line broke',
        text:'The White Star line broke. What is left of the fleet is running for the gate.',
        objective:{type:'choice'},
        choices:[continueTo('run','failure','Run with them','No fee.',{epilogue:'The White Star line broke. The fleet ran for the gate, and Clark’s destroyers own the sky.'})]
      }
    }
  },
  // ---------------- 4.4 Endgame (Mars, then Earth) ----------------
  // The grid's two phases share a node so both use the same ships, and an ordinary retry resets the whole engagement.
  {
    id:'ch4-endgame',version:17,kind:'campaign',chapter:4,
    canon:{event:'The Mars Resistance and Lyta disable Clark’s destroyers; Clark turns the planetary defence grid on Earth and takes his own life; Sheridan’s fleet and Lefcourt’s Apollo destroy the platforms; Marcus gives his life to save Ivanova',episode:'Endgame',year:2261},
    title:'4.4 · Endgame',
    contact:{name:'Delenn',role:'Minbari ambassador',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'command',by:'Delenn',approach:'person'},
    premise:'The fleet is going home to Earth, by way of Mars. Delenn would like you with it.',
    brief:{job:'Fly with Sheridan’s fleet to Mars, then on to Earth.',success:'The fleet reaches Earth and Earth is safe.',failure:'You are driven off at Mars, or the fleet fails at Earth.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sol, Mars at the edge of the system, then Earth. Report back to Babylon 5 for the debrief. 1200 cr for each eligible pilot on success, and Earth and Minbari regard.',
    requirements:{resolved:['ch4-darkness-light'],minYear:2261,maxYear:2261},
    start:'fleet',
    rewards:{credits:1200,failureCredits:0},
    nodes:{
      fleet:{
        title:'Home, for him',at:at('epsilon','station'),
        departLine:'Delenn turns back to the window. The last White Star is going out. “Go well, Captain.”',
        text:'The fleet is leaving. Delenn stands at the window with her hands folded, watching the White Stars go out one at a time.\n\nDelenn: “John is taking us to Earth. First Mars, where Mr. Garibaldi’s people have waited a long time for help. Then home, for him.” She turns. “I would like you there, Captain. Not because we need one more ship. Because you have been with us since before we knew we would need you.”',
        voices:[{speaker:'Delenn',text:'Doctor Franklin’s patient has asked about you. She wishes to know whether you are coming back.',when:{flag:'ch4.darkness',equals:'franklin'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','mars','Fly with the fleet','The gate course to Sol, then out to Mars.')]
      },
      mars:{
        title:'Mars',
        text:'Take the gate course to Sol and fly out to the marker on the approach to Mars, far out in the system.',
        enter:[{type:'spawn',group:'mars-hybrids',systemId:'sol',position:landmarkPoint('sol','mars',{across:-400,up:400,along:1200}),ships:[{hullId:'omega-hybrid',name:'Loyalist destroyer · Lyta’s target',role:'set-piece',count:2,faction:'earth',invulnerable:true}],hostile:false,formation:'line'}],
        hails:[presence('garibaldi','Garibaldi, resistance channel','Captain, Garibaldi. You’re late, everybody’s late, Mars is used to it. Two destroyers over the domes. Don’t shoot at ’em. Can’t hurt ’em. Lyta’s got a better idea.','sol'),
          presence('lyta','Lyta, by message','Get my people close. We’ll do the rest. Don’t ask what it sounds like.','sol')],
        objective:{type:'travel',systemId:'sol',position:landmarkPoint('sol','mars',{across:-5225,up:300,along:8760}),radius:1500},
        onSuccess:'chorus'
      },
      chorus:{
        title:'Long Quiet and Open Hand',
        text:'Two transports full of telepaths are climbing toward the destroyers. Disable or destroy the lead Nightwatch Starfury and escort at least one transport to the marked point.',
        alert:'Four minutes to stop the lead interceptor and get one transport through. If both transports go down, the mission is lost.',
        enter:[{type:'spawn',group:'chorus',systemId:'sol',position:landmarkPoint('sol','mars',{across:-5500,up:300,along:9000}),ships:[{hullId:'cargo',name:'Telepath transport Long Quiet',role:'passenger-ferry'},{hullId:'cargo',name:'Telepath transport Open Hand',role:'passenger-ferry'}],
            route:{destination:landmarkPoint('sol','mars',{up:300,along:4200})},hostile:false,formation:'convoy'},
          {type:'spawn',group:'mars-lead',systemId:'sol',position:marsJam.points.lead,ships:[{hullId:'starfury',name:'Nightwatch lead interceptor',role:'attacker',faction:'earth',tier:'green',sectorGuard:true}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'chorus',escortGraceSeconds:12,formation:'loose'},
          {type:'spawn',group:'mars-wing',systemId:'sol',position:marsJam.points.wing,ships:[{hullId:'starfury',name:'Nightwatch Starfury',role:'attacker',count:3,faction:'earth',tier:'green'}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'chorus',escortGraceSeconds:12,formation:'loose'}],
        hails:[presence('fighters','Garibaldi, resistance channel','Nightwatch fighters, coming for the transports. Somebody tell ’em they’re not invited.','sol')],
        events:[elapsed('nightwatch-break',6,[launch('mars-lead','mars-wing')]),
          elapsed('halfway',24,[],{speaker:'Telepath transport channel',text:'We can feel them from here. The ones inside the destroyers. Keep us moving.',systemId:'sol'})],
        objective:{type:'all',objectives:[
          {type:'escort',group:'chorus',systemId:'sol',destination:landmarkPoint('sol','mars',{up:300,along:4200}),radius:600,minSurvivors:1},
          {type:'down',group:'mars-lead'}
        ]},
        timeout:240,onSuccess:'paymaster',onFailure:'chorusLost'
      },
      paymaster:{
        title:'Clean Ledger',
        text:'Every telepath on the transports reaches out at once. Your comm screams in a voice that isn’t sound. The destroyers’ running lights stutter, their guns go cold, and they drift.\n\nOn the edge of the fight hangs a shuttle of the Nightwatch, Clark’s loyalty police, with its drive out. Its pilot is calling you on a private band.',
        enter:[{type:'cripple',group:'mars-hybrids'},flag('canon.marsFreed',true),
          {type:'spawn',group:'shuttle',systemId:'sol',position:landmarkPoint('sol','mars',{across:900,up:350,along:4600}),ships:[{hullId:'starfury',name:'Nightwatch shuttle Clean Ledger',role:'freighter',faction:'earth',disabled:true}],hostile:false,formation:'loose'}],
        hails:[presence('listening','Lyta, open channel','They’re not flying anymore. They’re listening.','sol')],
        voices:[{speaker:'Nightwatch paymaster, Clean Ledger',text:'Pilot. I’ve got the Mars payroll in this hull. Give me ninety seconds to wipe the names and half the payroll is yours. Nobody ever has to know.'},
          {speaker:'Garibaldi, resistance channel',text:'That guy signed off on every family on Mars that got a knock on the door. I want him in a room with a lawyer. Your call. I know which one I’d make.'}],
        objective:{type:'choice'},
        choices:[
          {id:'hold',label:'Hold the shuttle for Garibaldi’s people',pull:'order',consequence:'Resistance marines take him. His list goes to the Mars provisional council.',
            next:'earth',effects:[flag('ch4.mars','held'),remember('canon_garibaldi')]},
          {id:'payroll',label:'Take half the payroll and look away',pull:'ambition',consequence:'The paymaster erases the list. 400 cr.',
            next:'earth',effects:[flag('ch4.mars','payroll'),credits(400)]}
        ]
      },
      earth:{
        title:'Form up off Earth',
        text:'Fly to the marked approach off Earth. The Agamemnon is leading three wings in on separate headings. Form on the White Stars in the centre.',
        hails:[presence('sheridan','Sheridan, EAS Agamemnon','All wings, hold to your assigned sector. Earthforce ships coming across, stand clear of our approach or take a flank. Either way, we’re going home.','sol')],
        objective:{type:'travel',systemId:'sol',position:gridPoints.approach,radius:1050},
        onSuccess:'grid'
      },
      grid:{
        music:'critical',title:'Earth’s defence grid',
        text:'Break the incoming salvos or cover the White Stars against the fighter screen. When the order comes, hit either centre platform or hold a four-second scan lock. Your White Stars will join the attack and focus on marked targets. Earthforce covers the west and north sectors. Leave the inner platform to the fleet.',
        alert:'Hit or mark a centre platform to lead the White Stars. Clear both centre platforms before time runs out.',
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
        battle:{allies:gridAllies,enemies:gridEnemies},
        designation:{groups:['grid'],lockSeconds:4,holdSeconds:25,multiplier:1.6},
        events:[
          elapsed('scorched-earth',outwardSeconds,platformGroups.map(group=>({type:'chargeBeam',group,seconds:inwardSeconds})),
            {...endgameSignal('Senator Crosby, EarthDome','Captain Sheridan, Clark is dead. His last order turned the platform beams on Earth. We’ve lost the override. Please get those guns off the planet.'),urgent:true},
            {beat:{focus:'grid',seconds:5,cue:'critical',line:null}}),
          elapsed('west-engage',0,[{type:'retarget',group:'defectors',attackGroup:'grid-west'}],null,{following:'scorched-earth'}),
          elapsed('north-engage',0,[{type:'retarget',group:'earth-screen',attackGroup:'grid-east'}],null,{following:'scorched-earth'}),
          {id:'centre-fire',after:0,trigger:{kind:'designated',group:'grid'},when:eventFired('scorched-earth'),
            effects:[{type:'retarget',group:'alliance',attackGroup:'grid',combatStandoff:900}],hail:endgameSignal('Centre wing','We have your mark. White Stars, take that platform.')},
          // Sector guard admits only pilot fire until the wing receives this order or the designation above.
          elapsed('centre-assist',0,[{type:'retarget',group:'alliance',attackGroup:'grid',combatStandoff:900}],
            endgameSignal('Centre wing','We see your hits. White Stars, move in on the centre platforms.'),
            {following:'scorched-earth',when:{all:[{groupDamaged:'grid'},{not:eventFired('centre-fire')},{not:{groupDown:'grid'}}]}}),
          sectorDown('centre-dark','grid','Centre sector dark. Both platforms are down.',[{type:'retarget',group:'alliance',attackGroup:'grid-wing'}]),
          sectorDown('west-dark','grid-west','West sector dark. Earthforce confirms both platforms are down.',[depart('defectors')]),
          sectorDown('north-outer-dark','grid-east','North America outer platform is down. The north wing has the inner platform.',[{type:'retarget',group:'earth-screen',attackGroup:'grid-final',combatStandoff:900}]),
          sectorDown('inner-disabled','grid-final','Inner platform disabled. Its stored charge can still fire. Stand clear for the fleet to finish it.',[depart('earth-screen')]),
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
        alert:'Stay clear of the Agamemnon. If the platform fires, the eastern seaboard is lost.',
        text:'All three wings have cleared their sectors. The inner platform is still charging. Stay clear of the Agamemnon.',
        battle:{allies:gridAllies,enemies:gridEnemies},
        events:[
          elapsed('last-charge',0,[{type:'chargeBeam',group:'grid-final',seconds:20}]),
          elapsed('ramming',1,[{type:'maneuver',group:'flagship',destination:gridPoints.ram,speed:200}],
            endgameSignal('Sheridan, EAS Agamemnon','Our forward guns are gone. The inner platform is still bearing on the eastern seaboard. Helm, put the bow on it. Give me every engine.'),
            {beat:{focus:'flagship',seconds:5,cue:'critical',line:null}}),
          // Keep Lefcourt's warning intact and fire while Agamemnon is still closing.
          elapsed('apollo-arrives',3.5,[earthSpawn('apollo',gridPoints.apollo,[{hullId:'omega',name:'EAS Apollo',role:'support',invulnerable:true,faction:'earth'}],{hostile:false,attackGroup:'grid-final'})],
            endgameSignal('General Lefcourt, EAS Apollo','Agamemnon, get clear. I have a firing line on the platform.'),{following:'ramming'}),
          // The pilot already cleared the sectors. Drift during the approach must not cost the win.
          elapsed('apollo-shot',3.5,[{type:'cripple',group:'grid-final',by:'apollo',fatal:true}],null,
            {following:'apollo-arrives',beat:{focus:'grid-final',seconds:5,cue:'triumph',line:null}}),
          elapsed('grid-dark',5,[],endgameSignal('General Lefcourt, EAS Apollo','Clear shot. The platform is gone. Good to have you back, John.'),{following:'apollo-shot'})
        ],
        objective:{type:'wait',seconds:0,until:eventFired('grid-dark')},
        timeoutImpact:'The last platform fired on Earth before the fleet could silence it. Civilians on the ground were killed.',
        timeout:40,onSuccess:'quiet',onFailure:'glassed'
      },
      glassed:{
        title:'Earth took the hit',
        enter:[...clearGridAirspace(),...platformGroups.map(group=>({type:'cripple',group,fatal:true}))],
        text:'The first calls from Earth come in while the grid is still firing. A hospital has lost power. A rescue crew needs the firing to stop so they can get into a collapsed apartment block. Then the channel goes dead.\n\nOver North America, Sheridan turns the Agamemnon onto a collision course. The Apollo draws alongside and destroys the last platform. Fleet control orders your wing clear.',
        objective:{type:'choice'},
        // Failure does not decide canon (review 2026-12-05): the fleet still silences the grid, Earth is freed and Clark dies, without you.
        choices:[continueTo('home','failure','Head home','You left Earth orbit while rescue crews searched the ruins.',{effects:canonEndgame,
          epilogue:'By the time Apollo destroyed the last platform, whole apartment blocks on Earth had collapsed. Rescue crews worked through the night, listening for people trapped under the concrete.\n\nClark is dead and Earth is free. When the casualty lists reached Babylon 5, families crowded the arrivals hall to read them. The lists kept changing for days.\n\nWeeks later, word came that Marcus Cole gave his life to save Susan Ivanova.'})]
      },
      quiet:{
        title:'Grid’s dark',
        text:'The Apollo’s shot ends the grid attack. Nobody on the fleet channel says anything for a while. Then ISN comes back on air. EarthDome has confirmed Clark’s death, and Earthforce has ordered a ceasefire.',
        enter:[...clearGridAirspace(),flag('canon.earthLiberated',true),flag('canon.clarkDead',true)],
        voices:[{speaker:'Sheridan, fleet channel',text:'We’re home. Let’s go find out what that means.'}],
        objective:{type:'choice'},
        choices:[continueTo('home','weeks','Fly home','Back to Babylon 5.')]
      },
      weeks:{
        title:'Return to Babylon 5',
        text:'Dock at Babylon 5 for the fleet debrief.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'marcus'
      },
      marcus:{
        title:'After the fleet came home',at:at('epsilon','station'),
        departLine:'The dock lights are still on for the ships coming home.',
        // Delenn reports the grid fight beyond the pilot's sector. Franklin's message follows the fleet reports.
        text:'Command has spliced together reports from Mars and Earth. In the EarthDome recording, Senator Crosby warns the fleet that the grid has turned on the planet and EarthDome cannot shut it down. Clark took his own life before he could be arrested. The note on his desk read Scorched Earth.\n\nAfter the fleet reports, there is a private message from Medlab about Marcus Cole.',
        voices:[
          {speaker:'Garibaldi, Resistance recording',text:'We took the bunkers. The Resistance got thirty cryo tubes onto the supply runs, one per ship. The Shadows had turned the telepaths inside into ship parts. Lyta woke them from the ground. Clark’s captains could yell all they liked. Their ships weren’t listening.'},
          {speaker:'Delenn, fleet debrief',text:'The Agamemnon lost her forward guns. John was going to ram the platform above North America. General Lefcourt brought the Apollo in and destroyed it first. That morning he had been sent to stop us. I am very glad he was there.'},
          {speaker:'Franklin, private message',text:'The Ranger left the fleet while we were still fighting. I tried to call Medlab, but Clark’s jammers were still up. Ivanova was dying. He used the alien machine to give her his life. She’ll live, Captain. When she wakes up, I’ll have to tell her how.'}
        ],
        objective:{type:'choice'},
        choices:[continueTo('done','success','Close the debrief','End the mission.',{effects:[flag('canon.marcusDied',true),reputation('earth',4),reputation('minbari',2)],
          epilogue:'Mars is free. Earth is free. Clark is dead, and the grid is dark. Marcus Cole is dead. Ivanova lives.'})]
      },
      chorusLost:{
        title:'Mars is still dark',
        text:'The telepaths missed their chance. The destroyers still hold the sky over the domes.',
        objective:{type:'choice'},
        choices:[continueTo('on','failure','Head home','No fee.',{effects:[flag('canon.marsFreed',true),...canonEndgame],
          epilogue:'The window over Mars closed. Garibaldi’s people found another way, and Mars rose anyway. The fleet went on to Earth, silenced the grid and freed it; Clark is dead. Weeks later word comes that Marcus Cole gave his life for Ivanova’s. You weren’t there when it counted.'})]
      }
    }
  }
];
