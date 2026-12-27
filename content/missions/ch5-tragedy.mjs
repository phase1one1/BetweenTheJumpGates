// 5.1 A Tragedy of Telepaths (script docs/plans/scripts/ch5-tragedy.md, design card docs/missions/ch5/ch5-tragedy.md).
// The captain is never in the room where it happens: a knock in a crate, a lamp over a lock, a voice on the security band.
import {gateArrival,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {smallFavour} from './standing.mjs';
import {cargo,flag,remember,credits,at,continueTo,is} from './ch5-shared.mjs';

// Chapter 5 follows chapter 4's finale.
const chapterFourFinale='ch4-endgame';
const psi=(amount,reason)=>({type:'psiHeat',amount,reason});
const lights=(row,state,extra={})=>({type:'stationLights',systemId:'epsilon',portId:'station',row,state,...extra});
const present=(id,systemId,speaker,text,extra={})=>({id,speaker,text,systemId,trigger:{kind:'presence'},...extra});
const timed=(id,after,systemId,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:{speaker,text,systemId},...extra});
const sinceFlight={trigger:{kind:'elapsed',since:'flight'}};

// Who is in the crate. Sera Tal, unless she went to the Corps in "One missing person" or her ferry was lost: then the cadet Jory Tamm.
const ferryLost={all:[is('side.sera','fled'),{resolved:'side-missing'},{not:{completed:'side-missing'}}]};
const joryComes={any:[is('side.sera','lawful'),ferryLost]},seraComes={not:joryComes};
const jorySeen={visited:'cadet'},seraSeen={not:jorySeen};// the same person, once the ramp scene has been played
// One line, whichever of the two is there to say it. `known` says how the step can tell.
const early=[['jory','Jory Tamm',joryComes],['sera','Sera',seraComes]],aboard=[['jory','Jory Tamm',jorySeen],['sera','Sera',seraSeen]];
const runawayEvents=(people,id,after,systemId,where,text,{also=[],...extra}={})=>people.map(([who,name,when])=>
  timed(id+'-'+who,after,systemId,name+', '+where,text,{when:also.length?{all:[...also,when]}:when,...extra}));
const runawayHails=(people,id,systemId,where,text,trigger)=>people.map(([who,name,when])=>({id:id+'-'+who,slot:id,speaker:name+', '+where,text,systemId,trigger,when}));

// The two fighters that listen on the way in cross the lane between the gate and the station, back and forth. They never go so far from it that
// the straight way in is out of their hearing (500 m). From 750 m they give chase, so at first they stay clear of the arrival point.
// After fifty seconds they come nearer to the gate, for a pilot who only waits there.
const onLane=(across,along=-1700)=>landmarkPoint('epsilon','gate',{across,up:20,along}),sweepStart=onLane(-400),sweepRight=onLane(400),SWEEP_SPEED=36;
const sweeps=[1,2,3,4,5,6,7,8].map(turn=>({id:'sweep-'+turn,after:27*turn-4,following:'omega',trigger:{kind:'elapsed'},
  effects:[{type:'reroute',group:'listeners',destination:onLane(turn%2?-400:400,turn<2?-1700:-1250),speed:SWEEP_SPEED}]}));
// The first two lines of the night are said on the flight round the station. A fast ship is at the lock before them: it hears the rest there.
const spoken={any:[{hailed:'good-one-jory'},{hailed:'good-one-sera'}]};
const linedUp=(after,extra)=>timed('trip',after,'epsilon','Zack Allan, security band','Outer lock, it’s Zack. They’re lining up in here, carrying each other’s bags. It’s like the quietest school trip you ever saw. Watch for the green light.',extra);
// The rest of the night, counted from the runaway’s line.
const night=(id,after,...line)=>timed(id,after,...line,{following:'aboard-soon'});
const goodOne=(after,extra)=>runawayEvents(early,'good-one',after,'epsilon','security band','Captain, it’s me. Byron says we’re all getting on ships. I told them I know a good one.',extra);
// Black Omega Three answers the pilot who carries the crystal. The Anchorage leaves the channel to him.
const marshHears={all:[is('ch5.byron','dossier'),{not:{groupDown:'marsh'}}]};
// Off the outer lock on the dark side of the hull: the station's marker plus the lamp of content/systems/station-lights.json, 350 m out: near enough to see
// them, with room to stop.
const lockDoor=[416,-8,-2061];
// The lamp and the middle of the row of windows, where the eye belongs: a short look on arrival, and the quiet view of the red light.
const lockLamp=[66,-8,-2061],lockView={systemId:'epsilon',position:lockLamp};

const wayfarerGate=gateArrival('wayfarer'),cutterApproach=landmarkPoint('wayfarer','wayfarer-port'),
  roundCarrier=landmarkPoint('wayfarer','wayfarer-port',{across:-2000,up:200,along:500});// the way round her: on the side away from the fighters
// The Epsilon flight sweeps the departure lane; a second flight waits on the inbound side of the Tau Ceti gate.
const blackOmegaFlight=(group,systemId,position,count,tier,name='Black Omega Lightning')=>({type:'spawn',group,systemId,position,
  ships:[{hullId:'psi-starfury',name,role:'attacker',count,faction:'earth',tier}],hostile:true,awake:true,formation:'loose'});
const departureFighters=['departure-flight','departure-third'],houndGroups=['hounds','marsh'],pursuitFighters=[...departureFighters,...houndGroups,'habits'];
const endPatrol=[{type:'ceaseFire',groups:departureFighters},{type:'release',groups:departureFighters,depart:true}];
const breakOffPursuit=[{type:'ceaseFire',groups:[...pursuitFighters,'pursuit-carrier']},
  {type:'release',groups:[...departureFighters,'habits'],depart:true},
  {type:'release',groups:houndGroups,depart:true,recoverGroup:'pursuit-carrier'}];
// Shot down in either system: whichever flight was out goes home.
const shotDownPursuit=[{type:'ceaseFire',groups:[...pursuitFighters,'pursuit-carrier']},{type:'release',groups:pursuitFighters,depart:true}];

const brownNews='Brown Sector was fed for one night, and Byron died there before morning.';
// Fork B is the same choice whoever is on the ramp. The choice flag records the attempt, including in old saves: only a completed escort
// confirms that the runaway got out.
const runawayChoices=(contactId,name,them)=>[
  {id:'hide',label:'Take '+name+' to the door at Tau Ceti',pull:'order',consequence:'The Psi Corps will chase you to Tau Ceti and remember your ship. The people who hide telepaths will trust you.',
    next:'run',remembers:contactId,effects:[flag('ch5.sera','hidden'),{...psi(13,'You hid a runaway telepath from the Corps'),flat:true}]},
  {id:'handover',label:'Let Bester take '+name,pull:'ambition',consequence:'+150 cr. The Corps keeps '+them+' for good and pays less attention to you. The people who hide telepaths will hear about it.',
    next:'handover',effects:[flag('ch5.sera','corps'),credits(150),remember('canon_bester'),psi(-2,'You handed a runaway telepath to the Corps')]},
  // Word of mouth (Bridie Cobb, Mokafa). Strange Relations (5x06): Lochley holds Byron's people back from Bester with a sixty-day quarantine rule.
  {id:'quarantine',label:'Ask Lochley to sign '+name+' into quarantine',pull:'order',consequence:'You pay the ward 40 cr. Lochley signs, and by Earth’s own law the Corps must wait sixty days. Nobody chases you. Bester will remember it.',
    when:{word:'sixty-days'},requirement:'The common stores keeper at Mokafa Station, who packed the food, knows how Lochley once sent the Corps home empty-handed. You can leave and come back.',
    next:'isolation',remembers:contactId,effects:[flag('ch5.sera','hidden'),flag('ch5.quarantine',true),credits(-40),{...psi(13,'You used the quarantine rule against the Corps'),flat:true}]}
];
// The passenger remembers a captain who got them there, and nobody else.
const landed=next=>({onSuccess:next,branches:[{when:jorySeen,next,effects:[remember('jory_tamm')]},{when:seraSeen,next,effects:[remember('sera_tal')]}]});
const besterKnows=[
  {speaker:'Bester',text:'First you hid Iona Vale from me, and then Sera Tal. I do so admire a consistent person. It makes the paperwork easier.',when:{all:[is('ch1.ionaRegistered',false),is('side.sera','fled'),{yearAtLeast:2262}]}},
  {speaker:'Bester',text:'And you’ve been running errands for Byron. He used to run them for me. He was the best I ever trained, Captain, and just look where a finer class of ideals got him.',when:{all:[is('ch5.byron','dossier'),{yearAtLeast:2262}]}}];
// The ramp, after the fire. Sera and Jory stand in the same place and Bester says the same thing about either.
const ramp=({who,sleeve,hers,her,the,shes})=>'Smoke has got into the station’s air by the time Lyta Alexander walks out of the lift. Nobody stands near her. Behind her is '+who+', '+sleeve+'.'
  +'\n\nLyta: “Byron’s dead. Days ago he made me promise to go when he asked me to, and he wouldn’t say why. Now I know.” She looks at the smoke. “The others are free. I put an address in each one’s head on the way out, a different safe house for each, so nobody can be made to give up another. '+hers+' is at Tau Ceti.”'
  +'\n\nA man in black gloves crosses the bay without hurrying. Alfred Bester hunts runaway telepaths for the Psi Corps. Byron was his student once. For a moment he looks like someone who has come into a room to fetch something and can’t think what.'
  +'\n\nBester: “Captain. Your Captain Lochley has a list of everyone who was in there, and an order that sets them free. I’ve read it. It’s a very generous list.” He finds his smile again, and turns it on '+the+'. “This one isn’t on it. This one came in a box of onions. So I’ll take '+her+' home, where people have been worried about '+her+', and you and I need never discuss vegetables.”';
const besterWaits=pronoun=>'Bester hasn’t moved. “Take your time, Captain. '+pronoun+' isn’t going anywhere. Neither, I think, are you.”';

// 5.0: how the captain flew for Lochley. `called` stands when it was lost before the last craft was dealt with.
const afterSeats=[['burned','I asked for you by name. When I told you to destroy that last alien ship, you destroyed it. You’d be surprised how short that list is.'],
  ['boarded','I asked for you by name. When I told you to destroy that last alien ship, you went aboard it first. For once, somebody who bends an order is what I’m after.'],
  ['called','You launched when I asked for ships. It didn’t go the way either of us wanted. You still launched.',{resolved:'ch5-cheap-seats'}]];
const seatsRemembered=afterSeats.map(([value,text,also])=>({slot:'cheap-seats',speaker:'Captain Lochley',text,when:{all:[is('ch5.gallery',value),{yearAtLeast:2262},...(also?[also]:[])]}}));

export const tragedy={
  id:'ch5-tragedy',version:31,kind:'campaign',chapter:5,side:'none',
  canon:{event:'Byron’s telepaths seal themselves into Brown Sector and ask for a world of their own; Lochley has to call the Corps; Byron trades the guilty for the innocent, Bester pushes in, and Byron dies in a fire he lights himself',episode:'A Tragedy of Telepaths; Phoenix Rising',year:2262},
  title:'5.1 · A Tragedy of Telepaths',
  // Offered in the last days of 2261, before Lochley takes command, so the dock desk passes the lead on; Lochley speaks from `terms`,
  // after the year has turned (canon-speakers: Lochley 2262 only).
  contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
  premise:'Telepaths have sealed themselves into Brown Sector and asked for a world of their own. The station’s new commander wants them fed tonight. Mara Venn says Command asked for a civilian.',
  brief:{job:'Bring a crate of food from Mokafa to the people sealed in Brown Sector.',
    success:'The food reaches Brown Sector.',failure:'The food is lost.',
    risks:['psi-attention','armed-opposition','lasting-choices'],recommend:'Combat-ready ship with one free hold unit'},
  stakes:'One jump to Mokafa and back, then whatever the night brings. 950 cr for each eligible pilot when the food arrives.',
  // 5.0 comes first. A world already in 2262 without it (an older save, or a 5.0 that ended in any way) goes straight on; while 5.0 is being
  // flown, the one-operation rule of the campaign keeps this lead shut.
  requirements:{resolved:[chapterFourFinale],when:{any:[{resolved:'ch5-cheap-seats'},{yearAtLeast:2262}]},minYear:2261,maxYear:2262},
  start:'terms',
  rewards:{credits:950,failureCredits:0,poolFrom:'Mara Venn’s old customers',
    pool:[{outfit:'lumenTurret',grade:'Unique',odds:25},{outfit:'regimePlating',grade:'Unique',odds:25},{outfit:'houseDrive',grade:'Rare',odds:25},{outfit:'listeningArray',grade:'Unique',odds:25}]},
  nodes:{
    terms:{
      title:'Supper for sixty',at:at('epsilon','station'),
      // The year turns when the captain takes the job (decision F), so the 2261 side stories close at a moment the player chooses.
      enter:[{type:'year',value:2262},flag('canon.allianceFounded',true)],
      departLine:'Lochley is already on the next slate. “Mokafa, Captain. One jump. I’ll keep a bay open for you, and for nobody else.”',
      text:'It is 2262. John Sheridan is President of the new Interstellar Alliance, and every screen in the Zócalo replays his words to the fleet: “For justice, for peace, for the future.”\n\nUp in Command, the woman who has his old job doesn’t sit down.\n\nCaptain Elizabeth Lochley: “Sixty telepaths have sealed themselves into Brown Sector. They ran from the Psi Corps, they want a world of their own, and they’d sooner starve than come out without one. The ones who’d sooner shoot got out before the doors closed, and I can’t find them. I can’t get in, either. The people inside get into my welders’ heads, and the welders put down their torches and go to lunch.” She turns a slate towards you. “The law gives me one place to call about telepaths, so I called it. The Corps lands tonight. I don’t have to like it. I want those people fed first.”',
      voices:[{speaker:'Iona Vale, by message',text:'It’s Iona. You told the Corps you’d never heard of me, and I got away. If you’re going into Brown Sector, tell them that. Tell them it can be done.',when:is('ch1.ionaRegistered',false)},
        {speaker:'Iona Vale, by message',text:'You pointed me out to the Corps at Tau Ceti, Captain. I teach for them now. If the people in Brown Sector ask what that’s like, tell them I didn’t get to choose.',when:is('ch1.ionaRegistered',true)},
        {speaker:'Bo, by message',text:'Those people behind the door? They’re the ones who let us in. Me and Mack. If you’re bringing them supper, tell them it’s from Lift Nine.',when:{all:[is('ch5.liftNine',true),{yearAtLeast:2262}]}},
        ...seatsRemembered],
      objective:{type:'choice'},
      choices:[continueTo('take','food','Fetch the food','Fly to Mokafa for the crate.')]
    },
    food:{
      title:'Food from Mokafa',
      instruction:'Fly to Mokafa, one jump away, and dock at Mokafa Station to pick up a crate of food.',
      text:'Fly to Mokafa, one jump, and dock. A crate of food is waiting at the receiving berth.',
      hails:[present('hatch','epsilon','Zack Allan, station security','Zack Allan, security. When you get back, skip the front door. I’ve had guys cutting on it since breakfast, and they keep forgetting what a door is. There’s a hatch.'),
        present('stores','copper_exchange','Mokafa traffic','Food for Babylon 5? Receiving berth. Bridie Cobb at the stores packed it herself. Bring somebody with a strong back.')],
      objective:{type:'dock',systemId:'copper_exchange',portId:'copper_exchange-port'},
      onSuccess:'loaded'
    },
    loaded:{
      title:'A heavy crate',at:at('copper_exchange','copper_exchange-port'),
      requirePresence:true,
      text:'The crate is marked ONIONS. It takes two dockers and a hoist to move it, which seems a lot for onions.',
      enter:[cargo('brown-food','Food crate marked ONIONS')],
      voices:[{speaker:'Nella Orr',text:'It weighs more than the slate says. I wouldn’t mention that to anybody.',when:is('side.missing','fixer')},
        {speaker:'Nella Orr',text:'You went to the Corps to find Sera. So: one crate, as listed. That’s all I have to say to you.',when:is('side.missing','liaison')}],
      objective:{type:'choice'},
      choices:[continueTo('depart','brown','Leave for Babylon 5','Take the crate home.')]
    },
    // Two telepaths fly across the lane and listen. They are not customs: being heard fails nothing, and it is remembered (`ch5.crateHeard`).
    brown:{
      title:'Onions',
      instruction:'Take the crate to Babylon 5 and dock. Keep 500 m away from the Black Omega fighters.',
      text:'Take the crate to Babylon 5 and dock. Keep 500 m from the Black Omega fighters: their pilots can hear a mind at that range. Go wide of them, or slip behind them as they turn.',
      alert:'If the crate is lost, Brown Sector goes hungry.',
      enter:[flag('ch5.crateHeard',false),
        {type:'spawn',group:'listeners',systemId:'epsilon',position:sweepStart,ships:[{hullId:'psi-starfury',name:'Black Omega fighter',role:'customs-checkpoint',faction:'earth',count:2,invulnerable:true}],
          hostile:false,hold:true,formation:'line',route:{destination:sweepRight,speed:SWEEP_SPEED,independent:true}}],
      hails:[{id:'frightened',speaker:'Black Omega Flight',text:'Civilian. Somebody aboard you is very frightened. Is it you?',systemId:'epsilon',trigger:{kind:'scanning',group:'listeners',share:.25},urgent:true},
        ...runawayHails(early,'loud','epsilon','in the hold','Onions. Onions. Onions.',{kind:'scanning',group:'listeners',share:.6}),
        ...early.map(([who,name,when])=>({id:'clear-'+who,speaker:name+', in the hold',text:'They’ve stopped listening. I can feel it, like a door closing. Thank you.',systemId:'epsilon',
          trigger:{kind:'port',portId:'station',distance:1500,clearOf:'listeners'},when:{all:[{eventFired:'round-read'},{not:{cargoDetected:'brown-food'}},...(who==='jory'?[joryComes]:[{not:is('side.sera','lawful')},{not:ferryLost}])]}}))],
      events:[timed('knock',4,'copper_exchange','Your ship','Three knocks. They came from inside the crate.',sinceFlight),
        timed('sera-again',10,'copper_exchange','Sera, in the hold','Captain? It’s Sera. Please don’t stop. You got me out once. Now I’m trying to get in. My friends are behind that door, and they’re hungry.',{...sinceFlight,when:{all:[is('side.sera','fled'),{not:ferryLost}]}}),
        timed('sera-new',10,'copper_exchange','Sera, in the hold','Hello? I’m Sera. I’m in with the onions. Please don’t stop. I ran from the Corps, and so did everybody behind that door. I want to be with them.',{...sinceFlight,when:{not:{any:[is('side.sera','fled'),is('side.sera','lawful')]}}}),
        timed('jory',10,'copper_exchange','Jory Tamm, in the hold','Um. Hello. Jory Tamm. I was a Corps cadet until last week. Byron says a telepath can just be a person. I wanted to hear him say it.',{...sinceFlight,when:joryComes}),
        // The sweep starts when somebody is there to see it.
        {id:'omega',after:0,trigger:{kind:'proximity',group:'listeners',distance:10000},effects:[{type:'release',groups:['listeners']}],
          hail:{speaker:'Black Omega Flight',text:'All inbound ships, this is the Psi Corps. We’re looking for telepaths without papers. Stay in the lane, and think about whatever you like.',systemId:'epsilon'}},
        ...runawayEvents(early,'round',1,'epsilon','in the hold','They’re like me. If they get close they’ll hear me being scared. Go round. And think about something loud. Think about onions.',{following:'omega'}),
        {id:'round-read',after:11,following:'omega',trigger:{kind:'elapsed'},effects:[]},// her thanks come after her warning has been read
        ...sweeps,
        {id:'heard',after:0,trigger:{kind:'elapsed'},when:{cargoDetected:'brown-food'},effects:[flag('ch5.crateHeard',true)]},
        timed('form',5,'epsilon','Captain Lochley','Black Omega, that ship is on station business, and it docks. If you’d like to complain, there’s a form. It’s eleven pages long. I wrote it.',{following:'heard'})],
      objective:{type:'smuggle',cargo:'brown-food',systemId:'epsilon',portId:'station',mustAvoidDetection:false,detectorGroup:'listeners',detectionRadius:500,pursuitStartFactor:1.5,scannerLabel:'Black Omega fighters',scanSeconds:4,
        listening:{meter:'They can hear you',speaker:'Black Omega Flight',text:'Thank you, Captain. That’s all we wanted to know.'}},
      onSuccess:'byron',onFailure:'hungry'
    },
    byron:{
      title:'Brown Sector',at:at('epsilon','station'),speaker:{name:'Byron',role:'Telepath, Brown Sector',channel:'local'},
      departLine:'Byron doesn’t move. “Carry it or leave it, Captain. Only let it be you who chooses. In here, that is the one thing we have.”',
      text:'Zack Allan is waiting by a hatch with a screwdriver behind one ear. “My captain’s up there,” he says, and looks at the ceiling. “In an air duct. Going to talk to him herself. This morning she’d have had my badge for suggesting it, and then all of a sudden it was her idea.” He knocks. “This one only opens from their side. … If you see Lyta in there, tell her—” He thinks about it. “Tell her I’ve still got the hatch.”\n\nIt opens. Beyond it, a corridor is full of people sitting on the floor without a word. The crate opens from the inside. Somebody cries out, and then they are all on their feet, and for a minute nobody in Brown Sector is thinking about food.\n\nByron waits until it is over. He has a long coat and a gentle voice. “Supper,” he says, “and one more to sit down to it. We had asked for neither, Captain. I was brought up to believe that a gift is only a debt in good clothes. I should so like to have been wrong.” He puts a data crystal in your hand. “This is what the Corps did to us, in its own words. The names it took from its children are in there. By tonight I would like them to be somewhere else.”\n\nThe woman behind him is Lyta Alexander. The Vorlons, a far older race, made her the strongest telepath alive, and she loves this man. “If you carry it, the Corps will know,” she says. “Not from your ship. From you. He won’t tell you that, so I am.”',
      voices:[{speaker:'Byron',text:'I am told that Bester once asked you for a list of telepaths, the ones the Corps had sold and frozen, and you would not give it to him. It is a rare gift, Captain, to be deaf at the right moment.',when:{all:[is('ch3.manifest','kept'),{yearAtLeast:2262}]}},
        // The woman from the Earthforce destroyer's spine (4.4 pod fork).
        {speaker:'Byron',text:'You found one of us wired into an Earthforce destroyer, and you took her to a doctor, and not to the Corps. We sang for you that night, Captain. You would not have heard it.',when:{all:[is('ch4.darkness','franklin'),{yearAtLeast:2262}]}},
        {speaker:'Lyta Alexander',text:'You found a woman wired into a destroyer, and you gave her to Bester. She’s back in a Corps uniform. Byron won’t have your name said in here. I wanted to see if you’d flinch.',when:{all:[is('ch4.darkness','corps'),{yearAtLeast:2262}]}}],
      objective:{type:'choice'},
      choices:[
        {id:'dossier',label:'Carry the crystal off the station',pull:'order',consequence:'No pay. You will have the only copy of the names the Corps took from its own pilots. The Corps will notice your ship.',
          next:'lockRun',effects:[flag('ch5.byron','dossier'),remember('canon_lyta'),...smallFavour('civilian'),psi(3,'You carried Byron’s crystal off the station')]},
        {id:'terms',label:'Leave it, and sign Lochley’s statement',pull:'ambition',consequence:'+150 cr. The statement says that Lochley fed them and offered them a way out. The crystal stays in Brown Sector, with Byron.',
          next:'lockRun',effects:[flag('ch5.byron','terms'),credits(150),remember('canon_lochley'),...smallFavour('earth')]}
      ]
    },
    // Thirty windows and a lamp on the dark side of the hull. The night happens on the other side of them, over the radio, on time and
    // whatever the pilot does: `patience` moves on without one who stays away, and `noHold` never asks for more than being there.
    lockRun:{
      title:'Sixty seats',
      instruction:'Undock and fly round the station to the marked outer lock at Brown Sector.',
      text:'Byron will hand over the guilty if the innocent can go free, and Lochley has agreed. Undock, fly round to the outer lock at Brown Sector, and be the first ship to take them.',
      enter:[lights('outer-lock-windows','on',{color:'warm'}),lights('outer-lock-lamp','on',{color:'amber'})],
      events:[timed('first',1,'epsilon','Captain Lochley','Captain, some of his people took hostages in Medlab. Byron stopped it himself. Now he’s giving me the ones who did the shooting, and the rest walk. Outer lock, Brown Sector. You’re first.',sinceFlight),
        linedUp(9,sinceFlight),...goodOne(16,sinceFlight)],
      objective:{type:'travel',systemId:'epsilon',position:lockDoor,radius:250,patience:150},
      onSuccess:'lock'
    },
    lock:{
      title:'The outer lock',instruction:'Stay within 300 m of the outer lock for about a minute, until the lamp turns green.',music:'tension',
      text:'Hold beside the lock with your door open. The lamp turns green when they come.',
      events:[{id:'look',after:1,trigger:{kind:'elapsed'},effects:[],beat:{focus:'listeners',position:lockLamp,seconds:6,cue:null,line:null}},
        linedUp(2,{when:{not:{hailed:'trip'}}}),
        {id:'lined-up',after:0,trigger:{kind:'elapsed'},when:{all:[{hailed:'trip'},{not:spoken}]},effects:[]},
        ...goodOne(7,{following:'lined-up'}),
        {id:'aboard-soon',after:0,trigger:{kind:'elapsed'},when:spoken,effects:[]},
        night('family',5,'epsilon','Bester, security band','Captain Lochley, you tell me I have no jurisdiction here. I’m sure you’re right. But that’s my family in that line, and what family waits for paperwork? Don’t get up.'),
        night('back',14,'epsilon','Zack Allan, security band','Hey. Hey! Bester, you’re not supposed to be— Will you get back behind the line? You’re scaring them. Get back—'),
        night('fuel',21,'epsilon','Zack Allan, security band','Hold your fire! There’s a fuel line open. It’s all over the deck. Nobody shoot. Nobody shoot!'),
        night('promise',31,'epsilon','Byron, security band','Lyta. You promised to go when I asked you. I am asking. … The rest of you, who did the harm: come and stand by me. It is not far, and we are not going back.'),
        // The next step clears the radio, so this stays on the screen for six seconds before the windows flash.
        night('lit',40,'epsilon','Zack Allan, security band','Byron’s got a gun, and he’s pointing it at the fuel. Byron! Byron, don’t! … Everybody out! Out!'),
        {id:'dark',after:46,following:'aboard-soon',trigger:{kind:'elapsed'},effects:[]}],
      objective:{type:'wait',seconds:0,systemId:'epsilon',position:lockDoor,radius:300,noHold:true,until:{eventFired:'dark'}},
      onSuccess:'silence'
    },
    // Nothing to do and nothing to hear: the row of windows goes dark, and the lamp turns red. The step asks for nothing until Lochley speaks.
    silence:{
      title:'Red light',instruction:'Wait at the outer lock for a few seconds. The lamp over it is red.',music:'silent',radio:'clear',quiet:lockView,
      text:'The lamp over the lock is red.',
      enter:[lights('outer-lock-windows','sweep',{seconds:4}),lights('outer-lock-lamp','on',{color:'red'})],
      events:[timed('close',14,'epsilon','Captain Lochley','Captain. … Close your door. Nobody’s coming to you. The ones who got out went the other way, into the station. Dock when you can.'),
        {id:'closed',after:20,trigger:{kind:'elapsed'},effects:[]}],// her line is read before the step asks for the dock
      objective:{type:'wait',seconds:0,until:{eventFired:'closed'}},
      onSuccess:'lockHome'
    },
    lockHome:{
      title:'Close your door',instruction:'Dock at Babylon 5.',music:'silent',
      text:'Dock at Babylon 5.',
      events:[timed('bays',4,'epsilon','Lieutenant Corwin, Command','All ships, Babylon 5 control. Bays four through nine are open for, uh, for anybody coming out. Please stay off this channel. Please.')],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      branches:[{when:joryComes,next:'cadet'}],
      onSuccess:'runaway'
    },
    runaway:{
      title:'One who isn’t on the list',at:at('epsilon','station'),
      departLine:besterWaits('She'),
      text:ramp({who:'Sera',sleeve:'in borrowed overalls, with one sleeve burned',hers:'Hers',her:'her',the:'Sera'}),
      voices:[{speaker:'Sera',text:'I was only in there four hours. They made me eat first.'},...besterKnows],
      objective:{type:'choice'},
      choices:runawayChoices('sera_tal','Sera','her')
    },
    cadet:{
      title:'One who isn’t on the list',at:at('epsilon','station'),
      departLine:besterWaits('The boy'),
      text:ramp({who:'Jory Tamm',sleeve:'a boy in a Corps cadet’s tunic, with one sleeve burned',hers:'His',her:'him',the:'Jory'}),
      voices:[{speaker:'Jory Tamm',text:'He did say it. He said a telepath can be anybody. Then he asked if I’d eaten.'},
        {speaker:'Sera, in Corps uniform behind Bester',text:'Hello, Captain. It’s better than it sounds. Mostly.',when:is('side.sera','lawful')},...besterKnows],
      objective:{type:'choice'},
      choices:runawayChoices('jory_tamm','Jory','him')
    },
    run:{
      title:'Run for the gate',
      instruction:'Undock, get past Black Omega to the jumpgate and fly by Ross 128 to Tau Ceti.',
      text:'Undock, get past Black Omega to the jumpgate, and take the course by Ross 128 to Tau Ceti.',
      alert:'Reach Tau Ceti within three minutes, in this ship. If you are late or shot down, the Corps takes your passenger.',
      // The hidden road (spec 17.19) sends a freighter with bad steering, for a pilot it trusts.
      enter:[{type:'spawn',group:'margin',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:220,up:40,along:-2350}),
        ships:[{hullId:'cargo',name:'Patient Margin',role:'set-piece',faction:'civilian',invulnerable:true}],hostile:false,when:{road:{min:1}},
        route:{destination:landmarkPoint('epsilon','gate',{across:220,up:40,along:-1400}),speed:18,independent:true,departs:true}}],
      hails:[present('lochley','epsilon','Captain Elizabeth Lochley, Babylon 5 command','Captain, I did not authorise this, and I’ll be saying so, loudly, on the record. … Get through that gate.'),
        ...runawayHails(aboard,'address','new_harbor','aboard','The address is in my head like a tune. A green lamp, and somebody called Kessa, who doesn’t ask questions.',{kind:'presence'})],
      events:[{id:'black-omega',after:0,...sinceFlight,effects:[blackOmegaFlight('departure-flight','epsilon',landmarkPoint('epsilon','gate',{across:450,up:135,along:-1700}),2,'veteran')]},
        // The pilots who heard the crate had time to call a friend.
        {id:'third',after:0,...sinceFlight,when:is('ch5.crateHeard',true),effects:[blackOmegaFlight('departure-third','epsilon',landmarkPoint('epsilon','gate',{across:-450,up:135,along:-1700}),1,'veteran')]},
        timed('thrust',2,'epsilon','Black Omega Flight','Civilian vessel, cut thrust. We have your registry and your jump clearance.',sinceFlight),
        // She turns across the lane at once, and speaks when Black Omega has finished its order.
        {id:'steering',after:5,...sinceFlight,when:{road:{min:1}},effects:[{type:'maneuver',group:'margin',destination:landmarkPoint('epsilon','gate',{across:-420,up:40,along:-1950}),speed:45},{type:'ceaseFire',groups:departureFighters}]},
        timed('steering-gone',10.5,'epsilon','Freighter Patient Margin','Oh dear. My steering’s gone. I’m right across the lane, aren’t I? So sorry, officers. This may take me some time.',{...sinceFlight,when:{road:{min:1}}}),
        {id:'round-her',after:15,following:'steering',trigger:{kind:'elapsed'},effects:[{type:'release',groups:departureFighters,resume:true}]},
        ...runawayEvents(aboard,'worst',8,'epsilon','aboard','They’re not angry. I can hear them. They think they’re bringing me home. That’s the worst part.',{...sinceFlight,also:[{road:{max:0}}]})],
      objective:{type:'travel',systemId:'wayfarer',position:wayfarerGate,radius:1500,sameShip:true},
      timeout:180,onSuccess:'chase',onFailure:'stopped',
      failureBranches:[{cause:'objective',next:'shotDown'}]
    },
    chase:{
      title:'Break through to Cutter Anchorage',
      instruction:'Fly round the Corps carrier to the marker, then turn for Cutter Anchorage.',
      text:'A Corps carrier is across the straight course to Cutter Anchorage, and Black Omega fighters are already on the lane. Fly round her to the marker, then turn for the Anchorage. You don’t have to destroy her.',
      alert:'Get within 500 m of Cutter Anchorage before the Corps cuts you off. If you are shot down, it takes your passenger.',
      enter:[
        {type:'spawn',group:'pursuit-carrier',systemId:'wayfarer',position:landmarkPoint('wayfarer','wayfarer-port',{across:175,up:35,along:1100}),
          ships:[{hullId:'hyperion',name:'Psi Corps pursuit carrier Quiet Authority',role:'attacker',faction:'earth',tier:'veteran'}],hostile:true,awake:true,formation:'loose'},
        // The carrier bars the direct course. Its interceptors are far out on the other flank, because the way round her takes three times as long as the straight one.
        blackOmegaFlight('hounds','wayfarer',landmarkPoint('wayfarer','wayfarer-port',{across:2600,up:80,along:950}),3,'elite'),
        blackOmegaFlight('marsh','wayfarer',landmarkPoint('wayfarer','wayfarer-port',{across:2680,up:80,along:990}),1,'elite','Black Omega Three')
      ],
      hails:[present('cutter-clearance','wayfarer','Cutter Anchorage traffic','Inbound, cleared to approach. Get inside our perimeter. We’ll take it from there.',{when:{not:marshHears}})],
      // A fast ship is round the carrier in five seconds, so what is said here is said at once.
      events:[// Somebody who helped both Iona and Sera has habits, and the Corps has had time to learn them.
        {id:'habits',after:0,trigger:{kind:'elapsed'},when:{all:[is('ch1.ionaRegistered',false),is('side.sera','fled')]},effects:[blackOmegaFlight('habits','wayfarer',landmarkPoint('wayfarer','wayfarer-port',{across:2680,up:110,along:940}),1,'elite')]},
        ...runawayEvents(aboard,'marsh-named',.5,'wayfarer','open channel','Black Omega Three. I have Byron’s crystal, and you’re on it. You were Daniel Marsh. Your mother asked for you every year. They never told you.',{also:[marshHears]}),
        timed('four',1,'wayfarer','Black Omega Lead','Four of us, one of you, and nobody has to be hurt. Cut your engines, Captain.',{when:is('ch5.byron','terms')})],
      // Whoever flies straight at the Anchorage, past her guns, has got there too.
      objective:{type:'any',objectives:[{type:'travel',systemId:'wayfarer',position:roundCarrier,radius:900,sameShip:true,place:'Round the Corps carrier'},
        {type:'travel',systemId:'wayfarer',position:cutterApproach,radius:500,sameShip:true,place:'Straight to Cutter Anchorage'}]},
      timeout:55,onSuccess:'cutterRun',onFailure:'caught',
      failureBranches:[{cause:'objective',next:'shotDown'}]
    },
    cutterRun:{
      title:'Turn for the Anchorage',instruction:'Get within 500 m of Cutter Anchorage.',
      text:'Get within 500 m of Cutter Anchorage. The Corps can’t follow you in there.',
      alert:'Get within 500 m of Cutter Anchorage before the Corps cuts you off. If you are shot down, it takes your passenger.',
      events:[{id:'marsh-home',after:2.5,trigger:{kind:'elapsed'},when:marshHears,hail:{speaker:'Black Omega Three',text:'… Lead, this is Three. I have an engine warning. I’m going home.',systemId:'wayfarer',urgent:true},
          effects:[{type:'ceaseFire',groups:['marsh']},{type:'release',groups:['marsh'],depart:true}]}],
      objective:{type:'travel',systemId:'wayfarer',position:cutterApproach,radius:500,sameShip:true},
      timeout:55,onSuccess:'drop',onFailure:'caught',
      failureBranches:[{cause:'objective',next:'shotDown'}]
    },
    shotDown:{
      title:'Shot down',
      text:'Your ship comes apart around you. A rescue tug finds your escape capsule. A black shuttle had already found the other one.\n\nThe tug pilot saw your passenger climb aboard it. Nobody had to push.',
      enter:shotDownPursuit,
      objective:{type:'choice'},
      choices:[continueTo('taken','success','Let them go','Brown Sector was fed. The runaway went with the Corps.',{effects:[flag('ch5.sera','corps')],
        epilogue:brownNews+' Black Omega shot you down, and a Corps shuttle picked up the runaway.'})]
    },
    isolation:{
      title:'Sixty days',
      instruction:'Fly by way of Ross 128 to Tau Ceti and dock at Cutter Anchorage with the runaway.',
      text:'Fly the runaway to the isolation ward at Cutter Anchorage, by way of Ross 128 to Tau Ceti. Nobody is going to stop you.',
      hails:[present('lochley-hold','epsilon','Captain Elizabeth Lochley, Babylon 5 command','Mr. Bester, you remember the rule. Sixty days’ quarantine for anybody who’s been living among aliens. The others have done theirs. This one starts today.'),
        present('bester-hold','new_harbor','Bester, by Corps relay','How could I forget, Captain? I’ve seldom been so thoroughly beaten by a head cold. Sixty days, then. I’ll have someone waiting on the sixty-first.'),
        present('cutter-ward','wayfarer','Cutter Anchorage traffic','Inbound, we have the order. The ward’s ready. It’s got a back door, if anybody asks, and nobody here will.')],
      objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
      ...landed('ward')
    },
    stopped:{
      title:'Out of time',
      text:'Your clearance runs out before Tau Ceti. Black Omega orders you to cut thrust. Your passenger gets up, thanks you, and walks to the airlock.',
      enter:endPatrol,
      objective:{type:'choice'},
      choices:[continueTo('heave','success','Let them go','Brown Sector was fed. The runaway went with the Corps.',{effects:[flag('ch5.sera','corps')],
        epilogue:brownNews+' The Corps stopped you before Tau Ceti and took the runaway.'})]
    },
    caught:{
      title:'Cut off',
      text:'Black Omega calls off the attack. When the Corps team comes aboard, your passenger is already standing.',
      enter:breakOffPursuit,
      objective:{type:'choice'},
      choices:[continueTo('heave','success','Let them go','Brown Sector was fed. The runaway went with the Corps.',{effects:[flag('ch5.sera','corps')],
        epilogue:brownNews+' The Corps cut you off before Cutter Anchorage, and the runaway went with them.'})]
    },
    drop:{
      title:'Tau Ceti',
      instruction:'Dock at Cutter Anchorage.',
      text:'You’re clear. Dock at Cutter Anchorage.',
      enter:breakOffPursuit,
      hails:[present('breakoff','wayfarer','Cutter Anchorage traffic','Black Omega, break off. This ship is on my approach. Inbound, you’re clear to dock.',{when:{not:marshHears}})],
      events:[timed('marsh-home',.5,'wayfarer','Black Omega Three','… Lead, this is Three. I have an engine warning. I’m going home.',{when:{all:[marshHears,{not:{hailed:'marsh-home'}}]}}),
        timed('breakoff-after',5,'wayfarer','Cutter Anchorage traffic','Black Omega, break off. This ship is on my approach. Inbound, you’re clear to dock.',{when:marshHears}),
        ...runawayEvents(aboard,'lamp',3,'wayfarer','aboard','I can see the lamp. It’s really there.')],
      objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
      ...landed('ashore')
    },
    ashore:{
      title:'A green lamp',at:at('wayfarer','wayfarer-port'),speaker:{name:'Kessa Dorn',role:'Rescue dispatch',channel:'local'},
      text:'There is a green lamp over a door at the end of the dock. Kessa Dorn, who runs rescue dispatch here, has it open before you knock. She looks at the burned sleeve, says nothing about it, and puts a kettle on.',
      voices:[{speaker:'Sera',text:'Someone had a song going, when we were in the queue. It went down the whole corridor without anybody making a sound. I thought somebody outside should know that.',when:seraSeen},
        {speaker:'Jory Tamm',text:'They had a song going, in the queue. All in their heads. I’d never been let in on one before. I thought somebody outside should know.',when:jorySeen}],
      objective:{type:'choice'},
      choices:[continueTo('ashore','success','See your passenger to the door','The runaway is ashore at Tau Ceti.',{epilogue:brownNews+' The ones he freed are scattered through forty ports, one door each. Your passenger is safe at Tau Ceti, living under a new name.'})]
    },
    ward:{
      title:'The first of sixty',at:at('wayfarer','wayfarer-port'),speaker:{name:'Kessa Dorn',role:'Rescue dispatch',channel:'local'},
      text:'The isolation ward is one room at the end of the dock, with a green lamp over the door. Kessa Dorn, who runs rescue dispatch here, signs for your passenger. She shows them the bed, the kettle and the other door, the one that isn’t on the plan.',
      voices:[{speaker:'Sera',text:'Someone had a song going, when we were in the queue. It went down the whole corridor without anybody making a sound. I thought somebody outside should know that.',when:seraSeen},
        {speaker:'Jory Tamm',text:'They had a song going, in the queue. All in their heads. I’d never been let in on one before. I thought somebody outside should know.',when:jorySeen}],
      objective:{type:'choice'},
      choices:[continueTo('ashore','success','See them settled in','The runaway is in isolation at Tau Ceti.',{epilogue:brownNews+' The ones he freed are scattered through forty ports, one door each. On the sixty-first day the Corps sent a man to Tau Ceti. The bed was made, and the ward’s other door was open.'})]
    },
    handover:{
      title:'One, at least',at:at('epsilon','station'),
      text:'Bester puts a hand on the runaway’s shoulder, as if to steady them. “There,” he says. “That’s one, at least.” He says it to nobody in the bay.\n\nLyta doesn’t argue. She watches you, and goes on watching you, until the lift doors close.',
      objective:{type:'choice'},
      choices:[continueTo('done','success','Walk away','The Corps has its runaway.',{epilogue:brownNews+' The one you carried in went home with the Corps.'})]
    },
    hungry:{
      title:'The crate is lost',
      text:'Your ship is lost, and a rescue tug brings you in. The crate never reached Brown Sector. Neither did whoever was knocking.',
      objective:{type:'choice'},
      choices:[continueTo('report','failure','Tell Lochley','No fee.',{epilogue:'A rescue tug found the stowaway alive in the wreck. The Corps had one of its own ships standing by. Byron’s people faced that night hungry, and Byron didn’t live to see the morning.'})]
    }
  }
};
