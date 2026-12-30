// The Ranger side arc (owner 2026-12-11): chapter 3, two escorts that bring the captain to a White Star commission before the 5.6 coda.
// Marcus Cole walks up to a pilot in the Zócalo once 3.1 Severed Dreams is resolved, if the pilot leans to order (or holds the Vorlon
// compact) and never if the pilot holds the Shadow compact. Adrian Kell is an original Shadow agent (not Morden), polite and well informed.
// Pull follows the canon camp (AGENTS.md principle 3): serving Kell is ambition; the Rangers and the Minbari are order. A successful 'The Long
// Watch' qualifies for the Ranger commission whichever fork was taken (packages/sim/white-star.mjs rangerChoices keys on its choice ids).
// Engine features only: escort, reroute (a ward's next leg), transit (the gate hop), travel to another system (a run for the gate),
// destroy/down, release, jumpOut, hails and one beat per escape.
import {missionEncounter,gateStop,gateArrival,gatePoint,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,reputation,wronged} from './standing.mjs';

const flag=(key,value)=>({type:'flag',key,value});
const credits=amount=>({type:'credits',amount});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const lerp=(a,b,t,up=0)=>a.map((value,i)=>Math.round(value+(b[i]-value)*t+(i===1?up:0)));
const offset=(point,[x,y,z])=>[point[0]+x,point[1]+y,point[2]+z];
// The arc is open while Marcus is alive and the Shadow war is still on; a Shadow-compact holder never gets the approach.
const rangerGate={all:[{not:{compact:'shadow'}},{not:{flag:'canon.marcusDied',equals:true}},{not:{flag:'canon.ancientsDeparted',equals:true}},
  {any:[{compact:'vorlon'},{pullLeads:'order'}]}]};
const marcusContact={name:'Marcus Cole',role:'Ranger',systemId:'epsilon',portId:'station'};
const marcusOffer={systemId:'epsilon',portId:'station',by:'Marcus Cole',approach:'bar'};
const marcusAlive={not:{flag:'canon.marcusDied',equals:true}};
const kell='Adrian Kell',kellNamed={flag:'rangers.kell',equals:'named'};// the pilot told Marcus who had called
// Both escorts opt out of the side's navy help (sideHelp:'holds'): the Ranger route officially doesn't exist, and the fights must be the pilot's.
// The Minbari navy stays friendly and forgiving; it just does not join in.

// Quiet Cargo: the Ranger courier lane, Sigma Draconis to Minbar (packages/sim/faction-fleet.mjs ranger-courier).
const lumPort=landmarkPoint('luminous_reach','luminous_reach-port'),lumStop=gateStop('luminous_reach');
const transportStart=lerp(lumPort,lumStop,.08,40);
const lumShoulder=missionEncounter('luminous_reach',['lane-shoulder']).position;
// The route that officially doesn't exist (storyboard review 2026-12-11): out to a point far from the lane and the Minbari patrol, then back in to the
// gate. Both legs are real escorts (8.5 km and 9.6 km at the transport's own 160 m/s), and the raid comes while the transport is beyond the patrol's reach.
const quietWaypoint=landmarkPoint('luminous_reach','gate',{across:-8030,up:70,along:-4345});
// Where a pilot who takes Kell’s money waits: 2.5 km from the transport, in plain view of it. The black ship opens out of nothing beside her.
const quietAside=offset(quietWaypoint,[1500,60,-2000]);
// The second turning point, on the way back in, and the corsair that waits a kilometre from it, beside the last leg.
const quietTurn=landmarkPoint('luminous_reach','gate',{across:-6600,up:60,along:3500}),quietSecond=landmarkPoint('luminous_reach','gate',{across:-5800,up:140,along:4000});
const minbarPort=landmarkPoint('minbar','minbar-port'),minbarApproach=lerp(minbarPort,gateStop('minbar'),.15,40);
const transport='quiet-transport';
const sarenn='Sarenn, Tirrhan Ve';

// The Long Watch (version 3, owner 2026-12-11): no ward. A Shadow vessel the pilot cannot fight arrives at the rendezvous, the White Star
// opens her own jump point and leaves, and the pilot must survive its fighters and jump out through the Psi Draconis jumpgate to Sigma
// Draconis. Canon anchor: in Messages from Earth (2260) a White Star meets a Shadow vessel it cannot beat and has to run.
// Psi Draconis is the system the Shadow recon flights cross (faction-fleet.mjs shadow-recon).
const teshStop=gateStop('teshar_gate'),teshGate=gatePoint('teshar_gate');
// Half as far out again as the lane’s own meeting point, so the run back to the gate is long enough to be watched.
const teshOffLane=lerp(teshGate,missionEncounter('teshar_gate',['off-lane']).position,1.5);
const tiriel='Ranger Tiriel, White Star Arashan';
// The rendezvous past the lane, away from the gate's watchers: Arashan charges her jump engine there.
// Take station on the opposite side of the marker from Kell's yacht.
const rendezvous=offset(teshOffLane,[-125,40,150]);
// Where the pilot, coming from the port, stops: short of her, so that she lies ahead and stays in the picture.
const besideArashan=lerp(rendezvous,landmarkPoint('teshar_gate','teshar_gate-port'),250/Math.hypot(...landmarkPoint('teshar_gate','teshar_gate-port').map((value,axis)=>value-rendezvous[axis])));
// The Shadow vessel comes out between the rendezvous and the gate, off the direct line, and drifts toward the gate: the time limit made visible.
const vesselStart=offset(lerp(teshOffLane,teshGate,.3),[900,150,0]),vesselGoal=offset(teshStop,[800,150,-500]);
const shadowVessel={type:'spawn',group:'shadow-vessel',systemId:'teshar_gate',position:vesselStart,arrival:'vortex',
  ships:[{hullId:'shadow-vessel',name:'Unknown contact',role:'set-piece',invulnerable:true,faction:'shadow'}],
  route:{destination:vesselGoal,speed:10,independent:true},hostile:false,formation:'loose'};
// Kell's corsairs wait on the gate approach, between the pilot and the gate: the gate autopilot alone flies the pilot into their guns.
// (Shadow fighters were tried first: one green fighter killed the human-model pilot in about 60 s in the Aurora and the Flyer.)
const gateCorsairs={type:'spawn',group:'kell-corsairs',systemId:'teshar_gate',position:offset(lerp(teshOffLane,teshGate,.65),[150,40,0]),
  ships:[{hullId:'salt-jackal',name:'Kell’s corsair',role:'attacker',count:2,tier:'green'}],hostile:true,awake:true,formation:'loose'};
// One cinematic beat, at the milestone: the corsairs turning onto the pilot (owner 2026-12-06).
const gateControl='Psi Draconis Control';
const corsairBeat={id:'corsairs',after:0,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'kell-corsairs',from:'front',seconds:5,cue:'critical',line:null},
  hail:{speaker:gateControl,text:'Two armed ships on the gate approach, Captain. The gate is open to you. Go now.',systemId:'teshar_gate'}};
// The black ship as you pass it: it turns to look, and does nothing. Late enough to be a scene of its own after the corsairs.
const blackShipLooks=[{id:'black-ship-looks',after:11,trigger:{kind:'proximity',group:'shadow-vessel',distance:1600},effects:[],beat:{camera:'frame',focus:'shadow-vessel',from:'front',seconds:4}},
  {id:'level-with-you',after:1,following:'black-ship-looks',trigger:{kind:'elapsed'},effects:[],hail:{speaker:gateControl,text:'It’s level with you, Captain. It isn’t shooting. I don’t know why it isn’t shooting. Keep going.',systemId:'teshar_gate'}}];
// Kell starts beside the rendezvous and runs away from the gate. He never fires: he is a chase, and he is gone just before the clock runs out.
const kellStart=offset(teshOffLane,[450,60,-550]),outerMarker=lerp(teshGate,kellStart,3);
// The escape: through the jumpgate and out at Sigma Draconis.
const jumpedClear={type:'travel',systemId:'luminous_reach',position:gateArrival('luminous_reach'),radius:1500};

export const rangerMissions=[
  {
    id:'ranger-quiet-cargo',version:12,kind:'arc',chapter:3,sideHelp:'holds',
    canon:{event:'Marcus Cole comes to Babylon 5 as a Ranger, and the Rangers train new recruits on Minbar as the Shadow war opens',episode:'Matters of Honor',year:2260},
    title:'Quiet Cargo',
    contact:marcusContact,
    offer:marcusOffer,
    premise:'A Ranger named Marcus Cole wants an armed escort for a Minbari transport carrying Ranger trainees to Minbar. He says he expects no trouble.',
    brief:{job:'Escort a Minbari transport carrying Ranger trainees from Sigma Draconis to Minbar.',success:'The transport docks safely at Minbar.',
      failure:'The transport is lost.',risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'Sigma Draconis to Minbar, one jump beside the transport. 800 cr from the Rangers on success, and Minbari regard.',
    requirements:{resolved:['ch3-severed-dreams'],minYear:2260,maxYear:2261,when:rangerGate},
    start:'marcus',
    // The prize is for a pilot who refused Kell: his money is the other answer's reward.
    rewards:{credits:800,failureCredits:0,gearWhen:{flag:'rangers.quietCargo',equals:'held'},poolFrom:'the Ranger stores',
      pool:[{outfit:'listeningArray',grade:'Rare',odds:35},{outfit:'houseEmitter',grade:'Rare',odds:30},{outfit:'gimbalJets',grade:'Rare',odds:35}]},
    nodes:{
      marcus:{
        title:'A Ranger at the counter',at:at('epsilon','station'),
        departLine:'Marcus calls after you, still holding the tea. “Sigma Draconis, Captain. The Minbari are punctual. It’s one of their less endearing qualities.”',
        text:'A man in a dark Ranger cloak takes the stool beside yours at Sera Imani’s counter. He orders tea, tastes it, and sets it down with visible regret.\n\nMarcus Cole: “Captain. Marcus Cole. I’m with the Rangers, which is a long story, and I’d be grateful for a short favour. A Minbari transport leaves Sigma Draconis for Minbar with a hold full of trainees. Children, practically. I’d like someone with guns flying alongside. Not because I expect trouble. I’ve just stopped not expecting it.”\n\nHe pushes a data crystal across the counter. “The route. Don’t lose it. Officially, it doesn’t exist.”',
        objective:{type:'choice'},
        choices:[continueTo('fly','rendezvous','Fly the run','Meet the transport at Sigma Draconis and see it to Minbar.')]
      },
      rendezvous:{
        title:'To Sigma Draconis',
        instruction:'Jump to Sigma Draconis and dock at the Optics Guild Transfer.',
        text:'Plot a course for Sigma Draconis and dock at the port. The transport is loading there.',
        objective:{type:'dock',systemId:'luminous_reach',portId:'luminous_reach-port'},
        onSuccess:'berth'
      },
      berth:{
        title:'Twelve trainees and a pilot',at:at('luminous_reach','luminous_reach-port'),
        departLine:'Sarenn calls from the transport ramp. “Captain. The trainees are aboard and already bored. Let us go before they find something to do.”',
        text:'At the Sigma Draconis dock, the transport Tirrhan Ve sits low on its clamps. Its pilot, a worker-caste Minbari named Sarenn, counts trainees aboard in pairs: humans and Minbari, most of them younger than their cloaks.\n\nSarenn: “Ranger Cole said you would come. He also said you would be early. One of you was wrong.” She seals the hatch behind the last pair. “We take the long way round to the gate, then Minbar. Stay where I can see you.”',
        objective:{type:'choice'},
        choices:[continueTo('launch','outbound','Undock with the transport','Escort Tirrhan Ve toward the Sigma Draconis gate.')]
      },
      outbound:{
        title:'The long way to the gate',
        instruction:'Protect the transport Tirrhan Ve on its way out to the turning point.',
        text:'Stay with Tirrhan Ve as it takes the Rangers’ own route to the Sigma Draconis gate: far out to a turning point, away from the lane, and then back in.',
        alert:'If the transport is lost, the trainees are lost with it.',
        enter:[{type:'spawn',group:transport,systemId:'luminous_reach',position:transportStart,ships:[{hullId:'bulk-freighter',name:'Minbari transport Tirrhan Ve',role:'freighter',faction:'minbari'}],
          route:{destination:quietWaypoint},hostile:false,formation:'loose'}],
        hails:[{id:'waving',speaker:sarenn,text:'Tirrhan Ve to escort. The trainees have found the observation port. I apologise in advance for the waving.',systemId:'luminous_reach',trigger:{kind:'presence'}}],
        objective:{type:'escort',group:transport,systemId:'luminous_reach',destination:quietWaypoint,radius:300,minSurvivors:1},
        timeout:240,clockFrom:'launch',onSuccess:'whisper',onFailure:'lost'
      },
      whisper:{
        title:'A private channel',
        speaker:{name:kell,role:'Private channel',channel:'message'},
        text:'A private channel opens on a frequency your ship does not publish. The voice is pleasant, unhurried, and knows your name.\n\nAdrian Kell: “Captain. Forgive the intrusion. My name is Kell, and I represent people who take an interest in the Rangers. A friendly interest, mostly. I would like Tirrhan Ve to be somewhere other than Minbar for about an hour. You need do nothing at all. Peel off, admire the view, and there are four hundred credits in it for you. Nobody is hurt. Nobody even needs to know.”\n\nThe transport has heard none of this.',
        objective:{type:'choice'},
        choices:[
          {id:'deal',label:'Take Kell’s credits and leave the transport',pull:'ambition',consequence:'1,200 cr in all: 400 from Kell and the Rangers’ 800, but no part from the Ranger stores. Tirrhan Ve flies on alone, and arrives late.',
            next:'drift',effects:[flag('rangers.quietCargo','sold'),credits(400),...wronged('ranger','The Rangers know the transport flew on alone.')]},
          {id:'refuse',label:'Refuse and stay with the transport',pull:'order',consequence:'800 cr from the Rangers, and a rare part from their stores, once Tirrhan Ve is safe at Minbar. Kell will try something else.',
            next:'raid',effects:[flag('rangers.quietCargo','held')]}
        ]
      },
      drift:{
        title:'Somewhere else',
        instruction:'Leave the transport and fly to the marker.',
        text:'Leave the transport and fly to the marked point. The gate has told Tirrhan Ve to wait.',
        hails:[{id:'kell-thanks',speaker:kell,text:'Thank you, Captain. The credits will be waiting when you land. I do so prefer it when people are sensible.',systemId:'luminous_reach',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'luminous_reach',position:quietAside,radius:300},
        onSuccess:'hour'
      },
      hour:{
        title:'An hour',
        instruction:'Wait here for 45 seconds, until the hour Kell asked for is up.',
        text:'Hold here. Kell asked for an hour.',
        // What the money bought (the ship is the one from The Long Watch). It reads the transport, and nobody is hurt.
        events:[
          {id:'sarenn-refused',after:0,trigger:{kind:'elapsed'},effects:[],hail:{speaker:sarenn,text:'The gate has refused us, and will not say why. Escort, where are you?',systemId:'luminous_reach'}},
          {id:'black-ship',after:6,trigger:{kind:'elapsed'},effects:[{type:'spawn',group:'black-ship',systemId:'luminous_reach',position:offset(quietWaypoint,[-420,160,-260]),arrival:'vortex',ships:[{hullId:'shadow-vessel',name:'Unknown contact',role:'set-piece',invulnerable:true,faction:'shadow'}],hostile:false,formation:'loose'}],beat:{camera:'frame',focus:'black-ship',with:[transport],seconds:6,cue:'critical'}},
          {id:'sarenn-beside',after:14,trigger:{kind:'elapsed'},effects:[],hail:{speaker:sarenn,text:'Something is beside us. It has no lights. …The trainees have stopped talking.',systemId:'luminous_reach'}},
          {id:'kell-reading',after:24,trigger:{kind:'elapsed'},effects:[],hail:{speaker:kell,text:'Do stay where you are, Captain. My friends only want to read the transport’s route. Nobody will be hurt. And you are being paid to be somewhere else.',systemId:'luminous_reach'}},
          {id:'black-ship-gone',after:34,trigger:{kind:'elapsed'},effects:[{type:'jumpOut',group:'black-ship'},{type:'release',groups:[transport],depart:true}]},
          {id:'sarenn-continuing',after:36,trigger:{kind:'elapsed'},effects:[],hail:{speaker:sarenn,text:'It is gone. The gate has opened. Tirrhan Ve, continuing. Alone.',systemId:'luminous_reach'}}
        ],
        objective:{type:'wait',seconds:45},
        onSuccess:'late'
      },
      late:{
        title:'On to Minbar',
        instruction:'Jump to Minbar and dock at the Yedor Delegation Anchorage.',
        text:'The hour is up. Jump to Minbar and dock at the port.',
        objective:{type:'dock',systemId:'minbar',portId:'minbar-port'},
        onSuccess:'lateArrival'
      },
      lateArrival:{
        title:'An hour behind',at:at('minbar','minbar-port'),
        text:'Tirrhan Ve docked at Minbar an hour behind schedule, without a scratch. Sarenn does not come out to meet you. A channel from Babylon 5 is waiting.\n\nMarcus, by message: “They’re all safe. I want to say that first. Sarenn tells me her escort wandered off at Sigma Draconis for an hour, and that our route sat open the whole time while somebody looked it over. I won’t ask what that was worth to you. I don’t think I want to know the number.” A pause. “Someone is watching the Rangers, Captain. I had rather hoped it wasn’t you.”',
        objective:{type:'choice'},
        choices:[continueTo('close','success','Close the channel','The Rangers pay the fee, and Kell’s 400 cr comes with it.',
          {epilogue:'Tirrhan Ve reached Minbar an hour late. The trainees never knew why. Marcus Cole did.'})]
      },
      raid:{
        title:'Kell’s answer',
        instruction:'Keep the corsairs off Tirrhan Ve until it reaches the gate, then jump to Minbar with it.',
        text:'Kell sighs, politely, and closes the channel. A corsair comes off the lane shoulder on an attack run at Tirrhan Ve. Keep the transport safe round the second turning point and on to the gate, then jump to Minbar with it.',
        alert:'If Tirrhan Ve is lost, the trainees are lost with it.',
        // The way back goes round a second point: two corsairs need that long to stop a hull this size (escort-needs-pilot.test.mjs). The second one
        // waits there, so that the flight home has a fight at each end and not one fight and a long way after it.
        enter:[{type:'reroute',group:transport,destination:lumStop,stop:{position:quietTurn,seconds:0,name:'the second turning point'}},
          {type:'spawn',group:'kell-raiders',systemId:'luminous_reach',position:lumShoulder,ships:[{hullId:'salt-jackal',name:'Hired corsair',role:'attacker',tier:'standard'}],
            hostile:true,attackGroup:transport,awake:true,escortGraceSeconds:4,formation:'loose'},
          {type:'spawn',group:'kell-second',systemId:'luminous_reach',position:quietSecond,ships:[{hullId:'salt-jackal',name:'Hired corsair',role:'attacker',tier:'green'}],
            hostile:true,attackGroup:transport,hold:true,hostileOnRelease:true,escortGraceSeconds:4,formation:'loose'}],
        hails:[{id:'kell-pity',speaker:kell,text:'A pity. I did ask nicely. Do remember, later, that I asked nicely.',systemId:'luminous_reach',trigger:{kind:'presence'}}],
        events:[{id:'one-down',after:0,trigger:{kind:'down',group:'kell-raiders'},effects:[]},// she sees it only while it is there
          {id:'flank',after:12,unless:'one-down',trigger:{kind:'elapsed'},effects:[],hail:{speaker:sarenn,text:'A ship on our flank. The trainees are strapped in. They are not pleased about it.',systemId:'luminous_reach'}},
          {id:'second-comes',after:0,trigger:{kind:'range',group:'kell-second',of:transport,distance:2200},effects:[{type:'release',groups:['kell-second']}],hail:{speaker:sarenn,text:'There is a second ship at this turning point. It was waiting for us here. It knew that we would come this way.',systemId:'luminous_reach'}}],
        objective:{type:'escort',group:transport,systemId:'luminous_reach',destination:lumStop,radius:250,minSurvivors:1},
        timeout:300,onSuccess:'crossing',onFailure:'lost'
      },
      crossing:{
        title:'Minbar',
        instruction:'Protect Tirrhan Ve until it reaches the Minbar approach.',
        text:'Tirrhan Ve comes out of the vortex beside you. Bring it in to the Minbar approach.',
        enter:[{type:'transit',group:transport,systemId:'minbar',position:gateArrival('minbar'),route:{destination:minbarApproach}}],
        hails:[{id:'minbar-control',speaker:sarenn,text:'Minbar has us. Thank you, Captain. The trainees would like your name. I have told them it is a secret.',systemId:'minbar',trigger:{kind:'presence'}}],
        objective:{type:'escort',group:transport,systemId:'minbar',destination:minbarApproach,radius:300,minSurvivors:1},
        timeout:300,onSuccess:'land',onFailure:'lost'
      },
      land:{
        title:'Dock at Minbar',
        instruction:'Dock at the Yedor Delegation Anchorage at Minbar.',
        text:'Tirrhan Ve is home. Dock at the Minbar port. Marcus Cole is waiting on a channel from Babylon 5.',
        objective:{type:'dock',systemId:'minbar',portId:'minbar-port'},
        onSuccess:'trainees'
      },
      trainees:{
        title:'Every one of them',at:at('minbar','minbar-port'),
        text:'On the Minbar dock, the trainees file off Tirrhan Ve in pairs, several of them looking back at your ship. Sarenn hands you a cup of something hot and a channel to Babylon 5.\n\nMarcus, by message: “Sarenn says you held them off, and that every one of her trainees walked down the ramp. I’ve read your sensor log twice. Two corsairs, hired, waiting at exactly the right place on a route nobody outside the Rangers should know.”',
        objective:{type:'choice'},
        choices:[continueTo('tellKell','arrived','Tell him about Kell','You tell Marcus about the private channel, the four hundred credits and the man who offered them.',{effects:[flag('rangers.kell','named')]}),
          continueTo('leaveKell','arrived','Leave the call out of it','Marcus doesn’t hear about the private channel.',{effects:[flag('rangers.kell','unnamed')]})]
      },
      arrived:{
        title:'The channel to Babylon 5',at:at('minbar','minbar-port'),
        text:'Marcus is quiet for a moment. Behind you, the last of the trainees is waving at your ship.',
        voices:[{speaker:'Marcus Cole, by message',text:'Kell. Pleasant, was he? They always are. It’s terribly bad manners.',when:{all:[kellNamed,marcusAlive]}},
          {speaker:'Marcus Cole, by message',text:'The knights in the old stories always knew when they were being followed. I never understood how. I’m beginning to. Thank you, Captain. I may need you again.',when:{all:[kellNamed,marcusAlive]}},
          {speaker:'Marcus Cole, by message',text:'The knights in the old stories always knew when they were being followed. I never understood how. I’m beginning to. Someone is watching us, Captain. Thank you. I may need you again.',when:{all:[{not:kellNamed},marcusAlive]}}],
        objective:{type:'choice'},
        choices:[continueTo('close','success','Close the channel','The Rangers pay the fee.',{effects:[...favour('ranger'),reputation('minbari',2)],// the thanks are earned here, not when the pilot refuses Kell: a transport that is lost earns none
          epilogue:'Tirrhan Ve reached Minbar with every trainee aboard. Kell, the man who sent the corsairs, got away.'})]
      },
      lost:{
        title:'Tirrhan Ve is gone',
        text:'Tirrhan Ve’s transponder stopped short of Minbar. Back on Babylon 5, Marcus Cole is waiting at Sera Imani’s counter.',
        objective:{type:'choice'},
        choices:[continueTo('tell','failure','Tell Marcus','No fee.',{epilogue:'Tirrhan Ve never reached Minbar. Marcus Cole heard the whole report without interrupting, and thanked you at the end.'})]
      }
    }
  },
  {
    id:'ranger-long-watch',version:16,kind:'arc',chapter:3,sideHelp:'holds',
    canon:{event:'A White Star meets a Shadow vessel it cannot fight, and has to run',episode:'Messages from Earth',year:2260},
    title:'The Long Watch',
    contact:marcusContact,
    offer:marcusOffer,
    premise:'Marcus Cole wants a second ship beside a new White Star at Psi Draconis, carrying a second copy of the Rangers’ records.',
    brief:{job:'Join a Ranger White Star at Psi Draconis, then take a copy of the Rangers’ records out through the jumpgate.',
      success:'You jump clear of Psi Draconis with the records.',failure:'You do not get through the jumpgate in time.',
      risks:['armed-opposition','time-pressure','war-lane','lasting-choices','faction-standing'],recommend:'Veteran combat ship recommended: a hard fight'},
    stakes:'One hard run at Psi Draconis. 1200 cr from the Rangers on success, and the Rangers remember who flew beside them.',
    requirements:{completed:['ranger-quiet-cargo'],minYear:2260,maxYear:2261,when:rangerGate},
    start:'watch',
    rewards:{credits:1200,failureCredits:0},
    nodes:{
      watch:{
        title:'Marcus has a job for you',at:at('epsilon','station'),
        departLine:'Marcus lifts his cup in a small salute. “Psi Draconis, Captain. Tiriel will be the one pretending she isn’t nervous.”',
        text:'Marcus Cole is waiting at the end of Sera Imani’s counter, cloak folded beside him, with two cups of tea. He has drunk neither.\n\nMarcus: “Captain. Ever since those trainees reached Minbar, our people there have been writing down everything the Rangers have seen of the enemy this year: sightings, routes, dates. Very thorough. Very Minbari. Now it all has to reach the fleet, aboard a White Star out of Psi Draconis, with a second copy riding beside her in case. She’s new, her crew is newer, and the lane runs through a system where things have been seen that I’d rather not describe in a public bar. I’d like the second copy to be in your ship.”\n\nHe pushes one cup across. “It’s dreadful. I thought you should know before you commit.”',
        voices:[{speaker:'Marcus Cole',text:'You left our trainees to fly on alone at Sigma Draconis, and somebody paid you for it. I did ask for another pilot. There isn’t one. So I shall trust you with this, Captain, and I’d be terribly grateful if you didn’t make me regret it.',when:{all:[{flag:'rangers.quietCargo',equals:'sold'},marcusAlive]}},
          {speaker:'Marcus Cole',text:'The man who hired those corsairs has a name now: Kell. He’s been asking about you. I took that as a compliment on your behalf.',when:{all:[{flag:'rangers.quietCargo',equals:'held'},{not:kellNamed},marcusAlive]}},
          {speaker:'Marcus Cole',text:'Kell, the man who hired those corsairs, has been asking about you. I took that as a compliment on your behalf.',when:{all:[{flag:'rangers.quietCargo',equals:'held'},kellNamed,marcusAlive]}},
          // Between 3.3 and 4.1 Sheridan is missing.
          {speaker:'Marcus Cole',text:'Captain Sheridan is still missing, and the fleet is flying without him. These records are the next best thing we can give them.',when:{all:[{resolved:'ch3-shadow-dancing'},{not:{resolved:'ch4-apotheosis'}},marcusAlive]}}],
        objective:{type:'choice'},
        choices:[continueTo('wing','muster','Fly her wing','Meet the White Star at Psi Draconis.')]
      },
      muster:{
        title:'To Psi Draconis',
        instruction:'Jump to Psi Draconis and dock at the Teshar Liaison Pier.',
        text:'Plot a course for Psi Draconis and dock at the port. The White Star is loading there.',
        objective:{type:'dock',systemId:'teshar_gate',portId:'teshar_gate-port'},
        onSuccess:'arashan'
      },
      arashan:{
        title:'Something grown, not built',at:at('teshar_gate','teshar_gate-port'),
        departLine:'Tiriel touches the crystal at her throat. “We launch now, Captain, or not at all.”',
        text:'White Star Arashan sits at the Psi Draconis dock like something grown rather than built. Her captain, a Minbari Ranger named Tiriel, meets you at the airlock with a data crystal on a cord around her neck, and a second one in her hand.\n\nTiriel: “Everything is here, twice. One copy rides with me. This one rides with you.” She presses it into your palm. “Arashan’s jump engine has been slow since the last patrol. She needs time to open her own point, and I will not do it under the gate’s eyes. We charge out past the lane. Stay with me until the point opens. Then take the gate, Captain, and we meet at the fleet.”',
        objective:{type:'choice'},
        choices:[continueTo('launch','screen','Follow Arashan out','Meet White Star Arashan at the rendezvous past the lane.')]
      },
      screen:{
        title:'Past the lane',
        instruction:'Fly past the lane to the marker and join the White Star Arashan.',
        text:'Arashan has gone ahead to charge her jump engine out past the lane, away from the jumpgate. Fly to the rendezvous and take station on her wing.',
        enter:[{type:'spawn',group:'arashan',systemId:'teshar_gate',position:rendezvous,ships:[{hullId:'white-star',name:'White Star Arashan',role:'freighter',faction:'minbari'}],hostile:false,formation:'loose'}],
        hails:[{id:'charging',speaker:tiriel,text:'Arashan to escort. The engine is charging. It is not quick, and it is not quiet. Come and keep me company.',systemId:'teshar_gate',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'teshar_gate',position:besideArashan,radius:600,place:'Beside White Star Arashan'},
        onSuccess:'beside'
      },
      beside:{
        title:'Keeping watch',
        instruction:'Stay within 1,250 m of the marker while the White Star Arashan’s jump engine charges.',
        text:'Arashan’s jump engine is charging. Keep her company until her jump point opens.',
        events:[{id:'half-a-minute',after:3,trigger:{kind:'elapsed'},effects:[],hail:{speaker:tiriel,text:'There you are. It is only half a minute more, Captain. I have counted it four times.',systemId:'teshar_gate'}},
          {id:'what-a-watch-is',after:13,trigger:{kind:'elapsed'},effects:[],hail:{speaker:tiriel,text:'When I was a trainee, they told us what a watch is. A few stay awake, so that the rest can sleep. I did not think that it would be so quiet.',systemId:'teshar_gate'}}],
        objective:{type:'wait',seconds:28,systemId:'teshar_gate',position:besideArashan,radius:1250,place:'Beside White Star Arashan'},
        onSuccess:'opens'
      },
      // The black ship is looked at while Tiriel speaks of it, then she goes, and only then does Kell call (kell).
      opens:{
        title:'Something between you and the gate',
        instruction:'Wait for the White Star Arashan to jump.',
        text:'Space tears open between you and the jumpgate. What comes out is black, and the wrong shape, and your sensors slide off it.',
        enter:[shadowVessel],
        events:[{id:'black-ship',after:1,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'shadow-vessel',from:'front',seconds:5,line:{speaker:tiriel,text:'We cannot fight that. Not one ship, not alone.'}}},
          {id:'not-alone',after:7,trigger:{kind:'elapsed'},effects:[],hail:{speaker:tiriel,text:'Arashan is going now. Take your copy through the gate, Captain. One of us must get through.',systemId:'teshar_gate'}},
          {id:'she-goes',after:15,trigger:{kind:'elapsed'},effects:[{type:'jumpOut',group:'arashan'}]},
          {id:'gone',after:21,trigger:{kind:'elapsed'},effects:[]}],
        objective:{type:'wait',seconds:1,until:{eventFired:'gone'}},
        onSuccess:'kell'
      },
      kell:{
        title:'A call from Adrian Kell',
        speaker:{name:kell,role:'Private channel',channel:'message'},
        text:'The White Star is gone, and the black ship is between you and the jumpgate. Then the private channel opens, pleasant as ever.\n\nAdrian Kell: “There she goes. A sensible woman. Captain, my corsairs are waiting on the gate approach, and my friends in that black ship are not particular about whom they chase. I am leaving by the outer marker, and I advise you to leave by the gate. Run along, Captain, as the Ranger told you to.”\n\nYour board paints his yacht, Courtesy, slow and alone. There is a price on Adrian Kell in three systems.',
        objective:{type:'choice'},
        choices:[
          {id:'hold',label:'Do as Tiriel said: run for the gate',pull:'order',consequence:'Kell gets away. Make the jumpgate before the black ship does.',
            next:'hold',effects:[flag('rangers.longWatch','held'),...favour('ranger')]},
          {id:'hunt',label:'Run Kell down first',pull:'ambition',consequence:'A 500 cr price on Kell. The black ship keeps moving while you chase him.',
            next:'hunt',effects:[flag('rangers.longWatch','hunted')]}
        ]
      },
      hold:{
        title:'Run for the gate',
        instruction:'Reach the jumpgate and jump to Sigma Draconis before the black ship gets there.',
        text:'The black ship is moving toward the jumpgate, and Kell’s corsairs are waiting on the gate approach. Get to the gate and jump to Sigma Draconis before it gets there.',
        alert:'The black ship cannot be fought. Get past Kell’s corsairs and jump within six minutes.',
        enter:[gateCorsairs],
        events:[corsairBeat,{id:'kell-gone',after:9,trigger:{kind:'elapsed'},effects:[],hail:{speaker:kell,text:'Running. Very sensible. Goodbye, Captain. We will speak again, I expect.',systemId:'teshar_gate'}},...blackShipLooks],
        objective:jumpedClear,
        timeout:360,onSuccess:'jump',onFailure:'lost'
      },
      hunt:{
        title:'Run Kell down',
        instruction:'Stop Kell’s yacht Courtesy before it reaches the outer marker.',
        text:'Kell’s yacht Courtesy is running for the outer marker. Bring it down, then run for the gate.',
        alert:'The black ship keeps moving toward the jumpgate while you chase Kell.',
        enter:[{type:'spawn',group:'kell-courtesy',systemId:'teshar_gate',position:kellStart,
          ships:[{hullId:'salt-jackal',name:'Kell’s yacht Courtesy',role:'attacker',tier:'green'}],hostile:true,route:{destination:outerMarker,speed:72,independent:true,departs:true},formation:'loose'}],
        hails:[{id:'flattered',speaker:kell,text:'You are chasing me? Now? With that behind you? I am flattered, Captain. Truly.',systemId:'teshar_gate',trigger:{kind:'presence'}}],
        failWhen:{groupDeparted:'kell-courtesy'},
        objective:{type:'down',group:'kell-courtesy'},
        timeout:180,onSuccess:'rejoin',onFailure:'gotAway'
      },
      rejoin:{
        title:'Run for the gate',
        instruction:'Get past the corsairs to the jumpgate and jump to Sigma Draconis.',
        text:'Kell’s yacht is dead in space, and his corsairs are still waiting on the gate approach. Get to the jumpgate and jump to Sigma Draconis.',
        alert:'The black ship cannot be fought. Get past Kell’s corsairs and jump within five and a quarter minutes.',
        enter:[credits(500),gateCorsairs],
        events:[corsairBeat,...blackShipLooks],
        objective:jumpedClear,
        timeout:315,onSuccess:'jump',onFailure:'lost'
      },
      gotAway:{
        title:'Run for the gate',
        instruction:'Get past the corsairs to the jumpgate and jump to Sigma Draconis.',
        text:'Kell’s yacht has passed the outer marker, and nobody will catch it now. His corsairs are still waiting on the gate approach. Get to the jumpgate and jump to Sigma Draconis.',
        alert:'The black ship cannot be fought. Get past Kell’s corsairs and jump within five and a quarter minutes.',
        enter:[gateCorsairs],
        events:[corsairBeat,...blackShipLooks],
        objective:jumpedClear,
        timeout:315,onSuccess:'jump',onFailure:'lost'
      },
      jump:{
        title:'Report to Babylon 5',at:at('epsilon','station'),requirePresence:true,
        speaker:{name:'Delenn',role:'Minbari ambassador, Babylon 5',channel:'local'},
        hails:[{id:'through',speaker:'Ranger relay, Sigma Draconis',text:'You are through, Captain, and the Shadow ship has not followed you. We have your copy of the records, and it goes to the fleet now. Please report to Babylon 5.',systemId:'luminous_reach',trigger:{kind:'presence'}}],
        text:'Delenn is waiting by the Blue Sector window, with Marcus Cole a respectful step behind her.\n\nDelenn: “Ranger Tiriel has reached the fleet, a little scorched. Your copy reached it an hour later. Two roads, and both of them held. The Rangers have noticed, Captain. So have I.”\n\nMarcus: “What the Ambassador means is that there is a White Star at the Minbar Shipyard with your name on the commission. I argued for a smaller one. Apparently they don’t come smaller.”\n\nDelenn: “The Rangers are not a uniform, Captain. They are a promise, and today you kept it. Claim her at Minbar when you are ready. You fly with us now.”',
        voices:[{speaker:'Delenn',text:'You were paid once to let our trainees fly on alone. I know the sum. I have not forgotten it, and neither have they. A promise that was broken may still be kept afterward, Captain. It is only harder.',when:{flag:'rangers.quietCargo',equals:'sold'}},
          {speaker:'Delenn',text:'Ranger Tiriel told you to run, and you went hunting first. I will not pretend the order of those things does not matter. But you came through, and so did what you carried.',when:{flag:'rangers.longWatch',equals:'hunted'}},
          {speaker:'Delenn',text:'Ranger Tiriel told you to run, and you ran. There is no shame in it, Captain. Some days the whole of our duty is to live, and those are the hardest days.',when:{flag:'rangers.longWatch',equals:'held'}}],
        objective:{type:'choice'},
        choices:[continueTo('commission','success','Accept the commission','Claim your White Star at the Minbar Shipyard.',{effects:[reputation('minbari',3),remember('canon_delenn')],
          epilogue:'Both copies of the Rangers’ records reached the fleet: one aboard Arashan, one aboard your ship. Another White Star waits at the Minbar Shipyard with your name on its commission.'})]
      },
      lost:{
        title:'The gate is closed to you',
        text:'The black ship reached the jumpgate ahead of you and sat across it like a closed door. You fell back to the Psi Draconis port with the copy, and by the time the black ship moved on, what it held was weeks out of date. Back on Babylon 5, Marcus Cole is waiting at Sera Imani’s counter.',
        objective:{type:'choice'},
        choices:[continueTo('tell','failure','Tell Marcus','No fee.',{epilogue:'Arashan reached the fleet alone, days late and half blind from her ragged jump. Your copy never got through. Marcus Cole read your report twice, and then bought you a cup of the dreadful tea.'})]
      }
    }
  }
];
