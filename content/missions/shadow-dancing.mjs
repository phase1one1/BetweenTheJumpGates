import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour} from './standing.mjs';
// 3.3 Shadow Dancing, the battle at Sector 83 for a pilot with no patron (script: docs/missions/ch3/ch3-shadow-dancing.md). chapter3.mjs places
// these nodes between Sheridan's desk and the watch platform; `quiet` also ends the Vorlon route's two jobs.
// Canon (Shadow Dancing): the Army of Light meets the Shadows in the open, telepaths hold Shadow ships still, the allies lose about two ships for
// each of theirs, and the Shadows leave first. Invented: the Neshara, the Alavar, Lirenn, Captain Veshal, the lifeboats and the watch platform.
// `ch3.neshara` is how many of her four boats got away (1 to 4). `ch3.lirenn` is set only when the last boat launched: 'home' or 'lost'.
const SPIRE='silent_spire',flag=(key,value)=>({type:'flag',key,value}),remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
export const spirePort=[-120,32,900];// the watch platform
// Places round the Neshara: `out` runs from the platform through her toward the Shadow line, `side` across it.
const beside=(out,side,up)=>landmarkPoint(SPIRE,'gate',{across:-1250-.22*out+.975*side,up:28+up,along:100+.975*out+.22*side});
export const NESHARA=beside(0,0,0);
const BELLY=beside(-60,40,-150),WAITING=[-180,-60,60,180].map(side=>beside(-300,side,-60)),CRAB=beside(1500,-150,260),BETWEEN=beside(-280,60,90),WRECK=beside(700,1700,-60),FLANK=beside(-900,-1100,120);
const SHADOWS=['shadow-held','shadow-rover'],HUNTERS=['boat-hunters','boat-hunters-2'],ALLIES=['army','alavar','army-wing'];
const ship=(hullId,name,role,extra={})=>({hullId,name,role,...extra});
const spawn=(group,position,ships,extra={})=>({type:'spawn',group,systemId:SPIRE,position,ships,hostile:false,formation:'loose',...extra});
const fighters=(group,position,attackGroup,extra={},more={})=>spawn(group,position,[ship('shadow-fighter','Shadow fighter','attacker',{count:2,faction:'shadow',tier:'green',...extra})],{hostile:true,...(attackGroup&&{attackGroup}),...more});
const boat=(group,waiting,extra={},count)=>spawn(group,BELLY,[ship('cargo','Neshara lifeboat','passenger-ferry',{canDisable:false,friendGuard:true,stock:0,credits:0,...(count&&{count})})],{route:{destination:waiting,speed:20,independent:true},...extra});
const at=(id,after,effects=[],extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...extra});
const line=(speaker,text,extra={})=>({hail:{speaker,text,systemId:SPIRE,...extra}});
const say=(id,after,speaker,text,extra={})=>at(id,after,[],{...line(speaker,text),...extra});
const opening=(id,when,speaker,text)=>({id,slot:'opening',speaker,text,systemId:SPIRE,when,trigger:{kind:'presence'}});
const boats=count=>({flag:'ch3.neshara',equals:count}),lirenn=state=>({flag:'ch3.lirenn',equals:state}),route=value=>({flag:'ch3.patronRoute',equals:value});
const LIRENN='Lirenn, Neshara boat deck',VESHAL='Captain Veshal, Neshara',IVANOVA='Ivanova, White Star',SHERIDAN='Sheridan, fleet channel',DRAZI='Drazi captain, open channel',ALAVAR='Captain of the Alavar',BOAT='Neshara lifeboat';
// The larger battle far behind the one the pilot is in: flashes only (mission node field `distantBattle`).
export const distantBattle={systemId:SPIRE,position:beside(9000,-1500,900),spread:50,busy:.9,sides:['shadow','minbari']};
const place={distantBattle,music:'battle'};
// What a pilot hears on coming out of the gate, on either road into the battle.
export const arrivalLines=[
  [IVANOVA,'Civilian at the gate, don’t stop to look at it. They shoot whatever’s standing still.'],
  ['Delenn, fleet channel','There are telepaths aboard our cruisers. Each can hold one Shadow ship still, for a time. When you see one stop, Captain, that is a person doing it.']
];
const field=[
  spawn('neshara',NESHARA,[ship('sharlin','Minbari cruiser Neshara','support',{faction:'minbari',canDisable:false,friendGuard:true,scriptedHullFloor:.15,battleDamage:.8})],{hold:true}),
  spawn('army',beside(1200,350,130),[ship('sharlin','Minbari war cruiser','support',{invulnerable:true,faction:'minbari'})],{attackGroup:'shadow-held',anchored:true}),
  spawn('alavar',beside(700,750,90),[ship('sharlin','Minbari cruiser Alavar','support',{invulnerable:true,faction:'minbari'})],{attackGroup:'shadow-held',anchored:true}),
  spawn('army-wing',beside(900,-250,420),[ship('white-star','White Star (Ivanova)','support',{invulnerable:true,faction:'minbari'}),ship('white-star','White Star','support',{invulnerable:true,faction:'minbari'})],{attackGroup:'shadow-held'}),
  spawn('league',beside(500,900,-160),[ship('sun-hawk','Drazi Sun-Hawk','support',{faction:'drazi',canDisable:false,friendGuard:true})],{attackGroup:'shadow-held'}),
  // A telepath holds the first where it is. The second never stops moving.
  spawn('shadow-held',beside(3500,300,320),[ship('shadow-vessel','Shadow battlecrab','attacker',{invulnerable:true,faction:'shadow',tier:'green'})],{hostile:true,attackGroup:'army',anchored:true}),
  spawn('shadow-rover',beside(3300,-700,420),[ship('shadow-vessel','Shadow battlecrab','attacker',{invulnerable:true,faction:'shadow',tier:'green'})],{hostile:true,attackGroup:'army'})
];
/** The Neshara for a pilot with a place in the line: already lost, her boats already on their way under a White Star's guns. */
export const nesharaBurning=[
  spawn('neshara',beside(0,0,0),[ship('sharlin','Minbari cruiser Neshara','support',{faction:'minbari',disabled:true,battleDamage:.8,friendGuard:true,stock:0,credits:0})]),
  spawn('pods',WAITING[1],[ship('cargo','Neshara lifeboat','passenger-ferry',{friendGuard:true})],{route:{destination:spirePort,speed:20,independent:true}}),
  spawn('boat-guard',beside(-300,200,80),[ship('white-star','White Star','support',{invulnerable:true,faction:'minbari'})],{defendGroup:'pods'})
];
const away=number=>[number<4?boat('pods',WAITING[number-1],number>1?{join:true}:{}):boat('last-boat',WAITING[3]),flag('ch3.neshara',number),...(number===4?[flag('ch3.lirenn','home')]:[])];
const boatsOutside=[{...boat('pods',WAITING[0]),position:WAITING[0]},{...boat('last-boat',WAITING[3],{when:boats(4)}),position:WAITING[3]}];
const lirennLost=at('lirenn-lost',0,[flag('ch3.lirenn','lost')],{when:boats(4),trigger:{kind:'destroyed',group:'last-boat'}});
// Side by side, the last boat beside the others. Escorted, they stay with the pilot; otherwise they go on alone.
const toPlatform=escorted=>[['pods',spirePort,{}],['last-boat',[spirePort[0]+150,spirePort[1],spirePort[2]-40],{when:boats(4)}]].map(([group,destination,extra])=>at(group+'-under-way',0,[{type:'reroute',group,destination,speed:20,abreast:90,...(escorted&&{independent:false})}],extra));

const inLine={any:[route('formation'),route('broke')]};// the Vorlon route

export const battleNodes={
  field:{
    title:'Behind the fleet',instruction:'Jump to Sector 83 and fly to the marked cruiser.',enterOnArrival:SPIRE,distantBattle,music:'tension',
    text:'The fleet has gone ahead of you. Follow it to Sector 83, come through the gate and fly to the marked cruiser.',
    hails:[
      {id:'delenn-names',speaker:'Ambassador Delenn, by message',text:'Captain Sheridan tells me that you will come for the lifepods. I have friends on many of those ships. They have asked me your name, and I have told them.',systemId:'epsilon',trigger:{kind:'presence'}},
      {id:'last-out',speaker:'Lieutenant Corwin, Babylon 5 C&C',text:'That’s everybody, Captain. You’re the last one out. Medlab’s cleared forty beds. I, uh … I hope that’s too many.',systemId:'epsilon',trigger:{kind:'presence'}},
      {id:'we-go-first',speaker:'Drazi Sun-Hawk, on the lane ahead',text:'Small ship. You are behind us. Good. Stay there. We go first.',systemId:'new_harbor',trigger:{kind:'presence'}},
      {id:'found-us',speaker:'Ivanova, fleet relay',text:'White Star to all ships. They’ve found us. Come now.',systemId:'wayfarer',trigger:{kind:'presence'}}
    ],
    enter:field,
    events:[
      at('battle-seen',0,[],{trigger:{kind:'elapsed',since:'flight'},beat:{camera:'frame',focus:'shadow-held',with:['army'],from:'side',seconds:5,cue:'critical',line:null}}),
      at('arrival',1,[],{trigger:{kind:'elapsed',since:'flight'},...line(...arrivalLines[0])}),// the cruiser is seconds from the gate, so the rest is said beside her
    ],
    objective:{type:'travel',systemId:SPIRE,position:NESHARA,radius:900},
    // The battle does not wait for a pilot who stays at the gate.
    clockFrom:'arrival',timeout:60,failureBranches:[{cause:'timeout',next:'hold',turn:true}],onSuccess:'hold',onFailure:'hold'
  },
  hold:{
    title:'Time for the boats',instruction:'Keep the Shadow fighters off the Neshara while her lifeboats get away.',...place,noRetry:true,
    text:'The Neshara can’t be saved, but her people can. She has four boats and Shadow fighters are on her. Keep them off her. The longer she lasts, the more boats get away.',
    alert:'She breaks up in a hundred seconds, whatever you do. If the fighters get through, she breaks up sooner.',
    enter:[flag('canon.shadowsRevealed',true),fighters('shadow-first',beside(700,-500,200),'neshara',{fleeAt:.35})],
    events:[
      say('veshal',0,VESHAL,'This is Neshara. Our engines are gone. I have two hundred and forty people and four boats. I ask you for time. Nothing else.'),
      say('counting',9,LIRENN,'Boat deck, to the ship outside. I am Lirenn. I will count the boats for you as they go, so that you know.'),
      at('boat-1',16,away(1),line(LIRENN,'The first boat is away. Sixty aboard.')),
      say('held-still',22,...arrivalLines[1]),
      say('hold-places',28,SHERIDAN,'All ships, hold your places. Don’t chase them. That’s what they want.'),
      at('glimpse',34,[],{when:{flag:'ch1.shadowGlimpse',equals:true},...line('Your sensor log','Contact matches a log entry from the last night of 2258: a black ship with no lights, seen outside Babylon 5 as you left for Tau Ceti. This is the same kind of ship.')}),
      at('boat-2',40,away(2),line(LIRENN,'The second boat is away. Sixty. Some of them are singing. I did not tell them to stop.')),
      at('second-pair',45,[fighters('shadow-second',beside(1500,-100,260),'neshara',{fleeAt:.35})]),
      say('two-more',47,VESHAL,'Two more, from the black ship. Our port guns are silent, and they know it.'),
      say('she-knows',60,IVANOVA,'Civilian, that cruiser’s finished, and her captain knows it. The boats aren’t. Stay on those fighters.'),
      at('boat-3',70,away(3),line(LIRENN,'The third boat is away. Fifty-eight. Two would not leave the engine room.')),
      say('no-lights',83,VESHAL,'One boat remains. We will not need the lights now. I am giving it the power.'),
      at('boat-4',96,away(4),line(LIRENN,'The fourth boat. Sixty. I am in it. There was room.')),
      at('worn',0,[],{trigger:{kind:'hull',group:'neshara',fraction:.3}})
    ],
    objective:{type:'wait',seconds:100},timeout:101,clock:{seconds:100,label:'Neshara can hold'},failWhen:{eventFired:'worn'},
    failureBranches:[{cause:'condition',next:'breaks',turn:true},{cause:'timeout',next:'breaks',turn:true}],onSuccess:'breaks',onFailure:'breaks'
  },
  breaks:{
    title:'Neshara',instruction:'Fly clear of the Neshara. She is breaking up.',distantBattle,music:'critical',
    text:'The Neshara is breaking up. Get clear of her.',
    hails:[
      opening('one-boat',boats(1),LIRENN,'The boat deck doors are bent. The others will not open. You have one boat. Sixty people. Go with them.'),
      opening('two-boats',boats(2),LIRENN,'The doors are bent. That is two boats. A hundred and twenty people. Go with them, please.'),
      opening('three-boats',boats(3),LIRENN,'The last boat will not move. There are three outside. Do not wait for us.'),
      opening('four-boats',boats(4),VESHAL,'Neshara, to the ship outside. It was enough time. Thank you.')
    ],
    events:[at('she-breaks',3,[{type:'scriptedStrike',group:'neshara',by:'shadow-rover',kind:'beam',seconds:3},...['shadow-first','shadow-second'].map(group=>({type:'jumpOut',group}))],
      {beat:{focus:'neshara',seconds:6,cue:'critical',line:null,camera:'impact'}})],
    objective:{type:'wait',seconds:10},onSuccess:'drift'
  },
  drift:{
    title:'The boats, or the wreck',...place,
    text:'What the Neshara got away is out there between you and the watch platform, with no engines and no guns.\n\nThe other way, a piece of a Shadow ship as big as a freighter is turning over slowly. The cruisers cut it loose. Nobody has ever had one to study, and there isn’t long: its black skin is already growing back over the cut.\n\nDrazi captain, open channel: “Small ship. You are close to the black piece. Find where it is hard and where it is soft. We will pay you. Next time, we would like to know where to shoot.”\n\nSheridan, fleet channel: “Captain, I’ve got lifeboats out there, and nobody near them but you.”',
    // Disabled, so it drifts where it is: a ship with engines would fly home once the mission is done with it.
    enter:[spawn('shadow-wreck',WRECK,[ship('shadow-wreck','Shadow ship wreckage','freighter',{faction:'shadow',disabled:true,friendGuard:true,stock:0,credits:0})])],
    // The Sun-Hawk that said "We go first".
    events:[at('league-lost',1,[{type:'cripple',group:'league',by:'shadow-rover',fatal:true}])],
    objective:{type:'choice'},
    choices:[
      {id:'rescue',label:'Bring in the boats',pull:'order',consequence:'Stay with Neshara’s boats all the way to the platform. The wreck will have closed over before you can come back.',
        next:'rescue',effects:[flag('ch3.patronRoute','rescue'),remember('canon_sheridan'),...favour('minbari')]},
      {id:'salvage',label:'Scan the Shadow wreck for the Drazi',pull:'ambition',consequence:'Scan the wreck and drive off its guards. The Drazi pay 200 cr. The boats go on without you, and some won’t get there.',
        next:'salvage',effects:[flag('ch3.patronRoute','salvage'),{type:'credits',amount:200},remember('canon_ivanova','-'),...favour('drazi','minbari','The Minbari in the boats saw you turn away.')]}
    ]
  },
  rescue:{
    title:'Under the battle',instruction:'Protect the Neshara’s lifeboats until they reach the watch platform.',...place,
    text:'Bring Neshara’s boats to the watch platform. They have only small steering jets, and Shadow fighters are hunting them.',
    alert:'At least one boat must reach the platform within six minutes.',
    // The boats are here already, so this list adds nothing. On a second try the lost ones are back where they waited.
    enter:[...boatsOutside,{...boat('pods',WAITING[1],{join:true,when:{all:[{visited:'podsLost'},boats(2)]}}),position:WAITING[1]},
      {...boat('pods',WAITING[1],{join:true,when:{all:[{visited:'podsLost'},{any:[boats(3),boats(4)]}]}},2),position:WAITING[1]}],
    hails:[opening('ragged-line',boats(4),'Lirenn, fourth boat','Boats to the ship beside us. I have pointed everyone at the platform. Please stay where I can see you.'),
      opening('somebody',{not:boats(4)},BOAT,'Is somebody there? We are pointing at the platform. We think it is the platform. Please do not go.')],
    events:[
      ...toPlatform(true),
      at('lirenn-again',0,[flag('ch3.lirenn','home')],{when:{all:[lirenn('lost'),{visited:'podsLost'}]}}),
      at('hunters',10,[fighters('boat-hunters',FLANK,'pods')],line(BOAT,'Two of them have stopped shooting at ships. They are coming for us.')),
      // The second pair goes for the last boat when there is one.
      ...[['more-hunters',30,{kind:'elapsed'},'more-hunters-early'],['more-hunters-early',0,{kind:'down',group:'boat-hunters'},'more-hunters']].map(([id,after,trigger,unless])=>
        at(id,after,[fighters('boat-hunters-2',beside(900,200,220),'pods')],{trigger,unless,...line(IVANOVA,'Two more, behind you. They like easy targets. In your place, I’d take that personally.')})),
      ...['more-hunters','more-hunters-early'].map(id=>at(id+'-last',0,[{type:'retarget',group:'boat-hunters-2',attackGroup:'last-boat'}],{following:id,when:boats(4)})),
      at('boat-lost',0,[],{trigger:{kind:'down',group:'pods',losses:1},when:{not:{groupDown:'pods'}},...line(BOAT,'The boat behind us is gone. …We are still here.')}),
      lirennLost,at('then-the-rest',0,[{type:'retarget',group:'boat-hunters-2',attackGroup:'pods'}],{when:boats(4),trigger:{kind:'destroyed',group:'last-boat'}}),
      at('big-one',50,[{type:'maneuver',group:'shadow-rover',destination:CRAB,speed:150}],{...line(SHERIDAN,'Captain, one of the big ones has turned toward your boats. You can’t stop it. Don’t try. Just keep them moving.'),beat:{camera:'frame',focus:'shadow-rover',from:'front',seconds:5,cue:'critical',line:null}}),
      at('alavar-moves',58,[{type:'maneuver',group:'alavar',destination:BETWEEN,speed:150}],line(ALAVAR,'Alavar to the lifeboats. Hold your heading. We are moving between you and it.')),
      at('alavar-hit',68,[{type:'cripple',group:'alavar',by:'shadow-rover',hullShown:.4}]),
      at('alavar-holds',74,[{type:'release',groups:['shadow-rover'],resume:true}],line(ALAVAR,'Alavar. We are holding. Go on.')),
      say('doors-open',78,'Sector 83 watch platform','I have your lights. The doors are open. Bring them in, Captain. Bring them all in.')
    ],
    objective:{type:'escort',group:'pods',systemId:SPIRE,destination:spirePort,radius:250,minSurvivors:1},
    timeout:360,failureBranches:[{cause:'objective',when:{all:[lirenn('home'),{not:{groupDestroyed:'last-boat'}}]},next:'quiet',turn:true}],onSuccess:'quiet',onFailure:'podsLost'
  },
  salvage:{
    title:'Where it is soft',instruction:'Stop the two Shadow fighters and scan the marked wreck from within 300 m.',...place,
    text:'Come within 300 m of the marked wreck and hold the scan. Two Shadow fighters are circling it. Drive them off.',
    alert:'The wreck closes over in two and a half minutes.',
    enter:[...boatsOutside,fighters('wreck-guard',beside(1100,2100,180))],
    hails:[{id:'go-slowly',speaker:DRAZI,text:'Good. Go slowly. The skin is hard. We want to know how deep it is hard.',systemId:SPIRE,trigger:{kind:'presence'}},
      {id:'small-ones',speaker:DRAZI,text:'The small ones are coming. They do not like you to touch it.',systemId:SPIRE,trigger:{kind:'proximity',group:'wreck-guard',distance:2500}}],
    events:[
      ...toPlatform(false),
      at('hunters',10,[fighters('boat-hunters',FLANK,'pods')]),
      say('cannot-see-you',22,BOAT,'Boats to the ship that was beside us. We cannot see you any more.'),
      // The White Star reaches the boats: whatever is still flying gets home.
      at('gone-in',45,HUNTERS.slice(0,1).map(group=>({type:'jumpOut',group})),line(IVANOVA,'A White Star’s gone in for those boats. She was needed somewhere else, Civilian. So were you.')),
      say('closing-over',75,'Your sensor log','Reading incomplete. The material is closing over the scan.'),
      at('reading',0,[],{trigger:{kind:'scanHeld',group:'shadow-wreck',seconds:7.5},...line(DRAZI,'It is soft here. And here. The two hundred is yours. I would have paid three.')})
    ],
    objective:{type:'all',objectives:[{type:'scan',group:'shadow-wreck',systemId:SPIRE,radius:300,duration:8},{type:'down',group:'wreck-guard'}]},
    timeout:150,timeoutImpact:'The wreck closed over before the reading was done.',onSuccess:'quiet',onFailure:'podsLost'
  },
  quiet:{
    title:'They leave',instruction:'Stay with the fleet until every ship has answered.',music:'calm',
    text:'The guns have stopped. Stay with the fleet until every ship has answered.',
    events:[
      // Every black ship goes at the same moment, fighters and all. The boats still on their way come in.
      ...[['shadows-go','shadow-held',{not:inLine}],['line-goes','shadow-line',inLine]].map(([id,focus,when])=>at(id,0,[],{when,beat:{camera:'frame',focus,from:'side',seconds:5,cue:null,line:null}})),
      at('they-go',1,[{type:'ceaseFire',groups:HUNTERS},...[...SHADOWS,...HUNTERS,'shadow-line','wreck-guard','mercy-hunters','mercy-hunters-2'].map(group=>({type:'jumpOut',group}))]),
      ...toPlatform(false),
      at('guns-quiet',1,[{type:'ceaseFire',groups:ALLIES}]),
      say('all-at-once',6,IVANOVA,'They’re leaving. All of them, all at once.'),
      say('nobody-chases',13,IVANOVA,'Nobody chases. Every ship, call in. I want to hear voices.'),
      say('four-ships',20,DRAZI,'This is the Drazi captain. We sent four ships. I am the one who is talking.'),
      say('can-steer',27,ALAVAR,'Alavar. We can steer. We ask for a doctor.'),
      at('our-people',34,[{type:'maneuver',group:'army-wing',destination:beside(-200,-350,80),speed:60}],line('Sheridan, fleet channel','This is Sheridan. They came to break this fleet, and they couldn’t. Sector 83 is ours. We lost two ships for every one of theirs. Let’s go get our people.'))
    ],
    objective:{type:'wait',seconds:42},
    branches:[{when:inLine,next:'vafter'}],onSuccess:'nafter'
  }
};
// A lost rescue can be tried again while the battle lasts, so it goes on over the platform for a while.
export const battleEnds=at('they-leave',240,[...SHADOWS.map(group=>({type:'jumpOut',group})),{type:'ceaseFire',groups:ALLIES}]);
export {boats,lirenn,route};
