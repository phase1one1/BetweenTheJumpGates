// ---------------- 5.3 The Ragged Edge (Zagros) ----------------
// It answers what 5.2 asked: the dark warships have nobody aboard. The bridge in `look` is the first time the campaign shows it.
// A lamp on a pier calls a man who is asleep, and the pilot watches it from outside (`signal`: the lights of the port, on the flight clock).
// Then the first crewless fight and the finale's tutorial: designate the raiders, unmask the dark ship with a long lock, hurt it until it
// withdraws, and every crewless hull dies with it (`raid`). `look` shows every winner what the witness saw: nobody aboard. The flask talk is at home.
// G'Kar's 2262 lines sit in scene text and hails (his scene voices stay gated on the surrender flag, canon-speakers.json). Saves already past
// 5.5 never get it (the `resolved` predicate under `not`).
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {lightFixture} from '../../packages/sim/station-lights.mjs';
import {favour,reputation} from './standing.mjs';
import {cargo,flag,remember,credits,at,continueTo,is,timed,raiderShip,droneWing,darkShip,crippleAll} from './ch5-shared.mjs';

// ---------------- 5.3 The Ragged Edge (Zagros) and 5.6 The Fall of Centauri Prime: authored battle sites ----------------
// Registered in mission-pacing.test.mjs like chapter 4's stagingLine: the convoy fight 2-9 km past the Zagros gate, and the orbital battle
// above Centauri Prime's gate-side limb, with the dark ship in the shadow of the moon (system-bodies.json `centauri_prime-moon`; the star's
// light runs along (0.224, -0.366, -0.903), so the shadow falls from the moon toward the battle).
// The raiders drop in 4 km beyond Green Ninth, outside their guns' reach, so the pilot sees them come and meets them short of her
// (at 1.6 km they opened fire as they arrived: first contact at 0 s and Green Ninth half gone before the pilot reached her).
export const zagrosRaid={systemId:'zagros',points:{convoy:landmarkPoint('zagros','gate',{up:40,along:2000}),raiders:landmarkPoint('zagros','gate',{across:-800,up:80,along:6000}),
  second:landmarkPoint('zagros','gate',{across:12000,up:200,along:7000}),third:landmarkPoint('zagros','gate',{across:-14500,up:300,along:7500}),
  drones:landmarkPoint('zagros','gate',{across:700,up:120,along:6300}),dark:landmarkPoint('zagros','gate',{across:0,up:200,along:8800})}};

const raider=(point,escortGraceSeconds,extra={})=>({type:'spawn',group:'raiders',systemId:'zagros',position:zagrosRaid.points[point],ships:[raiderShip('Centauri raider',1)],hostile:true,unopposed:true,
  attackGroup:'freighter',escortGraceSeconds,awake:true,formation:'line',...extra});

// The long pier of the Shuttle Head. The lamp stands at its end (station-lights.json). A launched ship is let go on the far side of the port with
// its back to the pier; the marker lies beside the port on the way round to it, so a pilot who flies there has the lamp ahead of him.
const head=landmarkPoint('zagros','zagros-port'),offHead=(x,y,z)=>[head[0]+x,head[1]+y,head[2]+z];
const pierEnd=offHead(...lightFixture('zagros-port','pier-lamp').at),offPier=offHead(195,60,-92);
const lights=(row,state,extra={})=>({type:'stationLights',systemId:'zagros',portId:'zagros-port',row,state,...extra});
const lamp=(id,after,state,extra,more={})=>({id,after,trigger:{kind:'elapsed'},effects:[lights('pier-lamp',state,extra)],...more});
// The camera looks at the end of the pier, whichever way the pilot's ship is pointing.
const atTheLamp=seconds=>({camera:'frame',systemId:'zagros',position:pierEnd,radius:40,seconds});

const gkar='G’Kar, passenger couch',garibaldi='Garibaldi, passenger couch',teral='Anla’shok Teral, fleet channel',master='Green Ninth master',traffic='Zagros traffic (Drazi)';
// Said to a pilot who never uncovered the dark ship.
const neverSeen=after=>({...timed('never-seen',after,'zagros',teral,'There was one more ship behind them, Captain. We never saw it clearly, and now it is gone. I do not know whose it was.'),when:{not:{optionalComplete:'uncover'}}});

export const raggedEdge={
  id:'ch5-ragged-edge',version:21,kind:'campaign',chapter:5,
  canon:{event:'Raiders in Centauri warships hit Alliance shipping; Garibaldi goes into Drazi space for the one pilot who saw them, sleeps through the signal, and comes back with a button from a Centauri uniform; he has started drinking again',episode:'The Ragged Edge',year:2262},
  title:'5.3 · The Ragged Edge',
  contact:{name:'Michael Garibaldi',role:'Alliance intelligence',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Michael Garibaldi',approach:'person'},
  premise:'Centauri warships sail at night with their lights out, and nobody can say who is flying them. Now freighters are being destroyed in Drazi space, and one pilot got away in a lifepod. Garibaldi knows who is hiding him. He wants a ride that nobody will look at twice.',
  brief:{job:'Fly Garibaldi and G’Kar to Zagros to collect a witness, and guard the Drazi convoy that leaves with you.',
    success:'Stop the raid, save the freighter and bring both men home.',failure:'The freighter is lost, allied strength falls below 30%, or the raid lasts seven minutes.',
    risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'A long run to Zagros, a convoy fight, and home. 1,000 cr for each eligible pilot on success, and Drazi regard.',
  requirements:{resolved:['ch5-veil'],when:{not:{resolved:'ch5-movements'}},minYear:2262,maxYear:2262},
  start:'raids',
  rewards:{credits:1000,failureCredits:0,poolFrom:'the Drazi convoy',
    pool:[{outfit:'gimbalJets',grade:'Unique',odds:35},{outfit:'heavyLauncher',grade:'Unique',odds:35},{outfit:'regimeMarines',grade:'Rare',odds:20},{hull:'sky_serpent',odds:10}]},
  nodes:{
    raids:{
      title:'One lifepod short',at:at('epsilon','station'),
      departLine:'Garibaldi is already putting his jacket on. “We go as soon as G’Kar’s packed. He’s on his third bag. It’s one night.”',
      text:'Michael Garibaldi used to run security on this station. Now he runs intelligence for the Alliance, from an office with one window and a coffee he isn’t drinking. The picture on his desk shows Centauri warships with every light out.\n\nGaribaldi: “These sail out of Centauri Prime at night. You call ’em, they don’t answer. Who’s flying them? I’ve asked everybody, and nobody can give me one name. And now somebody’s killing freighters out in Drazi space, and I think it’s the same ships. They don’t take the cargo, and they don’t leave anybody to talk. Only the last wreck came up one lifepod short. So there’s a pilot out there who got a good look, and a buddy of mine’s got him stashed at Zagros. Tafiq Azir. We go back to Europa, when I was running security for the mines. He’ll hand the guy to me and nobody else.”\n\nG’Kar stands in the doorway with a travel bag. He was the Narn ambassador here. “I am coming as well. I wrote a book, Captain. I left the only copy in my room. While I was away, my friends took it home to Narn to keep it safe, and now it is safe in half a million houses. There are people asleep outside my door. One of them hums. I should like one night among strangers who have never heard of me.”',
      voices:[{speaker:'Garibaldi',text:'You held that Nightwatch paymaster for me at Mars, when he was offering you half the payroll. So you’re the one I called. That’s a compliment. I don’t do a lot of those.',when:is('ch4.mars','held')},
        {speaker:'Garibaldi',text:'Funny story out of Mars. That Nightwatch paymaster got away, his list got wiped, and half the payroll went to some pilot. I’m not asking. I just like people to know when I’m not asking.',when:is('ch4.mars','payroll')},
        {speaker:'Garibaldi',text:'That’s your log I got the picture from. Delenn sent it over. Seven big ships, all dark, all turning at once, and you right underneath. I read it before bed. I don’t recommend it.',when:is('ch5.columnLog','delenn')},
        {speaker:'Garibaldi',text:'Somebody sold a Narn captain a log of the Centauri yards. Three hundred credits. I run intelligence for this outfit, and I had to get my copy from the Narn.',when:is('ch5.columnLog','nakesh')},
        {speaker:'Garibaldi',text:'I hear the Palace Guard pulled you over the night those ships went out, and wiped your log. So you’ve been closer to them than anybody I’ve got, and there’s nothing on paper. That’s okay. I want you along anyway.',when:is('ch5.veil','caught')},
        // The first two rows exclude each other, and so do the next three, so this is never a fourth (content/systems/word/ch5.mjs, what-bester-did).
        {speaker:'Garibaldi',text:'Sera Imani bought me a new mug, down at the lunch counter. It’s got my name on it. She says you told her what Bester did. How many people did she tell? … All of them. Okay. Thank you.',when:{wordTold:{id:'what-bester-did',to:'Sera Imani'}}}],
      objective:{type:'choice'},
      choices:[continueTo('go','zagros','Take them aboard','Fly Garibaldi and G’Kar to Zagros.',{effects:[cargo('passengers','Garibaldi and G’Kar (passengers)')]})]
    },
    zagros:{
      title:'A merchant of fruit',instruction:'Fly to Zagros by Ross 128, Vega and Coriana, and dock at the Shuttle Head.',
      text:'Fly to Zagros, by Ross 128, Vega and Coriana, and dock at the Shuttle Head.',
      // The hotel windows and the lamp that will matter are there when the pilot first sees the Shuttle Head.
      enter:[lights('hotel-windows','on',{color:'warm'}),lights('pier-lamp','off')],
      hails:[{id:'cards',speaker:garibaldi,text:'Tafiq used to cheat me at cards and then give the money back. Every time. I asked him why. He said he just liked winning.',systemId:'new_harbor',trigger:{kind:'presence'}},
        {id:'fruit',speaker:gkar,text:'At Zagros you will introduce me as a merchant of fruit. I have thought it through. No one asks a fruit merchant about the nature of the soul.',systemId:'meridian_spur',trigger:{kind:'presence'}},
        {id:'traffic',speaker:traffic,text:'Alliance civilian. You are authorized until morning. After morning you are a ship with no authorization. We do not dock those. We shoot those. Welcome to Zagros.',systemId:'zagros',trigger:{kind:'presence'}}],
      objective:{type:'dock',systemId:'zagros',portId:'zagros-port'},
      onSuccess:'witness'
    },
    witness:{
      title:'Tafiq Azir',at:at('zagros','zagros-port'),
      departLine:'Garibaldi: “Go on, get some air. Three flashes, and I’m down those stairs. What am I gonna do, sleep through it?”',
      text:'The waiting room goes silent when G’Kar walks in. Then sixty Drazi hold up sixty copies of his book.\n\nG’Kar: “Oh, why does the universe hate me?” He signs one, and then, with a sigh, another.\n\nOn the dock screen is a broad man with a broken nose and a huge smile. Tafiq Azir: “Michael! You look terrible. So, this pilot. The government here wants him dead, because he was flying for them, and they will swear to you that he wasn’t. And whoever blew up his ship wants to finish the job. You see? A popular man. Around midnight, when the street is empty, your pilot will walk to the end of the long pier and shine a lamp at your window. Three times. It is he who holds the lamp, not I. You come down, I walk you both to a shuttle, and your captain waits outside and sees us off the dock.” He leans closer. “That is hours yet. I had a bottle sent up to your room. My treat.”\n\nGaribaldi’s smile stays on a little too long. G’Kar has stopped signing.',
      objective:{type:'choice'},
      choices:[continueTo('go','signal','Launch and wait for the lamp','Wait outside until the shuttle comes up.')]
    },
    // The call nobody answers. It runs by itself from the moment the pilot has left the dock (`enterOnArrival`), wherever the pilot flies;
    // the marker is only where it can be watched from.
    signal:{
      title:'Three flashes',instruction:'Wait at the marker off the long pier and watch for the lamp.',music:'tension',enterOnArrival:'zagros',
      text:'Fly to the marker off the long pier and wait. When the pilot flashes his lamp three times, Garibaldi goes down to meet him.',
      enter:[lights('hotel-windows','on',{color:'warm'}),lights('pier-lamp','off')],
      events:[timed('hatch',2,'zagros',gkar,'I have locked your hatch, Captain. There was a queue. One of them had brought his mother.'),
        timed('loiter',14,'zagros',traffic,'Civilian. You are loitering.'),
        timed('admire',20,'zagros',gkar,'Tell him we are admiring his pier. It is a very strong pier.'),
        lamp('lit',28,'on',{color:'white'}),
        lamp('first',32,'flash',{times:3},{beat:atTheLamp(7)}),
        timed('three',35,'zagros',gkar,'There. Three. Now Mr. Garibaldi goes down to the street.'),
        timed('call',46,'zagros','G’Kar, calling the hotel','Mr. Garibaldi, this is G’Kar. There is a lamp for you. … Mr. Garibaldi?'),
        // He is dying. The camera stays until the lamp is out.
        lamp('third',56,'flash',{times:9,seconds:.6,uneven:true},{beat:atTheLamp(14)}),
        timed('counting',62,'zagros',gkar,'That is not the signal. That is a man who has stopped counting.'),
        lamp('out',68,'off'),
        timed('return',74,'zagros',gkar,'Take us back, Captain. Quickly, please.')],
      hails:[{id:'pier',speaker:traffic,text:'Pier is closed at night. Pier is for boats. You will hit it. Go back.',systemId:'zagros',trigger:{kind:'proximity',position:pierEnd,distance:200}}],
      objective:{type:'wait',seconds:0,until:{eventFired:'return'}},
      optional:{id:'marker',label:'Wait at the marker off the long pier',navigateFirst:true,objective:{type:'travel',systemId:'zagros',position:offPier,radius:120}},
      onSuccess:'back'
    },
    back:{
      title:'No lamp',instruction:'Dock at the Shuttle Head.',music:'silent',
      text:'Dock at the Shuttle Head.',
      events:[timed('closed',6,'zagros',traffic,'Dock is closed. … Dock is open. There are dead here. Come in.')],
      objective:{type:'dock',systemId:'zagros',portId:'zagros-port'},
      onSuccess:'button'
    },
    button:{
      title:'How long was it blinking?',at:at('zagros','zagros-port'),music:'silent',
      departLine:'Garibaldi doesn’t look back at the hotel. “There’s a Drazi under my balcony who was going through Tafiq’s pockets, and he’s got friends. The convoy’s forming up. Let’s go be part of a crowd.”',
      text:'Garibaldi is sitting against a crate. Somebody has beaten him, and one of his hands won’t open. You smell the drink before you are close enough to help him up.\n\nGaribaldi: “Tafiq’s dead. The pilot’s dead. Three guys in robes, hoods, the works. They weren’t Drazi. You hit a Drazi, your hand lets you know about it for a week.” He looks at the hand. “They did Tafiq right outside my door. I woke up, and there was this light blinking on the ceiling.” He looks from you to G’Kar. “How long was it blinking?”\n\nG’Kar: “It was very clear, Mr. Garibaldi. It was clear for some time.”\n\nNobody says anything for a while. Then G’Kar gets down on his knees, which takes him some time, and opens the hand one finger at a time. There is a gold button in it, with a crest, and the thread still hanging.',
      voices:[{speaker:'Your log',text:'You have seen that button. The guards on the palace stair at Centauri Prime wore two rows of them.',when:{any:[is('ch5.veil','safe'),is('ch5.veil','caught')]}}],
      objective:{type:'choice'},
      choices:[continueTo('go','convoy','Get him aboard','The Drazi convoy is leaving now, and you are leaving with it.')]
    },
    convoy:{
      title:'Green Ninth',instruction:'Fly to the freighter Green Ninth, at the marker past the Zagros gate.',
      text:'Fly to the convoy marker, two kilometres past the Zagros gate, where the Drazi freighter Green Ninth and two Ranger White Stars are waiting.',
      enter:[{type:'spawn',group:'freighter',systemId:'zagros',position:zagrosRaid.points.convoy,ships:[{hullId:'cargo',name:'Drazi freighter Green Ninth',role:'freighter',faction:'drazi',toughness:4,canDisable:false}],hostile:false,formation:'loose'},
        {type:'spawn',group:'rangers',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:-300,up:90,along:2200}),ships:[{hullId:'white-star',name:'Ranger White Star',role:'support',count:2,faction:'minbari',tier:'veteran'}],hostile:false,defendGroup:'freighter',formation:'line'}],
      hails:[{id:'teral',speaker:teral,text:'Captain. Mr. Garibaldi said you would come. The freighter is Green Ninth. She carries grain and forty crew. We keep her whole.',systemId:'zagros',trigger:{kind:'presence'}},
        {id:'master',speaker:master,text:'Dead pilot flew in our last convoy. At every port Green Ninth asks what happened to him. Now ships follow Green Ninth. Somebody does not like the question.',systemId:'zagros',trigger:{kind:'proximity',group:'freighter',distance:2500}}],
      objective:{type:'travel',systemId:'zagros',position:zagrosRaid.points.convoy,radius:1200},
      onSuccess:'raid'
    },
    raid:{
      title:'No answer to hails',instruction:'Mark a warship: keep it ahead within 2.5 km for 5 s. Stop all three and their fighters.',music:'battle',
      text:'Stop the three Centauri warships and their fighters before they reach Green Ninth. Select a warship within 2.5 km and keep it ahead of you for five seconds to mark it for the Rangers.',
      alert:'Protect Green Ninth. Keep allied strength at 30% or higher and clear the route within seven minutes.',
      enter:[flag('ch5.convoy','clean'),
        // The fighters engage the screen first. Give the pilot time for an initial mark before the warships fire on Green Ninth.
        // The warships come one at a time, each from its own side: three together broke Green Ninth in two seconds. Distance keeps them apart,
        // because a pilot's first shot ends the grace of the whole group.
        raider('raiders',25),raider('second',12,{join:true}),raider('third',12,{join:true}),
        {type:'spawn',group:'drones',systemId:'zagros',position:zagrosRaid.points.drones,ships:droneWing('Raider wing'),hostile:true,unopposed:true,attackGroup:'rangers',attackPattern:'split',awake:true,formation:'loose'},
        {type:'spawn',group:'dark',systemId:'zagros',position:zagrosRaid.points.dark,ships:darkShip(.5),hostile:true,attackGroup:'rangers',anchored:true,formation:'loose'},
        // The Rangers take the warships and leave the fighters to the pilot (left to pick their own target, both White Stars chased one
        // fighter kilometres away while the warships took Green Ninth apart).
        {type:'retarget',group:'rangers',attackGroup:'raiders'}],
      battle:{allies:['rangers','freighter'],enemies:['raiders','drones','dark']},
      designation:{groups:['raiders','dark'],lockSeconds:5,holdSeconds:20,multiplier:1.6,shroudLock:1.5},
      events:[timed('hails',3,'zagros',teral,'Raiders. No answer to hails. Rangers, on the freighter. Captain, mark them for us.'),
        {id:'resolved',after:0,trigger:{kind:'designated',group:'dark'},effects:[],hail:{speaker:teral,text:'Contact resolved. That is not a Centauri hull. All ships, fire on the marked contact.',systemId:'zagros'}},
        {...timed('shadow',14,'zagros',gkar,'Captain, there is something behind them. My people have a word for a shadow that stays when the light moves. I would prefer not to need it today.'),unless:'resolved'},
        {...timed('uncover',26,'zagros','Your scanner','Unresolved contact behind the raiders. Select it and keep it ahead of you for eight seconds within 2.5 km to uncover it.'),unless:'resolved'},
        timed('talk',45,'zagros',garibaldi,'Why aren’t they talking? Raiders always talk. You can’t shut ’em up.'),
        // Only while all three warships are still in the attack on the freighter: “all three” has to be true.
        {id:'turn',after:80,trigger:{kind:'pressure',group:'freighter',attackers:['raiders'],distance:20000,atLeast:3},effects:[],hail:{speaker:teral,text:'They make the same turn every time. All three, together. Captain, take the one on the left. I will be waiting where it comes out.',systemId:'zagros'}},
        timed('slow',115,'zagros',master,'Green Ninth is slow. Green Ninth is still here. Tell them that.'),
        {id:'close',after:0,trigger:{kind:'hull',group:'freighter',fraction:.5},effects:[flag('ch5.convoy','close')],hail:{speaker:master,text:'Hull is open. Grain is everywhere. Crew is not. Yet.',systemId:'zagros'}},
        // Drive off the controller and the line dies (engine item C5): the raiders' lights go out together.
        {id:'fled',after:0,trigger:{kind:'departed',group:'dark'},effects:crippleAll(['raiders','drones']),
          hail:{speaker:garibaldi,text:'Did you see that? That dark ship runs, and every one of ’em quits, same second. Somebody just hung up the phone.',systemId:'zagros'}}],
      objective:{type:'all',objectives:[{type:'down',group:'raiders'},{type:'down',group:'drones'}]},
      failWhen:{any:[{groupDestroyed:'freighter'},{battleBelow:{side:'allies',fraction:.3}}]},
      // Every winner looks inside, as long as one of the three is still in one piece.
      branches:[{when:{not:{groupDestroyed:'raiders'}},next:'look'}],
      optional:{id:'uncover',label:'Uncover the unresolved contact: keep it ahead for 8 s, within 2.5 km',objective:{type:'wait',seconds:0,until:{eventFired:'resolved'}}},
      timeout:420,onSuccess:'home',onFailure:'scattered',
      failureBranches:[{cause:'condition',when:{groupDestroyed:'freighter'},next:'lost'},{cause:'timeout',next:'late'}]
    },
    look:{
      title:'What he was going to say',instruction:'Fly within 200 m of the nearest raider, slow down, and hold there to look in.',music:'silent',
      text:'Fly within 200 m of the nearest raider and look in at the bridge.',
      enter:[{type:'jumpOut',group:'dark'}],// a dark ship nobody drove off leaves now
      events:[timed('ask',3,'zagros',teral,'They do not surrender. They do not do anything. Captain, you are the closest. Will you look?'),
        neverSeen(11),
        {id:'seats',after:0,trigger:{kind:'scanHeld',group:'raiders',seconds:1},effects:[],hail:{speaker:garibaldi,text:'Panels are lit. Nobody home. … Look at the seats. They’ve still got the wrapping on. Nobody ever sat in there.',systemId:'zagros'}},
        {...timed('saw',8,'zagros',garibaldi,'That’s what our witness saw. That’s what he was gonna tell me before they killed him.'),following:'seats'},
        // A pilot who does not look: the Rangers do.
        {...timed('searched',60,'zagros',teral,'We have searched the wrecks. There are no dead in them, Captain. There were no living, either.'),unless:'seats'}],
      objective:{type:'any',objectives:[{type:'scan',systemId:'zagros',group:'raiders',radius:200,duration:12,maxSpeed:80,keeps:true,task:{line:'Look in at the nearest raider',doing:'Looking in'}},{type:'wait',seconds:0,until:{any:[{eventFired:'saw'},{eventFired:'searched'}]}}]},
      onSuccess:'home'
    },
    home:{
      title:'Home',instruction:'Fly Garibaldi and G’Kar home to Babylon 5 and dock.',
      text:'Fly Garibaldi and G’Kar home to Babylon 5 and dock.',
      enter:[{type:'jumpOut',group:'dark'}],
      hails:[{id:'coriana',speaker:gkar,text:'We are passing Coriana, Captain. Last year two very old peoples came there to burn it. Now there are fields. I believe I shall put that in the book.',systemId:'coriana',trigger:{kind:'presence'}},
        {id:'stairs',speaker:garibaldi,text:'Tafiq gave me the room by the stairs, so I’d hear him if there was trouble. He was right outside my door.',systemId:'new_harbor',trigger:{kind:'presence'}}],
      // The Rangers stay with the wrecks while anyone talks about them. A group that no later step names jumps out as soon as the fight ends.
      events:[{...timed('searched',18,'zagros',teral,'We have searched the wrecks. There are no dead in them, Captain. There were no living, either.'),when:{not:{visited:'look'}}},
        {...neverSeen(8),when:{all:[{not:{visited:'look'}},{not:{optionalComplete:'uncover'}}]}},
        {id:'rangers-leave',after:25,trigger:{kind:'elapsed'},effects:[{type:'jumpOut',group:'rangers'}]}],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      onSuccess:'flask'
    },
    flask:{
      title:'A friend in his coat',at:at('epsilon','station'),
      text:'Garibaldi is asleep in the passenger couch, or wants you to think so. G’Kar stops you at the hatch.\n\nG’Kar: “Mr. Garibaldi has a friend in his coat, Captain. A small one, made of glass. It was talking to him while that lamp was calling. I know that voice. It is not a friend.” He keeps his own voice low. “He would never forgive me for telling Sheridan. You, he might.”\n\nGaribaldi holds out a credit chit without opening his eyes. “Five hundred extra. Call it a fuel surcharge. And whatever the prophet’s telling you, wait for the paperback.”',
      objective:{type:'choice'},
      choices:[
        {id:'tell',label:'Tell President Sheridan that Garibaldi is drinking',pull:'order',consequence:'Somebody else will answer his calls on the nights when he can’t. Garibaldi will know it was you.',
          next:'thanks',effects:[flag('ch5.flask','told'),remember('canon_sheridan'),...favour('ranger')]},
        {id:'keep',label:'Take Garibaldi’s 500 cr and keep his secret',pull:'ambition',consequence:'Nobody else will know that he is drinking. If he ever misses a call for help, the Rangers will learn that you knew why.',
          next:'thanks',effects:[flag('ch5.flask','kept'),credits(500)]}
      ]
    },
    thanks:{
      title:'Two days later',at:at('epsilon','station'),speaker:{name:'Michael Garibaldi',role:'Alliance intelligence',channel:'local'},
      text:'Garibaldi has shaved. The bruises have gone yellow. “So we’ve got the button on the table in Sheridan’s office, and in walks Londo Mollari, late. He’s their prime minister. He takes one look and tells us what it is before he’s even sat down. Palace Guard. That’s their emperor’s own people. He had no idea what he’d just said.” He rubs his jaw. “G’Kar says don’t tell him. He’ll go home and ask who did it, and somebody’ll kill him for asking. And I told the Drazi those raiders were empty. They said the hulls were scrap, and would I please not bring it up again. Three wrecks, Captain. Who doesn’t want to know about that?”\n\nG’Kar has his travel bag again. He is only going as far as his own door. “Thank you for the passage, Captain. They want another chapter from me. They want to know what truth is. I had nothing to tell them, and now I believe that I have a lamp.”',
      voices:[{speaker:'Sheridan, by message',text:'Thank you for telling me that Michael’s drinking again, Captain. I think I knew, and I didn’t want to see it. I’ve asked Zack to look in on him every night.',when:is('ch5.flask','told')},
        {speaker:'Garibaldi',text:'Thanks for not saying anything to Sheridan about the flask. It’s handled. I’m handling it.',when:is('ch5.flask','kept')}],
      objective:{type:'choice'},
      choices:[continueTo('done','success','See them off','Garibaldi and G’Kar are home.',{effects:[reputation('drazi',3),reputation('minbari',1)],
        epilogue:'Green Ninth came through. Two men died for what they knew, and now you know it too: there is nobody aboard those ships. Garibaldi has a button that says who dressed the killers. It doesn’t say who sent the ships.'})]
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
      text:'Green Ninth breaks up with forty crew and a hold of grain. She was the ship that asked, at every port, what had happened to the dead pilot.',
      objective:{type:'choice'},
      choices:[continueTo('home','failure','Take them home','No fee.',{effects:[flag('ch5.convoy','lost')],epilogue:'Green Ninth broke up with forty crew aboard. Garibaldi took his button home. Nobody on that lane asks about the pilot any more.'})]
    }
  }
};
