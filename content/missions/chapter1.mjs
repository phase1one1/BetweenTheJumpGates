import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
// Chapter 1 · 2258 · Signs and Portents (mission design plan section 4, scripts in docs/plans/chapters/ch1.md and side-stories.md).
// Canon policy: spec 3.1 (canon characters may speak to and direct the captain; the captain never decides a canon outcome; verbatim
// series lines only from content/consequences/canon-phrases.json). Every fork is ◇ order against ◆ ambition (pull), at most three per
// mission, and names one person who remembers.
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
const blueSector={type:'access',stationId:'epsilon',zone:'blue',grant:true};
const at=(systemId,portId)=>({systemId,portId});
// A one-option step (Continue). Its id is unique across the mission, so the result screen names the right step.
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});

// Word of mouth: a pilot who already sold Morden something is no stranger at 1.3's bar.
const soldToMorden={any:[{wordTold:{id:'down-below-clinic',to:'Morden'}},{wordTold:{id:'missing-ships:1',to:'Morden'}}]};

export const chapterOneMissions=[
  {
    id:'ch1-firing-line',version:12,kind:'campaign',chapter:1,
    canon:{event:'Raiders armed with Narn-supplied weapons hit traders near Babylon 5 while the Narn raid on the Centauri colony Ragesh III threatens war',episode:'Midnight on the Firing Line',year:2258},
    title:'1.1 · Midnight on the Firing Line',
    contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
    premise:'A loader governor failed at New Harbor and took a docker’s hand with it. Mara Venn needs the replacement out tonight, and a carrier honest enough to look at the old one.',
    brief:{job:'Carry a replacement loader governor to New Harbor, then fly a trader’s run back to Babylon 5.',
      success:'Deliver the governor to New Harbor and escort the trader to the Babylon 5 station approach.',
      failure:'The governor is lost, or the trader cannot complete the run home in time.',
      risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'One cargo hold unit, then an escort past armed attackers near Babylon 5. 150 cr for each eligible pilot on success. Either way you get access to Blue Sector, where Babylon 5 keeps its ambassadors.',
    requirements:{minYear:2258,maxYear:2258},
    start:'charter',
    rewards:{credits:150,failureCredits:0},
    nodes:{
      charter:{
        title:'A governor split down the middle',at:at('epsilon','station'),
        departLine:'Mara Venn calls after you from the desk. “Captain. That crate misses the New Harbor run, it’s next week. Jessa’s crew eats the wait.”',
        text:'Mara Venn has a loader governor on her desk, split down the middle.\n\nMara: “Speed governor. Off a loader at New Harbor. It let go mid-shift and the loader took Jessa’s hand.” She nudges the replacement crate with her boot. “This one goes out tonight. When you get there, look at the old one before you sign anything. They’ll have a form ready.”\n\nOver her shoulder the news feed loops Ragesh III, a Centauri farm world. There are Narn troops on it now. A young Centauri colonist is telling the camera that his people invited them.\n\nMara: “Narn, Centauri, that’s all anybody’s watching. My docks, nobody. You flying or not?”',
        objective:{type:'choice'},
        choices:[continueTo('carry','governor','I’ll carry it.','You take one hold unit of loader governor to New Harbor Exchange.',{effects:[cargo('berth-governor','Replacement loader governor')]})]
      },
      governor:{
        title:'Carry the governor to New Harbor',
        speaker:{name:'Susan Ivanova',role:'Babylon 5 command and control',channel:'message'},
        text:'Ivanova, from C&C, the station’s command deck: “Civilian transport, you’re cleared for New Harbor. Gate’s yours. Please don’t make me think about you again today. I have the Centauri on one channel and the Narn on the other, and they’re both shouting about Ragesh.”\n\nJump to New Harbor and dock at New Harbor Exchange with the governor aboard.',
        alert:'Losing the governor ends the job.',
        objective:{type:'deliver',cargo:'berth-governor',systemId:'new_harbor',portId:'harbor'},
        onSuccess:'report',onFailure:'lost'
      },
      report:{
        title:'Read it, then sign what you read',at:at('new_harbor','harbor'),
        departLine:'Jessa calls after you, her splinted hand held up off the bench. “Captain! You haven’t signed either one yet.”',
        text:'The old governor lies open on a bench. The housing cracked along a casting seam. Nobody’s hand did that.\n\nJessa, her hand in a splint, pushes a form at you with her good one. “You’ve seen it. Just write what you saw. If it says I did it, I’m paying for this hand myself.”\n\nThe shift supervisor slides a second form over hers. “Operator error. Standard wording. The carrier’s bonus is already filled in.”',
        objective:{type:'choice'},
        choices:[
          {id:'truth',label:'File the true report',pull:'order',
            consequence:'Jessa’s injury claim stands and the company has to pay for her hand. The dockers learn your name, and Marek Ostrand, Babylon 5’s dock chief, hears who signed it.',
            next:'trader',effects:[flag('ch1.report',true),reputation('civilian',2),remember('mara_venn'),remember('epsilon_dock_chief')]},
          {id:'company',label:'Sign the company’s report for 60 cr',pull:'ambition',
            consequence:'You get the bonus. The form blames Jessa, so she loses her claim and pays for her own hand. The dock remembers whose name sat under the company’s version.',
            next:'trader',effects:[flag('ch1.report','company'),credits(60),remember('jessa','-')]},
          // Word of mouth: `ch1.report` keeps the value later chapters read; `ch1.reportCasting` says how it was filed.
          {id:'casting',label:'Blame the casting, not the crew',pull:'order',
            when:{word:'casting-fault'},requirement:'Someone at Vega Drillworks has seen a governor break like this before. You can leave and come back.',
            consequence:'You add the bad batch from Vega. The foundry that cast it pays for Jessa’s hand, so her claim stands and the company still pays you the 60 cr bonus.',
            next:'trader',effects:[flag('ch1.report',true),flag('ch1.reportCasting',true),credits(60),reputation('civilian',2),remember('mara_venn'),remember('epsilon_dock_chief')]}
        ]
      },
      trader:{
        title:'Bring Kettle Lamp home',
        hails:[
          // Fork A answers back at undock in New Harbor, before the jump home.
          {id:'report-true',speaker:'Jessa, New Harbor docks',text:'Captain, your report’s up on the shift board with your name under it. Half the dock’s been by to read it. Fly careful.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch1.report',equals:true}},
          {id:'report-company',speaker:'New Harbor shift supervisor',text:'Bonus is in your account, Captain. The company appreciates it. Jessa’s appeal goes in the queue with the others.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch1.report',equals:'company'}},
          {id:'ivanova',speaker:'Susan Ivanova, Babylon 5 C&C',text:'Civilian, C&C. Two raiders are sitting on Kettle Lamp’s approach. Garibaldi’s already out there, without clearance. Again. Bring her in before he starts enjoying himself.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'garibaldi',speaker:'Michael Garibaldi, Babylon 5 security',text:'Stay on the freighter, civilian. She’s what they want. I’ll keep ’em busy. Finishing ’em is your job.',systemId:'epsilon',trigger:{kind:'proximity',group:'lane-jackals',distance:1200}}
        ],
        text:'Jump back to Epsilon. The free trader Kettle Lamp is holding beside the gate, because two armed ships are sitting on her approach to the station. She will take the long way round: out to the far traffic beacon, then in to the station. Garibaldi’s Starfury will soften them up; stopping them is your job.\n\nStay with Kettle Lamp until she reaches the station approach. The escort succeeds even if the raiders are still flying.',
        alert:'Keep Kettle Lamp operational and reach the Babylon 5 approach with her within seven minutes.',
        enter:[
          {type:'spawn',group:'kettle',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','gate',{across:600,up:120,along:-900}),ships:[{hullId:'cargo',name:'Free trader Kettle Lamp',role:'freighter'}],route:{destination:landmarkPoint('epsilon','station',{up:80,along:710}),stop:{position:landmarkPoint('epsilon','gate',{across:5000,up:210,along:4500}),seconds:0,name:'the far traffic beacon'}},formation:'loose',hostile:false},
          // Secret (planted for Chapter 1's `log` and later chapters): a dark freighter 1.5 km off the New Harbor lane, found only by flying to it.
          {type:'spawn',group:'low-ember',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:1500,up:-150,along:-1258.2}),ships:[{hullId:'cargo',name:'Drifting freighter Low Ember',role:'derelict',invulnerable:true}],hostile:false,formation:'loose'}
        ],
        // She flies 15.9 km at her own 200 m/s, round a beacon far from the station. The raiders meet her on the way out: that leaves them
        // time to stop her, so without the pilot's guns she does not get home (escort-needs-pilot.test.mjs).
        // Start the four-second warning at rendezvous. Neither side can
        // trade shots while the escort is still in the other system.
        events:[{id:'rendezvous',after:0,trigger:{kind:'proximity',group:'kettle',distance:2000},effects:[]},
          {id:'ambush',after:4,following:'rendezvous',trigger:{kind:'elapsed'},effects:[
            {type:'spawn',group:'lane-jackals',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:2810,up:330,along:3235}),ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',tier:'standard'},{hullId:'salt-jackal',name:'Raider',role:'attacker',tier:'green'}],hostile:true,attackGroup:'kettle',attackPattern:'split',formation:'loose'},
            {type:'spawn',group:'garibaldi-fury',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','gate',{across:2980,up:315,along:1545}),ships:[{hullId:'starfury',name:'Garibaldi’s Starfury',role:'support',invulnerable:true,faction:'earth'}],hostile:false,attackGroup:'lane-jackals',formation:'loose'}
          ]},
          {id:'low-ember',after:0,trigger:{kind:'proximity',group:'low-ember',distance:600},effects:[flag('secret.ch1.lowEmber',true)],
          hail:{speaker:'Ship’s sensors',text:'Freighter Low Ember, posted missing out of New Harbor three weeks ago. No power. No life signs. Flight recorder removed. Hull scoring matches a single weapon type.',systemId:'new_harbor'}}],
        objective:{type:'escort',group:'kettle',systemId:'epsilon',destination:landmarkPoint('epsilon','station',{up:80,along:710}),radius:250,minSurvivors:1},
        timeout:420,onSuccess:'log',onFailure:'traderLost'
      },
      log:{
        title:'A flight recorder with Narn guns in it',at:at('epsilon','station'),
        departLine:'Garibaldi gets to the hatch first and leans on the frame. “Funny. Most people with my evidence in their pocket don’t head for the door. Me or the kid, civilian?”',
        text:'Kettle Lamp’s crew bring you her flight recorder. The sensor log caught the raiders’ weapons on the run in. Garibaldi reads it over your shoulder. “Narn military issue. Terrific. So now I know where the guns came from. Who bought ’em and who paid, that I get to find out the hard way.” He holds out his hand. “Commander Sinclair runs this place, and he’s going to want this. And I want to be the guy who hands it to him.”\n\nAcross the bar, a young Centauri in an ill-fitting coat turns a credit chit over and over.\n\nVir Cotto: “I’m, uh, I work for Ambassador Mollari. The Centauri ambassador. He’d like to have something about the Narn to wave at people, and he’d be very… um. He’d be grateful. He isn’t, usually. Grateful, I mean. So that’s something.”',
        voices:[{speaker:'Mara Venn, Red Sector dock office',text:'Blue Sector’s where command and the embassies are, and its clerks will take your name now. The dock chief, Marek Ostrand, vouched for you, though he took his time about it.',when:{flag:'ch1.report',equals:'company'}},
          {speaker:'Mara Venn, Red Sector dock office',text:'Blue Sector’s where command and the embassies are, and its clerks will take your name now. The dock chief, Marek Ostrand, vouched for you before I’d finished asking.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Michael Garibaldi, Babylon 5 security',text:'The Low Ember? Off the New Harbor lane, same scoring? Then these guys have been working out there for weeks and nobody filed a thing.',when:{flag:'secret.ch1.lowEmber',equals:true}}],
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[
          {id:'garibaldi',label:'Give Garibaldi the weapons log',pull:'order',
            consequence:'It goes into the file Sinclair puts in front of G’Kar, the Narn ambassador, to make him answer for the guns. Ragesh ends as it ends; your log is one page in it.',
            next:'success',effects:[flag('ch1.raiderLog','garibaldi'),remember('canon_garibaldi')],
            epilogue:'The governor holds at New Harbor. Kettle Lamp is in dock, and the raider weapons log sits in Garibaldi’s file. Blue Sector clerks know your name now.'},
          {id:'londo',label:'Sell Vir the weapons log for 120 cr',pull:'ambition',
            consequence:'Ambassador Londo Mollari gets something to use against the Narn in council. G’Kar, the Narn ambassador, hears who sold it, and Garibaldi’s investigation goes without.',
            next:'success',effects:[flag('ch1.raiderLog','londo'),credits(120),remember('canon_londo')],
            epilogue:'The governor holds at New Harbor. Kettle Lamp is in dock, and a Narn weapons log is on its way to Ambassador Mollari. Blue Sector clerks know your name now.'},
          // Word of mouth: the raiders' Narn guns are canon (Midnight on the Firing Line, S1); how these crates travelled is original.
          {id:'receipt',label:'Give Garibaldi the log and the bond receipt',pull:'order',
            when:{word:'sealed-crates'},requirement:'Someone at New Harbor Exchange has handled Narn freight that nobody was allowed to open. You can leave and come back.',
            consequence:'Garibaldi learns which guns the raiders had and how they were shipped. Station Security pays 80 cr for the evidence, and it all goes to Sinclair.',
            next:'success',effects:[flag('ch1.raiderLog','garibaldi'),flag('ch1.bondReceipt',true),credits(80),remember('canon_garibaldi')],
            epilogue:'The governor holds at New Harbor. Kettle Lamp is in dock, and the raider weapons log sits in Garibaldi’s file with a bond receipt clipped to it. Blue Sector clerks know your name now.'}
        ]
      },
      lost:{
        title:'New Harbor’s loader stays dark',
        text:'The governor never reached New Harbor. The loader stays dark another week.',
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[continueTo('tellMara','failure','Tell Mara','No charter fee. Blue Sector clerks still take your name.',{epilogue:'New Harbor’s loader stays dark another week. Mara finds another carrier and doesn’t say anything, which is worse.'})]
      },
      traderLost:{
        title:'Kettle Lamp’s escort failed',
        text:'The escort ended before you could bring Kettle Lamp in safely. The dock office closes out the run without a confirmed arrival.',
        enter:[blueSector],
        objective:{type:'choice'},
        choices:[continueTo('reportLoss','failure','File the escort report','No charter fee. Blue Sector clerks still take your name.',{epilogue:'Kettle Lamp doesn’t make her berth tonight. Her cook’s sister waits at Mara Venn’s desk until the office closes, and then she waits outside it.'})]
      }
    }
  },
  {
    id:'ch1-mind-war',version:17,kind:'campaign',chapter:1,
    canon:{event:'Psi Cops Bester and Kelsey come aboard Babylon 5 to hunt Jason Ironheart',episode:'Mind War',year:2258},
    title:'1.2 · Mind War',
    contact:{name:'Iona Vale',role:'Telepath travelling to Tau Ceti',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Iona Vale',approach:'bar'},
    premise:'Iona Vale is a telepath with a Psi Corps packet she hasn’t opened. She wants passage to Tau Ceti, and Psi Cops came aboard Babylon 5 this week.',
    brief:{job:'Escort Iona Vale’s ferry from New Harbor to the jump lane, then follow it to Tau Ceti.',success:'Jump with the ferry, meet it in Tau Ceti and dock at Cutter Anchorage.',failure:'The ferry is disabled, destroyed or unable to jump within six minutes.',
      risks:['armed-opposition','escort-at-risk','psi-attention','lasting-choices'],recommend:'Combat-capable ship recommended'},
    stakes:'Escort a passenger ferry out of New Harbor, then follow it to Tau Ceti. Collect 220 cr for each eligible pilot at Cutter Anchorage, plus the agreed fee.',
    requirements:{resolved:['ch1-firing-line'],minYear:2258,maxYear:2258},
    start:'ask',
    rewards:{credits:220,failureCredits:0},
    nodes:{
      ask:{
        title:'A woman in a teal coat',at:at('new_harbor','harbor'),
        departLine:'Iona Vale doesn’t get up when you do. “Three pilots said no before you sat down. Please don’t make it four.”',
        text:'A woman in a teal coat sits down across from you without asking. She sets a Psi Corps packet on the table, seal unbroken, and keeps one hand flat on it.\n\nIona: “You’ve heard there are Psi Cops on Babylon 5. Everyone’s heard. Since they came, every telepath on this lane gets looked at twice. People think we’re listening to their thoughts.” She glances at the door. “I’m booked on the ferry Quiet Ash to Tau Ceti. It has a pilot. I need someone flying beside it until I’m through the gate. Then I can think about this.” She taps the packet. “It’ll say join. It’s join, or prison, or their drugs for the rest of my life.”',
        objective:{type:'choice'},
        choices:[continueTo('fly','corps','I can escort Quiet Ash.','Iona books passage on Quiet Ash to Tau Ceti.')]
      },
      corps:{
        title:'A word from the Corps',
        text:'Your comm chimes before you reach the ferry. A Psi Corps channel, routed from Babylon 5.\n\nBester: “Captain. Alfred Bester, Psi Cop. Forgive the intrusion. I’ll be brief; I know you have a ferry to catch. We’re looking for one man this week, and while we look, every unregistered telepath in the sector is a distraction. Miss Vale is a distraction. Bring her to the Corps office at Tau Ceti and there’s a finder’s fee. Or decline, by all means. I’ll make a note of it.”\n\nTalia Winters, Babylon 5’s licensed telepath, cuts in on a second channel, quieter: “Captain, this is Talia Winters. I’m Corps myself, so you didn’t hear this from me. Iona Vale wrote to me this week. She hasn’t made up her mind yet, and she’s entitled to the trip. Let her open that packet when she’s ready.”\n\nIona, at your elbow: “Forty over the charter if the packet stays sealed. If you take his fee, tell me now. I’ll sign at Tau Ceti. I’d just rather hear it from you.”',
        objective:{type:'choice'},
        choices:[
          {id:'register',label:'Agree to file Iona with the Corps',pull:'ambition',
            consequence:'Bester offers 80 cr on top of the charter pay, paid on arrival if Iona registers at Tau Ceti. That keeps you inside Earth law. From then on the Corps knows where she lives and works, and has a say in both.',
            next:'depart',effects:[flag('ch1.ionaRegistered',true),remember('canon_bester'),{type:'psiHeat',amount:-2,reason:'You agreed to file Iona with the Corps'}]},
          {id:'unregistered',label:'Refuse Bester; fly her unregistered',pull:'order',
            consequence:'Iona offers 40 cr on top of the charter pay to reach Tau Ceti unregistered. She stays free and outside the law. Bester will remember, and the Corps will watch you more closely.',
            next:'depart',effects:[flag('ch1.ionaRegistered',false),remember('iona_vale'),{type:'psiHeat',amount:2,reason:'You refused Bester’s registration order'}]}
        ]
      },
      depart:{
        title:'Get Quiet Ash to the lane',
        hails:[
          {id:'talia',speaker:'New Harbor traffic control',text:'Escort, New Harbor traffic. Contact sitting dark off your lane, high, starboard. Not answering hails. The ferry captain keeps asking me about it.',systemId:'new_harbor',trigger:{kind:'presence'}}
        ],
        text:'Fly with Quiet Ash from New Harbor Exchange, out round the lane beacon and in to the marked jump lane. Then jump with the ferry. An armed ship is waiting off the lane. Keep Quiet Ash operational until it crosses.',
        alert:'Quiet Ash must complete the jump within six minutes. The escort fails if the ferry is disabled or destroyed.',
        enter:[
          {type:'spawn',group:'quiet-ash',systemId:'new_harbor',position:landmarkPoint('new_harbor','harbor',{across:350,up:80,along:410}),ships:[{hullId:'cargo',name:'Ferry Quiet Ash',role:'passenger-ferry'}],route:{destination:landmarkPoint('new_harbor','gate',{up:80,along:-458.2}),stop:{position:landmarkPoint('new_harbor','gate',{across:4330,up:150,along:-3765}),seconds:0,name:'the lane beacon'}},formation:'loose',hostile:false},
          {type:'spawn',group:'lane-raiders',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:3840,up:300,along:-4635}),ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',count:1}],hostile:true,attackGroup:'quiet-ash',escortGraceSeconds:8,formation:'loose'}
        ],
        events:[
          // The fork answers back in the cockpit a few seconds after undock.
          {id:'fork-bester',after:6,when:{flag:'ch1.ionaRegistered',equals:true},trigger:{kind:'proximity',group:'quiet-ash',distance:3000},effects:[],
            hail:{speaker:'Alfred Bester, Psi Corps',text:'Captain. The Corps office at Tau Ceti is expecting her. Do see that she arrives in one piece. Paperwork is so much simpler that way.',systemId:'new_harbor'}},
          {id:'fork-iona',after:6,when:{flag:'ch1.ionaRegistered',equals:false},trigger:{kind:'proximity',group:'quiet-ash',distance:3000},effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'You told him no. To his face, more or less. I don’t think anyone’s ever done that for me.',systemId:'new_harbor'}},
          // A second raider comes in ahead of the ferry from the lane side, so the ferry needs the player.
          {id:'beacon-raider',after:14,trigger:{kind:'proximity',group:'quiet-ash',distance:2500},
            effects:[{type:'spawn',group:'beacon-raider',systemId:'new_harbor',position:landmarkPoint('new_harbor','gate',{across:4440,up:185,along:-2270}),ships:[{hullId:'salt-jackal',name:'Raider',role:'attacker',count:1}],hostile:true,attackGroup:'quiet-ash',escortGraceSeconds:8,formation:'loose'}],
            hail:{speaker:'New Harbor traffic control',text:'Escort, second contact off the lane beacon, running dark. It’s going for the ferry, not you.',systemId:'new_harbor'}},
          {id:'ferry-hit',after:0,trigger:{kind:'damaged',group:'quiet-ash'},when:{all:[{not:{groupDisabled:'quiet-ash'}},{not:{groupDestroyed:'quiet-ash'}}]},effects:[],
            hail:{speaker:'Quiet Ash bridge',text:'Quiet Ash to escort, we’re hit! Get that raider off us! We’re holding course for the gate.',systemId:'new_harbor'}},
          {id:'iona-quip',after:0,trigger:{kind:'disabled',group:'lane-raiders'},effects:[],
            hail:{speaker:'Iona Vale, ferry Quiet Ash',text:'Is it gone? Good. I could hear its pilot the whole time. He was enjoying himself.',systemId:'new_harbor'}}
        ],
        objective:{type:'escort',group:'quiet-ash',systemId:'new_harbor',destination:landmarkPoint('new_harbor','gate',{up:80,along:-458.2}),radius:220,minSurvivors:1},
        timeout:360,onSuccess:'crossing',onFailure:'ferryLost'
      },
      crossing:{
        title:'Follow Quiet Ash to Tau Ceti',
        text:'The ferry enters the booked crossing to Tau Ceti. Follow it through the gate and meet its arrival at the marked rendezvous.',
        hails:[{id:'talia',speaker:'Talia Winters, by relay from Babylon 5',text:'Captain, Talia Winters. Iona’s last message asked twice whether you were still behind her. She didn’t say she was frightened. She didn’t have to. Stay close until she’s ashore.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        enter:[{type:'transit',group:'quiet-ash',systemId:'wayfarer',returnPortId:'wayfarer-port',position:landmarkPoint('wayfarer','gate',{across:325,up:112,along:-1011.6}),route:{destination:landmarkPoint('wayfarer','wayfarer-port',{across:175,up:112,along:156})}}],
        objective:{type:'travel',systemId:'wayfarer',position:landmarkPoint('wayfarer','gate',{across:325,up:112,along:-1011.6}),radius:700},
        onSuccess:'arrive'
      },
      arrive:{
        title:'Dock at Cutter Anchorage',
        text:'Quiet Ash heads for its berth. Dock at Cutter Anchorage in Tau Ceti to see Iona ashore.',
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        branches:[{when:{flag:'ch1.ionaRegistered',equals:true},next:'ashore',effects:[flag('ch1.ionaFate','registered'),credits(80)]},
          {when:{flag:'ch1.ionaRegistered',equals:false},next:'ashore',effects:[flag('ch1.ionaFate','free'),credits(40)]}],
        onSuccess:'ashore'
      },
      ashore:{
        title:'Iona steps off',at:at('wayfarer','wayfarer-port'),
        text:'Iona steps off at Cutter Anchorage. The harbor clerk is ready to settle the ferry charter.',
        voices:[{speaker:'Iona Vale',text:'I signed at the liaison’s desk. They have my address and my employer now. If I change either one, I have to tell them.',when:{flag:'ch1.ionaFate',equals:'registered'}},
          {speaker:'Iona Vale',text:'The packet’s still sealed. Maybe I’ll open it next year. Maybe I’ll use it to level a table. Thank you, Captain.',when:{flag:'ch1.ionaFate',equals:'free'}}],
        enter:[reputation('civilian',1)],
        objective:{type:'choice',systemId:'wayfarer'},
        choices:[continueTo('homeward','success','Collect the ferry pay','Collect your pay at Cutter Anchorage. Your next lead is back at Babylon 5.',{
          effects:[flag('ch1.mordenPending',true)],epilogue:'Quiet Ash delivered Iona to Tau Ceti. The ferry charter is settled.'})]
      },
      ferryLost:{
        title:'Quiet Ash’s crossing is off',
        text:'Quiet Ash did not complete the lane escort. Iona never checked in at Cutter Anchorage. Talia asks you to forward the last position you had for the ferry.',
        enter:[flag('ch1.ionaFate','ferry-failed')],
        objective:{type:'choice'},
        choices:[continueTo('homewardAlone','failure','Close the ferry charter','No ferry pay. Your next lead is back at Babylon 5.',{
          effects:[flag('ch1.mordenPending',true)],epilogue:'Quiet Ash’s charter ended short of Tau Ceti. Iona’s whereabouts are unconfirmed.'})]
      }
    }
  },
  {
    id:'ch1-chrysalis',version:16,kind:'campaign',chapter:1,resolutionYear:2259,
    canon:{event:'Morden asks his question; on the night President Santiago dies, station comms are jammed by devices hidden in cargo, Garibaldi is shot in the back, Delenn enters the chrysalis, and Kosh speaks to Sinclair',episode:'Signs and Portents; Chrysalis',year:2258},
    title:'1.3 · Chrysalis',
    contact:{name:'Michael Garibaldi',role:'Babylon 5 chief of security',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Michael Garibaldi',approach:'person'},
    premise:'A jammer has cut Babylon 5’s channel to Earthforce One, the Earth President’s ship. Garibaldi suspects it came in through cargo, and the original shipping record is at Tau Ceti.',
    brief:{job:'Fetch an authenticated customs record from Tomas Rusk at Tau Ceti and bring it back to Babylon 5 by hand.',success:'The record reaches Babylon 5.',failure:'The record is seized or lost on the way.',
      risks:['cargo-inspection','legal-exposure','lasting-choices','faction-standing']},
    stakes:'Two jumps out and two back with one hold unit. A customs scan can take the record. 260 cr for each eligible pilot on success. The year turns when it ends.',
    requirements:{resolved:['ch1-mind-war'],minYear:2258,maxYear:2258},
    start:'opening',
    rewards:{credits:260,failureCredits:0},
    nodes:{
      opening:{
        title:'Back on Babylon 5',
        text:'Garibaldi is waiting in the security office.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        branches:[{when:{flag:'ch1.mordenPending',equals:true},next:'question'}],
        onSuccess:'jammed'
      },
      question:{
        title:'A man in a dark suit',at:at('epsilon','station'),
        departLine:'Morden doesn’t turn on his stool as you rise. “Of course. You’re busy. I’m here most evenings, if an answer comes to you.”',
        text:'On your way to the security office, a man in a dark suit raises his glass to you from a bar in the Zócalo, the station’s market, and nods at the empty stool beside him.',
        voices:[{speaker:'Morden',when:{not:soldToMorden},text:'Sit, please. I’ve heard your name twice this week. That’s twice more than most pilots manage. So I’m curious. What do you want?'},
          {speaker:'Morden',when:soldToMorden,text:'Captain. Sit, please. You’ve been so helpful to me, and I’ve only ever paid you. That hardly seems fair. What do you want?'}],
        objective:{type:'choice'},
        choices:[
          {id:'want',label:'Tell him what you want',pull:'ambition',consequence:'“Now that’s an answer.” He slides a card across the bar. There’s no name on it. Whoever he works for now knows what to offer you.',
            next:'jammed',effects:[flag('ch1.mordenAnswer','want'),flag('ch1.mordenPending',false),remember('canon_morden')]},
          {id:'duty',label:'“To do my job.”',pull:'order',consequence:'You give him nothing to work with. “Everyone says that the first time.” He pays for both drinks and leaves.',
            next:'jammed',effects:[flag('ch1.mordenAnswer','duty'),flag('ch1.mordenPending',false),remember('canon_morden','-')]},
          // Word of mouth: the captain still answers “my job”, so every later line that reads `ch1.mordenAnswer` stays true.
          {id:'lastPilot',label:'“Just my job. How’s the last pilot you asked?”',pull:'order',
            when:{word:'missing-pilot'},requirement:'Someone at Cutter Anchorage in Tau Ceti has heard about a man like this. You can leave and come back.',
            consequence:'You never said it was a woman. “I do hope she’s well. She knew exactly what she wanted.” He pays for both drinks, wishes you a safe flight and means it, as far as you can tell.',
            next:'jammed',effects:[flag('ch1.mordenAnswer','duty'),flag('ch1.mordenAsked',true),flag('ch1.mordenPending',false),remember('canon_morden','-')]}
        ]
      },
      jammed:{
        title:'Every screen shows static',at:at('epsilon','station'),
        departLine:'Garibaldi catches your arm at the office door. “And don’t stop for a drink on the way. Somebody wanted this station deaf tonight. I want to know who.”',
        text:'Every screen in Garibaldi’s office shows static.\n\nGaribaldi: “Somebody’s jamming the channel we use for Earthforce One. That’s the President’s ship, and he’s on it. My money says the hardware came aboard in a crate, and the crate came through Tau Ceti customs. There’s a stamped record in a drawer out there. Guy named Tomas Rusk. I want the original. A copy won’t show me whose hand signed it.”',
        objective:{type:'choice'},
        choices:[continueTo('go','fetch','On my way','Fly to Tau Ceti and find Tomas Rusk at Cutter Anchorage.')]
      },
      fetch:{
        title:'Find Rusk at Tau Ceti',
        text:'Fly to Tau Ceti, two jumps out, and dock at Cutter Anchorage. The customs office is down the corridor from the berths.',
        hails:[{id:'relay-lost',speaker:'Epsilon flight control',text:'All outbound traffic, Babylon 5 flight control. Relay to Earthforce One is down. Hold all Earth-channel traffic until further notice.',systemId:'epsilon',trigger:{kind:'presence'}}],
        // The first glimpse of the Shadows (Signs and Portents, late 2258): an unknown ship crosses far off the outbound lane and leaves.
        // Canon and untouchable: invulnerable, unarmed in role, bound to no group; an independent `departs` route removes it at its end.
        enter:[{type:'spawn',group:'shadow-glimpse',systemId:'epsilon',position:landmarkPoint('epsilon','surface',{across:-370,up:2704,along:-2530}),ships:[{hullId:'shadow-vessel',name:'Unknown contact',role:'set-piece',invulnerable:true}],route:{destination:landmarkPoint('epsilon','surface',{across:130,up:3004,along:1070}),speed:60,independent:true,departs:true},hostile:false,formation:'loose'}],
        events:[{id:'glimpse',after:15,trigger:{kind:'proximity',group:'shadow-glimpse',distance:4500},effects:[flag('ch1.shadowGlimpse',true)],
          hail:{speaker:'Epsilon flight control',text:'Outbound courier, we had a contact abeam of you just now. No transponder. It’s off our scope already. Probably the interference. Carry on.',systemId:'epsilon'},
          beat:{focus:'shadow-glimpse',seconds:5,cue:'critical',line:null}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'rusk'
      },
      rusk:{
        title:'The man who stamped the crates',
        text:'Tomas Rusk turns his wedding ring with his thumb while you check the seal on the record.\n\nRusk: “I stamped those crates. I didn’t open them. Nobody opens them, we clear forty a shift.” He looks at the door. “If your security chief is right, somebody’s going to come asking for the man who stamped them. So take me with you. Or walk me down to the Earthforce post at the end of the corridor, and I’ll tell them everything I know. Which is nothing.”',
        enter:[cargo('rusk-record','Authenticated customs record',{quantity:0,contraband:true,inspection:'patrol'})],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (owner-approved audit 2026-11-28): handing a witness to Clark's Earthforce on the night of the oath
          // serves the Shadows' camp (◆, with a witness bounty); keeping him for Garibaldi's investigation serves the Vorlons' camp (◇).
          {id:'turnover',label:'Turn him over to Earthforce',pull:'ambition',
            consequence:'Earthforce, Earth’s military, holds Rusk as a material witness and pays you a 90 cr bounty. His statement goes up their chain, and nobody tells you who reads it tonight. You still carry the record.',
            next:'blackout',effects:[flag('ch1.ruskHidden',false),credits(90),remember('tomas_rusk')]},
          {id:'hide',label:'Hide him aboard',pull:'order',
            consequence:'Rusk rides in your hold with the record: a witness kept for Garibaldi, who will want the man who stamped those crates. Until then Ketra Voss, a black-market fixer, keeps him out of sight in Down Below, the station’s slums, and you may trade at her black market there. Earthforce takes a dim view of hiding witnesses.',
            next:'blackout',effects:[flag('ch1.ruskHidden',true),reputation('earth',-1),remember('tomas_rusk'),{type:'access',stationId:'epsilon',zone:'downBelow',grant:true},remember('down_below_fixer')]}
        ]
      },
      blackout:{
        title:'Backup lane beacon',music:'tension',
        text:'Jump back to Epsilon. Flight control is trying to reach Earthforce One through the interference. Fly to the marked backup lane beacon for a clear berth call before continuing to Babylon 5.',
        hails:[
          {id:'wayfarer-dark',speaker:'Tau Ceti traffic control',text:'Courier, Tau Ceti traffic. Nothing from Babylon 5 in an hour, and every Earth band is static. You’re cleared to jump. Good luck out there.',systemId:'wayfarer',trigger:{kind:'presence'}},
          {id:'lost-channel',speaker:'Epsilon flight control',text:'Earthforce One, this is Babylon 5. We are still trying your channel. Please acknowledge.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'waiting-freighter',speaker:'Freighter Lantern',text:'Flight control, Lantern. Our berth call cut out mid-sentence. We’re holding clear of the lane until somebody answers.',systemId:'epsilon',trigger:{kind:'proximity',group:'blackout-freighter',distance:900}}
        ],
        enter:[{type:'spawn',group:'blackout-freighter',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:800,up:80,along:1900}),ships:[{hullId:'cargo',name:'Freighter Lantern',role:'freighter'}],route:{destination:landmarkPoint('epsilon','station',{across:850,up:80,along:1500}),speed:40,independent:true},hostile:false,formation:'loose'}],
        objective:{type:'travel',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:850,up:100,along:2200}),radius:180},onSuccess:'home'
      },
      home:{
        title:'Past the customs cutter',
        hails:[
          {id:'news',speaker:'Epsilon flight control',text:'Bulletin: Earthforce One is lost. President Santiago is dead. All inbound traffic stand by for inspection.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'customs-order',speaker:'Earth customs cutter',text:'Inbound traffic, this is customs. We are scanning vessels on the station approach. Keep clear until called.',systemId:'epsilon',trigger:{kind:'proximity',group:'customs-cutter',distance:1900}},
          {id:'rusk-aboard',speaker:'Tomas Rusk, aboard the courier',text:'Captain, that’s a customs cutter. If they look in the hold, I’m on the same report as those crates. Please. Go wide.',systemId:'epsilon',trigger:{kind:'proximity',group:'customs-cutter',distance:1600},when:{flag:'ch1.ruskHidden',equals:true}},
          {id:'closing',speaker:'Earth customs cutter',text:'Vessel on approach, you are closing on our scan range. Turn away or stand by to be scanned.',systemId:'epsilon',trigger:{kind:'scanWarning',group:'customs-cutter'}}
        ],
        text:'The backup beacon carries the news. Earthforce One is gone. President Santiago is dead.\n\nA customs cutter is checking the approach to Babylon 5. The sealed original is restricted, whichever arrangement you made with Rusk. Stay wide on the backup beacon’s side of the marked scan ring, then turn toward the station and dock with the record.',
        alert:'Keep moving. A completed scan seizes the record.',
        enter:[{type:'spawn',group:'customs-cutter',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{across:-800,up:40,along:860}),ships:[{hullId:'starfury',name:'Earth customs cutter',role:'customs-checkpoint',faction:'earth',stock:0,credits:0}],hostile:false,formation:'loose'}],
        objective:{type:'smuggle',cargo:'rusk-record',systemId:'epsilon',portId:'station',mustAvoidDetection:true,detectorGroup:'customs-cutter',detectionRadius:420,scannerLabel:'customs cutter'},
        onSuccess:'bar',onFailure:'seized'
      },
      bar:{
        title:'The oath on the bar screen',at:at('epsilon','station'),
        departLine:'As you push back your stool, Kosh’s encounter suit turns a few degrees toward you. You sit back down.',
        text:'You take a stool in a station bar to wait for Garibaldi. Commander Sinclair stands alone at the counter, watching the screen: Vice President Clark, one hand raised, taking the oath of office.\n\nThe doors open. Kosh, the Vorlon ambassador, glides between the tables in the encounter suit nobody has ever seen him out of, and stops beside Sinclair.\n\nKosh: “And so it begins.”\n\nSinclair is gone before his glass stops rocking. Somebody turns the screen down. Nobody turns it off.',
        voices:[{speaker:'A freighter pilot at the next table',text:'Anyone else see something past the outbound lane tonight? Black. No lights. Like a hole with edges.',when:{flag:'ch1.shadowGlimpse',equals:true}}],
        objective:{type:'choice'},
        choices:[continueTo('command','record','Take the record to Command','Garibaldi isn’t answering his link. Command will have to take it.')]
      },
      record:{
        title:'The record was for him',at:at('epsilon','station'),
        departLine:'Ivanova blocks the lift with one arm. “I’ve got my security chief in Medlab and a dead President on every screen. I am not losing that record too.”',
        text:'Garibaldi was shot in the back hours ago, before the news came in. Nobody saw who did it. He is in Medlab. The record in your hand was for him.\n\nIvanova: “The Commander’s with Delenn, the Minbari ambassador. Something’s happening to her, and nobody will tell me what. That seems to be the theme of the evening.” She holds out her hand. “Give me the record. It goes on file until Garibaldi wakes up.” A beat. “He’ll wake up.”',
        objective:{type:'choice'},
        choices:[
          {id:'whole',label:'Hand it over whole',pull:'order',consequence:'It goes to Commander Sinclair’s office, sealed. When the investigation comes, it is there, and you have kept nothing back.',
            next:'success',effects:[flag('ch1.ruskRecord','whole'),reputation('civilian',2),remember('canon_ivanova')],
            epilogue:'Command has the stamped record of how the suspect crates came aboard, sealed and complete. The year turns: 2259.'},
          {id:'copy',label:'Keep a confidential copy first',pull:'ambition',consequence:'You hand over the original and keep a private copy, in case you ever need to bargain with Earthforce, or with whoever shipped the crates. If it leaks, Rusk’s signature leads straight to him.',
            next:'success',effects:[flag('ch1.ruskRecord','copy'),remember('tomas_rusk','-')],
            epilogue:'Command has the stamped record of how the suspect crates came aboard. Your private copy has Rusk’s name on it. The year turns: 2259.'},
          // Word of mouth: still a kept copy for every later chapter (`ch1.ruskRecord`); `ch1.ruskShift` says his name is not on it.
          {id:'shift',label:'Keep a copy with the shift number, not the name',pull:'ambition',
            when:{word:'customs-shift-number'},requirement:'Someone at Cutter Anchorage in Tau Ceti knows how to read a customs stamp. You can leave and come back.',
            consequence:'You hand over the original and keep every page but the signed one. It still proves the crates came through, so you can bargain with Earthforce, or with whoever shipped them. If it leaks, Rusk’s name isn’t there to find.',
            next:'success',effects:[flag('ch1.ruskRecord','copy'),flag('ch1.ruskShift',true),remember('tomas_rusk')],
            epilogue:'Command has the stamped record of how the suspect crates came aboard. Your private copy has a shift number on it and no name. The year turns: 2259.'}
        ]
      },
      seized:{
        title:'The record did not reach Command',
        text:'The original is no longer in your custody. Command cannot put its seal or signature into evidence.',
        objective:{type:'choice'},
        choices:[continueTo('reportSeizure','failure','Report the missing record','No courier fee. Reporting closes the job and turns the year.',{epilogue:'Command has no record of how the crates came aboard. Every question about them now goes to Tomas Rusk, who stamped them and never looked inside. The year turns: 2259.'})]
      }
    }
  },
  {
    id:'side-foundry',version:8,kind:'arc',chapter:1,
    canon:{event:'Epsilon III shakes and its instruments report things they should not during the Great Machine crisis',episode:'A Voice in the Wilderness',year:2258},
    title:'A foundry with an empty bin',
    contact:{name:'Oren Pell',role:'Kilo foundry foreman',systemId:'epsilon',portId:'surface'},
    offer:{systemId:'epsilon',portId:'surface',by:'Oren Pell',approach:'bar'},
    premise:'The ground under Weather Station Kilo has been shaking all week and half the supply runs turned back. Oren Pell has a repair crew and nothing to cast.',
    brief:{job:'Fill Kilo’s foundry bin with tungsten concentrate mined at the Vega vein. A market will sell it too, at a market’s price.',success:'Two units of tungsten concentrate reach Kilo.',failure:'The order lapses after 30 minutes of flight time.',risks:['time-pressure','lasting-choices']},
    stakes:'Two units of tungsten concentrate, mined at the Vega vein. Bought ore costs more than the fee. 70 cr on success.',
    requirements:{resolved:['ch1-firing-line'],minYear:2258},
    start:'bin',
    rewards:{credits:70,failureCredits:0},
    nodes:{
      bin:{
        title:'An empty bin big enough to park in',at:at('epsilon','surface'),
        departLine:'Oren Pell bangs a fist on the empty bin as you turn away. It rings. “Hear that? That’s what my crew’s been casting all week.”',
        text:'Oren Pell sets a cracked bearing on the rim of an empty bin big enough to park in. “Off the freight lift. Ground’s been shaking all week and the lift doesn’t like it. I’ve got a crew who can cast a new one and nothing to cast it from. Half the supply runs turned back at the first tremor.” He shrugs. “Posted rate. It’s not much. It’s what they give me.”',
        objective:{type:'choice'},
        choices:[continueTo('fill','mine','I’ll fill it','Bring two units of tungsten concentrate to Kilo. The Vega vein has it. A market has it too, for more than Oren pays.')]
      },
      mine:{
        title:'Bring two units of tungsten concentrate',
        text:'Mine tungsten concentrate at the Vega asteroid vein in Vega, two jumps out. That is the job Oren is paying for. A market will sell it too, at a market’s price, which costs more than his fee. Bring two units to Weather Station Kilo and dock.',
        alert:'Oren needs the ore within 30 minutes of flight time, or the order lapses.',
        hails:[{id:'tremor',speaker:'Epsilon flight control',text:'Kilo, C&C. Another tremor planetside. Survey team says it’s coming from deeper than anything down there should go.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'supply',commodityId:'tungsten-concentrate',quantity:2,systemId:'epsilon',portId:'surface'},
        timeout:1800,onSuccess:'price',onFailure:'lapsed'
      },
      lapsed:{
        title:'The order lapsed',
        text:'The window closed before two units reached Kilo.',
        objective:{type:'choice'},
        choices:[continueTo('close','failure','Tell Oren','No fee.',{epilogue:'The order lapsed. Oren found ore somewhere else, and remembers that he had to.'})]
      },
      price:{
        title:'The third quake today',at:at('epsilon','surface'),
        departLine:'Nessa Boyd leans out of the receiving office as you pass. “Captain? I can’t hold that ore past shift change. Oren or the broker. Pick one.”',
        text:'The mess shakes. Coffee walks across the table, and nobody reaches for it.\n\nYour ore is in Kilo’s receiving bay, reserved under your name. A broker on the channel has heard about it and offers an 80 cr premium.\n\nNessa Boyd, at the receiver: “Oren’s been down here twice asking. I can send it to him now. Or it goes to the broker, and Oren buys it off him tomorrow for more. Your name’s on it, Captain.”',
        objective:{type:'choice'},
        choices:[
          {id:'posted',label:'Supply the foundry at the posted rate',pull:'order',consequence:'The bin fills and the crew casts by evening. You are paid the posted 70 cr.',
            next:'success',effects:[flag('side.foundry','posted'),reputation('civilian',1),remember('oren_pell')],epilogue:'Kilo’s foundry is lit.'},
          {id:'shortage',label:'Direct the ore to the broker',pull:'ambition',consequence:'You are paid 80 cr on top of the posted 70. The broker takes the ore, and Oren Pell has to buy it back the next day at the broker’s price.',
            next:'success',effects:[flag('side.foundry','shortage'),credits(80),remember('oren_pell','-')],epilogue:'Kilo’s foundry is lit, a day late.'}
        ]
      }
    }
  },
  {
    id:'side-elder',version:9,kind:'arc',chapter:1,
    canon:{event:'Narn-Centauri tension on Babylon 5 after the Ragesh raid, with G’Kar as Narn ambassador',episode:'Midnight on the Firing Line',year:2258},
    title:'What an elder owes',
    contact:{name:'Kessa Dorn',role:'Cutter dispatcher',systemId:'wayfarer',portId:'wayfarer-port'},
    offer:{systemId:'wayfarer',portId:'wayfarer-port',by:'Kessa Dorn',approach:'person'},
    premise:'Ta’Ren’s Narn observance in Babylon 5’s Blue Sector needs a living G’Quan Eth plant. Kessa has one at Tau Ceti and needs a pilot with Blue Sector access to deliver it.',
    brief:{job:'Bring a living G’Quan Eth plant from Tau Ceti for a Narn observance.',success:'The plant arrives alive at Babylon 5.',failure:'The plant is lost on the way.',risks:['armed-opposition','lasting-choices','faction-standing']},
    stakes:'One cargo hold unit, two jumps to Babylon 5. 130 cr on success, a basic Narn purchase licence and Narn regard.',
    requirements:{resolved:['ch1-firing-line'],access:{stationId:'epsilon',zone:'blue'},minYear:2258},
    start:'passage',
    rewards:{credits:130,failureCredits:0,licenses:[{vendor:'narn',level:2}]},
    nodes:{
      passage:{
        title:'Three workers and a plant',at:at('wayfarer','wayfarer-port'),
        text:'Kessa Dorn hands you a sealed planter with something small and green inside. “G’Quan Eth. The Narn who follow G’Quan, their prophet, can’t hold their holy day without one. Living, which is the hard part. Ta’Ren wants it for an observance in Babylon 5’s Blue Sector, and Blue Sector won’t let me past the lift. You they will.” She lowers her voice. “His custom says the ship carries the offering and nothing else. Cleared hold. No paying passengers.”\n\nThree Narn kitchen workers at Cutter Anchorage ask to ride home. They haven’t been paid. Ta’Ren’s niece Ves’Tara offers to pay their 60 cr passage. “I can pay their seats. I can’t find them another ship. There isn’t one before next week.”',
        enter:[cargo('gquan-eth','Living G’Quan Eth plant')],
        objective:{type:'choice'},
        choices:[
          {id:'custom',label:'Carry the offering by Narn custom',pull:'order',consequence:'The plant travels alone in a cleared hold, as Ta’Ren’s custom asks. The three workers wait a week for another ship.',
            next:'home',effects:[flag('side.elder','custom'),remember('taren')]},
          {id:'passage',label:'Sell passage on the same run',pull:'ambition',consequence:'The workers ride home beside the plant, against Ta’Ren’s custom. Ves’Tara pays you 60 cr for their passage.',
            next:'home',effects:[flag('side.elder','passage'),credits(60),remember('vestara')]}
        ]
      },
      home:{
        title:'Bring the plant to Babylon 5',
        hails:[
          // The fork answers back at undock in Tau Ceti.
          {id:'custom-sealed',speaker:'Kessa Dorn, Cutter Anchorage dispatch',text:'Hold’s cleared and sealed. When Ta’Ren asks if anyone rode with the G’Quan Eth, you can tell him no.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'side.elder',equals:'custom'}},
          {id:'passage-aboard',speaker:'Narn kitchen worker, aboard',text:'Captain. We’ve never shared a hold with a G’Quan Eth. My mother would have had words about it. We’ll keep quiet back here.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'side.elder',equals:'passage'}},
          {id:'opportunist',speaker:'Epsilon traffic control',text:'Civilian, Epsilon traffic. Unregistered ship loitering inside the gate. It’s been tailing small cargo all shift. Watch yourself.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'passage-worry',speaker:'Narn kitchen worker, aboard',text:'Captain, that ship has been behind us since the gate. Is it the plant it wants, or us?',systemId:'epsilon',trigger:{kind:'proximity',group:'opportunist',distance:900},when:{flag:'side.elder',equals:'passage'}}
        ],
        text:'Carry the plant to Babylon 5 and dock. Keep it alive.',
        alert:'If the plant is lost, the observance is held without it.',
        enter:[{type:'spawn',group:'opportunist',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:400,up:60,along:-1562.7}),ships:[{hullId:'salt-jackal',name:'Opportunist',role:'attacker'}],hostile:true,formation:'loose'}],
        objective:{type:'deliver',cargo:'gquan-eth',systemId:'epsilon',portId:'station'},
        onSuccess:'rite',onFailure:'lost'
      },
      rite:{
        title:'It lives',
        text:'Ta’Ren lifts the planter in both hands and turns it to the light. “It lives.” He sets it down and looks at you for the first time. “Good. Sit. The observance is long, and nobody leaves early.”',
        voices:[{speaker:'Ves’Tara',text:'I told my uncle why we shared the ship. You know what he said? “Bring me their names. I’ll write all three beside mine.”',when:{flag:'side.elder',equals:'passage'}},
          {speaker:"G'Kar, Narn ambassador",text:'Ah. The pilot who sells Narn logs to the Centauri. Ta’Ren, I hope you are paying in advance.',when:{all:[{flag:'ch1.raiderLog',equals:'londo'},{not:{yearAtLeast:2260}},{not:{flag:'canon.narnSurrender',equals:true}}]}}],
        enter:[reputation('narn',2)],
        objective:{type:'choice'},
        choices:[continueTo('observe','success','Stay for the observance','The observance is held in the Blue Sector, with the plant.',{epilogue:'The observance is held in the Blue Sector, with the plant.'})]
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
