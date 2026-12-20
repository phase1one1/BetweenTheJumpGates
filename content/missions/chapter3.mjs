// Chapter 3 · 2260 · Point of No Return (mission design plan section 4, scripts in docs/plans/chapters/ch3.md and side-stories.md S6).
// Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from content/consequences/canon-phrases.json,
// every story fork is ◇ order against ◆ ambition and names one person who remembers. Canon order (canon-check.md row 21): 3.1 is
// Severed Dreams, 3.2 Ship of Tears. Stand-ins (decisions.md row 1): Sector 83 for the Shadow Dancing battle site, Gorash for the hand-off
// to Z'ha'dum (Hadrik Sorel takes Morden's package the last legs, decision 8).
// 3.3 is one definition offered by Sheridan; its first node branches by the pilot's compact into the Vorlon, Shadow and unaligned routes.
import {missionEncounter,gatePoint,gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {portById} from '../../packages/sim/port-services.mjs';

const pierMouth=landmarkPoint('new_harbor','gate',{along:-1858.2});
const ledgerIntercept=missionEncounter('riftwatch',['off-lane'],{offsets:{courier:[0,0,0],escort:[100,40,150],wing:[-450,60,650],pickup:[4000,0,1000]}});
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
const sorelInterceptorsSpawn={type:'spawn',group:'sorel-interceptors',systemId:'gorash',position:gorashEvac.points.pursuers,ships:[{hullId:'salt-jackal',name:'Evacuation screen interceptor',role:'attacker',count:2,tier:'standard'}],hostile:true,attackGroup:'sorel-courier',formation:'loose'};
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
const unconfirmedLine={Morden:'Last Light? Unconfirmed, the relay says. Tell me, does it matter to you which way that goes?','Michael Garibaldi':'Sorel? Relay’s got him down as unconfirmed. In my experience that means he turns up later, at the worst possible time.'};
const gorashFate=(speaker,ship,flagKey,lostText)=>[{speaker,text:lostText,when:{flag:flagKey,equals:true}},{speaker,text:unconfirmedLine[speaker]||ship+'’s fate is unconfirmed.',when:{not:{flag:flagKey,equals:true}}},
  {speaker,text:stoppedLine[speaker],when:{flag:'secret.ch3.blackShipStopped',equals:true}}];
const glimpse=(systemId,text)=>({id:'glimpse',speaker:'Your sensor log',text,systemId,when:{flag:'ch1.shadowGlimpse',equals:true},trigger:{kind:'presence'}});
const sameShape='Contact profile matches an entry from 2258: the unlit black ship that crossed the outbound lane. Same shape.';
// Secret: the pilot disables the Gorash battlecrab (either branch). An event and a flag only; the tuned fight is unchanged.
const blackShipStopped={id:'black-ship-stopped',after:0,trigger:{kind:'disabled',group:'screen-shadow'},when:{not:{groupDestroyed:'screen-shadow'}},effects:[{type:'flag',key:'secret.ch3.blackShipStopped',value:true}],
  hail:{speaker:'Resolute',text:'It’s dead in space. That thing is dead in space. Somebody tell me what we just did.',systemId:'gorash'}};
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
const psi=(amount,reason)=>({type:'psiHeat',amount,reason});
const price=(systemId,commodityId,multiplier)=>({type:'price',systemId,commodityId,multiplier});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const beacon={wayfarer:landmarkPoint('wayfarer','gate',{across:175,up:72,along:-711.6}),gthar_approach:landmarkPoint('gthar_approach','gate',{across:-175,up:72,along:-712.2})};
const leg=(systemId,title,text,next,extra={})=>({title,text,objective:{type:'travel',systemId,position:beacon[systemId],radius:400},onSuccess:next,...extra});
// The Shadow Dancing stand-in: the Army of Light's muster point inside the Sector 83 gate, and the Minbari watch platform.
const spireMuster=[-200,60,2200],spirePort=[-120,32,900];
const spireBattle={allies:['army','army-wing'],enemies:['shadow-line']};
const yearTurns='The year turns: 2261.';
// The ward carrier clears the station while the pilots fight on Babylon 5's defense line.
const sdNearStation=(across,up,along)=>landmarkPoint('epsilon','station',{across,up,along});
// Open Hand shelters on the station side of the planet’s solid flight shell.
const sdShelter=sdNearStation(-2108,250,803);
const sdGate=landmarkPoint('epsilon','gate',{along:-250});
// Keep the returning wing clear of the last formation's approach to the gate.
// Each destroyer has its own firing post and deck. The lead ship can switch
// targets. Later bombardment orders reserve the main guns for Babylon 5.
const sdDestroyer=(group,post,tier='standard')=>({type:'spawn',group,systemId:'epsilon',position:sdGate,post,
  ships:[{hullId:'omega',name:'Earthforce destroyer',role:'attacker',canDisable:false,faction:'earth',tier}],
  hostile:true,arrival:'gate',formation:'line',attackPattern:'intercept'});
const sdBombard=(group,priority=false)=>({type:'bombard',systemId:'epsilon',portId:'station',group,aim:[0,0,100],...(priority&&{priority})});
const sdSiege=(group,post,tier)=>{
  const destroyer=sdDestroyer(group,post,tier);
  destroyer.ships[0].name='Earthforce siege destroyer';
  return [destroyer,sdBombard(group,true)];
};
const sdFuries=(group,carrierGroup,tiers,extra={})=>({type:'spawn',group,carrierGroup,systemId:'epsilon',position:sdGate,
  ships:tiers.map(tier=>({hullId:'starfury',name:'Earthforce Starfury',role:'attacker',canDisable:false,faction:'earth',tier})),
  hostile:true,formation:'loose',awake:true,...extra});
// Frame Babylon 5's bow in the station's axes. Leave the central docking
// approach clear and stagger the three pairs behind the White Star.
const sdBerth=landmarkPoint('epsilon','station');
const sdCruiser={hullId:'sharlin',name:'Minbari war cruiser'};
const sdMinbari=(group,x,y,z,ship=sdCruiser)=>({type:'spawn',group,systemId:'epsilon',
  position:[sdBerth[0]+x,sdBerth[1]+y,sdBerth[2]+z],ships:[{...ship,role:'support',invulnerable:true,faction:'minbari'}],
  hostile:false,arrival:'vortex',hold:true,formation:'loose'});
const sdRelief=[
  sdMinbari('minbari-fleet',0,330,360,{hullId:'white-star',name:'White Star'}),
  sdMinbari('minbari-high-port',-310,590,-100),sdMinbari('minbari-high-starboard',310,590,-100),
  sdMinbari('minbari-port',-570,155,60),sdMinbari('minbari-starboard',570,155,60),
  sdMinbari('minbari-low-port',-430,-290,40),sdMinbari('minbari-low-starboard',430,-290,40)
];
const sdCapitalGroups=['ef-destroyer','ef-pair','ef-pair-b','earth-destroyers','ef-line-b','ef-line-c'];
const sdFighterGroups=['ef-furies','ef-second','ef-second-b','ef-third','ef-third-b','ef-third-c'];
const sdMinbariGroups=sdRelief.map(spawn=>spawn.group);
const sdTimed=(id,after,effects=[],extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...extra});
const pierHeld={flag:'side.pier',equals:'held'};
// The target order belongs to the combat node so the shuttle stays on scene after the choice.
// Vigil can reach its post during the conversation. Only flight time counts toward the favour.
const vigilOrders=()=>({
  enter:[{type:'retarget',group:'vigil-cutter',attackGroup:'clinic-shuttle'}],
  events:[
    sdTimed('vigil-engage',0,[{type:'release',groups:['vigil-cutter']}],{when:{not:pierHeld}}),
    sdTimed('vigil-hesitate',10,[{type:'release',groups:['vigil-cutter']}],{when:pierHeld,trigger:{kind:'elapsed',since:'flight'}})
  ]
});
const sdExchange=(id,following,seconds,speaker,text)=>sdTimed(id,0,[],{following,afterBeat:true,beat:{focus:'minbari-fleet',seconds,line:{speaker,text}}});
const sdHail=(speaker,text,urgent=false)=>({hail:{speaker,text,systemId:'epsilon',...(urgent&&{urgent:true})}});
const sdEngage=(group,attackGroup)=>({type:'retarget',group,attackGroup});
const sdIvanova='Commander Susan Ivanova, Babylon 5 C&C';
const sdSheridan='Captain John Sheridan, Babylon 5';
const sdDelenn='Delenn, on the open channel';
const sdEarthCaptain='Earthforce destroyer';
const sdSmith='Captain Dexter Smith, EAS Agrippa';
// One subtitle in the shot, one durable transcript in Comms. Each sequence
// skips locally as a unit, without advancing the encounter for wingmates.
const sdShot=(sequence,focus,seconds,speaker,text,options={})=>({
  beat:{sequence,focus,seconds,line:{speaker,text},...options},
  hail:{speaker,text,systemId:'epsilon',urgent:true,logOnly:true}
});
const sdReply=(id,following,shot)=>sdTimed(id,0,[],{following,afterBeat:true,...shot});
const sdStation=(seconds,speaker,text)=>sdShot('ultimatum','b5-wing',seconds,speaker,text,{position:sdBerth});
const sdBattle=(id,after,effects,extra)=>sdTimed(id,after,effects,{following:'grid-opens',...extra});

export const chapterThreeMissions=[
  {
    id:'ch3-severed-dreams',version:31,kind:'campaign',chapter:3,
    canon:{event:'Clark’s martial law and Nightwatch’s attempt to seize the station; Babylon 5 secedes from the Earth Alliance, Earth destroyers attack, and Delenn arrives with the White Star and Minbari war cruisers',episode:'Point of No Return; Severed Dreams',year:2260},
    title:'3.1 · Severed Dreams',
    contact:{name:'Dr. Stephen Franklin',role:'Babylon 5 chief medical officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Dr. Stephen Franklin',approach:'person'},
    premise:'Martial law, Nightwatch on every deck, and word that Earth is sending ships to “restore order”. Dr. Franklin wants his clinic patients off the station before the shooting starts.',
    brief:{job:'Clear the clinic transfer lane for Franklin’s ward ship, then join Babylon 5’s defense.',
      success:'Keep Babylon 5’s defense grid online until relief arrives, then return to the station.',failure:'The defense grid goes offline before relief arrives, or the ward ship is lost.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Clear the clinic lane and help defend Babylon 5. The station pays 600 cr per eligible pilot on success. Earn 150 cr more each for 60 wing points in the marked area. At least 30 must come from hitting attackers. Drawing fire can cover the rest.',
    requirements:{resolved:['ch2-twilight'],minYear:2260,maxYear:2260},
    start:'transfer',
    rewards:{credits:600,failureCredits:0,rewardFamily:'weapon',gearWhen:{flag:'ch3.lane',equals:'boarded'}},
    nodes:{
      transfer:{
        title:'Every bed in the worst place',at:at('epsilon','station'),
        departLine:'Franklin catches you at the clinic hatch, sleeves rolled to the elbow. “Nightwatch counts heads every hour. I don’t know how many more counts we get.”',
        text:'Outside the Red Sector clinic, Ada, the ward nurse, ticks names off a list as the beds roll past her toward the dock.\n\nFranklin: “President Clark’s declared martial law back on Earth. His loyalty police, Nightwatch, are in my corridors, and he’s sending warships to make it stick. Fine. They can fight over the station. They don’t get my patients. Ada’s taking them out on Open Hand, through the gate and away before Earth’s ships get here. Stay on her till they’re safe.”',
        voices:[{speaker:'Jessa',text:'You again. Good. Mara said you’d be the one to ask.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Jessa',text:'You. The docks haven’t forgotten that company form. Fly this one right and maybe they will.',when:{flag:'ch1.report',equals:'company'}}],
        objective:{type:'choice'},
        choices:[continueTo('cover','cutter','Fly cover','Launch and hold the clinic transfer lane.')]
      },
      cutter:{
        title:'The cutter at the clinic lane',
        text:'You are barely clear of the docking bay when a Nightwatch cutter swings across the transfer lane, where the last clinic shuttle is carrying patients out to Open Hand.\n\nCutter Vigil, on the open band: “Clinic shuttle, you are moving persons of interest without authorisation. Hold for boarding. Your cooperation will be noted.”\n\nIvanova, on a channel she should not be using: “Civilian, that cutter stopped taking my orders this morning. You didn’t hear this from me. Deal with it, and fast.”',
        voices:[{speaker:'Tomas Rusk, by message',text:'That cutter’s flying on an order with my old stamp on it. The archive aboard says who really signed it. Please. I’d like someone to know.',when:{flag:'ch1.ruskHidden',equals:false}},
          {speaker:'Tomas Rusk, by message',text:'That’s my old office’s stamp. I’d know it anywhere. You got me out of their hands once. What’s in that archive finishes the job.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'Cutter Vigil',text:'…Is that the pier pilot? Hold, all of you. Hold. Ten seconds.',when:pierHeld}],
        // Vigil holds a checkpoint off the shuttle's path, leaving a clear approach from the docks.
        enter:[
          // One cutter on a light hull (a corsair frame, not a front-line Starfury), going for the last clinic shuttle as the story says. A hostile
          // with no ward orbits the pilot itself, and a Starfury pair out-shoots a starter Meridian before it can be hit. Open Hand itself
          // spawns once, in `secede`.
          {type:'spawn',group:'clinic-shuttle',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:250,up:60,along:810}),ships:[{hullId:'cargo',name:'Clinic shuttle',role:'freighter'}],formation:'loose',hostile:false},
          {type:'spawn',group:'vigil-cutter',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:900,up:120,along:-1312.7}),post:sdNearStation(800,180,1170),ships:[{hullId:'salt-jackal',name:'Nightwatch cutter Vigil',role:'attacker',tier:'green'}],hostile:true,hold:true,formation:'loose'}
        ],
        objective:{type:'choice'},
        choices:[
          {id:'disable',label:'Disable it and hand the crew to security',pull:'order',consequence:'The archive survives. So does the crew.',
            next:'disable',effects:[flag('ch3.cutter','disabled'),remember('tomas_rusk')]},
          {id:'destroy',label:'Destroy it and take its strongbox',pull:'ambition',consequence:'Credits in your hold, and the archive is ash.',
            next:'destroy',effects:[flag('ch3.cutter','destroyed'),credits(150),remember('tomas_rusk','-')]}
        ]
      },
      disable:{
        title:'Disable the Nightwatch cutter',
        ...vigilOrders(),
        hails:[{id:'isn',speaker:'ISN',text:'…live from ISN. Earthforce troops have entered the building. They are ordering us off the air. We will stay on as long as we—',systemId:'epsilon',trigger:{kind:'presence'}}],
        text:'Disable Cutter Vigil: knock its drive and guns out without breaking it up. Security will collect the crew.',
        alert:'If the cutter breaks up, its archive goes with it.',
        objective:{type:'disable',group:'vigil-cutter'},
        failWhen:{groupDestroyed:'vigil-cutter'},
        onSuccess:'secede',onFailure:'burned'
      },
      destroy:{
        title:'Destroy the Nightwatch cutter',
        ...vigilOrders(),
        hails:[{id:'isn',speaker:'ISN',text:'…live from ISN. Earthforce troops have entered the building. They are ordering us off the air. We will stay on as long as we—',systemId:'epsilon',trigger:{kind:'presence'}}],
        text:'Destroy Cutter Vigil. Its strongbox will drift free when it breaks up.',
        objective:{type:'destroy',group:'vigil-cutter'},
        onSuccess:'secede'
      },
      burned:{
        title:'The archive is ash',
        text:'Cutter Vigil came apart before its drive went dark. Whatever its archive said, nobody will read it now.',
        objective:{type:'choice'},
        choices:[continueTo('onward','secede','Back to Open Hand','The cutter is gone, and so is its archive.',{effects:[flag('ch3.cutter','destroyed')]})]
      },
      secede:{
        title:'Defend Babylon 5',
        text:'Sheridan’s voice carries across every channel: “As of this moment, Babylon 5 is seceding from the Earth Alliance.” Earthforce ships are coming through the gate. Open Hand turns toward Epsilon III while Babylon 5 calls every ship that can fight to the defense line. Draw fire away from the station or stop the attackers before they knock out the defense grid.',
        alert:'Stop the destroyers firing on Babylon 5. Hit attackers for the bonus.',
        clockFrom:'grid-opens',
        hails:[{id:'all-ships',speaker:sdSheridan,text:'Babylon 5 to all available ships. Form a defense line. Hold your fire until my order.',systemId:'epsilon',urgent:true,trigger:{kind:'presence'}}],
        enter:[
          flag('canon.b5Secession',true),
          {type:'spawn',group:'open-hand',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:-120,up:40,along:360}),ships:[{hullId:'bulk-freighter',name:'Ward carrier Open Hand',role:'freighter',friendGuard:true}],route:{destination:sdShelter,independent:true},formation:'loose',hostile:false},
          {...sdDestroyer('ef-destroyer',sdNearStation(-1240,880,480)),hold:true,hostileOnRelease:'protected'},sdBombard('ef-destroyer'),
          {type:'spawn',group:'b5-wing',systemId:'epsilon',returnPortId:'station',position:sdNearStation(6,110,656),ships:[{hullId:'starfury',name:'Babylon 5 Starfury',role:'support',count:3,faction:'earth'}],hostile:false,attackGroup:'ef-furies',formation:'loose'},
          sdFuries('ef-furies','ef-destroyer',['standard','green'],{attackGroup:'b5-wing'}),
          {type:'spawn',group:'prize',systemId:'epsilon',position:sdNearStation(-1095,180,439),ships:[{hullId:'starfury',name:'Abandoned Earthforce Starfury',role:'freighter',disabled:true,faction:'earth'}],hostile:false,formation:'loose'}
        ],
        events:[
          {id:'destroyer',after:0,trigger:{kind:'gateArrival',group:'ef-destroyer'},effects:[],
            ...sdShot('ultimatum','ef-destroyer',7,sdSmith,'Babylon 5, Captain Dexter Smith of the Agrippa. By order of President Clark, surrender your command and prepare to be boarded.',{camera:'gate-arrival',cue:'critical'})},
          sdReply('illegal-orders','destroyer',sdStation(6,sdSheridan,'Captain Smith, those orders are illegal. Think about what you’re doing. Those are your own people down here.')),
          sdReply('stand-down','illegal-orders',sdShot('ultimatum','ef-destroyer',3,sdSmith,'You have my orders, Captain. Stand down your defense grid.')),
          sdReply('refusal','stand-down',sdStation(3,sdSheridan,'No. Commander, bring the defense grid online.')),
          sdReply('weapons-free','refusal',sdStation(3,sdIvanova,'Defense grid online. All squadrons, weapons free.')),
          {id:'grid-opens',after:0,following:'weapons-free',afterBeat:true,trigger:{kind:'gateArrival',group:'ef-destroyer',phase:'emerged'},
            effects:[{type:'release',groups:['ef-destroyer']},{type:'stationFire',systemId:'epsilon',portId:'station',group:'ef-destroyer'}]},
          sdBattle('second-launch',45,[
            ...sdSiege('ef-pair',sdNearStation(-959,80,1106),'champion'),
            sdDestroyer('ef-pair-b',sdNearStation(-620,80,1250),'champion'),
            sdFuries('ef-second','ef-pair',['standard','green']),
            sdFuries('ef-second-b','ef-pair-b',['green','green'])
          ]),
          {id:'second-wave',after:0,trigger:{kind:'gateArrival',group:'ef-pair'},unless:'third-wave',effects:[],
            ...sdShot('reinforcements','ef-pair',3,'Earthforce reinforcement commander','We’ll take the grid. Keep those fighters off us.',{cue:'critical'})},
          sdReply('siege-warning','second-wave',sdShot('reinforcements','ef-pair',4,sdIvanova,'Two more. Captain, that siege destroyer’s lining up on the grid. Ruin his day.')),
          sdBattle('screen-second',45,[sdEngage('b5-wing','ef-second-b'),sdEngage('ef-second','b5-wing')]),
          {id:'grid-answers',after:66,following:'grid-opens',trigger:{kind:'gateArrival',group:'ef-pair',phase:'emerged'},unless:'jump-points',
            effects:[{type:'stationFire',systemId:'epsilon',portId:'station',group:'ef-pair'}],
            ...sdHail(sdIvanova,'Grid, target the destroyers. Everyone else, pick a target. We have plenty.')},
          sdBattle('third-wave',75,[
            ...sdSiege('earth-destroyers',sdNearStation(-175,-480,1470)),
            ...sdSiege('ef-line-b',sdNearStation(190,-480,1470)),
            sdDestroyer('ef-line-c',sdNearStation(1240,-480,1390)),
            sdFuries('ef-third','earth-destroyers',['green']),
            sdFuries('ef-third-b','ef-line-b',['green']),
            sdFuries('ef-third-c','ef-line-c',['green'])
          ]),
          {id:'third-arrival',after:0,trigger:{kind:'gateArrival',group:'earth-destroyers'},unless:'jump-points',effects:[],
            ...sdShot('task-force','earth-destroyers',3,'Earthforce task force commander','Concentrate fire on Babylon 5. We’re taking that station.',{cue:'critical'})},
          sdReply('three-more','third-arrival',sdShot('task-force','earth-destroyers',3,sdIvanova,'Three more destroyers. Apparently we’ve offended somebody.')),
          sdBattle('screen-third',75,[sdEngage('b5-wing','ef-third'),sdEngage('ef-third','b5-wing')]),
          sdBattle('we-hold',98,[],sdHail(sdSheridan,'All ships, stay with us. A quarter of a million people live here. We’re all that stands between them and Clark.',true)),
          sdBattle('wings-hold',110,[{type:'ceaseFire',groups:[...sdFighterGroups,'b5-wing']}]),
          sdBattle('jump-points',110,[
            ...sdRelief,
            {type:'ceaseFire',groups:sdCapitalGroups}
          ],{beat:{focus:'minbari-fleet',seconds:4,cue:'triumph',line:{speaker:sdIvanova,text:'Captain, I’m reading seven new jump points. Right on top of us.'}}}),
          sdExchange('more-earthforce','jump-points',3,sdSheridan,'More Earthforce?'),
          sdExchange('minbari','more-earthforce',3,sdIvanova,'Negative. Minbari.'),
          sdExchange('delenn','minbari',4,sdDelenn,'Babylon 5 is under Minbari protection. Turn back.'),
          sdExchange('earth-reply','delenn',5,sdEarthCaptain,'Ambassador, this is Earth Alliance territory. You have no authority here. Withdraw.'),
          sdExchange('black-star','earth-reply',5,sdDelenn,'Only one Earth captain faced our fleet and lived to tell of it. His name is John Sheridan.'),
          sdExchange('somewhere-else','black-star',6,sdDelenn,'He is behind me. You are in front of me. If you value your lives, be somewhere else.'),
          sdTimed('withdraw',0,[{type:'release',groups:[...sdCapitalGroups,...sdFighterGroups],depart:true}],
            {following:'somewhere-else',afterBeat:true,...sdHail(sdEarthCaptain,'All Earthforce ships, cease fire. Make for the gate.')}),
          sdTimed('minbari-withdraw',19,[{type:'release',groups:sdMinbariGroups,depart:true}],
            {following:'withdraw',beat:{focus:'minbari-fleet',seconds:4,line:{speaker:sdSheridan,text:'White Star, this is Babylon 5. They’re pulling out. Delenn, thank you.'}}}),
          {id:'minbari-clear',after:0,following:'minbari-withdraw',afterBeat:true,trigger:{kind:'fleetClear',group:'minbari-fleet'},effects:[]}
        ],
        objective:{type:'defend',groups:[...sdCapitalGroups,...sdFighterGroups],systemId:'epsilon',position:sdNearStation(-147,120,1292),radius:2450,minDamage:60,drawFireCredit:2,protectGroup:'open-hand',grid:{portId:'station',label:'B5 Defense Grid',capacity:815,drawFireCap:30,until:'jump-points',bonusCredits:150},seconds:166,until:{eventFired:'minbari-clear'}},
        optional:{id:'prize',label:'Scan the abandoned Starfury for hardware',objective:{type:'scan',group:'prize',systemId:'epsilon',radius:300,duration:8},timeout:110},
        branches:[
          {when:{optionalComplete:true},next:'after',effects:[flag('ch3.lane','boarded')]},
          {when:{not:{optionalComplete:true}},next:'after',effects:[flag('ch3.lane','held')]}
        ],
        timeout:170,onSuccess:'after',onFailure:'defenseFailed'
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
        events:[sdTimed('clinic-dock',32,[],sdHail('Babylon 5 Dock Control','Clinic flight, you’re cleared to dock. Leave the gate approach clear for departing traffic. Franklin’s waiting for you.'))],
        text:'The Earthforce ships are pulling out. Station security has retaken the docks with help from G’Kar’s people. Dock at Babylon 5 to report to Franklin.',
        hails:[{id:'docks-clear',speaker:sdIvanova,text:'Civilian, the docks are ours. Zack has the Nightwatch locked in a cargo bay. You did your part out there. Come on in.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},
        failWhen:{groupDestroyed:'open-hand'},
        onSuccess:'deported',onFailure:'wardLost'
      },
      deported:{
        title:'Security has the docks back',at:at('epsilon','station'),
        departLine:'Franklin calls after you across the docks, a tablet under his arm. “When Ada brings the ward in, come see them. They’ve been asking who flew for the station.”',
        text:'At a folding table by the transport ramp, security officers tag surrendered PPGs and black Nightwatch armbands. The armbands’ owners sit along the bulkhead under guard.\n\nFranklin: “Ada checked in. I made her count every bed over the radio. They’re all there. And this time, they have a station to come back to.”',
        voices:[{speaker:'Garibaldi',text:'Your cutter’s archive is on my desk. Somebody in it is going to have a very bad week.',when:{flag:'ch3.cutter',equals:'disabled'}},
          {speaker:'Ada, by message',text:'I heard you found something in that old Starfury. I hope it comes in handy next time somebody tries to close our docks.',when:{flag:'ch3.lane',equals:'boarded'}},
          {speaker:'A Narn guard at the ramp',text:'You flew cover when a Narn ship ran for Babylon 5. I knew people aboard. Tonight we stand on your docks. Call it even.',when:{flag:'ch2.sanctuaryCruiser',equals:'escaped'}}],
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
    id:'ch3-ship-of-tears',version:28,kind:'campaign',chapter:3,
    canon:{event:'Bester asks Babylon 5 to stop a transport bound for the Shadows; the White Star seizes it in hyperspace and finds telepaths in cryogenic sleep, kept on Babylon 5; G’Kar asks to join the fight',episode:'Ship of Tears',year:2260},
    title:'3.2 · Ship of Tears',
    contact:{name:'Michael Garibaldi',role:'Babylon 5 chief of security',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Michael Garibaldi',approach:'person'},
    premise:'A Psi Cop is sitting in Garibaldi’s chair. A courier has broken away from a suspect transport, and both men want the cargo manifest aboard it.',
    brief:{job:'Catch a courier that broke away from a suspect transport, and bring back what it carries.',
      success:'The courier is disabled and boarded, and a digital copy of its manifest recovered.',failure:'The courier escapes, is destroyed, or the intercept expires.',
      risks:['armed-opposition','psi-attention','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'The gate course to Sector 14, a fight and a report to Garibaldi. Each eligible pilot earns 650 cr for the manifest or 325 cr for reporting a failed intercept. Success also earns Narn regard.',
    requirements:{resolved:['ch3-severed-dreams'],minYear:2260,maxYear:2260},
    start:'bester',
    rewards:{credits:650,failureCredits:0},
    nodes:{
      bester:{
        title:'Garibaldi is standing',at:at('epsilon','station'),
        departLine:'Bester doesn’t turn round as you reach the door. “Take all the time you need, Captain. The courier won’t.”',
        text:'Bester is sitting in Garibaldi’s chair, gloved hands folded on the desk. He is a Psi Cop, a telepath who hunts other telepaths for the Psi Corps. Garibaldi is still standing.\n\nBester: “Captain Sheridan’s people are going after a transport. Very kind of them. A courier broke away from it at the jump point, carrying the manifest. I’d like that manifest. Bring the courier down in one piece, would you?”\n\nGaribaldi: “Board it. Copy everything before you hand anything to anybody.” He doesn’t look at Bester. “I want to know why he wants it.”\n\nG’Kar, from the doorway: “Narn pilots will fly with you. We held these docks with our blood, Captain. I would like someone to notice that we can also fly.”',
        voices:[{speaker:'Bester',text:'You brought Iona Vale to our liaison at Tau Ceti. Thank you. The Corps is mother, the Corps is father. It remembers who helped when asked.',when:{any:[{flag:'ch1.ionaFate',equals:'registered'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:true}]}]}},
          {speaker:'Bester',text:'Iona Vale reached Tau Ceti without her paperwork. I made a note of that, Captain. I make a lot of notes.',when:{any:[{flag:'ch1.ionaFate',equals:'free'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:false}]}]}},
          {speaker:'Bester',text:'Iona Vale never checked in at Tau Ceti. Her file’s still open. So, in a manner of speaking, is yours.',when:{flag:'ch1.ionaFate',equals:'ferry-failed'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','intercept','Catch the courier','Fly to Sector 14 and intercept Ledger Nine.')]
      },
      intercept:{
        title:'Run down Ledger Nine',
        enterOnArrival:'riftwatch',
        hails:[{id:'raider-log-garibaldi',speaker:'Garibaldi, by message',text:'You brought me a raider log once and never asked what I did with it. This time, ask. Make the copy.',systemId:'epsilon',when:{flag:'ch1.raiderLog',equals:'garibaldi'},trigger:{kind:'presence'}},
          {id:'raider-log-londo',speaker:'Garibaldi, by message',text:'Londo’s people sent me a thank-you card for your raider log, back in ’58. Cute. This list, I’m watching where it goes.',systemId:'epsilon',when:{flag:'ch1.raiderLog',equals:'londo'},trigger:{kind:'presence'}},
          {id:'narn-ahead',speaker:'Narn security wing, by relay',text:'Captain, Ledger Nine was sighted at Sector 14. We’re going ahead. It’ll run when it sees us. Do not be slow.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'narn',speaker:'Narn security wing',text:'We’ll draw one escort. Watch the other. Citizen G’Kar wants that courier whole.',systemId:'riftwatch',trigger:{kind:'presence'}}],
        text:'Take the gate course to Sector 14. Ledger Nine is running for a pickup beyond the shipping lane, with two hired escorts. The Narn wing will draw one. Watch for the other. You have seven minutes to disable the courier before it reaches the pickup and board for the manifest. If you can, record Ledger Nine’s transponder signal before boarding.',
        alert:'If the courier is destroyed or reaches its pickup, the manifest is lost. Report at Cutter Anchorage for partial pay.',
        enter:[
          {type:'spawn',group:'ledger-nine',systemId:'riftwatch',position:ledgerIntercept.points.courier,ships:[{hullId:'sentri',name:'Courier Ledger Nine',role:'attacker',tier:'green',boardingRetry:true}],route:{destination:ledgerIntercept.points.pickup,speed:28,independent:true,departs:true},hostile:true,formation:'loose'},
          {type:'spawn',group:'narn-wing',systemId:'riftwatch',position:ledgerIntercept.points.wing,ships:[{hullId:'frazi',name:'Narn security wing',role:'support',faction:'narn'}],hostile:false,formation:'loose'},
          {type:'spawn',group:'hired-guns',systemId:'riftwatch',position:ledgerIntercept.points.escort,ships:[{hullId:'sentri',name:'Hired escort',role:'attacker',count:2,tier:'green'}],hostile:true,attackGroup:'narn-wing',attackPattern:'split',formation:'loose'},
          {type:'retarget',group:'narn-wing',attackGroup:'hired-guns'}
        ],
        objective:{type:'board',group:'ledger-nine'},
        optional:{id:'ledger-signal',label:'Record Ledger Nine’s transponder signal',objective:{type:'scan',group:'ledger-nine',systemId:'riftwatch',radius:800,duration:4,maxSpeed:320}},
        events:[{id:'ledger-yields',after:0,trigger:{kind:'hull',group:'ledger-nine',fraction:.55},effects:[{type:'cripple',group:'ledger-nine',hullShown:.55}]},
          {id:'ledger-disabled',after:0,trigger:{kind:'disabled',group:'ledger-nine'},when:{not:{groupDestroyed:'ledger-nine'}},effects:[],hail:{speaker:'Narn security wing',text:'Ledger Nine is dead in space. Record its transponder before you board, if you can: hold within 800 metres for four seconds.',systemId:'riftwatch'}},
          {id:'ledger-boarding',after:40,following:'ledger-disabled',trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Sector 14 traffic',text:'Captain, Ledger Nine is drifting. Match its speed and hold alongside for boarding. You can take the manifest without the transponder recording.',systemId:'riftwatch'}}],
        timeout:420,onSuccess:'seized',onFailure:'wreckHome'
      },
      // Storyboard C4 (v14): no retry from here (Ledger Nine is gone), so the escorts are released at the node change and withdraw.
      wreckHome:{
        title:'Report the loss',noRetry:true,
        text:'The intercept is over. You have no manifest. Dock at Cutter Anchorage in Tau Ceti and report to Garibaldi over the secure relay.',
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},onSuccess:'wreckReport'
      },
      wreckReport:{
        title:'The manifest is lost',at:at('wayfarer','wayfarer-port'),
        text:'Garibaldi hears you out over the secure relay, rubs his eyes and authorises half the fee for the intercept.\n\nGaribaldi: “Not your fault. Bester’s going to say it is.”',
        objective:{type:'choice',systemId:'wayfarer'},
        choices:[continueTo('report','failure','Report to Garibaldi','325 cr for each eligible pilot.',{
          effects:[credits(325)],epilogue:'Garibaldi records the failed intercept. Bester gets no manifest.'})]
      },
      seized:{
        title:'People in the hold',
        text:'Aboard the courier, you copy its sealed manifest to your ship’s secure storage.\n\nGaribaldi, by message: “White Star took the transport in hyperspace. You know what was in the hold? People. Telepaths, frozen. Franklin’s waking one now.” A pause. “Bester’s face when he heard. I’ve never seen it do that.”',
        objective:{type:'choice'},
        choices:[continueTo('carry','return','Bring the manifest home','The digital copy is stored aboard your ship.',{effects:[remember('canon_gkar')]})]
      },
      return:{
        title:'Home to Babylon 5',
        text:'Take the gate course to Epsilon. Dock at Babylon 5 with the manifest.',
        hails:[{id:'cold-room',speaker:'Garibaldi, by message',text:'Franklin’s been in the cold room all night. Somebody did something to those sleepers, and he won’t say what on an open channel. Bring that list to me before anyone else sees it.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'berth',speaker:'Babylon 5 control',text:'Inbound, Babylon 5 control. Be advised, Psi Corps is waiting at your berth. She asked us to say she’s patient.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'manifest'
      },
      manifest:{
        title:'It should stay in the family',at:at('epsilon','station'),
        departLine:'Tamsin Roke steps into your path at the airlock, clipboard first. “Mr Bester dislikes waiting, Captain, and so, by extension, do I.”',
        text:'A thin woman in Corps black is waiting by your airlock, gloves on, a Psi Corps badge at her collar.\n\nTamsin Roke: “Mr Bester sent me for the manifest. Every sleeper’s name is on it, and who sold them. It’s a family matter, Captain. He’d like it kept in the family.”\n\nNella Orr, by message: “That list is the only proof the Corps ever sold its own. Don’t give it back to them.”',
        voices:[{speaker:'Nella Orr, by message',text:'Sera says hello. She also says don’t be stupid. I’m not sure which of us she means.',when:{all:[{flag:'side.missing',equals:'fixer'},{completed:'side-missing'}]}}],
        objective:{type:'choice'},
        choices:[
          {id:'bester',label:'Give it to Bester; keep it in the family',pull:'ambition',consequence:'The Corps learns every sleeper’s name and can claim them when they wake. Nella loses her only proof. You get 150 cr, and the Corps watches you less closely.',
            next:'success',effects:[flag('ch3.manifest','bester'),credits(150),reputation('narn',2),remember('canon_bester'),psi(-3,'You handed the sleeper manifest to the Corps')],
            epilogue:'The sleepers are on Babylon 5, in Medlab’s cold room. They were never yours to give anyone. The list of who sold them was, and Bester has it.'},
          {id:'kept',label:'Keep it out of the Corps’ hands',pull:'order',consequence:'The list of who sold the sleepers stays with you. Nella gets her evidence, and the Corps starts watching you closer.',
            next:'success',effects:[flag('ch3.manifest','kept'),reputation('narn',2),remember('nella_orr'),psi(4,'You kept the sleeper manifest from the Corps')],
            epilogue:'The sleepers are on Babylon 5, in Medlab’s cold room. They were never yours to give anyone. You still have the list of who sold them.'},
          // Word of mouth: `ch3.manifest` keeps the value later chapters read (the names stayed out of the Corps' hands); `ch3.manifestCut` is new.
          {id:'cut',label:'Give Roke a legal copy, with the sleepers’ names cut out',pull:'order',
            when:{word:'seal-count-sender'},requirement:'The packet sorter at Procyon Packet Station knows what a manifest must show to be legal, and what it need not. You can leave and come back.',
            consequence:'Bester learns who sold the sleepers, and how many there were. He does not learn who they are. Nella gets the original, and the Corps notices the holes in its copy.',
            next:'success',effects:[flag('ch3.manifest','kept'),flag('ch3.manifestCut',true),reputation('narn',2),remember('nella_orr'),psi(2,'You cut the sleepers’ names out of the Corps’ copy of the manifest')],
            epilogue:'The sleepers are on Babylon 5, in Medlab’s cold room. Tamsin Roke held your copy up to the light and counted the holes. The seal was good, the number was right, and she had to sign for it.'}
        ]
      }
    }
  },
  {
    id:'ch3-shadow-dancing',version:44,kind:'campaign',chapter:3,resolutionYear:2261,
    canon:{event:'The Army of Light’s first open battle with the Shadows; then Sheridan goes to Z’ha’dum, and a White Star dives into the planet',episode:'Shadow Dancing; Z’ha’dum',year:2260},
    title:'3.3 · Shadow Dancing',
    contact:{name:'John Sheridan',role:'Babylon 5 commanding officer',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'John Sheridan',approach:'person'},
    premise:'The war is about to come out into the open. Everyone with a stake in it has a job for a captain like you, and the call you get depends on who you have promised yourself to.',
    brief:{job:'Answer the call you were given and fly where it sends you.',success:'You secure the route and bring back the people or cargo you went for.',failure:'You lose them or fail to clear the route.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices'],recommend:'Combat-capable ship recommended'},
    stakes:'Four jumps out, in legs, and a fight or a delivery at the far end. 700 cr for each eligible pilot on success. The year turns when it ends.',
    requirements:{resolved:['ch3-ship-of-tears'],minYear:2260,maxYear:2260},
    start:'call',
    rewards:{credits:700,failureCredits:0},
    nodes:{
      call:{
        title:'Answer the call',
        text:'Be at Babylon 5. The call will find you there.',
        // Interludes and Examinations: Kosh is killed between Ship of Tears (3.2) and Shadow Dancing.
        enter:[flag('canon.koshDead',true)],
        voices:[{speaker:'Garibaldi, by message',text:'Off the record: Kosh is dead. Sheridan hasn’t said it out loud yet, and he hasn’t slept. Whatever he asks of you today, he means it.'}],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        branches:[{when:{compact:'vorlon'},next:'quill'},{when:{compact:'shadow'},next:'shadowBrief'}],
        onSuccess:'sheridan'
      },
      // ---- Route V (Vorlon compact): fly with the Army of Light ----
      quill:{
        title:'Keep the place you are given',
        text:'A message arrives on a channel that should not exist. The woman on the screen still wears her relief worker’s jacket from Valens Passage.\n\nNeris Quill: “You don’t know me. I carry word for the ones whose compact you signed. The one who spoke for them on Babylon 5 is dead. They will not fight this battle themselves, and they are watching who still keeps faith. Fly with the Minbari, Captain. Take the place you are given, and keep it.”',
        objective:{type:'choice'},
        choices:[continueTo('muster','vmuster','Join the Army of Light','Follow the plotted course to Sector 83.')]
      },
      vmuster:{
        title:'The muster at Sector 83',
        enterOnArrival:'silent_spire',
        text:'The Army of Light is fighting inside the Sector 83 gate. Join the line at the marked muster point.',
        enter:[
          // The cruisers hold the line while the White Stars fly interception.
          {type:'spawn',group:'army',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:375,up:118,along:-1699.808}),ships:[{hullId:'sharlin',name:'Minbari war cruiser',role:'support',count:2,invulnerable:true,faction:'minbari'}],hostile:false,attackGroup:'shadow-line',anchored:true,formation:'line'},
          {type:'spawn',group:'shadow-line',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1440,up:341,along:-2258}),ships:[{hullId:'shadow-vessel',name:'Shadow battlecrab',role:'attacker',count:2,jumpOutAt:.34,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'army',formation:'line'},
          {type:'spawn',group:'army-wing',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:175,up:118,along:-1899.808}),ships:[{hullId:'white-star',name:'White Star',role:'support',count:3,invulnerable:true,faction:'minbari'}],hostile:false,attackGroup:'shadow-line',formation:'line'}
        ],
        hails:[glimpse('silent_spire',sameShape)],
        // Cinematic beat: the Shadow line comes into view as the pilot closes on the muster.
        events:[{id:'shadow-line-seen',after:0,trigger:{kind:'proximity',group:'shadow-line',distance:4000},effects:[],beat:{focus:'shadow-line',seconds:6,cue:'critical',line:null}}],
        objective:{type:'travel',systemId:'silent_spire',position:spireMuster,radius:400},
        onSuccess:'line'
      },
      line:{
        title:'The line holds or the line breaks',
        text:'Fire crosses the line. A League hospital ship, Third Mercy, starts to burn off your flank.\n\nIvanova: “All ships, hold the line. Civilian, that includes you. Nobody breaks formation unless I say so, and I am not saying so.”\n\nDelenn: “Captain, your ship covers those behind you. Third Mercy cannot reach the watch platform alone. If you go to her, I do not know who will fill your place.”',
        enter:[flag('canon.shadowsRevealed',true)],
        objective:{type:'choice'},
        choices:[
          {id:'formation',label:'Hold the line, as Ivanova orders',pull:'order',consequence:'Keep the ships behind you covered. Third Mercy has to find another way out.',
            next:'formation',effects:[flag('ch3.patronRoute','formation'),remember('valens_relief_intermediary')]},
          {id:'broke',label:'Break formation to help Third Mercy',pull:'ambition',consequence:'Try to escort the hospital ship to the watch platform. Your place in the line stays empty, and Shadow ships can come through the gap at everyone behind it.',
            next:'breakout',effects:[flag('ch3.patronRoute','broke'),reputation('civilian',2)]}
        ]
      },
      formation:{
        title:'Hold the place you were given',
        text:'Fight from the marked line. One pilot must earn 60 points by hitting the battlecrabs or drawing their fire inside the marker. That pilot must stay on the line until both are stopped and at least 20 seconds have passed.',
        alert:'Your defense fails if no pilot in your wing engages from the line, or if the attackers are still fighting when time runs out.',
        enter:[{type:'spawn',group:'third-mercy-burning',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-625,up:8,along:-1599.808}),ships:[{hullId:'bulk-freighter',name:'League hospital ship Third Mercy',role:'freighter',disabled:true}],hostile:false,formation:'loose'}],
        events:[{id:'mercy-call',after:12,trigger:{kind:'proximity',group:'third-mercy-burning',distance:8000},stage:{group:'third-mercy-burning',distance:3000,patience:30},effects:[],hail:{speaker:'Third Mercy',text:'This is the hospital ship Third Mercy. We have no engines and two hundred wounded. Anyone who can hear this. Anyone at all.',systemId:'silent_spire'},
          beat:{focus:'third-mercy-burning',seconds:5,cue:'critical',line:null}}],
        battle:spireBattle,
        objective:{type:'defend',group:'shadow-line',systemId:'silent_spire',position:spireMuster,radius:2300,minDamage:60,drawFireCredit:2,seconds:20},
        timeout:90,onSuccess:'vafter',onFailure:'lineLost'
      },
      breakout:{
        title:'Bring Third Mercy out',
        text:'Fly with Third Mercy out of the battle to the Sector 83 watch platform. Her main engines are gone, so she has to make it on her docking thrusters. Stay with her until she arrives.',
        alert:'If Third Mercy is lost, or does not reach the platform within six minutes, the rescue fails.',
        enter:[{type:'spawn',group:'third-mercy',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1810,up:28,along:820}),ships:[{hullId:'bulk-freighter',name:'League hospital ship Third Mercy',role:'freighter'}],route:{destination:spirePort,speed:48},formation:'loose',hostile:false},// 60 m/s: damaged, on thrusters only
          // The scouts come in ahead of Third Mercy, between it and the platform, so the run is a fight and not a sprint.
          {type:'spawn',group:'mercy-hunters',systemId:'silent_spire',position:landmarkPoint('silent_spire','silent_spire-port',{across:-1425,up:118,along:504}),ships:[{hullId:'shadow-scout',name:'Shadow scout',role:'attacker',count:2,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'third-mercy',escortGraceSeconds:4,formation:'loose'}],
        hails:[{id:'thrusters',speaker:'Third Mercy',text:'Third Mercy to the ship beside us. Thank you for coming. Our main engines are gone. We are moving on the small thrusters we use for docking, and this is as fast as they will push us.',systemId:'silent_spire',trigger:{kind:'presence'}},
          {id:'hunters',speaker:'Third Mercy',text:'Two small ones broke off the Shadow line. They’re coming for us. Stay close, please stay close.',systemId:'silent_spire',urgent:true,trigger:{kind:'proximity',group:'mercy-hunters',distance:3000}}],
        // A scout left to itself stands off at 2.8 km and hardly hits her. These close in, and a second pair comes from ahead.
        events:[{id:'scouts-close',after:0,trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'mercy-hunters',attackGroup:'third-mercy',combatStandoff:500,escortGraceSeconds:4}]},
          {id:'second-pair',after:14,trigger:{kind:'proximity',group:'third-mercy',distance:2500},effects:[
            {type:'spawn',group:'mercy-hunters-2',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-2175,up:228,along:-890}),ships:[{hullId:'shadow-scout',name:'Shadow scout',role:'attacker',count:2,faction:'shadow',tier:'green'}],hostile:true,attackGroup:'third-mercy',formation:'loose'}],
            hail:{speaker:'Third Mercy',text:'There are two more, ahead of us. We can’t turn fast enough to go round them.',systemId:'silent_spire'}},
          {id:'second-pair-closes',after:1,following:'second-pair',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'mercy-hunters-2',attackGroup:'third-mercy',combatStandoff:500}]}],
        battle:spireBattle,
        objective:{type:'escort',group:'third-mercy',systemId:'silent_spire',destination:spirePort,radius:250,minSurvivors:1},
        timeout:360,onSuccess:'vafter',onFailure:'mercyLost'
      },
      vafter:{
        title:'They are not a rumour any more',at:at('silent_spire','silent_spire-port'),
        departLine:'A watch keeper catches your sleeve at the platform hatch. “Stay for the relay, Captain. We are still counting ships, and yours came back.”',
        text:'At the Sector 83 watch platform, a keeper compares the returning ships with the muster list. She stops to take your report.',
        voices:[{speaker:'Neris Quill, by message',text:'You kept your place. They saw.',when:{flag:'ch3.patronRoute',equals:'formation'}},
          {speaker:'Delenn, by message',text:'Third Mercy’s crew asked me your name. I told them. I hope you do not mind.',when:{flag:'ch3.patronRoute',equals:'broke'}},
          {speaker:'Sector 83 watch keeper',text:'There is one more thing on the relay. Captain Sheridan went to Z’ha’dum, the Shadows’ own world. A White Star went down toward the surface. There has been no word since.'}],
        objective:{type:'choice'},
        choices:[continueTo('vend','success','Listen to the relay',yearTurns,{epilogue:'The Shadows have been fought in the open, and they are not a rumour any more. Then Sheridan went to Z’ha’dum, and he did not come back. '+yearTurns})]
      },
      mercyLost:{
        title:'Third Mercy did not make it',
        text:'Third Mercy broke up short of the platform.',
        objective:{type:'choice'},
        choices:[continueTo('vlost','failure','Listen to the relay','No fee. '+yearTurns,{epilogue:'Third Mercy did not make the platform. The battle went the way it went, and then Sheridan went to Z’ha’dum. '+yearTurns})]
      },
      lineLost:{
        title:'The line moved on',at:at('silent_spire','silent_spire-port'),noRetry:true,
        text:'At the watch platform, the keeper marks your section of the line unconfirmed and sends you through to hear the relay.',
        objective:{type:'choice'},
        choices:[continueTo('lineReport','failure','Listen to the relay','No fee. '+yearTurns,{epilogue:'Your section of the line went unconfirmed. The Army of Light fought on. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]
      },
      // ---- Route S (Shadow compact): the evacuation and Morden's favour ----
      shadowBrief:{
        title:'An evacuation at Gorash',at:at('epsilon','station'),
        departLine:'Sheridan keeps his hand flat on the chart. “Gorash, Captain. Some of those families have been waiting three days.”',
        text:'Sheridan has an evacuation chart spread across the table.\n\nSheridan: “Every warship I’ve got is headed for the fighting. That leaves the frontier with nothing but civilians and good intentions. Out at Gorash, captains are loading families and waiting for a rendezvous. They’ve got an armed screen. It won’t hold forever. Get out there and help them run.”',
        objective:{type:'choice'},
        choices:[continueTo('agree','morden','Help the evacuation','Fly to Gorash and help the civilian ships get clear.')]
      },
      morden:{
        title:'A private favour',at:at('epsilon','station'),
        departLine:'Morden taps the sealed case. “Hadrik Sorel, at Gorash. He isn’t a patient man. I am, but he isn’t.”',
        text:'A private message draws you aside after Sheridan’s briefing. Morden is at a back table in the Zócalo, a small sealed case beside his glass.\n\nMorden: “Gorash. Good, that saves time. You promised my associates a favour, remember? This is it. Take this to Hadrik Sorel at the anchorage. That’s all. Nothing dramatic.”\n\nNobody told him where Sheridan sent you.',
        voices:[{speaker:'Morden',text:'You told me once you wanted something. Here’s the first of it.',when:{flag:'ch1.mordenAnswer',equals:'want'}},
          {speaker:'Morden',text:'You told me once you only wanted to do your job. This is your job now.',when:{flag:'ch1.mordenAnswer',equals:'duty'}}],
        objective:{type:'choice'},
        choices:[continueTo('listen','mordenTake','Hear him out','Listen to Morden’s request.'),
          continueTo('refuse','mordenRefusal','Tell Morden no','Refuse his request.')]
      },
      mordenRefusal:{title:'The favour remains',at:at('epsilon','station'),
        text:'Morden smiles as if you had said yes. “Of course. You can always say no. But you did promise, and Sorel is still waiting. Decide when you get there.” He leaves the case on the table and goes back to his drink.',
        objective:{type:'choice'},choices:[continueTo('continue','mordenTake','Continue','The promise remains.')]},
      mordenTake:{title:'The case for Gorash',at:at('epsilon','station'),
        text:'The sealed case is waiting. Sorel will be at the Gorash anchorage.',objective:{type:'choice'},
        choices:[continueTo('take','sorel','Take the case','Carry the sealed case to Sorel at Gorash.',{effects:[cargo('morden-package','Sealed case for Gorash',{quantity:0})]})]},
      sorel:{
        title:'Hadrik Sorel at Gorash',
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
        text:'Undock to join the Gorash evacuation convoy.',
        objective:{type:'travel',systemId:'gorash',position:[gorashBerth.x,gorashBerth.y,gorashBerth.z],radius:800,departureActor:true},onSuccess:'launchConvoy'
      },
      launchConvoy:{title:'Gorash evacuation convoy',text:'The convoy is under attack.',enter:gorashScreen,hails:[gorashHails[0]],objective:{type:'wait',seconds:0},branches:[{when:{flag:'ch3.patronRoute',equals:'delivered'},next:'coverSorel'}],onSuccess:'coverCivilians'},
      choose:{
        title:'Two ships, one decision',at:at('gorash','gorash-port'),departureChoice:true,
        text:'The departure light flips red. An alarm cuts through the docking bay, and the clamps stay locked.\n\nGorash Control: “All ships, unidentified contact on an attack vector. Black Glass, outer lane. Last Light, proceed to the jumpgate. Everyone else, hold for clearance.”\n\nBlack Glass is Sorel’s own ship, with Morden’s case aboard. Last Light is the evacuation ferry, with a deck full of families. You have a copy of the codes, and Garibaldi could use it to warn the rest. Two ships on two lanes, and you can cover one.',
        voices:[{speaker:'Gorash Control',text:'Last time something came in on that vector, the Narn fleet died here.',when:{flag:'canon.gorashShadowStrike',equals:true}}],
        objective:{type:'choice'},choices:[
          {id:'deliver',label:'Cover Sorel’s escape',pull:'ambition',consequence:'Escort Sorel’s ship, Black Glass, and the case. The Shadows get the codes. The ferry Last Light must escape without your cover.',next:'screen',effects:[flag('ch3.patronRoute','delivered'),remember('canon_morden')]},
          {id:'turn',label:'Protect Last Light and send the codes',pull:'order',consequence:'Escort the ferry and send the codes to Garibaldi. Sorel, in Black Glass, must escape without your cover.',next:'screen',effects:[flag('ch3.patronRoute','turned'),remember('canon_garibaldi'),remember('canon_morden','-')]}
        ]
      },
      coverSorel:{
        title:'Cover Sorel',text:'Stay with Sorel’s courier Black Glass and keep the interceptors off it until it reaches the escape point.',
        alert:'Black Glass must reach the escape point within six minutes.',
        enter:[sorelCourierSpawn({destination:gorashEvac.points.sorelExit}),{...sorelInterceptorsSpawn,escortGraceSeconds:4},lastLightAlone,civilianScreenSpawn],
        events:[...gorashEvents,{id:'last-light-lost',after:0,trigger:{kind:'destroyed',group:'last-light'},effects:[flag('ch3.lastLightLost',true)]},blackShipStopped],
        hails:[gorashHails[1],glimpse('gorash',sameShape),{id:'target-black-glass',speaker:'Resolute',text:'Two interceptors are on Black Glass. Captain, stay with the courier!',systemId:'gorash',trigger:{kind:'proximity',group:'sorel-interceptors',distance:3000}}],
        objective:{type:'escort',group:'sorel-courier',systemId:'gorash',destination:gorashEvac.points.sorelExit,radius:250,minSurvivors:1},timeout:360,onSuccess:'sorelEscaped',onDisabled:'recoverSorelCase',onFailure:'sorelLost'
      },
      recoverSorelCase:{title:'Recover the case',text:'Black Glass is disabled. Approach the courier, slow to boarding speed and hold position while Sorel hands over the sealed case. The boarding pilot needs one free hold unit and an empty mission-cargo slot.',
        alert:'Recover the case before Black Glass is destroyed.',
        hails:[{id:'recover-case',speaker:'Resolute',text:'Black Glass is disabled. Captain, get alongside. Sorel can hand the case across at the hatch.',systemId:'gorash',trigger:{kind:'presence'}}],
        objective:{type:'recover',group:'sorel-courier',cargo:{id:'sorel-recovered-case',name:'Sorel’s sealed case and codes',quantity:1}},onSuccess:'deliverSorelCase',onFailure:'sorelLost'},
      deliverSorelCase:{title:'Deliver the recovered case',text:'The boarding pilot must carry the recovered case and codes to Babylon 5. Plot a course and dock there.',
        alert:'If the case is lost, the delivery fails.',
        objective:{type:'deliver',cargo:'sorel-recovered-case',systemId:'epsilon',portId:'station'},onSuccess:'sorelRecoveryDebrief',onFailure:'sorelLost'},
      sorelRecoveryDebrief:{title:'The case returns',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.'),text:'Morden receives the recovered case and its evacuation codes. Black Glass was disabled; Sorel’s fate remains unconfirmed.\n\nThe relay reports that Sheridan went to Z’ha’dum. A White Star went down into the planet, and then the planet lit up.',objective:{type:'choice'},
        choices:[continueTo('send','success','Hear the relay','The recovered case reached Morden. '+yearTurns,{effects:[credits(400)],epilogue:'The case and its evacuation codes reached Morden. Sorel’s fate remains unconfirmed. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]},
      coverCivilians:{
        title:'Protect Last Light',text:'Protect the civilian ferry Last Light as it withdraws through the Gorash jumpgate.',
        alert:'Last Light must escape through the jumpgate within six minutes.',
        enter:[lastLightEscorted,civilianScreenSpawn,sorelCourierSpawn({destination:gorashEvac.points.sorelExit,independent:true,departs:true}),sorelInterceptorsSpawn],
        hails:[gorashHails[1],glimpse('gorash',sameShape),{id:'target-last-light',speaker:'Resolute',text:'The contact has turned from us onto Last Light. Captain, stay with the ferry!',systemId:'gorash',when:{all:[{groupTargets:{group:'screen-shadow',attackGroup:'last-light'}},{not:{groupDisabled:'screen-shadow'}},{not:{groupDestroyed:'screen-shadow'}}]},trigger:{kind:'presence'}}],
        events:[...gorashEvents,{id:'black-glass-lost',after:0,trigger:{kind:'destroyed',group:'sorel-courier'},effects:[flag('ch3.blackGlassLost',true)]},blackShipStopped],
        objective:{type:'escort',group:'last-light',systemId:'gorash',destination:gatePoint('gorash'),radius:250,minSurvivors:1},timeout:360,onSuccess:'civiliansEscaped',onFailure:'civiliansLost'
      },
      sorelEscaped:{title:'Return to Babylon 5',text:'Black Glass escaped with the case. Return to Babylon 5 and report to Morden.',hails:[{id:'outcome',speaker:'Sorel',text:'Black Glass is clear. My thanks, Captain. Mr Morden will be waiting at Babylon 5.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'sorelDebrief'},
      sorelDebrief:{title:'Black Glass gets clear',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.'),text:'Morden hears your report at his table in the Zócalo, nodding along as if you were describing the weather. Black Glass reached the escape point with the case and its codes.\n\nThe relay reports that Sheridan went to Z’ha’dum. A White Star went down into the planet, and then the planet lit up.',objective:{type:'choice'},
        choices:[continueTo('send','success','Hear the relay','Black Glass escaped with the codes. '+yearTurns,{effects:[credits(400)],epilogue:'Black Glass escaped with Sorel and the evacuation codes. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]},
      civiliansEscaped:{title:'Return to Babylon 5',text:'Last Light escaped. Return to Babylon 5 and report to Garibaldi.',hails:[{id:'outcome',speaker:'Resolute',text:'Last Light is clear. Return to Babylon 5 and report to Garibaldi.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'civilianDebrief'},
      civilianDebrief:{title:'Last Light gets clear',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Michael Garibaldi',role:'Babylon 5 security chief',channel:'local'},voices:gorashFate('Michael Garibaldi','Sorel','ch3.blackGlassLost','Black Glass broke up off Gorash with Sorel aboard. Relay confirms it. I’m not gonna pretend I’ll miss him.'),text:'Garibaldi takes the copy of the rendezvous codes and reads it twice before he says anything. Last Light got out through the jumpgate.\n\nThe relay reports that Sheridan went to Z’ha’dum. A White Star went down into the planet, and then the planet lit up.',objective:{type:'choice'},
        choices:[continueTo('tend','success','Hear the relay','Last Light escaped; Garibaldi received the codes. '+yearTurns,{epilogue:'Last Light escaped and Garibaldi received the evacuation codes. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]},
      sorelLost:{title:'Return to Babylon 5',text:'The case did not reach Morden. Return to Babylon 5 and report.',hails:[{id:'outcome',speaker:'Resolute',text:'The case is lost. Return to Babylon 5 and report.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'sorelLostDebrief'},
      sorelLostDebrief:{title:'The case was lost',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},voices:gorashFate('Morden','Last Light','ch3.lastLightLost','Last Light didn’t make the gate, I’m told. The relay lists her as lost. Did you think about her, out there? I’d be curious what you decided.'),text:'Morden listens to your report. The case and its codes did not arrive. Sorel’s fate is unconfirmed.',objective:{type:'choice'},choices:[continueTo('lost','failure','Report the loss','No fee. '+yearTurns,{epilogue:'The case did not reach Morden. Sorel’s fate is unconfirmed. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]},
      civiliansLost:{title:'Return to Babylon 5',text:'Last Light was lost. Return to Babylon 5 and report to Garibaldi.',hails:[{id:'outcome',speaker:'Resolute',text:'Last Light is gone. Return to Babylon 5 and report to Garibaldi.',systemId:'gorash',trigger:{kind:'presence'}}],objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'civilianLostDebrief'},
      civilianLostDebrief:{title:'Last Light was lost',at:at('epsilon','station'),requirePresence:true,speaker:{name:'Michael Garibaldi',role:'Babylon 5 security chief',channel:'local'},voices:gorashFate('Michael Garibaldi','Sorel','ch3.blackGlassLost','Black Glass broke up off Gorash with Sorel aboard. Relay confirms it. I’m not gonna pretend I’ll miss him.'),text:'Garibaldi receives your report and the copy of the codes. Last Light and its passengers were lost.',objective:{type:'choice'},choices:[continueTo('lost','failure','Report the loss','No fee. '+yearTurns,{epilogue:'Last Light was lost; Garibaldi received the evacuation codes. Sheridan went to Z’ha’dum and did not come back. '+yearTurns})]},
      packageLost:{
        title:'Return to Babylon 5',
        text:'The case was lost on the way. Return to Babylon 5 and report to Morden.',
        noRetry:true,
        objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},onSuccess:'packageLostDebrief'
      },
      packageLostDebrief:{
        title:'The package never arrived',
        at:at('epsilon','station'),requirePresence:true,speaker:{name:'Morden',role:'Private contact',channel:'local'},
        text:'The case was lost on the way.',
        objective:{type:'choice'},
        choices:[continueTo('slost','failure','Tell Morden','No fee. '+yearTurns,{epilogue:'The package never arrived. Morden is disappointed, and says so very kindly. Sheridan went to Z’ha’dum. '+yearTurns})]
      },
      // ---- Route N (no compact): rescue or salvage ----
      sheridan:{
        title:'People in the water',at:at('epsilon','station'),
        departLine:'Sheridan looks up from the table as you reach the door. “Captain. Those pods won’t have much air. Don’t stop for anything.”',
        text:'Sheridan has turned a conference room into a war room. There are still water glasses on the table.\n\nSheridan: “We’re taking the fight to the Shadows. In the open, for once. When it’s over there’ll be lifepods everywhere, and my ships may be too torn up to go back for them. Somebody has to. Get to Sector 83 and bring whoever you can to the watch platform.”',
        objective:{type:'choice'},
        choices:[continueTo('go','field','Follow the fleet','Follow the plotted course to Sector 83.')]
      },
      field:{
        title:'After the battle',
        enterOnArrival:'silent_spire',
        text:'The battle is over by the time you arrive at Sector 83. The Army of Light is leaving. Fly to the marked point inside the gate.',
        enter:[{type:'spawn',group:'army-leaving',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:375,up:118,along:-1699.808}),ships:[{hullId:'white-star',name:'White Star',role:'support',count:2,invulnerable:true,faction:'minbari'},{hullId:'sharlin',name:'Minbari war cruiser',role:'support',invulnerable:true,faction:'minbari'}],route:{destination:landmarkPoint('silent_spire','gate',{along:-199.808}),speed:40},hostile:false,formation:'line'}],
        hails:[glimpse('silent_spire','Debris scan: hull fragments match an entry from 2258, the unlit black ship that crossed the outbound lane. Same shape.')],
        objective:{type:'travel',systemId:'silent_spire',position:spireMuster,radius:400},
        onSuccess:'drift'
      },
      drift:{
        title:'Two drifts',
        text:'Lifepods drift one way. The wrecks of the first wave drift the other, still warm and full of salvage. Scavengers are already coming in.\n\nThe relays are full of it: the Shadows have been fought in the open.',
        enter:[flag('canon.shadowsRevealed',true)],
        objective:{type:'choice'},
        choices:[
          {id:'rescue',label:'Escort the lifepods',pull:'order',consequence:'Get at least one lifepod cluster to the watch platform and stop the scavenger leader.',
            next:'rescue',effects:[flag('ch3.patronRoute','rescue'),reputation('minbari',2),remember('canon_sheridan')]},
          {id:'salvage',label:'Scan the wreck for salvage',pull:'ambition',consequence:'Go after the cargo in the wreck. The lifepods lose your escort.',
            next:'salvage',effects:[flag('ch3.patronRoute','salvage'),credits(200),remember('canon_ivanova','-')]}
        ]
      },
      rescue:{
        title:'Bring the pods in',
        text:'Escort at least one lifepod cluster to the Sector 83 watch platform. Disable or destroy the scavenger leader blocking the approach. The other scavengers are closing on the pods, and a pod has no engine to run with, only small steering jets.',
        alert:'You have six minutes to stop the leader and arrive with at least one operational cluster. If all three are disabled or destroyed, the rescue fails.',
        // Three scavengers chase the pods. The leader intercepts the pilot on the approach.
        // The rescue needs only one cluster but the approach must also be clear.
        enter:[
          {type:'spawn',group:'pods',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-1250,up:28,along:100}),ships:[{hullId:'cargo',name:'Lifepod cluster',role:'passenger-ferry',count:3}],route:{destination:spirePort,speed:40},formation:'loose',hostile:false},// 50 m/s: a pod has no real engine
          {type:'spawn',group:'pod-scavengers',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:575,up:88,along:-1699.808}),ships:[{hullId:'salt-jackal',name:'Scavenger',role:'attacker',count:3,tier:'veteran'}],hostile:true,attackGroup:'pods',formation:'loose'},
          {type:'spawn',group:'scavenger-lead',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-380,up:180,along:-1850}),ships:[{hullId:'salt-jackal',name:'Scavenger leader',role:'attacker',tier:'veteran'}],hostile:true,formation:'loose'}
        ],
        hails:[{id:'jets',speaker:'Lifepod, emergency band',text:'Is that a ship? We can see you. These pods have no engine, only little jets to steer with. We have pointed all of them at the platform. Please stay where we can see you.',systemId:'silent_spire',trigger:{kind:'presence'}}],
        objective:{type:'all',objectives:[
          {type:'escort',group:'pods',systemId:'silent_spire',destination:spirePort,radius:250,minSurvivors:1},
          {type:'down',group:'scavenger-lead'}
        ]},
        timeout:360,onSuccess:'nafter',onFailure:'podsLost'
      },
      salvage:{
        title:'Work the wrecks',
        text:'Come in slow, within 300 m of the marked wreck, and scan it for anything worth carrying. Scavengers want the same wrecks: drive them off for good, or they strip the field behind you.',
        enter:[
          {type:'spawn',group:'wrecks',systemId:'silent_spire',position:landmarkPoint('silent_spire','gate',{across:-425,up:8,along:-1699.808}),ships:[{hullId:'sentri',name:'First-wave wreck',role:'freighter',count:3,disabled:true}],hostile:false,formation:'loose'},
          {type:'spawn',group:'wreck-scavengers',systemId:'silent_spire',position:landmarkPoint('silent_spire','silent_spire-port',{across:675,up:88,along:704}),ships:[{hullId:'salt-jackal',name:'Scavenger',role:'attacker',count:2}],hostile:true,formation:'loose'}
        ],
        hails:[{id:'claim',speaker:'Scavenger, on the open band',text:'Those wrecks are claimed, friend. Go pick up lifepods like a good citizen.',systemId:'silent_spire',trigger:{kind:'proximity',group:'wreck-scavengers',distance:3500}}],
        // Storyboard C6 (v28): the scavengers hold the wreck field, so the job is the scan and the claim jumpers both.
        // Dead-air cue: a hail 12 s in tells the pilot where the scavengers are holding, so a slow approach is never silent.
        events:[{id:'scav-watch',after:12,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Scavenger, on the open band',text:'Closer and we shoot. The big hulk in the middle is ours, friend. Slow down.',systemId:'silent_spire'}},
          {id:'scan-cue',after:42,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Sector 83 watch keeper',text:'The wreck beacons are weak. Come in slow, inside three hundred metres, and hold still for the scan.',systemId:'silent_spire'}}],
        objective:{type:'all',objectives:[{type:'scan',group:'wrecks',systemId:'silent_spire',radius:300,duration:8},{type:'destroy',group:'wreck-scavengers'}]},
        onSuccess:'nafter'
      },
      nafter:{
        title:'He did not come back',at:at('silent_spire','silent_spire-port'),
        departLine:'The watch keeper calls after you across the platform. “Wait. The relay is coming in, and it is about your station. You will want to hear it here.”',
        text:'On the Sector 83 watch platform, the keepers take your report before they open the latest relay.',
        voices:[{speaker:'Ivanova, by message',text:'You were working the wrecks while the pods drifted. I know. I have an excellent memory and a very long list, and now you’re on it.',when:{flag:'ch3.patronRoute',equals:'salvage'}},
          {speaker:'Sector 83 watch keeper',text:'The survivors are aboard. First thing they asked was your name.',when:{flag:'ch3.patronRoute',equals:'rescue'}},
          {speaker:'Sector 83 watch keeper',text:'The relay says Captain Sheridan went to Z’ha’dum, the Shadows’ own world. A White Star went down toward the surface. There is no word that he got out.'}],
        objective:{type:'choice'},
        choices:[continueTo('nend','success','Listen to the relay',yearTurns,{epilogue:'The Shadows have been fought in the open, and they are not a rumour any more. Then Sheridan went to Z’ha’dum, and he did not come back. '+yearTurns})]
      },
      podsLost:{
        title:'The rescue fell short',
        text:'The watch platform calls off the pickup. The keeper asks for your last readings from the pods. Then another transmission cuts in.',
        objective:{type:'choice'},
        choices:[continueTo('nlost','failure','Listen to the relay','No fee. '+yearTurns,{epilogue:'The watch platform called off the pickup. The battle went the way it went, and then Sheridan went to Z’ha’dum. '+yearTurns})]
      }
    }
  },
  {
    id:'side-pier',version:9,kind:'arc',chapter:3,
    canon:{event:'Clark’s martial law, and the Nightwatch taking over station and port security',episode:'Point of No Return',year:2260},
    title:'Holding the Pier',
    contact:{name:'Joss Harrow',role:'Pier warden',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Joss Harrow',approach:'bar'},
    premise:'Under martial law, Nightwatch wants every lease on New Harbor’s pier re-registered with a crew list attached. Joss Harrow wants an answer on record before they finish counting.',
    brief:{job:'Help the New Harbor pier council answer a Nightwatch security annex.',success:'The council’s answer stands.',failure:'The pier is signed over.',
      risks:['lasting-choices','faction-standing']},
    stakes:'One jump to Tau Ceti and back, or a standoff at the pier. 260 cr on success, and civilian regard.',
    // Best played before 3.1 (its held pier makes the Vigil hesitate), but kept open into 2261 so it is never missed: Nightwatch holds
    // Earth's ports until the civil war ends.
    requirements:{resolved:['ch2-twilight'],minYear:2260,maxYear:2261},
    start:'annex',
    rewards:{credits:260,failureCredits:0},
    nodes:{
      annex:{
        title:'Who blinks',at:at('new_harbor','harbor'),
        departLine:'Joss Harrow’s lamp buzzes louder as you get up. “Nightwatch is counting while we talk, pilot. Sit back down and help me decide what they find.”',
        text:'Joss Harrow keeps his bench at the pier head, under a lamp that has buzzed for as long as anyone remembers.\n\nHarrow: “It’s Nightwatch, Earth’s loyalty police. They want a name for every hand on this pier. Miss one and they freeze the lease. Then it’s their people on the gates and ours on the dole. Way I see it, we file an objection at Tau Ceti, all proper. Or we take the tugs out and sit on the pier mouth till they blink.”',
        voices:[{speaker:'Joss Harrow',text:'The dockers remember Mara’s report had your name on it. They’ll stand with you.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Joss Harrow',text:'The dockers remember whose name was on the company form. They’ll stand. Not next to you.',when:{flag:'ch1.report',equals:'company'}}],
        objective:{type:'choice'},
        choices:[
          {id:'petition',label:'File the annex petition through the council',pull:'order',consequence:'The petition goes on record at Tau Ceti. It is slow, and it is lawful.',
            next:'petition',effects:[flag('side.pier','petition'),cargo('pier-petition','Pier council petition',{quantity:0}),price('new_harbor','machine-spares',.95),remember('pier_warden')]},
          {id:'hold',label:'Hold the pier with the dockers',pull:'ambition',consequence:'You and the dockers block the pier. Nightwatch has to decide whether to fire.',
            next:'mouth',effects:[flag('side.pier','held'),price('new_harbor','preserved-food',.95),remember('pier_warden')]},
          // Word of mouth: `side.pier` keeps the value later chapters read (it is filed with the petition); `side.pierList` is what this answer adds.
          {id:'names',label:'File every name the pier has ever had',pull:'order',
            when:{word:'every-towman'},requirement:'The tow dispatcher at Krindar Carrier Hall was once asked for every name, and he found a way to answer. You can leave and come back.',
            consequence:'Sixty years of dockers go to Tau Ceti with the petition, the living mixed in with the dead. Nobody can say one was left out, and Nightwatch has to check them all.',
            next:'petition',effects:[flag('side.pier','petition'),flag('side.pierList',true),cargo('pier-petition','Pier council petition',{quantity:0}),price('new_harbor','machine-spares',.95),remember('pier_warden')]}
        ]
      },
      petition:{
        title:'Take the petition to Tau Ceti',
        text:'Fly to Tau Ceti, one jump, and deliver the petition to Teodora Marsh at Cutter Anchorage.',
        alert:'If the petition is lost, the leases are signed over.',
        objective:{type:'deliver',cargo:'pier-petition',systemId:'wayfarer',portId:'wayfarer-port'},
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
        text:'Undock and take station at the pier mouth, inside the marked ring, with the dockers’ tugs.',
        objective:{type:'travel',systemId:'new_harbor',position:pierMouth,radius:300},
        onSuccess:'standoff'
      },
      standoff:{
        title:'A long minute',
        text:'A Nightwatch cutter comes in from the gate and holds station across the pier mouth, guns cold. Hold your place for a minute and see who blinks.',
        enter:[{type:'spawn',group:'plain-count',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:200,up:60,along:-1258.2}),ships:[{hullId:'artemis',name:'Nightwatch cutter Plain Count',role:'inspector',faction:'earth'}],hostile:false,formation:'loose'}],
        events:[
          {id:'clear-mouth',after:17,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Plain Count',text:'Tugs at the pier mouth, clear the channel. We have an inspection order.',systemId:'new_harbor'}},
          {id:'tugs-hold',after:39,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Joss Harrow',text:'They’ve asked for every name on the pier. Let them read the names off our bows. Stay put, pilot.',systemId:'new_harbor'}}],
        objective:{type:'wait',seconds:60,systemId:'new_harbor',position:pierMouth,radius:300},
        onSuccess:'vote'
      },
      vote:{
        title:'The pier is still the pier’s',at:at('new_harbor','harbor'),
        departLine:'Harrow waves you back to the pier steps. “They’re reading the count, pilot. You were part of it. Stand here and hear it.”',
        text:'The leaseholders read the count from the pier steps.',
        voices:[{speaker:'Joss Harrow',text:'Every tug we own was sitting in front of that cutter. They wanted the leases, they’d have had to shoot through our crews. They didn’t.',when:{flag:'side.pier',equals:'held'}},
          {speaker:'Joss Harrow',text:'Tau Ceti filed it. While the board chews it over, our crews stay on the leases. Could take them years. I hope it does.',when:{all:[{flag:'side.pier',equals:'petition'},{not:{flag:'side.pierList',equals:true}}]}},
          {speaker:'Joss Harrow',text:'Nine thousand names, all filed and stamped. Nightwatch has had to send to Earth for ten more clerks. We’ve offered them bunks. We’re charging.',when:{flag:'side.pierList',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','Stay for the count','The pier keeps its leases.',{effects:[reputation('civilian',2)],epilogue:'The pier is still the pier’s. Harrow’s lamp keeps buzzing over a full bench.'})]
      },
      lost:{
        title:'The petition was lost',
        text:'The petition never reached Tau Ceti.',
        objective:{type:'choice'},
        choices:[continueTo('tell','failure','Tell Joss Harrow','No fee.',{epilogue:'The petition was lost. The leases were signed over by morning.'})]
      }
    }
  }
];
