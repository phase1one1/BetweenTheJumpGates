import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,reputation,smallFavour,wronged} from './standing.mjs';
import {ioFarewell,ioLog,ioNodes,ioPlace,ioRan,ioVoices} from './chrysalis-io.mjs';
// Chapter 1 · 2258 · Signs and Portents (mission design plan section 4, scripts in docs/plans/chapters/ch1.md and side-stories.md).
// Canon policy: spec 3.1 (canon characters may speak to and direct the captain; the captain never decides a canon outcome; verbatim
// series lines only from content/consequences/canon-phrases.json). Every fork is ◇ order against ◆ ambition (pull), at most three per
// mission, and names one person who remembers.
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const blueSector={type:'access',stationId:'epsilon',zone:'blue',grant:true};
const at=(systemId,portId)=>({systemId,portId});
// A one-option step (Continue). Its id is unique across the mission, so the result screen names the right step.
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});

// Word of mouth: a pilot who already sold Morden something is no stranger at 1.3's bar.
const soldToMorden={any:[{wordTold:{id:'down-below-clinic',to:'Morden'}},{wordTold:{id:'missing-ships:1',to:'Morden'}}]};

export const chapterOneMissions=[
  {
    id:'ch1-firing-line',version:23,kind:'campaign',chapter:1,side:'none',
    canon:{event:'Raiders armed with Narn-supplied weapons hit traders near Babylon 5 while the Narn raid on the Centauri colony Ragesh III threatens war',episode:'Midnight on the Firing Line',year:2258},
    title:'1.1 · Midnight on the Firing Line',
    contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
    premise:'A loader governor failed at New Harbor and crushed a docker’s hand. Mara Venn needs the replacement out tonight, and a carrier honest enough to look at the old one.',
    brief:{job:'Carry a replacement loader governor to New Harbor, then fly a trader’s run back to Babylon 5.',
      success:'Deliver the governor to New Harbor and escort the trader to the Babylon 5 station approach.',
      failure:'The governor is lost, or the trader cannot complete the run home in time.',
      risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'One cargo hold unit, then an escort past armed attackers near Babylon 5. 150 cr for each eligible pilot on success. Either way you get access to Blue Sector, where Babylon 5 keeps its ambassadors.',
    requirements:{minYear:2258,maxYear:2258},
    start:'charter',
    rewards:{credits:150,failureCredits:0,bonuses:[{when:{optionalComplete:'stop-runner'},credits:80,text:'The raider that ran was stopped in one piece.'}],poolFrom:'the dock’s spares',
      pool:[{outfit:'ablativePlating',grade:'Rare',odds:35},{outfit:'vernierJets',grade:'Rare',odds:35},{outfit:'courierDrive',grade:'Rare',odds:30}]},
    nodes:{
      charter:{
        title:'A governor split down the middle',at:at('epsilon','station'),
        departLine:'Mara Venn calls after you from the desk. “Captain. If that crate doesn’t go tonight, it goes next week, and Gwen’s crew can’t work until it gets there.”',
        text:'Mara Venn turns her desk screen round. It shows a loader governor on a bench, split down the middle.\n\nMara: “Speed governor. Off a loader at New Harbor. It let go mid-shift and the loader crushed Gwen’s hand. She sent me the picture.” She nudges the replacement crate with her boot. “This one goes out tonight. When you get there, look at the old one before you sign anything. They’ll have a form ready. And there’s a freighter called Kettle Lamp due in from Ross 128 tonight. She trades between me and Gwen’s dock. See her home if you can.”\n\nOver her shoulder the news feed loops Ragesh III, a Centauri farm world. There are Narn troops on it now. A young Centauri colonist is telling the camera that his people invited them.\n\nMara: “Narn, Centauri, that’s all anybody’s watching. My docks, nobody. You flying or not?”',
        objective:{type:'choice'},
        choices:[continueTo('carry','governor','I’ll carry it.','You take one hold unit of loader governor to New Harbor Exchange.',{effects:[cargo('berth-governor','Replacement loader governor')]})]
      },
      governor:{
        title:'Carry the governor to New Harbor',
        instruction:'Jump to Ross 128 and dock at New Harbor Exchange with the governor aboard.',
        speaker:{name:'Susan Ivanova',role:'Babylon 5 command and control',channel:'message'},
        text:'Ivanova, from C&C, the station’s command deck: “Civilian transport, you’re cleared for New Harbor. Gate’s yours. Please don’t make me think about you again today. I have the Centauri on one channel and the Narn on the other, and they’re both shouting about Ragesh.”\n\nNew Harbor Exchange is the port in the Ross 128 system, one jump from Babylon 5. Jump to Ross 128 and dock there with the governor aboard.',
        alert:'Losing the governor ends the job.',
        hails:[{id:'cleared',speaker:'Susan Ivanova, Babylon 5 C&C',text:'Civilian transport, you’re cleared for New Harbor. Gate’s yours. Please don’t make me think about you again today. I have the Centauri on one channel and the Narn on the other, and they’re both shouting about Ragesh.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'deliver',cargo:'berth-governor',systemId:'new_harbor',portId:'harbor'},
        onSuccess:'report',onFailure:'lost'
      },
      report:{
        title:'Read it, then sign what you read',at:at('new_harbor','harbor'),speaker:{name:'Gwen',role:'New Harbor docks',channel:'local'},
        departLine:'Gwen calls after you, her splinted hand held up off the bench. “Captain! You haven’t signed either one yet.”',
        text:'The old governor lies open on a bench. The housing cracked along a casting seam. Nobody’s hand did that.\n\nGwen, her hand in a splint, pushes a form at you with her good one. “You’ve seen it. Just write what you saw. If it says I did it, I’m paying for this hand myself.”\n\nThe shift supervisor slides a second form over hers. “Operator error. Standard wording. The carrier’s bonus is already filled in. Two hundred.”',
        objective:{type:'choice'},
        choices:[
          {id:'truth',label:'File the true report',pull:'order',
            consequence:'Gwen’s injury claim stands and the company has to pay for her hand. The dockers learn your name, and Marek Ostrand, Babylon 5’s dock chief, hears who signed it.',
            next:'trader',effects:[flag('ch1.report',true),remember('mara_venn'),remember('epsilon_dock_chief'),...smallFavour('civilian')]},
          {id:'company',label:'Sign the company’s report for 200 cr',pull:'ambition',
            consequence:'You get the 200 cr bonus. The form blames Gwen, so she loses her claim and pays for her own hand. The dock remembers whose name sat under the company’s version.',
            next:'trader',effects:[flag('ch1.report','company'),credits(200),remember('jessa','-'),...wronged('civilian','The dock knows whose name is under the company’s version.')]},
          // Word of mouth: `ch1.report` keeps the value later chapters read; `ch1.reportCasting` says how it was filed.
          {id:'casting',label:'Blame the casting, not the crew',pull:'order',
            when:{word:'casting-fault'},requirement:'Someone at Vega Drillworks has seen a governor break like this before. You can leave and come back.',
            consequence:'You add the bad batch from Vega. The foundry that cast it pays for Gwen’s hand, so her claim stands and the company still pays you 60 cr for the trouble.',
            next:'trader',effects:[flag('ch1.report',true),flag('ch1.reportCasting',true),credits(60),remember('mara_venn'),remember('epsilon_dock_chief'),...smallFavour('civilian')]}
        ]
      },
      trader:{
        title:'Bring Kettle Lamp home',
        instruction:'Jump to Epsilon, Babylon 5’s system, and protect Kettle Lamp to the station approach.',
        hails:[
          // Fork A answers back at undock in New Harbor, before the jump home.
          {id:'report-true',speaker:'Gwen, New Harbor docks',text:'Captain, your report’s up on the shift board with your name under it. Half the dock’s been by to read it. Fly careful.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch1.report',equals:true}},
          {id:'report-company',speaker:'New Harbor shift supervisor',text:'Bonus is in your account, Captain. The company appreciates it. Gwen’s appeal goes in the queue with the others.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch1.report',equals:'company'}},
          {id:'ivanova',speaker:'Susan Ivanova, Babylon 5 C&C',text:'Civilian, C&C. Two raiders are sitting on Kettle Lamp’s approach. Garibaldi’s already out there, without clearance. Again. Bring her in before he starts enjoying himself.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'garibaldi',speaker:'Michael Garibaldi, Babylon 5 security',text:'Stay with the freighter, civilian. She’s what they want. I’ll keep ’em busy. Anything that shoots at her, you shoot it.',systemId:'epsilon',trigger:{kind:'proximity',group:'lane-jackals',distance:1200}}
        ],
        text:'Jump back to Epsilon, the system where Babylon 5 is. The free trader Kettle Lamp is holding beside the gate there, because two armed ships are sitting on her approach to the station. She will take the long way round: out to the far traffic beacon, then in to the station.\n\nStay with Kettle Lamp and shoot whatever attacks her. Garibaldi is out there in his Starfury and will keep the raiders busy, but he won’t stop them for you. The job is done when she reaches the station approach, even if a raider gets away.',
        alert:'Keep Kettle Lamp operational and reach the Babylon 5 approach with her within seven minutes.',
        enter:[
          {type:'spawn',group:'kettle',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','gate',{across:600,up:120,along:-900}),ships:[{hullId:'cargo',name:'Free trader Kettle Lamp',role:'freighter'}],route:{destination:landmarkPoint('epsilon','station',{up:80,along:710}),stop:{position:landmarkPoint('epsilon','gate',{across:5000,up:210,along:4500}),seconds:0,name:'the far traffic beacon',passed:'That’s the far beacon behind us. My cook says dinner’s at the station or not at all. Straight in, now.'}},formation:'loose',hostile:false},
          // Secret (planted for Chapter 1's `log` and later chapters): a dark freighter 1.5 km off the New Harbor lane, found only by flying to it.
          {type:'spawn',group:'low-ember',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:1500,up:-150,along:-1258.2}),ships:[{hullId:'cargo',name:'Drifting freighter Low Ember',role:'derelict',invulnerable:true}],hostile:false,formation:'loose'}
        ],
        // She flies 15.9 km at her own 200 m/s, round a beacon far from the station. The raiders meet her on the way out: that leaves them
        // time to stop her, so without the pilot's guns she does not get home (escort-needs-pilot.test.mjs).
        // Start the four-second warning at rendezvous. Neither side can
        // trade shots while the escort is still in the other system.
        events:[{id:'rendezvous',after:0,trigger:{kind:'proximity',group:'kettle',distance:2000},effects:[]},
          {id:'ambush',after:4,following:'rendezvous',trigger:{kind:'elapsed'},effects:[
            {type:'spawn',group:'lane-jackals',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:2810,up:330,along:3235}),ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',tier:'standard'}],hostile:true,attackGroup:'kettle',formation:'loose'},
            // The second raider comes in beside him, then loses his nerve. He never fires: he is a chase, not a fight.
            {type:'spawn',group:'runner',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:2610,up:360,along:3235}),ships:[{hullId:'salt-jackal',name:'Second raider',role:'attacker',tier:'green'}],hostile:true,route:{destination:landmarkPoint('epsilon','gate',{across:600,up:300,along:-900}),speed:130,independent:true,departs:true},formation:'loose'},
            {type:'spawn',group:'garibaldi-fury',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','gate',{across:2980,up:315,along:1545}),ships:[{hullId:'starfury',name:'Garibaldi’s Starfury',role:'support',invulnerable:true,faction:'earth'}],hostile:false,attackGroup:'lane-jackals',formation:'loose'}
          ]},
          // Stay with the freighter, or chase. He runs to the other side of the gate from her beacon, so nobody can do both.
          {id:'runner-turns',after:14,following:'ambush',trigger:{kind:'elapsed'},when:{not:{groupDown:'runner'}},effects:[{type:'reroute',group:'runner',destination:landmarkPoint('epsilon','gate',{across:-1500,up:260,along:5200}),speed:130}],
            hail:{speaker:'Michael Garibaldi, Babylon 5 security',text:'One of ’em’s running. He’s still got those guns bolted on, and I’d love to see ’em up close. I can sit on the freighter for a minute. Not two.',systemId:'epsilon'}},
          {id:'runner-stopped',after:0,trigger:{kind:'disabled',group:'runner'},effects:[],hail:{speaker:'Michael Garibaldi, Babylon 5 security',text:'He’s drifting? In one piece? Okay. Okay! I’ll send a tug. Get back here.',systemId:'epsilon'}},
          {id:'runner-gone',after:0,trigger:{kind:'departed',group:'runner'},effects:[],hail:{speaker:'Michael Garibaldi, Babylon 5 security',text:'He’s gone. Forget him. The freighter’s what we came for.',systemId:'epsilon'}},
          {id:'low-ember',after:0,trigger:{kind:'proximity',group:'low-ember',distance:600},effects:[flag('secret.ch1.lowEmber',true)],
          hail:{speaker:'Ship’s sensors',text:'Freighter Low Ember, posted missing out of New Harbor three weeks ago. No power. No life signs. Flight recorder removed. Hull scoring matches a single weapon type.',systemId:'new_harbor'}}],
        objective:{type:'escort',group:'kettle',systemId:'epsilon',destination:landmarkPoint('epsilon','station',{up:80,along:710}),radius:250,minSurvivors:1},
        optional:{id:'stop-runner',label:'Stop the second raider in one piece',after:'runner-turns',objective:{type:'disable',group:'runner'}},
        timeout:420,clockFrom:'launch',onSuccess:'log',onFailure:'traderLost'
      },
      log:{
        title:'Who gets the flight recorder?',at:at('epsilon','station'),speaker:{name:'Michael Garibaldi',role:'Babylon 5 security chief',channel:'local'},
        departLine:'Garibaldi gets to the hatch first and leans on the frame. “Funny. Most people with my evidence in their pocket don’t head for the door. You give that log to me or you sell it to Mollari. Pick one, civilian.”',
        // She is home: he says so on the radio as she reaches the approach, before the pilot has docked.
        hails:[{id:'home',speaker:'Michael Garibaldi, Babylon 5 security',text:'That’s her home. Nice flying, civilian. If Ivanova asks, I was in my office the whole time.',systemId:'epsilon',trigger:{kind:'presence'}}],
        text:'Kettle Lamp’s crew find you at the bar and put her flight recorder down in front of you. The sensor log caught the raiders’ weapons on the run in. Garibaldi reads it over your shoulder. “Narn military issue. Terrific. So now I know where the guns came from. Who bought ’em and who paid, that I get to find out the hard way.” He holds out his hand. “Commander Sinclair runs this place, and he’s going to want this. And I want to be the guy who hands it to him.”\n\nAcross the bar, Ambassador Londo Mollari of the Centauri Republic has stopped pretending not to listen. Behind him a young aide is trying to hold two drinks and a coat.\n\nLondo: “A flight recorder! With Narn guns on it! Captain, do you know how long I have waited for someone to catch the Narns with a hand in the drawer? One hundred and twenty credits. Do not look at Mr. Garibaldi. He will thank you, and it is very difficult to eat a thank-you.”',
        voices:[{speaker:'Mara Venn, Red Sector dock office',text:'I asked you to look before you signed. You looked, and you signed theirs. Gwen’s paying for that hand herself. Marek Ostrand, the dock chief, vouched for you anyway, so you’re allowed into Blue Sector now. That’s where command and the embassies are.',when:{flag:'ch1.report',equals:'company'}},
          {speaker:'Mara Venn, Red Sector dock office',text:'You’re allowed into Blue Sector now. That’s where command and the embassies are. The dock chief, Marek Ostrand, vouched for you before I’d finished asking.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Michael Garibaldi, Babylon 5 security',text:'The Low Ember? Off the New Harbor lane, same scoring? Then these guys have been working out there for weeks and nobody filed a thing.',when:{flag:'secret.ch1.lowEmber',equals:true}},
          {speaker:'Michael Garibaldi, Babylon 5 security',text:'I’ve had the panel off that raider you stopped. Narn guns, Narn mounts, Narn grease. Somebody fitted these. They didn’t just fall off a truck.',when:{optionalComplete:'stop-runner'}}],
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[
          {id:'garibaldi',label:'Give Garibaldi the weapons log',pull:'order',
            consequence:'It goes into the file Sinclair puts in front of G’Kar, the Narn ambassador, to make him answer for the guns. It won’t settle Ragesh, but it’s one page of the case. Ambassador Mollari watches you hand it over.',
            next:'success',effects:[flag('ch1.raiderLog','garibaldi'),remember('canon_garibaldi'),...favour('earth','centauri','Ambassador Mollari watched you hand it to Garibaldi.')],
            epilogue:'New Harbor’s loader is running again. Kettle Lamp is safe in dock, and Garibaldi has the log of the raiders’ weapons. You are allowed into Blue Sector now.'},
          {id:'londo',label:'Sell Londo the weapons log for 120 cr',pull:'ambition',
            consequence:'Ambassador Londo Mollari gets something to use against the Narn in council. G’Kar, the Narn ambassador, hears who sold it, and Garibaldi’s investigation goes without.',
            next:'success',effects:[flag('ch1.raiderLog','londo'),credits(120),remember('canon_londo'),...favour('centauri','narn','G’Kar heard who sold it.')],
            epilogue:'New Harbor’s loader is running again. Kettle Lamp is safe in dock, and Ambassador Mollari has his proof that the raiders used Narn guns. You are allowed into Blue Sector now.'},
          // Word of mouth: the raiders' Narn guns are canon (Midnight on the Firing Line, S1); how these crates travelled is original.
          {id:'receipt',label:'Give Garibaldi the log and the bond receipt',pull:'order',
            when:{word:'sealed-crates'},requirement:'Someone at New Harbor Exchange has handled Narn freight that nobody was allowed to open. You can leave and come back.',
            consequence:'Garibaldi learns which guns the raiders had and how they were shipped. Station Security pays 80 cr for the evidence, and it all goes to Sinclair. Ambassador Mollari watches you hand it over.',
            next:'success',effects:[flag('ch1.raiderLog','garibaldi'),flag('ch1.bondReceipt',true),credits(80),remember('canon_garibaldi'),...favour('earth','centauri','Ambassador Mollari watched you hand it to Garibaldi.')],
            epilogue:'New Harbor’s loader is running again. Kettle Lamp is safe in dock. Garibaldi has the log of the raiders’ weapons, and the receipt that shows how they were shipped. You are allowed into Blue Sector now.'}
        ]
      },
      lost:{
        title:'New Harbor’s loader stays dark',
        text:'The governor never reached New Harbor. The loader stays dark another week.',
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[continueTo('tellMara','failure','Tell Mara','No charter fee. You are still allowed into Blue Sector.',{epilogue:'New Harbor’s loader stays dark another week, and Gwen’s crew can’t work. Mara gives the next crate to another pilot.'})]
      },
      traderLost:{
        title:'Kettle Lamp’s escort failed',
        text:'The escort ended before you could bring Kettle Lamp in safely. The dock office closes out the run without a confirmed arrival.',
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[continueTo('reportLoss','failure','File the escort report','No charter fee. You are still allowed into Blue Sector.',{epilogue:'Kettle Lamp hasn’t reached Babylon 5 tonight, and the dock office has no word of her crew. Her cook’s sister waits at Mara Venn’s desk until the office closes, and then she waits outside it.'})]
      }
    }
  },
  {
    id:'ch1-mind-war',version:29,kind:'campaign',chapter:1,
    canon:{event:'Psi Cops Bester and Kelsey come aboard Babylon 5 to hunt Jason Ironheart',episode:'Mind War',year:2258},
    title:'1.2 · Mind War',
    contact:{name:'Iona Vale',role:'Telepath travelling to Tau Ceti',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Iona Vale',approach:'bar'},
    premise:'Iona Vale is a telepath, and the Psi Corps has given her a week to join. She wants to spend it getting to Tau Ceti.',
    brief:{job:'Escort Iona Vale’s ferry from New Harbor to the jump lane, then follow it to Tau Ceti.',success:'Jump with the ferry, meet it in Tau Ceti and dock at Cutter Anchorage.',failure:'The ferry is disabled, destroyed or unable to jump within six minutes of your launch.',
      risks:['armed-opposition','escort-at-risk','psi-attention','lasting-choices'],recommend:'Combat-capable ship recommended'},
    stakes:'Escort a passenger ferry out of New Harbor, then follow it to Tau Ceti. Collect 220 cr for each eligible pilot at Cutter Anchorage. Two people will offer you more.',
    requirements:{resolved:['ch1-firing-line'],minYear:2258,maxYear:2258},
    start:'ask',
    rewards:{credits:220,failureCredits:0,poolFrom:'Iona Vale’s friends at the anchorage',
      pool:[{outfit:'escortScreen',grade:'Rare',odds:30},{outfit:'fusionReactor',grade:'Rare',odds:30},{outfit:'defenseMinigun',grade:'Rare',odds:20},{outfit:'gateScanner',grade:'Rare',odds:20}]},
    nodes:{
      ask:{
        title:'A telepath needs an escort',at:at('new_harbor','harbor'),
        departLine:'Iona Vale doesn’t get up when you do. “Three pilots said no before you sat down. Please don’t make it four.”',
        text:'A woman in a teal coat sits down across from you without asking. She sets a sealed Psi Corps packet on the table and keeps one hand flat on it. The Corps is the Earth agency that every human telepath has to join.\n\nIona: “I’m a telepath. They found out last week. A man in black gloves put this in my hand and gave me seven days to open it. It’s join, or prison, or their drugs until I can’t hear anything at all.” She takes her hand off the packet, then puts it back. “I’m on the ferry Quiet Ash to Tau Ceti. It has a pilot. I need someone flying beside it. I’ve got four days left, and I’d like to be the one who decides what to do with them.”',
        objective:{type:'choice'},
        choices:[continueTo('fly','corps','I can escort Quiet Ash.','Iona books passage on Quiet Ash to Tau Ceti.')]
      },
      corps:{
        title:'A word from the Corps',
        text:'Your comm chimes before you reach the ferry. It is a Psi Corps channel, from Babylon 5.\n\nBester: “Captain. Alfred Bester, Psi Corps. Forgive me for doing this out loud. I know how long it takes. You’re flying with a Miss Vale. She’s one of ours. She’s frightened, and she’s about to do something she’ll regret, and I’d hate to think anyone was helping her do it. A colleague of mine will meet the ferry at Tau Ceti. All you need do is point her out. There’s eighty credits in it. No, don’t answer now. My colleague will ask you when you land. People find it so much harder to lie to us in person.”\n\nThe channel closes. Iona has been standing at your elbow for all of it.\n\nIona: “He was nice about it. They’re always nice the first time. He didn’t come to Babylon 5 for me. They’re hunting a man there, a telepath. The Corps experimented on him, and now he can push things around with his mind. Every telepath on this dock is whispering about it.” She counts something in her head. “I can put forty on top of the charter. It’s what I have. If anyone asks for me at Tau Ceti, you never met me.”',
        objective:{type:'choice'},
        choices:[continueTo('later','depart','“Let’s get you there first.”','You don’t have to decide until Tau Ceti.')]
      },
      depart:{
        title:'Get Quiet Ash to the lane',
        instruction:'Protect the ferry Quiet Ash until it reaches the marked jump lane, then jump with it.',
        hails:[
          {id:'talia',speaker:'New Harbor traffic control',text:'Escort, New Harbor traffic. Contact sitting dark off your lane, high, starboard. Not answering hails. The ferry captain keeps asking me about it.',systemId:'new_harbor',trigger:{kind:'presence'}}
        ],
        nameTags:['stranger'],
        text:'Fly with Quiet Ash from New Harbor Exchange, out round the lane beacon and in to the marked jump lane. Then jump with the ferry. An armed ship is waiting off the lane. Keep Quiet Ash operational until it crosses.',
        alert:'Quiet Ash must complete the jump within six minutes of your launch. The escort fails if the ferry is disabled or destroyed.',
        enter:[
          {type:'spawn',group:'quiet-ash',systemId:'new_harbor',position:landmarkPoint('new_harbor','harbor',{across:350,up:80,along:410}),ships:[{hullId:'cargo',name:'Ferry Quiet Ash',role:'passenger-ferry'}],route:{destination:landmarkPoint('new_harbor','gate',{up:80,along:-458.2}),stop:{position:landmarkPoint('new_harbor','gate',{across:4330,up:150,along:-3765}),seconds:0,name:'the lane beacon',passed:'Beacon’s behind us. I’ve got forty people asking me if that’s good. I’m telling them yes.'}},formation:'loose',hostile:false},
          {type:'spawn',group:'lane-raiders',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:3840,up:300,along:-4635}),ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',count:1}],hostile:true,attackGroup:'quiet-ash',escortGraceSeconds:8,formation:'loose'}
        ],
        events:[
          // Nobody has answered yet: the fork waits at the ramp in Tau Ceti.
          {id:'iona-waiting',after:6,trigger:{kind:'proximity',group:'quiet-ash',distance:3000,since:'flight'},effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'I don’t know what you’ll say when the Corps asks you about me. I could have read your mind, back at the bar, and found out. I didn’t. I thought you should know that.',systemId:'new_harbor'}},
          // A second raider comes in ahead of the ferry from the lane side, so the ferry needs the player.
          {id:'beacon-raider',after:14,trigger:{kind:'proximity',group:'quiet-ash',distance:2500,since:'flight'},
            effects:[{type:'spawn',group:'beacon-raider',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:4440,up:185,along:-2270}),ships:[{hullId:'salt-jackal',name:'Second raider',role:'attacker',count:1}],hostile:true,attackGroup:'quiet-ash',escortGraceSeconds:8,formation:'loose'}],
            hail:{speaker:'New Harbor traffic control',text:'Escort, second contact off the lane beacon, running dark. It’s going for the ferry, not you.',systemId:'new_harbor'}},
          // Jason Ironheart leaves (canon: Mind War). Nobody says his name. He leaves the pilot the fight: he comes once the ferry is badly hurt,
          // or late in it, with just time to hear about him before the gate.
          {id:'ferry-failing',after:0,trigger:{kind:'hull',group:'quiet-ash',fraction:.5},when:{eventFired:'beacon-raider'},effects:[]},
          {id:'long-fight',after:31,following:'beacon-raider',trigger:{kind:'elapsed'},effects:[]},
          {id:'stranger',after:0,trigger:{kind:'elapsed'},when:{all:[{any:[{eventFired:'ferry-failing'},{eventFired:'long-fight'}]},{any:[{not:{eventFired:'iona-quip'}},{eventFired:'quip-read'}]}]},effects:[{type:'spawn',group:'stranger',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:2300,up:420,along:-2900}),ships:[{hullId:'technomage',name:'Unregistered transport',role:'set-piece',invulnerable:true}],route:{destination:landmarkPoint('new_harbor','gate',{across:6800,up:520,along:-3300}),speed:200,independent:true,departs:true},hostile:false,formation:'loose'}],
            // Two short shots: his ship by name, with a line as long as the shot, then the raider going dark. Iona speaks when the pilot has his view back.
            beat:{camera:'frame',focus:'stranger',from:'front',seconds:5,label:true,line:{speaker:'New Harbor traffic control',text:'Escort, third ship out of Babylon 5, no flight plan. I don’t know what it’s doing.'}}},
          {id:'raider-dark',after:4.7,following:'stranger',trigger:{kind:'elapsed'},when:{not:{groupDown:'beacon-raider'}},unless:'raider-gone',effects:[{type:'cripple',group:'beacon-raider',dark:true}],
            beat:{camera:'frame',focus:'beacon-raider',from:'side',seconds:3,label:true,line:null}},
          {id:'iona-knows',after:3,following:'raider-dark',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'That was him, the man the Corps is hunting. It wasn’t a gun that stopped that raider. He wanted it to stop, and it stopped. He wasn’t angry. I’ve never heard anyone think that loudly.',systemId:'new_harbor'}},
          {id:'raider-gone',after:5,following:'stranger',trigger:{kind:'elapsed'},when:{groupDown:'beacon-raider'},unless:'raider-dark',effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'That was him, the man the Corps is hunting. He went right past us. He was saying goodbye to someone. I don’t think he knew I could hear.',systemId:'new_harbor'}},
          {id:'ferry-hit',after:0,trigger:{kind:'damaged',group:'quiet-ash'},when:{all:[{not:{groupDisabled:'quiet-ash'}},{not:{groupDestroyed:'quiet-ash'}}]},effects:[],
            hail:{speaker:'Quiet Ash bridge',text:'Quiet Ash to escort, we’re hit! Get that raider off us! We’re holding course for the gate.',systemId:'new_harbor'}},
          {id:'iona-quip',after:0,trigger:{kind:'disabled',group:'lane-raiders'},effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'Is the first one gone? That pilot came so close that I could hear him thinking. He was enjoying himself.',systemId:'new_harbor'}},
          {id:'quip-read',after:7,following:'iona-quip',trigger:{kind:'elapsed'},effects:[]}// the stranger waits until she has been heard
        ],
        objective:{type:'escort',group:'quiet-ash',systemId:'new_harbor',destination:landmarkPoint('new_harbor','gate',{up:80,along:-458.2}),radius:220,minSurvivors:1},
        timeout:360,clockFrom:'launch',onSuccess:'crossing',onFailure:'ferryLost'
      },
      crossing:{
        title:'Follow Quiet Ash to Tau Ceti',
        instruction:'Follow Quiet Ash through the gate to Tau Ceti and fly to the marked rendezvous.',
        text:'The ferry enters the booked crossing to Tau Ceti. Follow it through the gate and meet its arrival at the marked rendezvous.',
        hails:[{id:'talia',speaker:'Iona Vale, ferry Quiet Ash',text:'We made it. Yesterday I called a Corps telepath on Babylon 5, Talia Winters, and asked her what it’s like. She thought about it, then said you’re never alone. I can’t tell if I’d like that or hate it.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        enter:[{type:'transit',group:'quiet-ash',systemId:'wayfarer',returnPortId:'wayfarer-port',position:landmarkPoint('wayfarer','gate',{across:325,up:112,along:-1011.6}),route:{destination:landmarkPoint('wayfarer','wayfarer-port',{across:175,up:112,along:156})}}],
        objective:{type:'travel',systemId:'wayfarer',position:landmarkPoint('wayfarer','gate',{across:325,up:112,along:-1011.6}),radius:700},
        onSuccess:'arrive'
      },
      arrive:{
        title:'Dock at Cutter Anchorage',
        instruction:'Dock at Cutter Anchorage in Tau Ceti to see Iona ashore.',
        text:'Quiet Ash heads for its berth. Dock at Cutter Anchorage in Tau Ceti to see Iona ashore.',
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'ramp'
      },
      ramp:{
        title:'A name on the list',at:at('wayfarer','wayfarer-port'),
        departLine:'The Corps liaison steps politely into your way, list in hand. “One name, Captain. Then I’ll let you go.”',
        text:'Quiet Ash has docked. At the foot of the ramp, a young man in black gloves is reading names off the passenger list. He is a telepath too, with a Psi Corps badge on his collar. Iona has stopped halfway down with her bag and the packet. He hasn’t looked up yet. She isn’t looking at him. She’s looking at you.\n\nCorps liaison: “Captain. You flew escort? I’m one short. A Miss Vale. Mr. Bester thought you might point her out.” He smiles. “I’m not allowed to read anybody’s mind without permission. So I’m asking.”',
        objective:{type:'choice'},
        choices:[
          {id:'register',label:'“She’s right there.”',pull:'ambition',
            consequence:'He pays you the 80 cr. Iona joins the Corps before she leaves the dock. They will always know where she lives and where she works.',
            next:'ashore',effects:[flag('ch1.ionaRegistered',true),flag('ch1.ionaFate','registered'),credits(80),remember('iona_vale','-'),remember('canon_bester'),{type:'psiHeat',amount:-2,reason:'You pointed Iona out to the Corps'}]},
          {id:'unregistered',label:'“Nobody by that name.”',pull:'order',
            consequence:'Iona pays you the 40 cr she promised, and walks off the dock free. The Corps suspects you lied, and will watch you more closely.',
            next:'ashore',effects:[flag('ch1.ionaRegistered',false),flag('ch1.ionaFate','free'),credits(40),remember('iona_vale'),{type:'psiHeat',amount:13,flat:true,reason:'You lied to the Corps about Iona'}]}
        ]
      },
      ashore:{
        title:'Iona steps off',at:at('wayfarer','wayfarer-port'),
        text:'The ferry’s other passengers go around you. The harbor clerk is ready to settle the charter.',
        voices:[{speaker:'Iona Vale',text:'He was polite about it. I belong to the Corps now. They gave me the black gloves, the same as his. He says that you stop noticing them.',when:{flag:'ch1.ionaFate',equals:'registered'}},
          {speaker:'Corps liaison',text:'Nobody by that name. I’ll write that down, Captain. And yours next to it.',when:{flag:'ch1.ionaFate',equals:'free'}},
          {speaker:'Iona Vale',text:'The packet’s still sealed. Maybe I’ll open it next year. Maybe I’ll use it to level a table. Thank you, Captain.',when:{flag:'ch1.ionaFate',equals:'free'}}],
        enter:[reputation('civilian',1)],
        objective:{type:'choice',systemId:'wayfarer'},
        choices:[continueTo('homeward','success','Collect the ferry pay','The harbor clerk pays you for the escort. Back at Babylon 5, Garibaldi, the chief of security, needs a courier.',{
          effects:[flag('ch1.mordenPending',true)],epilogue:'Quiet Ash delivered Iona to Tau Ceti. The ferry charter is settled.'})]
      },
      ferryLost:{
        title:'Quiet Ash’s crossing is off',
        text:'Quiet Ash did not complete the lane escort. Iona never checked in at Cutter Anchorage. New Harbor traffic control asks you to forward the last position you had for the ferry.',
        enter:[flag('ch1.ionaFate','ferry-failed')],
        objective:{type:'choice'},
        choices:[continueTo('homewardAlone','failure','Close the ferry charter','No ferry pay. Back at Babylon 5, Garibaldi, the chief of security, needs a courier.',{
          effects:[flag('ch1.mordenPending',true)],epilogue:'Quiet Ash’s charter ended short of Tau Ceti. Iona’s whereabouts are unconfirmed.'})]
      }
    }
  },
  {
    id:'ch1-chrysalis',version:32,kind:'campaign',chapter:1,side:'none',resolutionYear:2259,
    canon:{event:'Morden asks his question; on the night President Santiago dies, comms are jammed by devices hidden in cargo, Earthforce One is lost at the Io transfer point, Garibaldi is shot in the back, Delenn enters the chrysalis, and Kosh speaks to Sinclair',episode:'Signs and Portents; Chrysalis',year:2258},
    title:'1.3 · Chrysalis',
    contact:{name:'Michael Garibaldi',role:'Babylon 5 chief of security',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Michael Garibaldi',approach:'person'},
    premise:'A jammer has cut Babylon 5’s channel to the Earth President’s ship. Garibaldi suspects it came in through cargo, and the original shipping record is at Tau Ceti.',
    brief:{job:'Fetch an authenticated customs record from the officer who stamped it at Tau Ceti, and bring it back to Babylon 5 by hand.',success:'The record reaches Babylon 5.',failure:'The record is seized or lost on the way.',
      risks:['armed-opposition','cargo-inspection','legal-exposure','lasting-choices','faction-standing']},
    stakes:'Two jumps out to Tau Ceti, with one hold unit. Armed ships may want the record, and a customs scan can take it. 260 cr for each eligible pilot on success. When the mission ends, the year becomes 2259.',
    requirements:{resolved:['ch1-mind-war'],minYear:2258,maxYear:2258},
    start:'opening',
    rewards:{credits:260,failureCredits:0,poolFrom:'the security impound',
      pool:[{outfit:'pulseHead',grade:'Rare',odds:30},{outfit:'missileRack',grade:'Rare',odds:25},{outfit:'defenseLaser',grade:'Rare',odds:35},{hull:'aurora',odds:10}]},
    nodes:{
      opening:{
        title:'Back on Babylon 5',
        instruction:'Dock at Babylon 5. Garibaldi is waiting in the security office.',
        text:'Garibaldi is waiting in the security office.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        branches:[{when:{flag:'ch1.mordenPending',equals:true},next:'question'}],
        onSuccess:'jammed'
      },
      question:{
        title:'A man in a dark suit',at:at('epsilon','station'),speaker:{name:'Morden',role:'Private contact',channel:'local'},
        departLine:'Morden doesn’t turn on his stool as you rise. “Of course. You’re busy. I’m here most evenings, if an answer comes to you.”',
        text:'On your way to the security office, a man in a dark suit raises his glass to you from a bar in the Zócalo, the station’s market, and nods at the empty stool beside him.',
        voices:[{speaker:'Morden',when:{not:soldToMorden},text:'Sit, please. I’ve heard your name twice this week. That’s twice more than most pilots manage. So I’m curious. What do you want?'},
          {speaker:'Morden',when:soldToMorden,text:'Captain. Sit, please. You’ve been so helpful to me, and I’ve only ever paid you. That hardly seems fair. What do you want?'}],
        objective:{type:'choice'},
        choices:[
          {id:'want',label:'Tell him what you want',pull:'ambition',consequence:'He turns his stool to face you. Whoever he works for will hear your answer.',
            next:'wish',effects:[flag('ch1.mordenAnswer','want'),flag('ch1.mordenPending',false),remember('canon_morden')]},
          {id:'duty',label:'“To do my job.”',pull:'order',consequence:'You give him nothing to work with. “Everyone says that the first time.” He pays for both drinks and leaves.',
            next:'jammed',effects:[flag('ch1.mordenAnswer','duty'),flag('ch1.mordenPending',false),remember('canon_morden','-')]},
          // Word of mouth: the captain still answers “my job”, so every later line that reads `ch1.mordenAnswer` stays true.
          {id:'lastPilot',label:'“Just my job. How’s the last pilot you asked?”',pull:'order',
            when:{word:'missing-pilot'},requirement:'Someone at Cutter Anchorage in Tau Ceti has heard about a man like this. You can leave and come back.',
            consequence:'“I do hope she’s well. She knew exactly what she wanted.” He pays for both drinks and wishes you a safe flight. You never told him that the pilot was a woman.',
            next:'jammed',effects:[flag('ch1.mordenAnswer','duty'),flag('ch1.mordenAsked',true),flag('ch1.mordenPending',false),remember('canon_morden','-')]}
        ]
      },
      // Every later chapter reads `ch1.mordenAnswer`; `ch1.mordenWant` says which want it was. A reply, not a fork: no pull.
      wish:{
        title:'An answer for Morden',at:at('epsilon','station'),
        departLine:'Morden waits until you are on your feet. “You were about to tell me something, Captain. I’d like to hear it.”',
        text:'Morden puts down his glass and gives you all of his attention. “Go on.”',
        objective:{type:'choice'},
        choices:[
          {id:'wantMoney',label:'“Money. Enough that I never have to ask anyone for it.”',consequence:'“And how much is enough? No, take your time. Most people name too small a number.” He slides a card with no name on it across the bar. Whoever he works for now knows what to offer you.',
            next:'jammed',effects:[flag('ch1.mordenWant','money')]},
          {id:'wantShip',label:'“A ship that nobody dares to shoot at.”',consequence:'“Nobody at all? Now that’s an answer.” He slides a card with no name on it across the bar. Whoever he works for now knows what to offer you.',
            next:'jammed',effects:[flag('ch1.mordenWant','ship')]},
          {id:'wantName',label:'“To be somebody. I’m tired of carrying other people’s boxes.”',consequence:'“They’ve been walking past you for years, haven’t they?” He slides a card with no name on it across the bar. Whoever he works for now knows what to offer you.',
            next:'jammed',effects:[flag('ch1.mordenWant','name')]}
        ]
      },
      jammed:{
        title:'Every screen shows static',at:at('epsilon','station'),
        departLine:'Garibaldi catches your arm at the office door. “And don’t stop for a drink on the way. Somebody wanted this station deaf tonight. I want to know who.”',
        text:'Every screen in Garibaldi’s office shows static.\n\nGaribaldi: “Somebody’s jamming the channel we use for Earthforce One. That’s the President’s ship, and he’s on it. My money says the hardware came aboard in a crate, and the crate came through Tau Ceti customs. There’s a stamped record in a drawer out there. Guy named Tomas Rusk. I want the original. A copy won’t show me whose hand signed it.”',
        voices:[{speaker:'Garibaldi',text:'Last time you had something I needed, you sold it to Londo Mollari. I was standing right there. This one comes to me, and nobody else gets a look at it.',when:{flag:'ch1.raiderLog',equals:'londo'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','fetch','On my way','Fly to Tau Ceti and find Tomas Rusk at Cutter Anchorage.')]
      },
      fetch:{
        title:'Find Rusk at Tau Ceti',
        instruction:'Fly to Tau Ceti, two jumps out, and dock at Cutter Anchorage to find Rusk.',
        text:'Fly to Tau Ceti, two jumps out, and dock at Cutter Anchorage. The customs office is down the corridor from the berths.',
        hails:[{id:'relay-lost',speaker:'Epsilon flight control',text:'All outbound traffic, Babylon 5 flight control. Relay to Earthforce One is down. Hold all Earth-channel traffic until further notice.',systemId:'epsilon',trigger:{kind:'presence'}}],
        // The first glimpse of the Shadows (Signs and Portents, late 2258): an unknown ship crosses far off the outbound lane and leaves.
        // Canon and untouchable: invulnerable, unarmed in role, bound to no group; an independent `departs` route removes it at its end.
        enter:[{type:'spawn',group:'shadow-glimpse',systemId:'epsilon',position:landmarkPoint('epsilon','surface',{across:-370,up:2704,along:-2530}),ships:[{hullId:'shadow-vessel',name:'Unknown contact',role:'set-piece',invulnerable:true}],route:{destination:landmarkPoint('epsilon','surface',{across:130,up:3004,along:1070}),speed:60,independent:true,departs:true},hostile:false,formation:'loose'}],
        events:[{id:'glimpse',after:15,trigger:{kind:'proximity',group:'shadow-glimpse',distance:4500,since:'flight'},effects:[flag('ch1.shadowGlimpse',true)],
          hail:{speaker:'Epsilon flight control',text:'Outbound courier, we had a contact abeam of you just now. No transponder. It’s off our scope already. Probably the interference. Carry on.',systemId:'epsilon'},
          beat:{camera:'frame',focus:'shadow-glimpse',from:'side',seconds:5,cue:'critical',line:null}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'rusk'
      },
      rusk:{
        title:'The man who stamped the crates',
        text:'Tomas Rusk, the customs officer, turns his wedding ring with his thumb while you check the seal on the record.\n\nRusk: “I stamp forty crates a shift. I don’t open them, and I don’t remember them. I remember these. Medical supplies, it said, with a waiver clipped to the front. No inspection, and an Earthforce signature. I asked about it. I was told to stamp.”\n\nHe turns to the second page. You were only sent for the first.\n\nRusk: “Ten crates. Four went to you, and now your station can’t get a word out. The other six went to Io, out by Jupiter. The President’s ship is at Io tonight. He’s giving his New Year speech from there. I’ve been trying to call them for an hour, and all I get is static.”\n\nHe looks at the door.\n\nRusk: “Nobody can call him. Somebody could fly there. Customs keeps its own lane, straight to Io, one jump. I can open it for your ship. And then I’d like to not be here. There’s an Earthforce post down the corridor. It’s either the safest place I could go tonight or the last place I should. What would you do?”',
        enter:[cargo('rusk-record','Authenticated customs record',{quantity:0,contraband:true,inspection:'patrol'})],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (owner-approved audit 2026-11-28): handing a witness to Clark's Earthforce on the night of the oath
          // serves the Shadows' camp (◆, with a witness bounty); keeping him for Garibaldi's investigation serves the Vorlons' camp (◇).
          {id:'turnover',label:'Walk him to the Earthforce post',pull:'ambition',
            consequence:'He opens the lane to Io from the post’s own desk. Earthforce, Earth’s military, holds him as a witness and pays you 90 cr. His statement goes up the chain tonight, with your ship’s name in it. Nobody can tell you who will read it. The dock crews see him walked off your ship.',
            next:'io',effects:[flag('ch1.ruskHidden',false),{type:'cargo',id:'rusk-record',register:true},credits(90),remember('tomas_rusk','-'),...favour('earth','civilian','The dock crews saw you hand Rusk over.')]},
          {id:'hide',label:'Hide him aboard',pull:'order',
            consequence:'He opens the lane to Io and carries his own bag to your ship. Garibaldi gets a witness as well as a record. Nobody pays you for it, customs may scan your ship on the way in, and Earthforce won’t like it.',
            next:'io',effects:[flag('ch1.ruskHidden',true),remember('tomas_rusk'),...favour('civilian','earth','Earthforce knows whose ship Rusk left on.')]}
        ]
      },
      // The last hour at Io: the lane out, the crates, the loss and the unmarked ship (chrysalis-io.mjs). Handing Rusk over puts you on
      // the cleared list, so the way home is homeHunted; with him aboard, customs scans you like anyone else.
      ...ioNodes,
      homeHunted:{
        title:'On the cleared list',instruction:'Jump to Babylon 5 and dock with the record. The customs cutter won’t scan you.',...ioPlace,
        hails:[
          {id:'news',speaker:'Epsilon flight control',text:'All ships, Babylon 5 flight control. Our channels are back. Earthforce One is lost with all hands. President Santiago is dead. All inbound traffic, stand by for inspection.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'customs-cleared',speaker:'Earth customs cutter',text:'Courier, customs. You’re on tonight’s cleared list, so we won’t scan you. I don’t know who put you on it, and I’m not going to ask on an open channel.',systemId:'epsilon',trigger:{kind:'proximity',group:'customs-cutter',distance:1900}}
        ],
        events:[ioRan,ioFarewell],stays:['io-escort'],
        text:'Earthforce One is gone. President Santiago is dead.\n\nJump from Io to Babylon 5 and dock with the record. The customs cutter on the approach has you on its cleared list and will not scan you.',
        enter:[{type:'spawn',group:'customs-cutter',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{across:-800,up:40,along:860}),ships:[{hullId:'starfury',name:'Earth customs cutter',role:'customs-checkpoint',faction:'earth',stock:0,credits:0}],hostile:false,formation:'loose'}],
        objective:{type:'deliver',cargo:'rusk-record',systemId:'epsilon',portId:'station'},
        onSuccess:'bar',onFailure:'seized'
      },
      home:{
        title:'Past the customs cutter',instruction:'Jump to Babylon 5, keep outside the customs cutter’s scan ring and dock.',...ioPlace,
        hails:[
          {id:'news',speaker:'Epsilon flight control',text:'All ships, Babylon 5 flight control. Our channels are back. Earthforce One is lost with all hands. President Santiago is dead. All inbound traffic, stand by for inspection.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'closing',speaker:'Earth customs cutter',text:'Vessel on approach, you are closing on our scan range. Turn away or stand by to be scanned.',systemId:'epsilon',trigger:{kind:'scanWarning',group:'customs-cutter'}}
        ],
        stays:['io-escort'],// Escort One speaks to a pilot who is still at Io
        events:[
          ioRan,ioFarewell,
          // Rusk leaves the radio to the news first, and to the cutter's warning for a pilot who flies straight in.
          {id:'home-system',after:0,trigger:{kind:'proximity',group:'customs-cutter',distance:10000},effects:[]},
          {id:'rusk-aboard',after:10,following:'home-system',trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Tomas Rusk, aboard the courier',text:'Captain, that’s a customs cutter. If they look in the hold, I’m on the same report as those crates. Please. Go wide.',systemId:'epsilon'}},
          {id:'rusk-ketra',following:'rusk-aboard',after:9,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Tomas Rusk, aboard the courier',text:'There’s a woman in Down Below, the station’s slums. Ketra Voss. She hides people. I’ve stamped a lot of her crates and never asked. She’ll take me in.',systemId:'epsilon'}}
        ],
        text:'Earthforce One is gone. President Santiago is dead.\n\nJump from Io to Babylon 5. A customs cutter is checking the approach to the station. You are on nobody’s cleared list, and Rusk is in your hold with the record. Go wide around the marked scan ring, then turn toward the station and dock.',
        alert:'Keep moving. A completed scan seizes the record.',
        enter:[{type:'spawn',group:'customs-cutter',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{across:-800,up:40,along:860}),ships:[{hullId:'starfury',name:'Earth customs cutter',role:'customs-checkpoint',faction:'earth',stock:0,credits:0}],hostile:false,formation:'loose'}],
        objective:{type:'smuggle',cargo:'rusk-record',systemId:'epsilon',portId:'station',mustAvoidDetection:true,detectorGroup:'customs-cutter',detectionRadius:420,scannerLabel:'customs cutter'},
        // Ketra Voss takes Rusk in once he is really here: that opens Down Below.
        branches:[{when:{flag:'ch1.ruskHidden',equals:true},next:'bar',effects:[{type:'access',stationId:'epsilon',zone:'downBelow',grant:true},remember('down_below_fixer')]}],
        onSuccess:'bar',onFailure:'seized'
      },
      bar:{
        title:'The oath on the bar screen',at:at('epsilon','station'),
        departLine:'As you push back your stool, Kosh’s encounter suit turns a few degrees toward you. You sit back down.',
        text:'Garibaldi isn’t answering his link. You wait for him in a station bar, with the record under your arm. Commander Sinclair stands alone at the counter, watching the screen: Vice President Clark, one hand raised, taking the oath of office.\n\nThe doors open. Kosh, the Vorlon ambassador, glides between the tables in the encounter suit nobody has ever seen him out of, and stops beside Sinclair.\n\nKosh: “And so it begins.”\n\nSinclair is gone before his glass stops rocking. Somebody turns the screen down. Nobody turns it off.',
        voices:[{speaker:'Down at the docks',text:'Tomas Rusk has walked off your ship with his own bag and his collar up. Ketra Voss met him at the lift and took him to Down Below, the station’s slums, to hide him. He says he’ll tell Garibaldi everything, as soon as Garibaldi comes to ask.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'A freighter pilot at the next table',text:'Anyone else see something past the outbound lane tonight? Black. No lights. Like a hole with edges.',when:{flag:'ch1.shadowGlimpse',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('command','record','Take the record to Garibaldi','He still isn’t answering. You go to his office.')]
      },
      record:{
        title:'The dark security office',at:at('epsilon','station'),
        departLine:'Ivanova is in the doorway before you are. “I have a security chief in Medlab and a dead President on every screen. That record stays here.”',
        text:'The lights are off in the security office. A woman in an Earthforce uniform is standing at Garibaldi’s desk, not touching anything. Lieutenant Commander Susan Ivanova is second in command of Babylon 5.\n\nIvanova: “You’re Garibaldi’s courier.” It isn’t a question. “He can’t sign for it. He’s in Medlab. Somebody shot him in the back.” She holds out her hand for the record, and for your ship’s log. She reads the log standing up. Then she reads it again.\n\nIvanova: “You were there. I had every channel in C&C open, and every one was static. The news came through fine. That’s how I found out.”',
        page:ioLog,
        voices:[...ioVoices,{speaker:'Ivanova',text:'Customs says their man went home sick. His wife says he never got there. I don’t suppose you’d know anything about that.',when:{flag:'ch1.ruskHidden',equals:true}},
          {speaker:'Ivanova',text:'Earthforce is holding the man who stamped this. I asked them where. They said they’d get back to me.',when:{flag:'ch1.ruskHidden',equals:false}}],
        objective:{type:'choice'},
        choices:[
          {id:'whole',label:'Give her the record, and tell her everything',pull:'order',consequence:'It goes to Commander Sinclair’s office under seal, with whatever you scanned at Io and everything you know about Rusk. You keep no copy.',
            next:'success',effects:[flag('ch1.ruskRecord','whole'),remember('canon_ivanova'),...smallFavour('earth')],
            epilogue:'Command has the stamped record and everything you brought back from Io, sealed and complete. On the news it is already an accident, a fault in the reactor. The year turns: 2259.'},
          {id:'copy',label:'Give her the record. Don’t mention your copy.',pull:'ambition',consequence:'You copied it on the flight home, with whatever you scanned at Io. Earthforce might pay for it one day, and so might whoever shipped the crates. It has Rusk’s name on it.',
            next:'success',effects:[flag('ch1.ruskRecord','copy'),remember('tomas_rusk','-')],
            epilogue:'Command has the stamped record. Your private copy has Rusk’s name on it. On the news it is already an accident, a fault in the reactor. The year turns: 2259.'},
          // Word of mouth: still a kept copy for every later chapter (`ch1.ruskRecord`); `ch1.ruskShift` says his name is not on it.
          {id:'shift',label:'Give her the record. Keep a copy with no name on it.',pull:'ambition',
            when:{word:'customs-shift-number'},requirement:'Someone at Cutter Anchorage in Tau Ceti knows how to read a customs stamp. You can leave and come back.',
            consequence:'Your copy has every page but the one Rusk signed. You can still bargain with it, and it can’t lead anyone to him.',
            next:'success',effects:[flag('ch1.ruskRecord','copy'),flag('ch1.ruskShift',true),remember('tomas_rusk')],
            epilogue:'Command has the stamped record. Your private copy has a shift number on it and no name. On the news it is already an accident, a fault in the reactor. The year turns: 2259.'}
        ]
      },
      seized:{
        title:'The record did not reach Command',...ioPlace,speaker:{name:'Susan Ivanova',role:'Babylon 5 command and control',channel:'message'},
        text:'The record is gone. Without the original, Babylon 5’s commanders can’t prove who let the crates aboard.',
        voices:[{speaker:'Susan Ivanova, Babylon 5 C&C',text:'You’re Garibaldi’s courier. Don’t go looking for him. He’s in Medlab. Somebody shot him in the back tonight. And now the one piece of paper he wanted is gone. Report to me instead.'},
          {speaker:'ISN, open band',text:'This is ISN. Vice President Morgan Clark has taken the oath of office. He is now President of the Earth Alliance. The loss of Earthforce One is being called an accident, a fault in the reactor.'},
          {speaker:'Tomas Rusk',text:'The paper’s gone, but I’m still here, and nobody has asked my name. There’s a woman in Down Below, the station’s slums. Ketra Voss. She hides people. I’m going to knock on her door.',when:{flag:'ch1.ruskHidden',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('reportSeizure','failure','Report the missing record','No courier fee. Reporting closes the job and turns the year.',{
          epilogue:'Command has no record of how the crates came aboard. Every question about them now goes to Tomas Rusk, who stamped them and never looked inside. The year turns: 2259.',
          epilogues:[{when:{flag:'ch1.ruskHidden',equals:true},text:'Command has no record of how the crates came aboard. Tomas Rusk, who stamped them, is hiding in Down Below, and nobody at Command knows it. The year turns: 2259.'}]})]
      }
    }
  },
  {
    id:'side-foundry',version:18,kind:'arc',chapter:1,
    canon:{event:'Epsilon III shakes and its instruments report things they should not during the Great Machine crisis',episode:'A Voice in the Wilderness',year:2258},
    title:'A foundry with an empty bin',
    contact:{name:'Oren Pell',role:'Kilo foundry foreman',systemId:'epsilon',portId:'surface'},
    offer:{systemId:'epsilon',portId:'surface',by:'Oren Pell',approach:'bar'},
    premise:'The ground under Weather Station Kilo has been shaking all week and half the supply runs turned back. Oren Pell has a repair crew and nothing to cast.',
    brief:{job:'Fill Kilo’s foundry bin with tungsten concentrate, cut from the big asteroids far out from any port.',success:'Two units of tungsten concentrate reach Kilo.',failure:'The order lapses 30 minutes after you take it, time spent docked included.',risks:['time-pressure','lasting-choices']},
    stakes:'Two units of tungsten concentrate, mined far out in the asteroid belt. Bought ore costs more than the fee. 70 cr on success.',
    requirements:{resolved:['ch1-firing-line'],minYear:2258},
    start:'bin',
    rewards:{credits:70,failureCredits:0,poolFrom:'Oren Pell',
      pool:[{hull:'gantry',odds:50},{hull:'swift',odds:30},{hull:'lantern',odds:20}]},
    nodes:{
      bin:{
        title:'An empty bin big enough to park in',at:at('epsilon','surface'),
        departLine:'Oren Pell bangs a fist on the empty bin as you turn away. It rings. “Hear that? That’s what my crew’s been casting all week.”',
        text:'Oren Pell sets a cracked bearing on the rim of an empty bin big enough to park in. “Off the freight lift. Ground’s been shaking all week and the lift doesn’t like it. I’ve got a crew who can cast a new one and nothing to cast it from. Half the supply runs turned back at the first tremor. Stores sold its last sack of tungsten this morning. The big rocks have it, far out in the belt, if somebody goes and cuts it.” He shrugs. “Posted rate. It’s not much. It’s what they give me.”',
        objective:{type:'choice'},
        choices:[continueTo('fill','mine','I’ll fill it','Bring two units of tungsten concentrate to Kilo. The big rocks far out in the belt have it. Kilo’s stores are sold out.')]
      },
      mine:{
        title:'Bring two units of tungsten concentrate',
        instruction:'Cut two units of tungsten from a big asteroid and dock with them at Weather Station Kilo.',
        text:'Only big asteroids hold tungsten, those more than 80 m across, and only 16 km or farther out. Every system has some, Epsilon too. Fly within 1,200 m of a big one out there and your panel offers “Plot tungsten-bearing asteroid”. That is the job Oren is paying for. Kilo’s stores are sold out, and at any other market two units cost more than his fee. Bring two units to Weather Station Kilo and dock.',
        alert:'Oren needs the ore within 30 minutes, or the order lapses. The clock runs while you’re docked.',
        hails:[{id:'tremor',speaker:'Babylon 5 C&C',text:'Kilo, C&C. Another tremor planetside. Survey team says it’s coming from deeper than anything down there should go.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'supply',commodityId:'tungsten-concentrate',quantity:2,systemId:'epsilon',portId:'surface',mined:true,soldOut:true},
        timeout:1800,onSuccess:'price',onFailure:'lapsed'
      },
      lapsed:{
        title:'The order lapsed',
        text:'The 30 minutes ran out before two units reached Kilo. Any ore in your hold is still yours to sell.',
        objective:{type:'choice'},
        choices:[continueTo('close','failure','Tell Oren','No fee.',{epilogue:'The order lapsed. Oren found ore somewhere else, and remembers that he had to.'})]
      },
      price:{
        title:'The third quake today',at:at('epsilon','surface'),
        departLine:'Nessa Boyd leans out of the receiving office as you pass. “Captain? I can’t hold that ore past shift change. Oren or the broker. Pick one.”',
        shake:{after:1,seconds:2.5,strength:.6},
        text:'The mess shakes. Coffee walks across the table, and nobody reaches for it.\n\nYour ore is in Kilo’s receiving bay, reserved under your name. A broker on the channel has heard about it and offers a 180 cr premium.\n\nNessa Boyd, at the receiver: “Oren’s on his way down. I can send it to him now. Or it goes to the broker, and Oren buys it off him tomorrow for more. Your name’s on it, Captain.”',
        objective:{type:'choice'},
        choices:[
          {id:'posted',label:'Supply the foundry at the posted rate',pull:'order',consequence:'The bin fills and the crew casts by evening. You are paid the posted 70 cr.',
            next:'success',effects:[flag('side.foundry','posted'),remember('oren_pell'),...smallFavour('civilian')],epilogue:'Kilo’s foundry is lit.'},
          {id:'shortage',label:'Direct the ore to the broker',pull:'ambition',consequence:'You are paid 180 cr on top of the posted 70. The broker takes the ore, and Oren Pell has to buy it back the next day at the broker’s price. He knows who sent it there.',
            next:'success',effects:[flag('side.foundry','shortage'),credits(180),remember('oren_pell','-'),...wronged('civilian','Oren Pell knows who diverted his ore.')],epilogue:'Kilo’s foundry is lit, a day late.'}
        ]
      }
    }
  },
  {
    id:'side-elder',version:17,kind:'arc',chapter:1,
    canon:{event:'Narn-Centauri tension on Babylon 5 after the Ragesh raid, with G’Kar as Narn ambassador',episode:'Midnight on the Firing Line',year:2258},
    title:'A plant for the Narn holy day',
    contact:{name:'Kessa Dorn',role:'Cutter dispatcher',systemId:'wayfarer',portId:'wayfarer-port'},
    offer:{systemId:'wayfarer',portId:'wayfarer-port',by:'Kessa Dorn',approach:'person'},
    premise:'Ta’Ren’s Narn observance in Babylon 5’s Blue Sector needs a living G’Quan Eth plant. Kessa has one at Tau Ceti and needs a pilot with Blue Sector access to deliver it.',
    brief:{job:'Bring a living G’Quan Eth plant from Tau Ceti for a Narn observance.',success:'The plant arrives alive at Babylon 5.',failure:'The plant is lost on the way.',risks:['armed-opposition','lasting-choices','faction-standing']},
    stakes:'One cargo hold unit, two jumps to Babylon 5. 130 cr on success, a basic Narn purchase licence and Narn regard.',
    requirements:{resolved:['ch1-firing-line'],access:{stationId:'epsilon',zone:'blue'},minYear:2258},
    start:'passage',
    rewards:{credits:130,failureCredits:0,licenses:[{vendor:'narn',level:2}],poolFrom:'Kessa Dorn',
      pool:[{outfit:'regimePlating',grade:'Regular',odds:40},{outfit:'heavyLauncher',grade:'Regular',odds:35},{outfit:'regimeMarines',grade:'Regular',odds:25}]},
    nodes:{
      passage:{
        title:'Three workers and a plant',at:at('wayfarer','wayfarer-port'),
        text:'Kessa Dorn hands you a sealed planter with something small and green inside. “G’Quan Eth. The Narn who follow G’Quan, their prophet, can’t hold their holy day without one. Living, which is the hard part. Ta’Ren wants it for an observance in Babylon 5’s Blue Sector, and Blue Sector won’t let me past the lift. You they will.” She lowers her voice. “His custom says the ship carries the offering and nothing else. Cleared hold. No paying passengers.”\n\nThree Narn kitchen workers at Cutter Anchorage ask to ride home. They haven’t been paid. Ta’Ren’s niece Ves’Tara offers to pay their 60 cr passage. “I can pay their seats. I can’t find them another ship. There isn’t one before next week.”',
        enter:[cargo('gquan-eth','Living G’Quan Eth plant')],
        objective:{type:'choice'},
        choices:[
          {id:'custom',label:'Carry the offering by Narn custom',pull:'order',consequence:'The plant travels alone in a cleared hold, as Ta’Ren’s custom asks. The three workers wait a week for another ship.',
            next:'home',effects:[flag('side.elder','custom'),remember('taren'),...smallFavour('narn')]},
          {id:'passage',label:'Sell passage on the same run',pull:'ambition',consequence:'The workers ride home beside the plant, against Ta’Ren’s custom. Ves’Tara pays you 60 cr for their passage.',
            next:'home',effects:[flag('side.elder','passage'),credits(60),remember('vestara'),...smallFavour('civilian')]}
        ]
      },
      home:{
        title:'Bring the plant to Babylon 5',
        instruction:'Carry the plant to Babylon 5 and dock.',
        hails:[
          // The fork answers back at undock in Tau Ceti.
          {id:'custom-sealed',speaker:'Kessa Dorn, Cutter Anchorage dispatch',text:'Hold’s cleared and sealed. When Ta’Ren asks if anyone rode with the G’Quan Eth, you can tell him no.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'side.elder',equals:'custom'}},
          {id:'passage-aboard',speaker:'Narn kitchen worker, aboard',text:'Captain. We’ve never shared a hold with a G’Quan Eth. My mother would have had words about it. We’ll keep quiet back here.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'side.elder',equals:'passage'}},
          {id:'opportunist',speaker:'Epsilon traffic control',text:'Civilian, Epsilon traffic. Unregistered ship loitering inside the gate. It’s been tailing small cargo all shift. Watch yourself.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'opportunist-wants',speaker:'Opportunist',speakerGroup:'opportunist',text:'Small ship, sealed hold, straight from Tau Ceti. Somebody paid for that. Drop it and fly on.',systemId:'epsilon',trigger:{kind:'proximity',group:'opportunist',distance:1100}},
          {id:'passage-worry',speaker:'Narn kitchen worker, aboard',text:'Captain, that ship has been behind us since the gate. Is it the plant it wants, or us?',systemId:'epsilon',trigger:{kind:'proximity',group:'opportunist',distance:900},when:{flag:'side.elder',equals:'passage'}}
        ],
        text:'Carry the plant to Babylon 5 and dock. Keep it alive.',
        alert:'If the plant is lost, the observance is held without it.',
        enter:[{type:'spawn',group:'opportunist',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:400,up:60,along:-1562.7}),ships:[{hullId:'salt-jackal',name:'Opportunist',role:'attacker'}],hostile:true,formation:'loose'}],
        // Londo waits until the shooting is over.
        events:[{id:'londo-offer',after:0,trigger:{kind:'down',group:'opportunist'},when:{not:{yearAtLeast:2261}},effects:[],hail:{speaker:'Londo Mollari, Centauri embassy',text:'Captain! You are carrying a holy plant for the Narns. I offer you six credits and half a bottle of brivari. No? Then tonight a Narn will be happy, and I shall have to hear him sing.',systemId:'epsilon'}}],
        objective:{type:'deliver',cargo:'gquan-eth',systemId:'epsilon',portId:'station'},
        onSuccess:'rite',onFailure:'lost'
      },
      rite:{
        title:'It lives',speaker:{name:'Ta’Ren',role:'Narn community elder',channel:'local'},
        text:'Ta’Ren lifts the planter in both hands and turns it to the light. “It lives.” He sets it down and looks at you for the first time. “Good. Sit. The observance is long, and nobody leaves early.”',
        voices:[{speaker:'Ta’Ren',text:'Kessa Dorn tells me that nobody rode with it. You do not follow G’Quan, and you kept his custom where none of us could see. Sit here, beside me. That place is for family.',when:{flag:'side.elder',equals:'custom'}},
          {speaker:'Ves’Tara',text:'I told my uncle that three unpaid workers rode home beside the plant, against his custom. I thought that he would be angry. He asked me for their names, Captain, so that he can thank them himself.',when:{flag:'side.elder',equals:'passage'}},
          {speaker:"G'Kar, Narn ambassador",text:'Ah. The pilot who sells Narn logs to the Centauri. Ta’Ren, I hope you are paying in advance.',when:{all:[{flag:'ch1.raiderLog',equals:'londo'},{not:{yearAtLeast:2260}},{not:{flag:'canon.narnSurrender',equals:true}}]}}],
        enter:[reputation('narn',2)],
        objective:{type:'choice'},
        choices:[continueTo('observe','success','Stay for the observance','The observance is held in the Blue Sector, with the plant.',{epilogue:'The observance is held in the Blue Sector, with the plant.',
          epilogues:[{when:{flag:'side.elder',equals:'custom'},text:'The observance is held in the Blue Sector, with the plant. The three workers are still waiting at Cutter Anchorage.'}]})]
      },
      lost:{
        title:'An empty pot',
        text:'The plant died in transit.',
        objective:{type:'choice'},
        choices:[continueTo('tellElder','failure','Tell Ta’Ren','No fee.',{epilogue:'The plant died in transit. Ta’Ren holds the observance anyway, with an empty pot. He tells everyone why.'})]
      }
    }
  }
];
