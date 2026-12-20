// P5 chapter 5 (2262 · The Wheel of Fire): the last chapter, re-planned on Season 5 (docs/plans/chapters/ch5-season5.md, accepted by the
// owner 2026-12-05; design cards in docs/missions/ch5/). Four story missions:
//   5.1 A Tragedy of Telepaths turns the year and founds the Alliance;
//   5.2 The Ragged Edge: Garibaldi and G'Kar in Drazi space, the first crewless raiders and the shrouded dark ship (the finale's lesson);
//   5.3 Movements of Fire and Shadow: the courier, the pod, Vir home through the blockade;
//   5.4 The Fall of Centauri Prime, the chapter and campaign finale: the crewless line over a burning Centauri Prime, the dark ship in the
//       moon's shadow, the President's descent and Londo's crowning; then the coda (the departures, the escort to Minbar, Delenn's slate,
//       the last fork and the 2281 frames), moved here from the retired 'Objects at Rest' with the same node ids, choice ids and flag.
// Side story S8, A place at the remembrance.
//
// Engine: timed events `trigger:{kind:'elapsed'}`, `groupDeparted`, `bodyStrike`; ch4 designation, battle, cripple, ward and hailBurst;
// ch5 items C1 `shrouded` (mission-shroud.mjs), C2 `withdrawAt` (mission-withdraw.mjs), C3 the `down` objective and the `resolved`
// predicate, C4 the covered ward without a cripple. The dark ship is never destroyed: it withdraws, and the crewless line dies with it.
// Voices are capped at three per node, so each ledger page that has more than three flag variants is two Continue nodes (the
// slate's left and right side: pageX and pageXMore).
import {gateArrival,gatePoint,gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';

// Chapter 5 follows chapter 4's finale.
const chapterFourFinale='ch4-endgame';

const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
const psi=(amount,reason)=>({type:'psiHeat',amount,reason});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const is=(key,value)=>({flag:key,equals:value});
const timed=(id,after,systemId,speaker,text,effects=[])=>({id,after,trigger:{kind:'elapsed'},effects,hail:{speaker,text,systemId}});

// Former Shadow-sworn pilots (4.3 obeyed on a 3.3 Shadow route): the hooded figure at the port, and Sorel's message if he lived.
const shadowSworn={all:[is('ch4.patronAnswer','obeyed'),{any:[is('ch3.patronRoute','delivered'),is('ch3.patronRoute','turned')]}]};
const sorelLived={all:[shadowSworn,{not:is('ch3.blackGlassLost',true)}]};
const sorelNote={speaker:'Hadrik Sorel, by message',text:'Saw the courier report. Somebody’s still using the old toys. Not me. I wanted you to know that.',when:sorelLived};
const wayfarerGate=gateArrival('wayfarer'),cutterApproach=landmarkPoint('wayfarer','wayfarer-port');
// The Epsilon flight sweeps the departure lane; a second flight waits on the inbound side of the Tau Ceti gate.
const blackOmegaFlight=(group,systemId,position,count,tier)=>({type:'spawn',group,systemId,position,
  ships:[{hullId:'psi-starfury',name:'Black Omega Lightning',role:'attacker',count,faction:'earth',tier}],hostile:true,awake:true,formation:'loose'});
const pursuitFighters=['departure-flight','hounds'];
const endPatrol=[{type:'ceaseFire',groups:['departure-flight']},{type:'release',groups:['departure-flight'],depart:true}];
const breakOffPursuit=[{type:'ceaseFire',groups:[...pursuitFighters,'pursuit-carrier']},
  {type:'release',groups:['departure-flight'],depart:true},
  {type:'release',groups:['hounds'],depart:true,recoverGroup:'pursuit-carrier'}];
const blockadeLine=[-75,32,1900];
// Hostile placement (mission-pacing.test.mjs): 1.5-3 km from the system's gate and at least 800 m from where the pilot starts the node.
const nearGate=(systemId,[dx,dy,dz])=>{const [x,y,z]=gatePoint(systemId);return [Math.round(x+dx),Math.round(y+dy),Math.round(z+dz)];};
// The new Emperor and the withdrawal from the Alliance are 5.4's (crowning); 5.3 ends with the guns still firing.
const centauriNews='Whatever was steering those ships wasn’t Centauri. Centauri Prime is paying anyway, and the guns haven’t stopped.';
// The farewell flight: 7.5 km at 100 m/s (80 before the ship speed scale), far below what a White Star can do, so every spoken line is heard before she jumps.
const farewellRendezvous=landmarkPoint('epsilon','gate',{across:7154,up:300,along:-962}),farewellSpeed=80;

// ---------------- 5.2 The Ragged Edge (Zagros) and 5.4 The Fall of Centauri Prime: authored battle sites ----------------
// Registered in mission-pacing.test.mjs like chapter 4's stagingLine: the convoy fight 2-9 km past the Zagros gate, and the orbital battle
// above Centauri Prime's gate-side limb, with the dark ship in the shadow of the moon (system-bodies.json `centauri_prime-moon`; the star's
// light runs along (0.224, -0.366, -0.903), so the shadow falls from the moon toward the battle).
// The raiders drop in 4 km beyond Green Ninth, outside their guns' reach, so the pilot sees them come and meets them short of her
// (at 1.6 km they opened fire as they arrived: first contact at 0 s and Green Ninth half gone before the pilot reached her).
export const zagrosRaid={systemId:'zagros',points:{convoy:landmarkPoint('zagros','gate',{up:40,along:2000}),raiders:landmarkPoint('zagros','gate',{across:-800,up:80,along:6000}),
  drones:landmarkPoint('zagros','gate',{across:700,up:120,along:6300}),dark:landmarkPoint('zagros','gate',{across:0,up:200,along:8800})}};
export const fallOrbit={systemId:'centauri_prime',points:{
  marker:landmarkPoint('centauri_prime','gate',{up:350,along:3000}),flagship:landmarkPoint('centauri_prime','gate',{across:200,up:350,along:2600}),
  fleet:landmarkPoint('centauri_prime','gate',{across:-300,up:400,along:3300}),bombardment:landmarkPoint('centauri_prime','gate',{across:-900,up:200,along:4400}),drazi:landmarkPoint('centauri_prime','gate',{across:-1500,up:150,along:4200}),
  // The enemy line rises 4 km or more beyond the marker, so the pilot sees it come (storyboard 2026-12-05: at 2.2 km they were in range, first contact at 1 s).
  crewless:landmarkPoint('centauri_prime','gate',{across:-500,up:500,along:7500}),raiders:landmarkPoint('centauri_prime','gate',{across:600,up:400,along:7900}),
  drones:landmarkPoint('centauri_prime','gate',{across:900,up:700,along:7300}),
  // The moon's shadow, 900 m off its surface; the later drone wings come out of the dark beside it ("wings from nothing").
  dark:[2980,3225,5850],wings:[3400,2700,5600],
  descent:landmarkPoint('centauri_prime','planet',{along:700})}};
const raiderShip=(name,count)=>({hullId:'vorchan',name,role:'attacker',count,faction:'centauri',tier:'standard'});
const droneWing=(name,count=3)=>[{hullId:'sentri',name,role:'attacker',count,faction:'centauri',tier:'green'}];
const darkShip=withdrawAt=>[{hullId:'dark-ship',name:'Unresolved contact',role:'attacker',shrouded:true,withdrawAt}];
const crippleAll=groups=>groups.map(group=>({type:'cripple',group,hullShown:.25}));
const brownNews='Brown Sector was fed. A few days later the news came: Brown Sector burned, and Byron was inside. Lochley’s terms are on the record, and so is everything else.';

// 5.1 Fork B is the same choice whoever is behind the strut: Sera (she fled the Corps, or was never met) or the cadet Jory Tamm.
// The choice flag records the attempt, including in old saves. Only a completed escort confirms Sera got out.
const ferryLost={all:[is('side.sera','fled'),{resolved:'side-missing'},{not:{completed:'side-missing'}}]};
const runawayChoices=contactId=>[
  {id:'hide',label:'Hide them aboard and run for the gate',pull:'order',consequence:'Two Corps Starfuries will come after you, and the Corps will remember your ship.',
    next:'run',effects:[flag('ch5.sera','hidden'),remember(contactId),psi(5,'You hid a runaway telepath from the Corps')]},
  {id:'handover',label:'Hand them to Bester for the Corps’ finder’s fee',pull:'ambition',consequence:'+120 cr. The Corps takes them back, for good. Bester will be gentle about it. That’s the worst part.',
    next:'handover',effects:[flag('ch5.sera','corps'),credits(120),remember('canon_bester'),psi(-2,'You handed a runaway telepath to the Corps')]},
  // Word of mouth (Mina Vale, Mokafa). Strange Relations (5x06): Lochley holds Byron's people back from Bester with a sixty-day quarantine rule.
  {id:'quarantine',label:'Ask Lochley to sign them into quarantine',pull:'order',consequence:'Lochley signs this runaway into quarantine today, and under Earth’s own law the Corps then has to wait sixty days. You fly them to the isolation ward at Tau Ceti, and nobody chases you. Bester will remember it. No fee.',
    when:{word:'sixty-days'},requirement:'The common stores keeper at Mokafa Station, where you loaded the food, knows how Lochley once sent the Corps home empty-handed. You can leave and come back.',
    next:'isolation',effects:[flag('ch5.sera','hidden'),flag('ch5.quarantine',true),remember(contactId),psi(2,'You used the quarantine rule against the Corps')]}
];
const besterKnows={speaker:'Bester',text:'And you’ve been carrying things for Mr. Byron. People do talk. Even when they don’t, I hear them.',when:{all:[is('ch5.byron','dossier'),{yearAtLeast:2262}]}};

// 5.3 the ledger of lives: Delenn's slate, read at the Red Sector dock desk. One page = one or two Continue nodes.
const page=(title,text,voices,next)=>({title,at:at('epsilon','station'),text,voices,objective:{type:'choice'},choices:[continueTo('turn',next,'Turn the page','The slate goes on.')]});
const frame=(title,text,voices,next,extra={})=>({title,at:at('epsilon','station'),text,...(voices&&{voices}),objective:{type:'choice'},choices:[continueTo('on',next,'Continue','The log goes on.',extra)]});

export const chapterFiveMissions=[
  {
    id:'ch5-tragedy',version:17,kind:'campaign',chapter:5,
    canon:{event:'Byron’s telepaths hold Brown Sector and ask for a homeworld; Bester returns and Lochley promises him custody of the renegades; Byron dies in Brown Sector days later',episode:'A Tragedy of Telepaths; Phoenix Rising',year:2262},
    title:'5.1 · A Tragedy of Telepaths',
    // Offered in the last days of 2261, before Lochley takes command, so the dock desk passes the lead on; Lochley speaks from `terms`,
    // after the year has turned (canon-speakers: Lochley 2262 only).
    contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
    premise:'Telepaths have sealed themselves into Brown Sector and asked for a world of their own. The station’s new commander wants them fed, and wants her terms delivered with the food. Mara Venn says Command asked for a civilian.',
    brief:{job:'Bring food from Mokafa to the people sealed in Brown Sector, with the station commander’s terms.',
      success:'The food reaches Brown Sector.',failure:'The food is lost.',
      risks:['psi-attention','armed-opposition','lasting-choices'],recommend:'Combat-ready ship with one free hold unit'},
    stakes:'One jump to Mokafa and back, and a delivery into Brown Sector. 950 cr for each eligible pilot on success. The year turns when you take the job.',
    requirements:{resolved:[chapterFourFinale],minYear:2261,maxYear:2262},
    start:'terms',
    rewards:{credits:950,failureCredits:0},
    nodes:{
      terms:{
        title:'Food, and my terms',at:at('epsilon','station'),
        // The year turns when the captain takes the job (decision F), so the 2261 side stories close at a moment the player chooses.
        enter:[{type:'year',value:2262},flag('canon.allianceFounded',true)],
        departLine:'Lochley is already on the next slate. “Mokafa, Captain. The food won’t load itself, and Byron won’t get any less stubborn.”',
        text:'The year turns: 2262. The Interstellar Alliance is founded on Babylon 5, and John Sheridan is its first President. Every screen in the Zócalo replays the recording from the liberation of Earth, Sheridan to the fleet: “For justice, for peace, for the future.”\n\nUp in Command, Captain Elizabeth Lochley doesn’t sit.\n\nLochley: “I’ve got sixty telepaths sealed in Brown Sector. They ran from the Psi Corps, they want a world of their own, and a man named Byron thinks starving them makes a point. I won’t let them starve. I won’t let them run my station either.” She pushes a slate across. “Food from Mokafa, and my terms. Both. Don’t lose either.”',
        voices:[{speaker:'Iona Vale, by message',text:'Heard you’re going into Brown Sector. Tell them some of us got out the hard way and lived.',when:is('ch1.ionaRegistered',false)},
          {speaker:'Iona Vale, by message',text:'I teach for the Corps now. Some days I’m not sure for whom.',when:is('ch1.ionaRegistered',true)}],
        objective:{type:'choice'},
        choices:[continueTo('take','food','Take the food and the terms','Fly to Mokafa for the food.')]
      },
      food:{
        title:'Food from Mokafa',
        text:'Fly to Mokafa, one jump, and dock. A crate of preserved food is waiting at the receiving berth.',
        objective:{type:'dock',systemId:'copper_exchange',portId:'copper_exchange-port'},
        onSuccess:'loaded'
      },
      loaded:{
        title:'Food aboard',at:at('copper_exchange','copper_exchange-port'),
        requirePresence:true,
        text:'Mokafa’s dock crew checks the crate’s seal and signs off on the load. The preserved food is aboard and ready for Babylon 5.',
        enter:[cargo('brown-food','Preserved food for Brown Sector')],
        voices:[{speaker:'Nella Orr',text:'The extra packs are at the bottom. They’re not on the slate. Don’t thank me.',when:is('side.missing','fixer')},
          {speaker:'Nella Orr',text:'One crate. As listed.',when:is('side.missing','liaison')},
          {speaker:'Lochley, by message from Babylon 5',text:'Byron’s people are still barricaded in Brown Sector. Now they’re talking hunger strike. Bring the crate straight back, Captain. I’ll have Security meet you at the dock.',when:{yearAtLeast:2262}}],
        objective:{type:'choice'},
        choices:[continueTo('depart','brown','Leave for Babylon 5','Deliver the food to Babylon 5.')]
      },
      brown:{
        title:'Into Brown Sector',
        text:'The crate is aboard. Fly it back to Babylon 5 and dock. Station security will walk you through the seal into Brown Sector.',
        alert:'If the food is lost, Brown Sector goes hungry.',
        objective:{type:'deliver',cargo:'brown-food',systemId:'epsilon',portId:'station'},
        onSuccess:'byron',onFailure:'hungry'
      },
      byron:{
        title:'Brown Sector',at:at('epsilon','station'),
        departLine:'Byron doesn’t move from the corridor. “Carry it or leave it, Captain. Only choose before the Corps arrives. They have always been so good at choosing for us.”',
        text:'Security walks you through the seal. The corridor is quiet in a way that feels listened to. A man in a long coat takes the crate without counting it.\n\nByron: “Thank you for the food. Your Captain’s terms are that we open the doors, come out unarmed, and nobody is charged. Tell her they are generous, and that we decline them. Generosity is easy for those who have never had to hide.” He holds out a data crystal. “What the Corps did to us, in its own hand. Put it somewhere they can’t reach. Someone should remember us as we were.”\n\nLyta Alexander, behind him: “If you carry it, they’ll know who carried it.”',
        voices:[{speaker:'Byron',text:'You have something like it already, I’m told: the sleepers’ names, kept from the Corps. Then you know what these weigh.',when:{all:[is('ch3.manifest','kept'),{yearAtLeast:2262}]}},
          // The woman from the Earthforce destroyer's spine (4.3 pod fork).
          {speaker:'Byron',text:'One of ours came out of an Earthforce destroyer’s spine. She says a captain brought her to a doctor instead of a badge. Thank you for that.',when:{all:[is('ch4.darkness','franklin'),{yearAtLeast:2262}]}},
          {speaker:'Lyta Alexander',text:'The woman from the destroyer is back in a Corps uniform. Byron won’t say your name in here.',when:{all:[is('ch4.darkness','corps'),{yearAtLeast:2262}]}}],
        objective:{type:'choice'},
        choices:[
          {id:'dossier',label:'Carry the dossier off-station',pull:'order',consequence:'The crystal rides in your hold, out of the Corps’ reach. The Corps will notice.',
            next:'bay',effects:[flag('ch5.byron','dossier'),remember('canon_lyta'),psi(3,'You carried Byron’s dossier off the station')]},
          {id:'terms',label:'Leave the crystal, take Lochley his answer and collect her courier fee',pull:'ambition',consequence:'+150 cr. Byron’s refusal goes on the record, so Lochley can show that she offered him a way out. The crystal stays in Brown Sector.',
            next:'bay',effects:[flag('ch5.byron','terms'),credits(150),remember('canon_lochley')]}
        ]
      },
      bay:{
        title:'Back to the docking bay',
        text:'Security walks you back to your berth, the long way. A man in a black uniform is waiting by the cargo lift and doesn’t pretend he isn’t watching.',
        objective:{type:'wait',seconds:10},
        branches:[{when:{any:[is('side.sera','lawful'),ferryLost]},next:'cadet'}],
        onSuccess:'runaway'
      },
      runaway:{
        title:'Behind the landing strut',at:at('epsilon','station'),
        departLine:'Bester hasn’t moved. “Take your time, Captain. She isn’t going anywhere. Neither, I think, are you.”',
        text:'A young woman is crouched behind your landing strut in shift-worker overalls, one sleeve torn. She gives her name before you ask: Sera.\n\nSera: “The ones with weapons aren’t us. The Corps won’t care. Please.”\n\nAcross the bay a man in black gloves is chatting with security, in no hurry. Alfred Bester hunts runaway telepaths for the Psi Corps. He strolls over.\n\nBester: “Captain. You’ve a passenger you weren’t expecting. I’ll take her from here. Captain Lochley and I have an arrangement.”',
        voices:[{speaker:'Sera',text:'You got me out once already. I didn’t think I’d need it twice.',when:is('side.sera','fled')},besterKnows],
        objective:{type:'choice'},
        choices:runawayChoices('sera_tal')
      },
      cadet:{
        title:'Behind the landing strut',at:at('epsilon','station'),
        departLine:'Bester hasn’t moved. “Take your time, Captain. The boy isn’t going anywhere. Neither, I think, are you.”',
        text:'A boy in a Corps cadet’s tunic is crouched behind your landing strut, one sleeve torn. His name tape says TAMM.\n\nJory Tamm: “I didn’t do anything. I was just in there. Please.”\n\nAcross the bay a man in black gloves is chatting with security, in no hurry. Alfred Bester hunts runaway telepaths for the Psi Corps.\n\nBester: “Captain. You’ve a passenger you weren’t expecting. I’ll take him from here. Captain Lochley and I have an arrangement.”',
        voices:[{speaker:'Sera, in Corps uniform behind Bester',text:'Hello, Captain. It’s better than it sounds. Mostly.',when:is('side.sera','lawful')},besterKnows],
        objective:{type:'choice'},
        choices:runawayChoices('jory_tamm')
      },
      run:{
        title:'Run for the gate',
        text:'Undock and break through the Black Omega flight to the Epsilon jumpgate. Take the gate course by New Harbor to Tau Ceti. Cutter Anchorage has agreed to take your passenger.',
        alert:'If you take more than three minutes to reach Tau Ceti, the Corps forces you to heave to.',
        hails:[{id:'lochley',speaker:'Captain Elizabeth Lochley, Babylon 5 command',text:'Captain, I did not authorise this, and I’ll be saying so, loudly, on the record. … Get through that gate.',systemId:'epsilon',trigger:{kind:'presence'}}],
        events:[{id:'black-omega',after:0,trigger:{kind:'elapsed',since:'flight'},
          effects:[blackOmegaFlight('departure-flight','epsilon',landmarkPoint('epsilon','gate',{across:450,up:135,along:-1700}),2,'veteran')],
          hail:{speaker:'Black Omega Flight',text:'Civilian vessel, cut thrust. We have your registry and your jump clearance.',systemId:'epsilon'}}],
        objective:{type:'travel',systemId:'wayfarer',position:wayfarerGate,radius:1500},
        timeout:180,onSuccess:'chase',onFailure:'stopped'
      },
      chase:{
        title:'Break through to Cutter Anchorage',
        text:'A Corps pursuit carrier is blocking the direct approach to Cutter Anchorage. Black Omega Lightnings are already on the lane. Cutter Traffic has cleared you in and will challenge the Corps once you reach the port. Give the carrier a wide berth and bring your passenger in.',
        alert:'Get within 500 m of Cutter Anchorage before the Corps cuts you off. The carrier does not have to go down.',
        enter:[
          {type:'spawn',group:'pursuit-carrier',systemId:'wayfarer',position:landmarkPoint('wayfarer','wayfarer-port',{across:175,up:35,along:1100}),
            ships:[{hullId:'hyperion',name:'Psi Corps pursuit carrier Quiet Authority',role:'attacker',faction:'earth',tier:'veteran'}],hostile:true,awake:true,formation:'loose'},
          // The carrier bars the direct course. Its interceptors close from the far flank as the pilot commits.
          blackOmegaFlight('hounds','wayfarer',landmarkPoint('wayfarer','wayfarer-port',{across:1300,up:80,along:950}),4,'elite')
        ],
        hails:[{id:'cutter-clearance',speaker:'Cutter Anchorage traffic',text:'Inbound, cleared for approach to the anchorage. Get inside our approach perimeter. We’ll take it from there.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'wayfarer',position:cutterApproach,radius:500},
        timeout:55,onSuccess:'drop',onFailure:'caught'
      },
      isolation:{
        title:'Sixty days',
        text:'Lochley has signed the quarantine order, and the sixty days start today. The station’s hospital is full, so the order names the isolation ward at Cutter Anchorage. Take the gate course by New Harbor to Tau Ceti and dock. Nobody is going to stop you.',
        hails:[{id:'lochley-hold',speaker:'Captain Elizabeth Lochley, Babylon 5 command',text:'Mr. Bester, the rule says sixty days in quarantine. The others have had most of theirs. This one joined them late, and I signed the order ten minutes ago. I didn’t write the rule. I just read it out loud.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'bester-hold',speaker:'Bester, by Corps relay',text:'You do read beautifully, Captain. Sixty days, then. I’ll have someone waiting on the sixty-first.',systemId:'new_harbor',trigger:{kind:'presence'}},
          {id:'cutter-ward',speaker:'Cutter Anchorage traffic',text:'Inbound, we have your quarantine order. Ward’s ready. It’s got a back door, if anybody asks, and nobody here will.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'ashore'
      },
      stopped:{
        title:'Out of time',
        text:'Your clearance expires before you reach Tau Ceti. Black Omega orders you to cut thrust. Your passenger gets up and walks to the airlock.',
        enter:endPatrol,
        objective:{type:'choice'},
        choices:[continueTo('heave','success','Let them take the runaway','Brown Sector was fed. The runaway went with the Corps.',{effects:[flag('ch5.sera','corps')],
          epilogue:brownNews+' The Corps stopped you before Tau Ceti and took the runaway.'})]
      },
      caught:{
        title:'Heave to',
        text:'Black Omega calls off the attack. When the Corps team comes for your passenger, they stand before anyone asks and walk through the airlock without a word.',
        enter:breakOffPursuit,
        objective:{type:'choice'},
        choices:[continueTo('heave','success','Let them take the runaway','Brown Sector was fed. The runaway went with the Corps.',{effects:[flag('ch5.sera','corps')],
          epilogue:brownNews+' The Corps cut you off before Cutter Anchorage, and the runaway went with them.'})]
      },
      drop:{
        title:'Tau Ceti',
        text:'You are clear. Dock at Cutter Anchorage in Tau Ceti, where your passenger goes ashore.',
        enter:breakOffPursuit,
        hails:[{id:'breakoff',speaker:'Cutter Anchorage traffic',text:'Black Omega, break off. This vessel is on my approach. Inbound, you’re clear to dock.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'ashore'
      },
      ashore:{
        title:'Ashore',at:at('wayfarer','wayfarer-port'),
        text:'Your passenger goes down the ramp in borrowed overalls and doesn’t look back until the bottom. Then once.',
        objective:{type:'choice'},
        choices:[continueTo('ashore','success','See them off','The runaway is ashore at Tau Ceti.',{epilogue:brownNews+' The runaway is at Tau Ceti under a name they picked themselves.'})]
      },
      handover:{
        title:'Nobody’s hurt',at:at('epsilon','station'),
        text:'Bester puts a hand on the runaway’s shoulder, as if steadying them.\n\nBester: “There. Nobody’s hurt.”',
        objective:{type:'choice'},
        choices:[continueTo('done','success','Walk away','The Corps has its runaway.',{epilogue:brownNews})]
      },
      hungry:{
        title:'The food is lost',
        text:'The crate never reached Brown Sector.',
        objective:{type:'choice'},
        choices:[continueTo('report','failure','Tell Lochley','No fee.',{epilogue:'The food never arrived. Byron’s people went hungry for a principle, and Lochley stopped asking civilians for help.'})]
      }
    }
  },
  // ---------------- 5.2 The Ragged Edge (Zagros) ----------------
  // The first crewless fight and the finale's tutorial: designate the raiders, unmask the dark ship with a long lock, hurt it until it
  // withdraws, and every crewless hull dies with it. G'Kar's 2262 lines sit in scene text and hails (his scene voices stay gated on the
  // surrender flag, canon-speakers.json). Saves already past 5.3 never get it (the `resolved` predicate under `not`).
  {
    id:'ch5-ragged-edge',version:6,kind:'campaign',chapter:5,
    canon:{event:'Raiders flying Centauri colours hit Alliance shipping; Garibaldi goes into Drazi space with G’Kar after a witness and comes back with a Centauri insignia; he has started drinking again',episode:'The Ragged Edge',year:2262},
    title:'5.2 · The Ragged Edge',
    contact:{name:'Michael Garibaldi',role:'Alliance intelligence',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Michael Garibaldi',approach:'person'},
    premise:'Alliance freighters are being jumped in Drazi space. Garibaldi has a witness at Zagros and wants a ride that doesn’t look official. G’Kar is coming too.',
    brief:{job:'Fly Garibaldi and G’Kar to Zagros and back, and guard the Drazi convoy that leaves with you.',
      success:'Stop the raid, save the freighter and bring both men home.',failure:'The freighter is lost, allied strength falls below 30%, or the raid lasts seven minutes.',
      risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'A long run to Zagros, a convoy fight, and home. 1,000 cr for each eligible pilot on success, and Drazi regard.',
    requirements:{resolved:['ch5-tragedy'],when:{not:{resolved:'ch5-movements'}},minYear:2262,maxYear:2262},
    start:'raids',
    rewards:{credits:1000,failureCredits:0},
    nodes:{
      raids:{
        title:'Funny thing about colours',at:at('epsilon','station'),
        departLine:'Garibaldi is already putting his jacket on. “Zagros. We leave when the Narn finishes packing. Which, knowing him, means never.”',
        text:'Garibaldi’s office has one window, three screens of shipping reports and a coffee he isn’t drinking. He talks with his back to the door.\n\nGaribaldi: “Alliance freighters are getting jumped in Drazi space. The survivors all say the same thing: Centauri colours. Funny thing about colours. Anybody can paint ’em.” He turns. “I’ve got a witness at Zagros who saw one up close. I need a ride that doesn’t look official. You don’t look official.”\n\nG’Kar is in the doorway with a travel bag. He was the Narn ambassador here until the Centauri took his world. “I am coming as well. The Drazi have been reading my book. Mr. Garibaldi believes this will open doors. I believe it will open a great many mouths.”',
        voices:[{speaker:'Garibaldi',text:'You held that paymaster for me at Mars. Lawyers are still chewing on him. I owe you a ride, at least.',when:is('ch4.mars','held')},
          {speaker:'Garibaldi',text:'Mars says a paymaster walked with your help. I’m not asking. I’m just saying I know.',when:is('ch4.mars','payroll')}],
        objective:{type:'choice'},
        choices:[continueTo('go','zagros','Take them aboard','Fly Garibaldi and G’Kar to Zagros.',{effects:[cargo('passengers','Garibaldi and G’Kar (passengers)')]})]
      },
      zagros:{
        title:'Zagros',
        text:'Fly to Zagros, by New Harbor, Meridian Spur and Coriana, and dock at the Shuttle Head. The witness is waiting at the dock.',
        hails:[{id:'traffic',speaker:'Zagros traffic (Drazi)',text:'Alliance civilian. Dock. Do not loiter. Loiterers are suspicious. Suspicious ships are shot.',systemId:'zagros',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'zagros',portId:'zagros-port'},
        onSuccess:'witness'
      },
      witness:{
        title:'The witness',at:at('zagros','zagros-port'),
        departLine:'Garibaldi doesn’t look back at the bar. “Convoy’s forming up past the gate, Captain. Let’s be somewhere else.”',
        text:'The dock’s waiting room fills with Drazi as soon as G’Kar walks into it. They hold up copies of his book and argue about who saw him first.\n\nG’Kar: “Oh, why does the universe hate me?” He signs one anyway, and then, with a sigh, another.\n\nGaribaldi comes back from the dock bar an hour later. He has a Centauri brooch in an evidence bag and drink on his breath. He talks a little too carefully.\n\nGaribaldi: “Witness says the raider had Centauri lines, Centauri paint, and nobody on the bridge. Not dead. Nobody.” He pockets the bag. “Drazi convoy’s leaving with us. Ranger escort. Let’s be somewhere else.”',
        objective:{type:'choice'},
        choices:[continueTo('go','convoy','Join the convoy','Fly out to the convoy marker past the Zagros gate.')]
      },
      convoy:{
        title:'Green Ninth',
        text:'Fly out to the convoy marker, two kilometres past the Zagros gate, where the Drazi freighter Green Ninth and two Ranger White Stars are waiting.',
        enter:[{type:'spawn',group:'freighter',systemId:'zagros',position:zagrosRaid.points.convoy,ships:[{hullId:'cargo',name:'Drazi freighter Green Ninth',role:'freighter',faction:'drazi',toughness:2}],hostile:false,formation:'loose'},
          {type:'spawn',group:'rangers',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:-300,up:90,along:2200}),ships:[{hullId:'white-star',name:'Ranger White Star',role:'support',count:2,faction:'minbari',tier:'veteran'}],hostile:false,defendGroup:'freighter',formation:'line'}],
        hails:[{id:'teral',speaker:'Anla’shok Teral, fleet channel',text:'Captain. Garibaldi said you would come. The freighter is Green Ninth; she carries grain and forty crew. We keep her whole. Fly where you are useful.',systemId:'zagros',trigger:{kind:'presence'}},
          {id:'master',speaker:'Green Ninth master',text:'Green Ninth carries grain. Grain is not worth shooting. Tell the raiders. Raiders do not listen.',systemId:'zagros',trigger:{kind:'proximity',group:'freighter',distance:2500}}],
        objective:{type:'travel',systemId:'zagros',position:zagrosRaid.points.convoy,radius:1200},
        onSuccess:'raid'
      },
      raid:{
        title:'Nobody on the bridge',music:'battle',
        text:'Three Centauri warships cut across the convoy’s path. Stop the warships and their fighters. Select a raider within 2.5 km and keep it ahead for five seconds to mark it for the Rangers. You can also uncover the masked contact behind them with a 7.5-second lock.',
        alert:'Protect Green Ninth. Keep allied strength at 30% or higher and clear the route within seven minutes.',
        enter:[flag('ch5.convoy','clean'),
          // The fighters engage the screen first. Give the pilot time for an initial mark before the warships fire on Green Ninth.
          {type:'spawn',group:'raiders',systemId:'zagros',position:zagrosRaid.points.raiders,ships:[raiderShip('Centauri raider',3)],hostile:true,attackGroup:'freighter',escortGraceSeconds:12,awake:true,formation:'line'},
          {type:'spawn',group:'drones',systemId:'zagros',position:zagrosRaid.points.drones,ships:droneWing('Raider wing'),hostile:true,attackGroup:'rangers',attackPattern:'split',awake:true,formation:'loose'},
          {type:'spawn',group:'dark',systemId:'zagros',position:zagrosRaid.points.dark,ships:darkShip(.5),hostile:true,attackGroup:'rangers',anchored:true,formation:'loose'},
          // The Rangers take the warships and leave the fighters to the pilot (left to pick their own target, both White Stars chased one
          // fighter kilometres away while the warships took Green Ninth apart).
          {type:'retarget',group:'rangers',attackGroup:'raiders'}],
        battle:{allies:['rangers','freighter'],enemies:['raiders','drones','dark']},
        designation:{groups:['raiders','dark'],lockSeconds:5,holdSeconds:20,multiplier:1.6,shroudLock:1.5},
        events:[timed('hails',3,'zagros','Anla’shok Teral, fleet channel','Raiders. No answer to hails. Rangers, on the freighter. Captain, mark them for us.'),
          {id:'resolved',after:0,trigger:{kind:'designated',group:'dark'},effects:[],hail:{speaker:'Anla’shok Teral, fleet channel',text:'Contact resolved. That is not a Centauri hull. All ships, fire on the marked contact.',systemId:'zagros'}},
          {...timed('shadow',14,'zagros','G’Kar, passenger couch','Captain, there is something behind them. My people have a word for a shadow that stays when the light moves. I would prefer not to need it today.'),unless:'resolved'},
          {id:'close',after:0,trigger:{kind:'hull',group:'freighter',fraction:.5},effects:[flag('ch5.convoy','close')],hail:{speaker:'Green Ninth master',text:'Hull is open. Grain is everywhere. Crew is not. Yet.',systemId:'zagros'}},
          // Drive off the controller and the line dies (engine item C5): the raiders' lights go out together.
          {id:'fled',after:0,trigger:{kind:'departed',group:'dark'},effects:crippleAll(['raiders','drones']),
            hail:{speaker:'Garibaldi, passenger couch',text:'Did you see that? Every one of ’em, same second. Somebody just hung up the phone.',systemId:'zagros'}}],
        objective:{type:'all',objectives:[{type:'down',group:'raiders'},{type:'down',group:'drones'}]},
        failWhen:{any:[{groupDestroyed:'freighter'},{battleBelow:{side:'allies',fraction:.3}}]},
        timeout:420,onSuccess:'flask',onFailure:'scattered',
        failureBranches:[{cause:'condition',when:{groupDestroyed:'freighter'},next:'lost'},{cause:'timeout',next:'late'}]
      },
      flask:{
        title:'A friend in his coat',
        text:'The last shots fade. Green Ninth signals the convoy that the lane is clear.\n\nG’Kar finds you at the hatch while Garibaldi sleeps in the passenger couch.\n\nG’Kar: “Mr. Garibaldi has a friend in his coat, Captain. A small one, made of glass, and emptier than it was this morning. It has been talking to him since we left Babylon 5. I know that voice. It is not a friend.” A pause. “He would never forgive me for telling Sheridan. You, he might.”\n\nGaribaldi, not quite asleep, holds out a credit chit without opening his eyes. “Three hundred extra. Call it a fuel surcharge. And whatever the Narn’s selling, don’t buy it.”',
        enter:[{type:'jumpOut',group:'dark'}],
        objective:{type:'choice'},
        choices:[
          {id:'tell',label:'Tell President Sheridan, as G’Kar asks',pull:'order',consequence:'Sheridan hears from you that Garibaldi is drinking again. When he acts on it is up to him.',
            next:'home',effects:[flag('ch5.flask','told'),remember('canon_sheridan')]},
          {id:'keep',label:'Take Garibaldi’s extra 300 cr and keep his secret',pull:'ambition',consequence:'+300 cr. Garibaldi owes you a silence. He pays his debts, eventually.',
            next:'home',effects:[flag('ch5.flask','kept'),credits(300)]}
        ]
      },
      home:{
        title:'Home',
        text:'Fly Garibaldi and G’Kar home to Babylon 5 and dock.',
        hails:[{id:'kept',speaker:'Garibaldi, passenger couch',text:'Thanks. I mean it. I’ve got it handled.',systemId:'zagros',when:is('ch5.flask','kept'),trigger:{kind:'presence'}},
          {id:'told',speaker:'Sheridan, by message',text:'I’ll talk to him. When he’s ready to hear it. Thanks, Captain.',systemId:'epsilon',when:is('ch5.flask','told'),trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'thanks'
      },
      thanks:{
        title:'Another book',at:at('epsilon','station'),
        text:'Garibaldi goes down the ramp first, brisk, as if he had slept for a week. G’Kar takes his time.\n\nG’Kar: “Thank you for the passage, Captain. I am told I am to write another book. I shall leave out the part with the Drazi.”',
        voices:[{speaker:'Your log',text:'Sheridan knows about Garibaldi’s flask.',when:is('ch5.flask','told')},
          {speaker:'Your log',text:'Garibaldi’s flask is your secret too.',when:is('ch5.flask','kept')}],
        objective:{type:'choice'},
        choices:[continueTo('done','success','See them off','Garibaldi and G’Kar are home.',{effects:[reputation('drazi',3),reputation('minbari',1)],
          epilogue:'Green Ninth came through. Garibaldi brought back a question for Sheridan. Who sent Centauri warships into Drazi space without a single crew member aboard?'})]
      },
      scattered:{
        title:'The screen breaks',
        text:'Green Ninth is still transmitting. The ships around her are peeling off, one after another. The convoy master orders every captain to make for the nearest port.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Take them home','No fee.',{effects:[flag('ch5.convoy','scattered')],epilogue:'The escort screen broke at Zagros. Green Ninth was still on the channel when the convoy scattered.'})]
      },
      late:{
        title:'Seven minutes',
        text:'Seven minutes into the raid, the convoy master calls off the crossing. Green Ninth acknowledges and turns back with the grain still aboard.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Take them home','No fee.',{effects:[flag('ch5.convoy','late')],epilogue:'The convoy ran out of time at Zagros. Green Ninth turned back before the route was clear.'})]
      },
      lost:{
        title:'Green Ninth',
        text:'Green Ninth breaks up with forty crew and a hold of grain. Her transponder disappears from the convoy board.',
        objective:{type:'choice'},
        choices:[continueTo('home','failure','Take them home','No fee.',{effects:[flag('ch5.convoy','lost')],epilogue:'Green Ninth broke up with forty crew and a hold of grain. Garibaldi took his brooch home anyway.'})]
      }
    }
  },
  {
    id:'ch5-movements',version:16,kind:'campaign',chapter:5,
    canon:{event:'Centauri warships with no crews raid Alliance shipping; Garibaldi traces them; Narn and Drazi fleets begin to bombard Centauri Prime',episode:'Movements of Fire and Shadow',year:2262},
    title:'5.3 · Movements of Fire and Shadow',
    contact:{name:'Michael Garibaldi',role:'Alliance intelligence',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Michael Garibaldi',approach:'person'},
    premise:'Centauri warships are raiding Alliance freight, and the Narn and the Drazi want blood. Garibaldi wants one of the raiders caught in one piece, and Vir Cotto wants a ride home.',
    brief:{job:'Run down the courier that shot up a Narn relief carrier off Mokafa, then take Ambassador Cotto home.',
      success:'The courier is disabled and the Ambassador reaches Centauri Prime.',failure:'The courier gets away.',
      risks:['armed-opposition','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'One jump to Mokafa for a fight, then three jumps to Centauri Prime. 1,000 cr for each eligible pilot on success, a Unique auxiliary component, and Centauri regard if you keep things in the open.',
    requirements:{resolved:['ch5-ragged-edge'],minYear:2262,maxYear:2262},
    start:'raids',
    rewards:{credits:1000,failureCredits:0,rewardFamily:'auxiliary',odds:{Regular:0,Rare:0,Unique:100}},
    nodes:{
      raids:{
        title:'Nobody aboard',at:at('epsilon','station'),
        departLine:'Garibaldi calls after you. “Alive, Captain. The ship, I mean. Whatever’s flying it, I want to meet.”',
        text:'Garibaldi looks like he hasn’t slept. There’s a coffee on his desk he hasn’t touched either.\n\nGaribaldi: “Centauri warships are hitting Alliance freight. Narn and Drazi want blood. Here’s the thing: one we boarded had nobody aboard. Like the ones at Zagros. Another one just shot up a Narn relief carrier off Mokafa. Catch it. Don’t kill it.”\n\nVir Cotto, the Centauri ambassador, is in the corner with a travel bag on his knees.\n\nVir: “I’m going home after. Could I— I’d rather go with somebody I know.”',
        voices:[{speaker:'Vir Cotto',text:'You sold me a raider log once, in ’58. I still have it. I’d like to find out how this is, not how it looks.',when:is('ch1.raiderLog','londo')},
          {speaker:'Garibaldi',text:'You put Rusk’s whole record in. Ugly parts and all. That’s why I’m asking you and not somebody nicer.',when:is('ch4.testimony','full')},
          {speaker:'Garibaldi',text:'Don’t look at me like that. I’m fine. Look at the shipping reports.',when:is('ch5.flask','kept')}],
        objective:{type:'choice'},
        choices:[continueTo('go','hunt','Take Vir aboard and go','Fly to Mokafa and intercept the courier.',{effects:[cargo('vir','Vir Cotto (passenger)')]})]
      },
      hunt:{
        title:'Run down the courier',
        text:'Jump to Mokafa. The courier Writ of Ash is running for its gate with one escort. Disable it before it jumps. Don’t break it up.',
        alert:'If the courier jumps out or breaks up, it is gone.',
        enterOnArrival:'copper_exchange',
        enter:[
          // Only the actual gate crossing proves a successful escape.
          {type:'spawn',group:'writ',systemId:'copper_exchange',position:nearGate('copper_exchange',[-1100,0,-2300]),ships:[{hullId:'vorchan',name:'Centauri courier Writ of Ash',role:'attacker',faction:'centauri',tier:'green'}],
            route:{destination:gateStop('copper_exchange'),speed:45,independent:true,gateDeparture:true,pace:true},hostile:true,formation:'loose'},
          {type:'spawn',group:'writ-wing',systemId:'copper_exchange',position:nearGate('copper_exchange',[-1600,60,-1900]),ships:[{hullId:'vorchan',name:'Crewless warship',role:'attacker',faction:'centauri',tier:'green'}],hostile:true,awake:true,formation:'loose'}
        ],
        hails:[{id:'traffic',speaker:'Mokafa traffic',text:'Courier’s not answering. It’s not even squawking. It’s just going.',systemId:'copper_exchange',trigger:{kind:'presence'}},
          {id:'low-ember',speaker:'Garibaldi, by message',text:'Check the transponder. It’s broadcasting the Low Ember. You found her drifting in ’58. Somebody’s been flying her name ever since.',systemId:'copper_exchange',when:is('secret.ch1.lowEmber',true),trigger:{kind:'proximity',group:'writ',distance:3000}}],
        objective:{type:'disable',group:'writ'},
        failWhen:{any:[{groupExited:{group:'writ',kind:'gate'}},{groupDestroyed:'writ'}]},
        onSuccess:'pod',onFailure:'escaped'
      },
      escaped:{
        title:'Gone',
        text:'Writ of Ash is gone, and whatever was flying it went with it.\n\nGaribaldi, by message: “Then we’ve got a flag and a registry and nothing else. Great.”',
        objective:{type:'choice'},
        choices:[continueTo('report','failure','Tell Garibaldi','No fee.',{epilogue:'The courier got away with whatever was flying it. The accusation stands on a flag and a registry. Vir took a liner home.'})]
      },
      pod:{
        title:'Still warm',at:at('copper_exchange','copper_exchange-port'),
        departLine:'Varo Senn keeps the chit held out. “The offer doesn’t improve with time, Captain. Neither does that thing.”',
        text:'Mokafa tows the courier in. Its bridge is empty. Wired into the controls is a black, organic thing, and it is still warm.\n\nLyta Alexander, by message: “Don’t touch it with your hands. That’s Shadow work, and the Shadows are gone. Somebody’s still using their toys.”\n\nVaro Senn, a Centauri broker, is waiting at the dock with a credit chit.\n\nVaro: “My house sells papers, Captain. A ship buys them, and it can pass for somebody else’s ship. That, yes. Not this. If that thing comes out in a hearing, my house is finished. If it comes out in a private settlement, everybody gets paid.”',
        voices:[{speaker:'Lyta Alexander, by message',text:'You’ve seen this before. Ventari.',when:is('secret.ch4.probeScanned',true)},
          {speaker:'Varo Senn',text:'We understand each other. We always have.',when:is('ch2.berths','varo')},
          {speaker:'Varo Senn',text:'Whatever became of the house’s deeds and its dependents, Captain, my house reads its registers. Slowly, but it reads.',when:{any:[is('centauri-deeds-filed',true),is('centauri-deeds-filed',false),is('centauri-dependents','released'),is('centauri-dependents','reciprocal'),is('centauri-dependents','assigned'),is('centauri-dependents','bounded')]}}],
        objective:{type:'choice'},
        choices:[
          {id:'inquiry',label:'Give the pod to Garibaldi’s inquiry',pull:'order',consequence:'It goes to Babylon 5 under guard. The inquiry has something to look at besides a flag.',
            next:'approach',effects:[flag('ch5.pod','inquiry'),remember('canon_garibaldi'),reputation('centauri',2)]},
          {id:'varo',label:'Sell it to Varo to settle privately',pull:'ambition',consequence:'+250 cr. The evidence becomes a deal, and Varo’s house gets through the year.',
            next:'approach',effects:[flag('ch5.pod','varo'),credits(250),remember('varo_senn'),reputation('centauri',-1)]},
          // Word of mouth (Mova Kur, Brakir): the inquiry gets the pod either way; this one leaves Varo's house its name.
          {id:'witness',label:'Have Varo hand it over himself, as a witness',pull:'order',consequence:'The inquiry still gets the pod. Varo signs for it before anyone accuses him, so his house pays a fine instead of losing its name. No fee.',
            when:{word:'first-to-declare'},requirement:'The insurance clerk at Brakiri Clearing Station, in Brakir, one jump from here, knows how a guilty house gets to be a witness instead. You can leave and come back.',
            next:'approach',effects:[flag('ch5.pod','inquiry'),flag('ch5.varoWitness',true),remember('canon_garibaldi'),remember('varo_senn'),reputation('centauri',2)]}
        ]
      },
      approach:{
        title:'To Centauri Prime',
        text:'Three jumps to Centauri Prime, by Beta Hydri and Delta Pavonis. Narn and Drazi ships hold the space above it. Fly to the marked blockade line.',
        enter:[{type:'spawn',group:'alliance',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','centauri_prime-port',{across:775,up:268,along:-40}),ships:[{hullId:'gquan',name:'Narn heavy cruiser',role:'support',count:2,invulnerable:true,faction:'narn'},{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'support',count:2,invulnerable:true,faction:'drazi'}],hostile:false,formation:'line'}],
        hails:[{id:'closed',speaker:'Drazi blockade',text:'Civilian! Centauri Prime is closed! Turn back or be turned!',systemId:'centauri_prime',trigger:{kind:'presence'}},
          {id:'vir',speaker:'Vir Cotto',text:'Tell them who’s aboard. No. Don’t. Just tell them we’re landing.',systemId:'centauri_prime',trigger:{kind:'proximity',group:'alliance',distance:3500}}],
        objective:{type:'travel',systemId:'centauri_prime',position:blockadeLine,radius:500},
        onSuccess:'blockade'
      },
      blockade:{
        title:'Wait for landing clearance',music:'tension',
        text:'The night side of Centauri Prime is full of small lights that should not be there. Narn and Drazi ships hang above it, and every few seconds one of them fires down. Wait 35 seconds for landing clearance on the blockade channel.',
        // Contract item 5: impact flashes on the night side for the rest of the node, drawn only for this mission's pilots in the system.
        // A Drazi picket comes out to the line to check the pilot, so the hold has someone in front of it.
        enter:[{type:'bodyStrike',systemId:'centauri_prime',kind:'bombard',by:'alliance',chargeSeconds:3},
          {type:'spawn',group:'picket',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{up:28,along:-1108.2}),ships:[{hullId:'sun-hawk',name:'Drazi picket',role:'support',faction:'drazi'}],hostile:false,formation:'loose'}],
        events:[timed('checking',8,'centauri_prime','Drazi blockade','Civilian, stand by for clearance. We are checking you.'),
          timed('market',18,'centauri_prime','Vir Cotto','That bright patch. That’s the old market. I bought my first good coat there.'),
          timed('yards',25,'centauri_prime','Vir Cotto','There are ships at the old yards that nobody will tell me about. That frightens me more than the Narn do.')],
        // Clearance comes with the landing order, including on a resumed wait.
        objective:{type:'wait',seconds:35},
        onSuccess:'landing'
      },
      landing:{
        title:'Land at Centauri Prime',
        text:'Take Vir down to the Centauri Prime port and dock.',
        hails:[{id:'cleared',speaker:'Drazi blockade',text:'…Fine. Land. Don’t come back up this way.',systemId:'centauri_prime',trigger:{kind:'presence'}}],
        objective:{type:'deliver',cargo:'vir',systemId:'centauri_prime',portId:'centauri_prime-port'},
        branches:[{when:shadowSworn,next:'fall',effects:[flag('ch5.remnant',true)]}],
        onSuccess:'fall',onFailure:'grounded'
      },
      grounded:{
        title:'Vir is not with you',
        text:'Vir didn’t come down with you. He sends a message from a liner queue: he’ll find his own way home.',
        objective:{type:'choice'},
        choices:[continueTo('report','failure','Tell Garibaldi','No fee.',{epilogue:'The courier was caught, but you didn’t bring Vir home. He found his own way. '+centauriNews})]
      },
      fall:{
        title:'What home is now',at:at('centauri_prime','centauri_prime-port'),
        departLine:'Varo doesn’t follow you. “I’ll be at the gate, Captain. We’ll be at the gate. Don’t take long.”',
        text:'The port is half empty. Smoke from somewhere in the capital.\n\nVir: “Thank you. I’m going to go and find out what home is now.”\n\nVaro Senn is at the gate with a woman, two children and one bag. His house is in the capital.\n\nVaro: “The registry, Captain. Every false name my house ever sold a ship, and who paid for it. I can seal it tonight, or it goes to the Alliance and my name goes with it.” He looks at the children, not at you. “And I need a ship.”\n\nVes’Tara, by message: “Common Ground’s crew want the house that sold those names to pay. In public. They’ve earned in public.”',
        voices:[{speaker:'Varo Senn',text:'I signed for one ship because you asked me to, and they let me keep my name. There are forty more names in here. Nobody forgives forty.',when:is('ch5.varoWitness',true)},
          {speaker:'Registrar Tullio Vasca',text:'You flew me out of Narn. Now I’m flying out of here. Funny.',when:is('ch4.longNight','fee')},
          {speaker:'The far end of the concourse',text:'A hooded figure raises a hand to you, as if you had met. Then it is gone.',when:is('ch5.remnant',true)}],
        objective:{type:'choice'},
        choices:[
          {id:'registry',label:'Send the registry to the Alliance',pull:'order',consequence:'The crew are paid in public. Varo’s house is named, and his family has to find another ship.',
            next:'registry',effects:[flag('ch5.restitution','public'),remember('vestara'),reputation('centauri',1)]},
          {id:'family',label:'Fly Varo’s family off-world for his fee',pull:'ambition',consequence:'+300 cr. The crew are paid quietly, and the registry is never corrected.',
            next:'liftoff',effects:[flag('ch5.restitution','family'),credits(300),remember('varo_senn'),reputation('centauri',-1),cargo('varo-family','The Senn household (passengers)')]}
        ]
      },
      registry:{
        title:'The relay sends',at:at('centauri_prime','centauri_prime-port'),
        text:'The port relay takes the registry and sends it to Babylon 5. Varo watches the light go green, then walks his family to the back of the liner queue.',
        voices:[sorelNote],
        objective:{type:'choice'},
        choices:[continueTo('sent','success','Leave Centauri Prime','The registry is in the Alliance’s hands.',{epilogue:centauriNews})]
      },
      liftoff:{
        title:'Get the Senns out',
        text:'Lift the Senn household off Centauri Prime and fly one jump to Delta Pavonis.',
        hails:[{id:'owed',speaker:'Varo Senn',text:'My house has owed people things for three generations. Now it owes you. I’m not sure that’s an improvement.',systemId:'centauri_prime',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'selari_crossing',position:gateArrival('selari_crossing'),radius:900},
        onSuccess:'settled'
      },
      settled:{
        title:'Delta Pavonis',
        text:'The Senns cross to a liner at Delta Pavonis with their one bag. Varo pays to the last coin and doesn’t count it in front of you.',
        voices:[sorelNote],
        objective:{type:'choice'},
        choices:[continueTo('paid','success','Let them go','The Senns are off Centauri Prime.',{epilogue:centauriNews})]
      }
    }
  },
  {
    id:'ch5-objects-at-rest',version:8,kind:'campaign',chapter:5,retired:true,// absorbed into ch5-fall (5.4) as its coda: never offered again; stored runs finish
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
        voices:[{speaker:'Garibaldi',text:'That thing out of the courier is in a locked room downstairs. The inquiry still doesn’t like what it’s finding. Neither do I.',when:is('ch5.pod','inquiry')},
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
        {speaker:'Jessa, New Harbor docks',text:'Got her claim. Her hand works well enough to wave.',when:is('ch1.report',true)},
        {speaker:'Jessa, New Harbor docks',text:'Never got her claim. She never forgot whose name was on the form.',when:is('ch1.report','company')},
        {speaker:'Iona Vale',text:'Teaches for the Corps. Writes once a year and never says much.',when:is('ch1.ionaRegistered',true)}],'pageStartMore'),
      pageStartMore:page('Delenn’s slate: where you started','The first page is short. It always is.',[
        {speaker:'Iona Vale',text:'Got out the hard way. Teaches children to read at Tau Ceti, and nothing else, on purpose.',when:is('ch1.ionaRegistered',false)},
        {speaker:'Tomas Rusk',text:'Signed his own name. Sleeps at night.',when:is('ch4.testimony','full')},
        {speaker:'Tomas Rusk',text:'His record was cleaned. He wasn’t.',when:is('ch4.testimony','sanitized')}],'pageWar'),
      pageWar:page('Delenn’s slate: the war years','The middle pages are crowded. Some names are crossed out and written again.',[
        {speaker:'Kel’Rosh’s people',text:'All of them out. Kel’Rosh weighs ore on Narn now, on a new scale.',when:is('ch4.coopSurvivors','full')},
        {speaker:'Kel’Rosh’s people',text:'Not all of them. Kel’Rosh keeps a list of the rest and reads it out once a year.',when:{any:[is('ch4.coopSurvivors','half'),is('ch4.coopSurvivors','none')]}},
        {speaker:'Ves’Tara',text:'Common Ground’s crew were paid in public. She had the notice framed.',when:is('ch5.restitution','public')}],'pageWarMore'),
      pageWarMore:page('Delenn’s slate: the war years','Some of these names you never learned. Somebody did.',[
        {speaker:'Ves’Tara',text:'Common Ground’s crew were paid quietly. She took the money and stopped answering your messages.',when:is('ch5.restitution','family')},
        {speaker:'Ha’Rin',text:'The council read Vasca’s registry aloud for three days. Her clinic found eleven people on it.',when:is('ch4.longNight','council')},
        {speaker:'Ha’Rin',text:'The registry went to Centauri Prime with Vasca. Her clinic still keeps the beds it made up for them.',when:is('ch4.longNight','fee')}],'pageRoad'),
      pageRoad:page('Delenn’s slate: people on the road','A page of people met on the way somewhere else.',[
        {speaker:'Edda Pell',text:'Still fixing pumps. Kept the letter. No word from the technomages. There never is.',when:is('side.kindness','kept')},
        {speaker:'Edda Pell',text:'Her children have the letter now. No word from the technomages. There never is.',when:is('side.kindness','family')},
        {speaker:'Oren Pell',text:'Kilo’s prices are still posted on the foundry door. People still argue with them.',when:is('side.foundry','posted')}],'pageRoadMore'),
      pageRoadMore:page('Delenn’s slate: people on the road','You met most of these people once. Once was enough.',[
        {speaker:'Oren Pell',text:'The foundry came through the shortage. He says it was close. It was.',when:is('side.foundry','shortage')},
        {speaker:'Joss Harrow',text:'The lamp still buzzes. The pier is still the pier’s. The dockers tell the cutter story wrong, in your favour.',when:is('side.pier','held')},
        {speaker:'Joss Harrow',text:'The lamp still buzzes. The petition is still on file at Tau Ceti, and so is your name.',when:is('side.pier','petition')}],'pageAsked'),
      pageAsked:page('Delenn’s slate: the ones who asked','A page for the people who asked you for something.',[
        {speaker:'Neris Quill',text:'Runs the Valens relief office under her own name now. She doesn’t carry anyone’s messages.',when:{any:[is('ch3.patronRoute','formation'),is('ch3.patronRoute','broke')]}},
        {speaker:'Hadrik Sorel',text:'Selling ships at Gorash. Ordinary ones.',when:{all:[{any:[is('ch3.patronRoute','delivered'),is('ch3.patronRoute','turned')]},{not:is('ch3.blackGlassLost',true)}]}},
        {speaker:'Varo Senn',text:'His house got through the year. He sends a card at the new year, unsigned, which is how you know it’s him.',when:is('ch5.restitution','family')}],'pageAskedMore'),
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
            next:'frame2262',effects:[flag('ch5.forward','who'),remember('canon_delenn')]},
          {id:'want',label:'“What I want.” Take the Nial licence and the purse',pull:'ambition',consequence:'+1,500 cr and permission to buy a Nial. You fly for yourself.',
            next:'frame2262',effects:[flag('ch5.forward','want'),credits(1500),remember('mara_venn')]}
        ]
      },
      // ---- Epilogue: four frames. Narration and original speakers only; no canon character speaks and no series line is quoted. ----
      frame2262:frame('That night, the dock desk','2262. That night, at the dock desk.\n\nMara Venn puts your first report in her drawer and turns the light off.',[
        {speaker:'Mara Venn',text:'You told the truth about that loader. I’d have done the same. Probably.',when:is('ch1.report',true)},
        {speaker:'Mara Venn',text:'You signed the company’s version. I’d have done the same. That’s what bothers me.',when:is('ch1.report','company')}],'frameCoriana'),
      frameCoriana:frame('Coriana VI','2281. Coriana VI.\n\nCoriana traffic logs an old White Star outbound past the planet, alone. It doesn’t answer hails. A freighter crew report a light near it, and then it isn’t there.',[
        {speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that held the liner lane in ’61. Yours is on it.',when:{any:[is('ch4.coriana','stayed'),is('ch4.coriana','line')]}},
        {speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that held the liner lane in ’61. You were somewhere else that day, and the list says so.',when:is('ch4.coriana','stood')},
        {speaker:'Coriana traffic log',text:'You were on Coriana’s lane in ’61. Your hold was full.',when:is('ch4.coriana','wrecks')}],'frameStation'),
      frameStation:frame('Babylon 5','2281. Babylon 5.\n\nThe station is decommissioned. The last crews leave in shuttles, in no particular order. The charges go off and it comes apart quietly, a piece at a time. The ships that came to watch turn their running lights on.\n\nISN anchor: “Five Babylon stations. Three blew up before they were finished, one vanished, and this one lasted. Nobody’s building a sixth.”',[
        {speaker:'The watching line',text:'Your White Star is in the line, running lights on.',when:is('ch5.forward','who')},
        {speaker:'The watching line',text:'Your own hull is in the line, running lights on.',when:is('ch5.forward','want')}],'frameLast'),
      frameLast:frame('Your log','Your log. The last entry.',[
        {speaker:'Your log',text:'Asked who you are, you answered more often than not, and you meant it.',when:{all:[is('ch5.forward','who'),{pullLeads:'order'}]}},
        {speaker:'Your log',text:'Asked what you want, you answered more often than not, and you got some of it.',when:{all:[is('ch5.forward','want'),{pullLeads:'ambition'}]}},
        {speaker:'Your log',text:'You answered both questions. Most people never get asked.',when:{not:{any:[{all:[is('ch5.forward','who'),{pullLeads:'order'}]},{all:[is('ch5.forward','want'),{pullLeads:'ambition'}]}]}}}],'success',
        {epilogue:'The log ends there.'})
    }
  },
  {
    id:'side-remembrance',version:7,kind:'arc',chapter:5,
    canon:{event:'The Brakiri Day of the Dead on Babylon 5',episode:'Day of the Dead',year:2262},
    title:'A place at the remembrance',
    contact:{name:'Leth Oran',role:'Brakiri mourner',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Leth Oran',approach:'person'},
    premise:'The Brakiri have bought a piece of the station for one night, and on that night the dead come back to visit. Leth Oran wants her father’s tool case on the table when he does.',
    brief:{job:'Bring Leth Oran’s late father’s tool case from Mokafa for the remembrance.',
      success:'The case arrives before the night begins.',failure:'The case is lost.',risks:['armed-opposition','lasting-choices']},
    stakes:'One jump to Mokafa and back. 260 cr on success, a Drazi hull licence, and a Unique thruster.',
    requirements:{minYear:2262,maxYear:2262},
    start:'case',
    rewards:{credits:260,failureCredits:0,rewardFamily:'thrusters',odds:{Regular:0,Rare:0,Unique:100},licenses:[{vendor:'zhabar',level:2}]},
    nodes:{
      case:{
        title:'One night',at:at('epsilon','station'),
        departLine:'Leth Oran folds the list back into her lap. “The night doesn’t wait, Captain. Neither did he.”',
        text:'Leth Oran is sitting on an upturned crate at the edge of the Zócalo with a list in her lap.\n\nLeth Oran: “The Brakiri have bought a piece of your station for one night. On that night, the dead come back to visit. My father’s case is at Mokafa. I want it on the table when he comes.”',
        objective:{type:'choice'},
        choices:[continueTo('fetch','fetch','Fetch the case','Fly to Mokafa for the tool case.')]
      },
      fetch:{
        title:'The tool case',
        text:'Fly to Mokafa, one jump, and dock. The workshop is holding the case at the receiving berth.',
        objective:{type:'dock',systemId:'copper_exchange',portId:'copper_exchange-port'},
        onSuccess:'thieves'
      },
      thieves:{
        title:'Grave-goods thieves',
        text:'The case is aboard. It is heavier than it looks. Two thieves were waiting outside the berth for it. Drive them off.',
        alert:'If the case is lost, the remembrance goes ahead without it.',
        enter:[cargo('tool-case','Old Oran’s tool case'),
          {type:'spawn',group:'thieves',systemId:'copper_exchange',position:landmarkPoint('copper_exchange','gate',{across:1650,up:28,along:-1107.6}),ships:[{hullId:'salt-jackal',name:'Grave-goods thief',role:'attacker',count:2,tier:'green'}],hostile:true,formation:'loose'}],
        hails:[{id:'thieves',speaker:'Grave-goods thief',text:'Nice case. Old Brakiri tools fetch good money this week. Drop it and go.',systemId:'copper_exchange',trigger:{kind:'proximity',group:'thieves',distance:3000}}],
        objective:{type:'destroy',group:'thieves'},
        timeout:240,onSuccess:'return',onFailure:'lost'
      },
      return:{
        title:'Bring it home',
        text:'Fly the case back to Babylon 5 and dock.',
        alert:'If the case is lost, the remembrance goes ahead without it.',
        objective:{type:'deliver',cargo:'tool-case',systemId:'epsilon',portId:'station'},
        onSuccess:'list',onFailure:'lost'
      },
      list:{
        title:'The list',at:at('epsilon','station'),
        departLine:'Leth Oran keeps the pen held out. “Before the lights go down, Captain. That’s the rite.”',
        text:'The case is on the table. The remembrance list is short and full. A mourner in a good coat offers money for a place on it, for someone who isn’t dead yet and wants to be remembered early.\n\nLeth Oran: “The rite says the list is for the dead you knew. Your dead too, if you want.”',
        voices:[{speaker:'Your names',text:'Last Light, and everyone aboard.',when:is('ch3.lastLightLost',true)},
          {speaker:'Your names',text:'Third Mercy’s crew, the ones who didn’t get off.',when:is('ch3.patronRoute','formation')},
          {speaker:'Your names',text:'Ventari. All of it.',when:is('canon.karDeshDestroyed',true)}],
        objective:{type:'choice'},
        choices:[
          {id:'rite',label:'Keep the list as the rite asks',pull:'order',consequence:'Your dead go on the list, by name.',
            next:'success',effects:[flag('side.remembrance','rite'),remember('leth_oran')],epilogue:'The case is on the table. The night is long, and some of it is kind.'},
          {id:'sold',label:'Sell a name’s place to the mourner',pull:'ambition',consequence:'+180 cr. One of your names comes off. The mourner’s goes on.',
            next:'success',effects:[flag('side.remembrance','sold'),credits(180),remember('leth_oran','-')],epilogue:'The case is on the table. The night is long, and some of it is kind. One name on the list is a stranger’s.'}
        ]
      },
      lost:{
        title:'The case was taken',
        text:'The tool case never reached the station.',
        objective:{type:'choice'},
        choices:[continueTo('tell','failure','Tell Leth Oran','No fee.',{epilogue:'The case was taken. Leth set an empty space on the table where it should have been.'})]
      }
    }
  }
];

// ---------------- 5.4 The Fall of Centauri Prime (chapter and campaign finale) ----------------
// Why canon holds: the bombardment, the President's visit and arrest, the Regent's death, Londo's crowning and the withdrawal from the
// Alliance happen whatever the pilot does; a lost line lets canon happen without the pilot and still flies the coda. The dark ship
// always survives (it withdraws), so what steers Centauri Prime stays hidden. Exception to spec 3.1 rule 5, as in 4.3: the fleet, the
// bombardment ships and the crewless line are mortal and evenly matched; the President's flagship is invulnerable and covered by strain.
const canonFall=[flag('canon.centauriWithdrawn',true),flag('canon.londoEmperor',true)];
const crewlessGroups=['crewless','raiders','drones','drones2','drones3'];
const fallHail=(id,after,speaker,text,extra={})=>({...timed(id,after,'centauri_prime',speaker,text),...extra});
// The coda: the retired 'Objects at Rest' nodes with the same ids, choice ids and flag (`ch5.forward`), so every reader keeps working.
const restNodes=structuredClone(chapterFiveMissions.find(definition=>definition.id==='ch5-objects-at-rest').nodes);
const rewrite=(node,from,to)=>{if(!node.text.includes(from))throw new Error('chapter5 coda: missing text '+from);node.text=node.text.replace(from,to);return node;};
// Only the live coda changes. Stored standalone farewell runs retain their original orders.
restNodes.escort.enter.find(order=>order.group==='honour-wing').returnPortId='station';
// Start the capital escorts above the station superstructure, clear of the outbound lane.
restNodes.escort.enter.find(order=>order.group==='rangers').position=landmarkPoint('epsilon','station',{across:-220,up:480,along:170});
const coda={
  ...restNodes,
  departures:{...rewrite(restNodes.departures,'The station is emptying of people you know.','Since Centauri Prime, the station is emptying of people you know.'),
    voices:[...restNodes.departures.voices,{speaker:'Garibaldi',text:'Lise says no more secrets. I said I’d start with the small ones. You were one.',when:is('ch5.flask','kept')}]},
  farewell:rewrite(restNodes.farewell,'Delenn: “John and I leave for Minbar tomorrow.','Delenn: “After Centauri Prime, John needs to leave a place quietly, for once. He and I leave for Minbar tomorrow.'),
  pageAskedMore:{...restNodes.pageAskedMore,choices:[continueTo('turn','pageYear','Turn the page','The slate goes on.')]},
  pageYear:page('Delenn’s slate: the last year','Delenn’s slate: the last year. The handwriting is quicker here.',[
    {speaker:'The woman from the spine',text:'She chose. She chose Byron’s people, then she chose to live.',when:is('ch4.darkness','franklin')},
    {speaker:'The woman from the spine',text:'The Corps took her home. Bester signs her reviews too.',when:is('ch4.darkness','corps')},
    {speaker:'Delenn’s slate',text:'John sat him down after Centauri Prime. Michael was sober a month at the wedding. He raised a glass of water to you.',when:is('ch5.flask','told')}],'pageYearMore'),
  pageYearMore:page('Delenn’s slate: the last year','The last year was short. They always are.',[
    {speaker:'Delenn’s slate',text:'Michael was sober at the wedding. He looked at you once, and that was the thank-you.',when:is('ch5.flask','kept')},
    {speaker:'The palace',text:'Someone in the palace still has your name.',when:is('ch5.conduct','court')},
    {speaker:'Vir Cotto, by message',text:'The Ambassador— the Emperor, I mean, I keep forgetting— asked after you. I said you were well. He said good. Somebody should be.',when:is('canon.londoEmperor',true)}],'pageDead'),
  // Marcus is registered to 2261, so his name sits in the page text, not in a 2262 voice; every voice of pageDead stays where it was.
  pageDead:rewrite(restNodes.pageDead,'The last page is in a different hand.','The last page is in a different hand. Near the top: Marcus Cole. A Ranger. Delenn wrote his name and nothing else.')
};
// That night the dock desk's screen carries the news from Centauri Prime.
coda.frame2262={...coda.frame2262,voices:[...coda.frame2262.voices,{speaker:'ISN, on the desk screen',text:'The Centauri border is closed to Alliance shipping until further notice.',when:is('canon.centauriWithdrawn',true)}]};
coda.frameLast={...coda.frameLast,choices:[continueTo('on','success','Continue','The log goes on.',{epilogue:'The President and Delenn returned from the palace. Londo Mollari is Emperor, and Centauri Prime has left the Alliance. The log ends there.'})]};

chapterFiveMissions.splice(chapterFiveMissions.findIndex(definition=>definition.id==='ch5-objects-at-rest'),0,{
  id:'ch5-fall',version:12,kind:'campaign',chapter:5,
  canon:{event:'The Narn and Drazi bombard Centauri Prime after the raids; Sheridan and Delenn go to Centauri Prime and are held there; the Regent dies; Londo Mollari becomes Emperor and takes Centauri Prime out of the Alliance; what steers the crewless ships stays hidden. Then G’Kar and Lyta leave, Garibaldi marries Lise and leaves for Mars, and Sheridan and Delenn leave for Minbar',
    episode:'The Fall of Centauri Prime; Objects in Motion; Objects at Rest',year:2262},
  title:'5.4 · The Fall of Centauri Prime',
  contact:{name:'John Sheridan',role:'Interstellar Alliance President',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'John Sheridan',approach:'person'},
  premise:'The Narn and the Drazi are bombing Centauri Prime, and the President is going there himself. He wants you with the fleet.',
  brief:{job:'Fly with the President’s fleet to Centauri Prime, stop whatever is attacking the fleet, and see the President’s ship down safely.',
    success:'Get the President’s ship to the descent corridor.',failure:'If the line breaks, return to Babylon 5 for reduced pay. The campaign continues.',
    risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'Three jumps to Centauri Prime, then home. Hold the line for 1,500 cr per eligible pilot and Narn, Drazi and Minbari regard. A broken line pays 500 cr. Both routes lead to a Minbari hull licence and one last choice.',
  requirements:{resolved:['ch5-movements'],minYear:2262,maxYear:2262},
  start:'muster',
  rewards:{credits:1500,failureCredits:0,licenses:[{vendor:'minbar',level:4}]},
  nodes:{
    muster:{
      title:'Whoever’s still in charge',at:at('epsilon','station'),
      departLine:'Sheridan is already folding the chart. “Docking bay in an hour, Captain. Delenn says I’m to tell you that it isn’t an order. It isn’t. Be there.”',
      text:'Sheridan has his jacket off and a star chart of the Centauri border on the desk, held flat by a cold coffee cup and a Minbari paperweight.\n\nSheridan: “The Narn and the Drazi are bombing Centauri Prime. They didn’t ask the Alliance and they didn’t ask me. Those raiders were Centauri ships with nobody aboard, and somebody wants us at each other’s throats.” He taps the chart. “Delenn and I are going down there to talk to whoever’s still in charge. The fleet goes with us. You’ve seen these things up close. I want you there.”',
      voices:[{speaker:'Sheridan',text:'Michael’s staying here to keep the lights on. I’m keeping an eye on him.',when:is('ch5.flask','told')},
        {speaker:'Garibaldi',text:'I’ll be on the comm. Somebody’s got to mind the store.',when:is('ch5.flask','kept')},
        {speaker:'Sheridan',text:'That thing you pulled out of the courier? The inquiry says it’s grown, not built. Keep that in mind when you’re up there.',when:is('ch5.pod','inquiry')}],
      objective:{type:'choice'},
      choices:[continueTo('go','conduct','Go down to the docking bay','Your ship is fuelled. Someone is waiting beside it.')]
    },
    conduct:{
      title:'Whose colours',at:at('epsilon','station'),
      departLine:'The attaché bows exactly as far as courtesy requires. “The court will know your answer, Captain, whichever it is.”',
      text:'A Centauri in court colours is waiting at your ship, with a sealed packet and a courtier’s smile that doesn’t move.\n\nCourt attaché Teodor Mavelli: “Captain. The Regent, who rules until we have an emperor, guarantees safe passage over Centauri Prime to neutral captains. Fly under our conduct and our ships will know your hull as a friend’s. The court asks only that you tell the palace what you see up there. It pays its friends.” He names a sum.\n\nLennier, by message from the flagship: “Captain. Delenn asks if you will fly under Ranger colours with us. She says it is not an order. I am to add that she would like it very much.”',
      objective:{type:'choice'},
      choices:[
        {id:'rangers',label:'Fly under Ranger colours with Delenn’s fleet',pull:'order',consequence:'A Ranger White Star flies as your wingmate. You fly as one of the fleet.',
          next:'approach',effects:[flag('ch5.conduct','rangers'),remember('canon_delenn')]},
        {id:'court',label:'Take the court’s conduct and its fee',pull:'ambition',consequence:'+500 cr. You fly alone, paid well, reporting to the palace.',
          next:'approach',effects:[flag('ch5.conduct','court'),credits(500)]}
      ]
    },
    approach:{
      title:'Centauri Prime',
      text:'Three jumps to Centauri Prime, by Beta Hydri and Delta Pavonis. Fly to the fleet’s marker above the planet’s limb. The night side is full of small lights that should not be there.',
      enter:[
        // The President's White Star holds behind the line until the descent (released there, then flies its route down and out of sight)
        // at 150 m/s (120 before the ship speed scale): the speed of the fleet's slowest ships, the Narn heavy cruisers.
        {type:'spawn',group:'flagship',systemId:'centauri_prime',position:fallOrbit.points.flagship,ships:[{hullId:'white-star',name:'White Star (the President)',role:'support',faction:'minbari',invulnerable:true}],
          route:{destination:fallOrbit.points.descent,speed:120,independent:true,jumpOut:true},hold:true,hostile:false,formation:'loose'},
        {type:'spawn',group:'fleet',systemId:'centauri_prime',position:fallOrbit.points.fleet,ships:[{hullId:'white-star',name:'White Star',role:'support',count:4,faction:'minbari',tier:'veteran'}],hostile:false,formation:'line'},
        // The Narn cruisers and the Drazi Sun-Hawks are mortal and in the battle (spec rule-5 exception; owner 2026-12-05).
        {type:'spawn',group:'bombardment',systemId:'centauri_prime',position:fallOrbit.points.bombardment,ships:[{hullId:'gquan',name:'Narn heavy cruiser',role:'support',count:2,faction:'narn'}],hostile:false,formation:'line'},
        {type:'spawn',group:'drazi',systemId:'centauri_prime',position:fallOrbit.points.drazi,ships:[{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'support',count:2,faction:'drazi'}],hostile:false,formation:'line'},
        {type:'bodyStrike',systemId:'centauri_prime',kind:'bombard',by:'bombardment',chargeSeconds:3},
        // Earned support: Delenn's wingmate (conduct), and Green Ninth's Drazi escort if the freighter came through Zagros whole.
        {type:'spawn',group:'wingmate',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:300,up:300,along:2900}),ships:[{hullId:'white-star',name:'Ranger escort',role:'support',faction:'minbari',tier:'veteran'}],hostile:false,defendGroup:'flagship',formation:'loose',when:is('ch5.conduct','rangers')},
        {type:'spawn',group:'ninth',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:-600,up:300,along:3100}),ships:[{hullId:'sun-hawk',name:'Green Ninth’s escort',role:'support',faction:'drazi',tier:'veteran'}],hostile:false,defendGroup:'bombardment',formation:'loose',when:is('ch5.convoy','clean')}],
      hails:[{id:'delenn',speaker:'Delenn, fleet channel',text:'Captain, the President has asked the Narn and the Drazi to hold their fire while we go down. They have not yet answered. That, too, is an answer.',systemId:'centauri_prime',trigger:{kind:'presence'}},
        {id:'wingmate',speaker:'Ranger escort',text:'Captain, I am on your wing. Delenn’s orders. She was specific.',systemId:'centauri_prime',when:is('ch5.conduct','rangers'),trigger:{kind:'proximity',group:'wingmate',distance:2000}},
        {id:'nakesh',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'Alliance fleet. We have waited a hundred years to fire on this world. We can wait for a President. Not for long.',systemId:'centauri_prime',trigger:{kind:'proximity',group:'bombardment',distance:4000}},
        {id:'vir',speaker:'Vir Cotto, by message from Centauri Prime',text:'Captain, it’s Vir. I’m— I’m in the palace. Mostly under a table. Please tell the President the people in the city didn’t do this. Most of them don’t even know what “this” is.',systemId:'centauri_prime',trigger:{kind:'proximity',group:'flagship',distance:2500}}],
      objective:{type:'travel',systemId:'centauri_prime',position:fallOrbit.points.marker,radius:1500},
      onSuccess:'line'
    },
    line:{
      title:'Nobody aboard',music:'battle',
      text:'Centauri warships rise into the light. Their running lights are on and their channels are dead. Select a warship within 2.5 km and keep it ahead for six seconds to mark it for the fleet. Keep the fighters off the President’s ship. Watch the moon.',
      alert:'Keep allied strength at 30% or higher. Keep fighters off the President’s White Star. If its strain meter fills, the line breaks.',
      enter:[flag('ch5.presidentCovered','clean'),
        {type:'spawn',group:'crewless',systemId:'centauri_prime',position:fallOrbit.points.crewless,ships:[{hullId:'octurion',name:'Centauri warship',role:'attacker',count:2,faction:'centauri',tier:'standard'},raiderShip('Centauri warship',1)],hostile:true,attackGroup:'fleet',awake:true,formation:'line'},
        {type:'spawn',group:'raiders',systemId:'centauri_prime',position:fallOrbit.points.raiders,ships:[raiderShip('Centauri warship',2)],hostile:true,attackGroup:'bombardment',awake:true,formation:'line'},
        {type:'spawn',group:'drones',systemId:'centauri_prime',position:fallOrbit.points.drones,ships:droneWing('Crewless wing'),hostile:true,attackGroup:'flagship',awake:true,formation:'loose'},
        {type:'spawn',group:'dark',systemId:'centauri_prime',position:fallOrbit.points.dark,ships:darkShip(.45),hostile:true,attackGroup:'fleet',anchored:true,formation:'loose'},
        {type:'retarget',group:'fleet',attackGroup:'crewless'},{type:'retarget',group:'bombardment',attackGroup:'raiders'}],
      battle:{allies:['fleet','bombardment','drazi','wingmate','ninth'],enemies:['crewless','raiders','drones','drones2','drones3','dark']},
      designation:{groups:['crewless','raiders','dark'],lockSeconds:6,holdSeconds:25,multiplier:1.6,shroudLock:1.5},
      ward:{group:'flagship',strain:5000},
      events:[fallHail('order',2,'Sheridan, fleet channel','All ships, this is Sheridan. Those aren’t Centauri crews. There’s nobody aboard. Fire at will, and protect the Narn and Drazi ships. I don’t care how angry they are, they’re ours.'),
        {id:'unmasked',after:0,trigger:{kind:'designated',group:'dark'},effects:[],hail:{speaker:'Delenn, fleet channel',text:'I have seen ships like that once, at the end of the war. I had hoped not to see them again. Fire on it. All of you.',systemId:'centauri_prime'},beat:{focus:'dark',seconds:5,cue:'critical',line:null}},
        fallHail('mark',12,'Lennier, fleet channel','Captain, the President asks that you mark targets for the fleet. I ask that you also watch the moon. Something is there that our sensors decline to see.',{unless:'unmasked'}),
        fallHail('smear',24,'Your scanner','Unresolved contact in the moon’s shadow. Select it within 2.5 km and keep it ahead for nine seconds to unmask it.',{unless:'unmasked'}),
        // Fresh wings keep coming while the dark ship stays (each wave of three as the first thins; never after it leaves).
        fallHail('wave2',70,'Warleader Ghorvat, Drazi Sun-Hawk','More wings! From nothing! Who builds wings from nothing?',{when:{not:{groupDeparted:'dark'}},
          effects:[{type:'spawn',group:'drones2',systemId:'centauri_prime',position:fallOrbit.points.wings,ships:droneWing('Crewless wing'),hostile:true,attackGroup:'flagship',awake:true,formation:'loose'}]}),
        fallHail('wave3',140,'Lennier, fleet channel','Another wing, out of the moon’s shadow. Whatever is there is not tiring.',{when:{not:{groupDeparted:'dark'}},
          effects:[{type:'spawn',group:'drones3',systemId:'centauri_prime',position:fallOrbit.points.wings,ships:droneWing('Crewless wing'),hostile:true,attackGroup:'fleet',awake:true,formation:'loose'}]}),
        // Gated on the White Star group itself (the weakest living hull), not on the whole allied side.
        fallHail('lost',0,'Lennier, fleet channel','White Star Seven is hit hard. Her Anla’shok are still firing.',{trigger:{kind:'hull',group:'fleet',fraction:.4}}),
        fallHail('bleeding',0,'Sheridan, fleet channel','We’re bleeding. Whatever’s behind that moon, find it and hurt it, and do it now.',{when:{battleBelow:{side:'allies',fraction:.5}}}),
        fallHail('close',0,'Lennier, fleet channel','Captain, they are inside our guns. The President is pretending not to notice. I am not.',{when:{wardStrained:{group:'flagship',fraction:.5}},effects:[flag('ch5.presidentCovered','close')]}),
        // Drive off the controller and the whole line dies at once (engine item C5), then the bombardment captains' cheers.
        {id:'fled',after:0,trigger:{kind:'departed',group:'dark'},effects:[...crippleAll(crewlessGroups),
          {type:'hailBurst',systemId:'centauri_prime',spacing:1.5,lines:[{speaker:'Narn heavy cruiser',text:'They’ve stopped!'},{speaker:'Drazi Sun-Hawk',text:'Dead! All dead! Nobody shot them!'},
            {speaker:'White Star Three',text:'Confirm, no power on any hull.'},{speaker:'Narn heavy cruiser',text:'What did that?'}]}],
          hail:{speaker:'Sheridan, fleet channel',text:'Hold your fire. Hold your fire. Let ’em drift. Captain, I’m going down. Take us to the corridor.',systemId:'centauri_prime'},
          beat:{focus:'crewless',seconds:6,cue:'triumph',line:null}}],
      objective:{type:'all',objectives:[{type:'down',group:'crewless'},{type:'down',group:'raiders'},{type:'down',group:'drones'}]},
      failWhen:{any:[{battleBelow:{side:'allies',fraction:.3}},{wardStrained:'flagship'}]},
      timeout:720,onSuccess:'descent',onFailure:'broken'
    },
    descent:{
      title:'The corridor',
      text:'The remaining crewless ships have stopped firing. The President’s White Star is moving toward the planet. Fly beside it to the descent corridor at the limb.',
      enter:[{type:'ceaseFire',groups:crewlessGroups},{type:'jumpOut',group:'dark'},{type:'release',groups:['flagship']}],
      hails:[{id:'covered',speaker:'Your log',text:'The fighters came within a hundred metres of the President’s ship. Lennier will never mention it.',systemId:'centauri_prime',when:is('ch5.presidentCovered','close'),trigger:{kind:'presence'}}],
      events:[fallHail('nervous',6,'Delenn, fleet channel','John has asked me to say that he is not nervous. I am to say it twice.'),
        fallHail('corridor',22,'Lennier, fleet channel','Corridor in sight. Marked. The fleet will attend to the rest.')],
      objective:{type:'escort',group:'flagship',systemId:'centauri_prime',destination:fallOrbit.points.descent,radius:1200,minSurvivors:1},
      onSuccess:'crowning'
    },
    crowning:{
      title:'In white',
      text:'The flagship’s shuttle drops into the cloud over the burning capital, and the channel goes quiet.\n\nDays later, the palace releases the President and Delenn. The Regent is dead.\n\nEvery channel over Centauri Prime carries the same picture: Londo Mollari, in white, in the palace.\n\nLondo, open channel: “People of the Republic. The Alliance we joined has set fire to our cities. Very well. We have learned the lesson it came to teach. As of today, Centauri Prime leaves the Interstellar Alliance. We will rebuild. We need no one’s permission.” A pause that is a little too long. “We have done it before.”\n\nThe order goes out for the surviving ships to withdraw. The dead Centauri hulls are still tumbling in orbit when you leave.',
      enter:[...canonFall,{type:'jumpOut',group:'fleet',withGroups:['bombardment','drazi']}],
      voices:[{speaker:'Your mail',text:'A sealed court packet holds your fee and a line in a careful hand: “The palace remembers its friends.”',when:is('ch5.conduct','court')}],
      objective:{type:'choice'},
      choices:[continueTo('home','months','Fly home','Back to Babylon 5.',{effects:[reputation('narn',2),reputation('drazi',2),reputation('minbari',3)]})]
    },
    months:{
      title:'Months',
      text:'Months later, Babylon 5 calls you home. Dock at the station.',
      voices:[{speaker:'Your log',text:'The line broke over Centauri Prime, and history went on without it. Nobody on the station says so to your face.',when:is('ch5.lineBroken',true)}],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      // A save that finished the campaign before this mission existed has already flown the coda (as 'Objects at Rest'): it ends here.
      branches:[{when:{any:[is('ch5.forward','who'),is('ch5.forward','want')]},next:'replayEnd'}],
      onSuccess:'departures'
    },
    replayEnd:{
      title:'You were there for that',at:at('epsilon','station'),
      text:'Months later, the station empties and the President leaves for Minbar. You were there for that already.',
      objective:{type:'choice'},
      choices:[continueTo('done','success','Stand down','The log was already written.',{epilogue:'The President and Delenn returned from the palace. Londo Mollari is Emperor, and Centauri Prime has left the Alliance.'})]
    },
    broken:{
      title:'The line broke',
      text:'The Alliance line breaks over Centauri Prime. The President’s White Star turns away from the corridor.\n\nSheridan and Delenn reach the palace by another route. Days later, word comes that both have been released. The Regent is dead. Londo Mollari is Emperor, and Centauri Prime has left the Alliance.',
      objective:{type:'choice'},
      // Failure never decides canon (chapter 4's lesson): the President still goes down by another road, and Londo is still crowned.
      // A broken line still flies the coda (last fork, Ranger commission, campaign end) for 500 cr instead of 1,500. One choice, not a
      // fork (a second option would need a pull). The failure-endings test still finds the escort legs (descent, coda) as failure paths.
      choices:[continueTo('home','months','Fly home','The Alliance pays 500 cr for your service on the line.',{effects:[...canonFall,flag('ch5.lineBroken',true),credits(-1000)]})]
    },
    ...coda
  }
});
