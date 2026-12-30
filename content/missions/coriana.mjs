// 4.2 • Into the Fire. The player holds Sheridan's screen. The First Ones,
// the two intercepting ships and Sheridan himself still decide the war.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,reputation} from './standing.mjs';

const systemId='coriana';
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const channel=(speaker,text)=>({speaker,text,systemId});
const ivanova=text=>channel('Ivanova, fleet channel',text);
const sheridan=text=>channel('Sheridan, White Star 2',text);
const cue=(focus,seconds,cue='critical')=>({focus,seconds,cue,line:null});
const chargeWarning=ivanova('Cease fire, all wings. The Vorlon planet-killer’s charging. Clear that line!');
// A pilot who filmed one at Ventari (4.1) brought the sign home, so she calls it sooner.
const filmed={flag:'ch4.filmed',equals:true},filmWarning=ivanova('Cease fire, all wings. The Vorlon planet-killer’s stopped dead, and thanks to your film, Civilian, we all know what it does next. Clear that line!');
const elapsed=(id,after,effects,hail,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...(hail&&{hail}),...extra});
const orders=(group,[attackGroup,...otherTargets])=>({type:'retarget',group,attackGroup,otherTargets});
const advance=(group,destination,speed)=>({type:'maneuver',group,destination,speed});
const release=groups=>({type:'release',groups});
const down=group=>({groupDown:group});
const outcome=value=>flag('ch4.screenOutcome',value);
const result=equals=>({flag:'ch4.screenOutcome',equals});
// Narn was freed before Coriana (The Long Night). A pilot who never flew that story reads it here, so the occupation can't outlast the war.
const departure=[flag('canon.narnFreed',true),flag('canon.ancientsDeparted',true),flag('canon.zagrosBlockadeLifted',true),flag('canon.proximaIndependence',true)];

// Both ancients cross the gate axis above the planet, on opposite bearings.
// All positions follow the gate's turn, including the concealed rock field.
const point=(across,forward=0,up=0)=>landmarkPoint(systemId,'gate',{across,along:-6700-forward,up:3800+up});
const bearings={
  'shadow-killer':point(-15000,900,800),'vorlon-killer':point(15000,900,800),
  'shadow-fleet':point(-4350,1250),'vorlon-fleet':point(4350,1250),
  'shadow-fighters':point(-4150,400,600),'vorlon-fighters':point(4150,400,600),
  'shadow-vanguard':point(-6000,0),'vorlon-vanguard':point(4850,1800,-500),
  'shadow-strike':point(-9100,-900,-500),'vorlon-strike':point(9100,-900,-500),
  'shadow-holdouts':point(-3900,-300,500),
  'shadow-lead':point(-9000,-900,-350),'vorlon-lead':point(9000,-900,-350)
};
export const corianaFront={systemId,points:bearings};
const shadows=['shadow-fleet','shadow-fighters','shadow-vanguard','shadow-strike'];
const vorlons=['vorlon-fleet','vorlon-fighters','vorlon-vanguard','vorlon-strike'];
// Each strike follows a leader that only the pilots can hurt (sectorGuard). Stopping both is the pilots' job.
const leaders=['shadow-lead','vorlon-lead'];
const fleets=[...shadows,...vorlons],enemies=[...fleets,...leaders];
const pursuit={kind:'pressure',group:'white-two',attackers:enemies,distance:3000};
// Let the first strike close. Only one surviving flight can exploit a gap.
const reserve=(group,unless)=>({id:group,unless,after:20,trigger:{...pursuit,atMost:1},effects:[orders(group,['white-two'])]});
const allies=['white-two','fleet','minbari','narn','sunhawks','nials','frazi','taren-tug','tavenn','hard-skin'];
const screen=allies.filter(group=>!['white-two','taren-tug'].includes(group));// the flagship and Ta’Ren’s tug escort are not theirs to hunt
const coalition=[...allies,'drazi','interceptor'];
// The fleet holds station until the pilot signs off (a group a later step still names is not sent home), so it doesn't queue at the gate
// ahead of the pilot.
const standDown={type:'ceaseFire',groups:coalition};
const shadowGroups=[...shadows,'shadow-lead','shadow-killer'],vorlonGroups=[...vorlons,'vorlon-lead','vorlon-killer'],ancientGroups=[...shadowGroups,...vorlonGroups];
// Two fighters that ignore the cease-fire and go for the ship that means to take the Cloud's missile. Only the pilots can stop them in time.
const holdouts='shadow-holdouts',draziGone={all:[down('drazi'),down('sunhawks')]};
const holdoutsArrive={type:'spawn',group:holdouts,systemId,position:bearings[holdouts],hold:true,formation:'loose',hostile:true,hostileOnRelease:true,attackGroup:'drazi',
  ships:[{hullId:'shadow-fighter',name:'Shadow fighter',count:2,faction:'shadow',role:'attacker',canDisable:false,tier:'green',sectorGuard:true}]};
const makeShip=(hullId,name,count,faction,role,extra)=>({hullId,name,count,faction,role,canDisable:false,...extra});
const ancient=(group,hullId,name,count,tier='standard')=>{
  const killer=group.endsWith('-killer');
  return {type:'spawn',group,systemId,position:bearings[group],arrival:'vortex',hold:true,formation:'line',
    ...(killer?{hostile:false}:{hostile:true,hostileOnRelease:true,...(group.endsWith('-strike')&&{attackGroup:'white-two',attackPattern:'split'}),...(leaders.includes(group)&&{attackGroup:'white-two'})}),
    ships:[makeShip(hullId,name,count,group.split('-')[0],killer?'set-piece':'attacker',killer?{invulnerable:true}:{tier,...(leaders.includes(group)&&{sectorGuard:true})})]};
};
const friend=(group,position,hullId,name,count,faction,extras={})=>({
  type:'spawn',group,systemId,position,hold:true,formation:'line',hostile:false,attackGroup:'shadow-fighters',
  ships:[makeShip(hullId,name,count,faction,'support',extras)]
});
const sector83=answer=>({all:[{completed:'ch3-shadow-dancing'},{flag:'ch3.patronRoute',equals:answer},{any:[1,2,3,4].map(equals=>({flag:'ch3.neshara',equals}))}]});
const broughtBoats=sector83('rescue'),readWreck=sector83('salvage');
const wingOf=(group,position,spacing,hullId,name,faction,known,knownName,when)=>{
  const slot=[position[0]-spacing,position[1],position[2]];
  return [friend(group,position,hullId,name,2,faction),{...friend(group,slot,hullId,name,1,faction),join:true,when:{not:when}},
    {type:'spawn',systemId,group:known,position:slot,hold:true,formation:'loose',hostile:false,defendGroup:'white-two',defendFightersOnly:true,ships:[makeShip(hullId,knownName,1,faction,'support')],when}];
};
const army=[
  {...friend('white-two',point(0,-2600),'white-star','White Star 2',1,'minbari',{tier:'elite',toughness:4,scriptedHullFloor:.2}),anchored:true},
  friend('fleet',point(0,-2850,500),'white-star','White Star',4,'minbari'),
  friend('minbari',point(1300,-3100,900),'sharlin','Minbari Sharlin',2,'minbari'),
  friend('narn',point(-1400,-3250,700),'gquan','Narn G’Quan',2,'narn'),
  // The third ship of each wing is somebody from Sector 83 (3.3) when there is somebody. They fly the pilot's side of the screen.
  ...wingOf('sunhawks',point(-800,-3050,-500),300,'sun-hawk','Drazi Sun-Hawk','drazi','hard-skin','Drazi Sun-Hawk (Hard Skin)',readWreck),
  ...wingOf('nials',point(700,-3000,-400),150,'nial','Minbari Nial','minbari','tavenn','Nial (Tavenn)',broughtBoats),
  friend('frazi',point(-500,-2700,150),'frazi','Narn Frazi',2,'narn'),
  // These two fly rear guard until the Cloud attacks. Both can take damage.
  friend('drazi',point(-1500,-3600,-1000),'sun-hawk','Drazi Sun-Hawk',1,'drazi'),
  friend('interceptor',point(1500,-3600,-1200),'sharlin','Minbari Sharlin',1,'minbari'),
  {type:'spawn',systemId,group:'taren-tug',position:point(450,-2600,200),hold:true,formation:'loose',hostile:false,
    defendGroup:'white-two',ships:[makeShip('frazi','Ta’Ren’s tug escort',1,'narn','support')],when:{flag:'ch2.reliefSurvived',equals:true}}
];
const deployment=[
  ancient('shadow-killer','shadow-planet-killer','Shadow Death Cloud',1),
  ancient('vorlon-killer','vorlon-planet-killer','Vorlon planet-killer',1),
  ancient('shadow-fleet','shadow-vessel','Shadow battlecrab',5),
  ancient('shadow-vanguard','shadow-vessel','Shadow battlecrab',3),
  ancient('shadow-fighters','shadow-fighter','Shadow fighter',3),
  ancient('shadow-strike','shadow-fighter','Shadow fighter',1),
  ancient('shadow-lead','shadow-fighter','Shadow flight leader',1,'green'),
  ancient('vorlon-fleet','vorlon-transport','Vorlon transport',5),
  ancient('vorlon-vanguard','vorlon-transport','Vorlon transport',3),
  ancient('vorlon-fighters','vorlon-fighter','Vorlon fighter',3),
  ancient('vorlon-strike','vorlon-fighter','Vorlon fighter',1),
  ancient('vorlon-lead','vorlon-fighter','Vorlon flight leader',1,'green'),
  ...[...shadows.filter(group=>group!=='shadow-vanguard'),'shadow-lead'].map(group=>orders(group,vorlons)),
  ...[...vorlons,'vorlon-lead'].map(group=>orders(group,['shadow-fleet','shadow-fighters','shadow-strike'])),
  advance('shadow-vanguard',point(-2400),250),
  advance('white-two',point(0,-450),160),advance('fleet',point(0,-200,500),180),
  advance('minbari',point(1200,-400,900),150),advance('narn',point(-1200,-500,700),150),
  advance('sunhawks',point(-900,-600,-500),180),advance('frazi',point(-700,-100,200),180),
  advance('nials',point(700,-100,-400),180)
];
const strikes=['shadow-strike','vorlon-strike','shadow-fighters','vorlon-fighters'];
const closeCover=group=>orders(group,strikes);
const engage=[
  release(allies),release(enemies),
  // Each leader and its wingman go for the flagship. A wingman that a pilot hits turns on that pilot.
  ...[...leaders,'shadow-strike','vorlon-strike'].map(group=>({type:'retarget',group,attackGroup:'white-two'})),
  ...['shadow-fleet','shadow-fighters','shadow-vanguard'].map(group=>orders(group,[...screen,...vorlons])),
  ...['vorlon-fleet','vorlon-fighters','vorlon-vanguard'].map(group=>orders(group,[...screen,...shadows])),
  ...['fleet','frazi'].map(closeCover),
  // White Star 2 fires on the two leaders as well. Only the pilots' shots can hurt those (sectorGuard).
  orders('white-two',[...strikes,...leaders]),
  ...['minbari','narn','sunhawks','nials'].map(group=>orders(group,fleets))
];
const besideHer={instruction:'Fly to the marker beside White Star 2. Hold fire until Sheridan gives the order.',text:'Join White Star 2 at the marked position. Hold fire until Sheridan gives the order.'};
// The two flank places are two kilometres out, as their choices say.
const onFlank=side=>({instruction:'Fly to the marker two kilometres from White Star 2, on the '+side+' side. Hold fire.',
  text:'Take your place on the '+side+' side, two kilometres from White Star 2. You still have to protect her. Hold fire until Sheridan gives the order.'});
const slot=(title,across,words=besideHer)=>({title,...words,
  hails:[{id:'tavenn',...channel('Tavenn, Minbari Nial','I am Tavenn. I was in one of Neshara’s boats. They have given me a ship, Captain. I would like to fly it near yours.'),when:broughtBoats,trigger:{kind:'presence'}},
    {id:'hard-skin',...channel('Drazi Sun-Hawk, Hard Skin','You scanned a piece of a Shadow ship for us at Sector 83. Now we know where their hulls are soft. Fly beside us, and we will show you where to shoot.'),when:readWreck,trigger:{kind:'presence'}}],
  // Short of her, as a pilot comes from the gate: she stands ahead of whoever stops here, and draws away ahead of them when the fleet moves up.
  objective:{type:'travel',systemId,position:point(across,-3000,150),radius:650},onSuccess:'convergence'});
const detonation=(rock,radius)=>({type:'asteroidBlast',group:'shadow-vanguard',rocks:[rock],radius,damage:10000});
const firstBlast=detonation(point(-3150,0,-150),850);
const secondBlast=detonation(point(-2450,0,150),1050);
const impact=(group,seconds,hail)=>({hail:{...hail,logOnly:true},beat:{...cue(group,seconds),camera:'impact',line:{speaker:hail.speaker,text:hail.text}}});
// Black ships over a black sky: each of these is taken with Coriana VI behind them.
// Wide, and from higher up, so the charges go off among the rocks and don't fill the picture.
const bombShot={camera:'frame',focus:'shadow-vanguard',position:point(-2800),radius:1700,from:[-.35,.75,-.6],seconds:8,cue:'critical',line:null};
const deathCloud={camera:'frame',focus:'shadow-killer',from:[-.6,.3,.8],seconds:4,cue:'critical',line:null};
const planetKiller={camera:'frame',focus:'vorlon-killer',from:[.5,.3,-.8],seconds:5,cue:'critical'};
const flagship={camera:'frame',focus:'white-two',from:[.3,.4,-.8],seconds:5,cue:'critical',line:null};
// The lit side of the planet behind it, as for the Vorlons.
const shadowsGo={camera:'frame',focus:'shadow-killer',from:[.1,.55,-.8],label:true,seconds:5,cue:'triumph',line:null};
const vorlonsGo=focus=>({camera:'frame',focus,from:[0,.6,-.8],label:true,seconds:7,line:null});
// The cruiser that says it will take the second missile, between the two strikes.
const volunteer=(id,group,spare)=>elapsed(id,66,[],{...channel('Minbari Sharlin, fleet channel','The Cloud prepares another launch. White Star Two, we will stand between you and the missile.'),speakerGroup:group},
  {when:{all:[{not:down(group)},...(spare?[down(spare)]:[])]},beat:{camera:'frame',focus:group,from:[-.4,.35,-.8],seconds:7,cue:'critical',line:null}});
const volley=(group)=>({type:'scriptedStrike',group,by:'shadow-killer',kind:'missile',aimGroup:'white-two',seconds:4});
const depart=group=>({type:'jumpOut',group});
const intercept=(id,after,group,backup,hail)=>[
  elapsed(id,after,[volley(group)],null,{when:{not:down(group)},...impact(group,12,hail)}),
  elapsed(id+'-reserve',after,[volley(backup)],null,{when:{all:[down(group),{not:down(backup)}]},unless:id,...impact(backup,12,hail)})
];

// The flight home from Coriana passes Vega.
const wayHome={id:'gone',speaker:'Vega traffic',text:'Everybody through here asks me the same thing. Yes, it’s true. The Vorlons and the Shadows are gone, both of them. You’re cleared straight through.',systemId:'meridian_spur',trigger:{kind:'presence'}};

export const intoTheFire={
  id:'ch4-into-the-fire',version:47,kind:'campaign',chapter:4,quietReturn:true,
  canon:{event:'Sheridan brings the Army of Light between the Shadows and Vorlons at Coriana VI. The First Ones destroy the Vorlon planet-killer. Sheridan and Delenn confront the ancients, who leave with Lorien.',episode:'Into the Fire',year:2261},
  title:'4.2 · Into the Fire',
  contact:{name:'Ves’Tara',role:'Relief convoy organiser',systemId:'copper_exchange',portId:'copper_exchange-port'},
  offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Ves’Tara',approach:'bar'},
  premise:'Sheridan is taking the Army of Light to Coriana VI. Ves’Tara has one place left in his escort.',
  brief:{job:'Join the fleet at Coriana VI and defend Sheridan’s flagship.',success:'Stop the leaders of the flights sent after Sheridan. Keep the flagship above 20% hull for 150 seconds.',
    failure:'The flagship falls to 20% hull, or a flight leader is still attacking after 200 seconds.',
    risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing','time-pressure'],recommend:'Bring an upgraded combat ship.'},
  stakes:'900 cr and Earth standing for each eligible pilot. Keep at least 20% of the allied fleet’s strength for an extra 200 cr.',
  requirements:{resolved:['ch4-apotheosis'],minYear:2261,maxYear:2261},
  start:'families',
  rewards:{credits:900,failureCredits:0,rewardFamily:'mixed',odds:{Regular:0,Rare:0,Unique:100},namedGear:{vorlon:'crystalReactor',shadow:'phaseDrive'},gearWhen:{flag:'ch4.patronAnswer',equals:'obeyed'},poolFrom:'Ves’Tara',
    pool:[{outfit:'houseReactor',grade:'Rare',odds:30},{outfit:'regimeMarines',grade:'Rare',odds:20},{outfit:'gimbalJets',grade:'Unique',odds:25},{outfit:'houseDrive',grade:'Rare',odds:25}]},
  nodes:{
    families:{
      title:'One place left',at:{systemId:'copper_exchange',portId:'copper_exchange-port'},
      departLine:'Ves’Tara folds the list down the middle. “I cross a name off when the pilot comes back. See that I get to cross off yours.”',
      text:'Ves’Tara’s list covers both sides of a sheet of paper. She turns it over. There is one empty line.\n\nVes’Tara: “Sheridan’s taking every ship he can find to Coriana Six. Six billion people down there. The Vorlons mean to burn it because the Shadows have a base there. The Shadows will fight them over it, and neither asks who lives in between. If he puts himself between them, they will both look at him instead. That is the plan. I asked twice.”\n\nShe puts a finger on the blank line. “White Star Two. His ship. I need an escort who’ll stay with him.”',
      voices:[{speaker:'Ves’Tara',text:'My uncle Ta’Ren has sent a Narn fighter to help you guard Sheridan’s ship. He says it’s for the families on Ka’Dar, the ones you brought out of Narn.',when:{flag:'ch2.reliefSurvived',equals:true}}],
      objective:{type:'choice'},choices:[{id:'go',next:'lift',label:'Put my name down',consequence:'Form up with Sheridan at Coriana VI.'}]
    },
    lift:{
      title:'The Army of Light',instruction:'Jump to Coriana VI and fly to the marked rendezvous with the fleet.',text:'Take the gate course to Coriana VI. Report to the fleet at the marked rendezvous.',
      enterOnArrival:systemId,enter:army,// the fleet is there to be found; on arrival, so an old run that is moved to this step finds it as well
      objective:{type:'travel',systemId,position:point(0,-4300),radius:1000},
      branches:[{when:{compact:'vorlon'},next:'lastOrderV'},{when:{compact:'shadow'},next:'lastOrderS'}],onSuccess:'lastOrderN'
    },
    lastOrderV:{
      title:'The Vorlon flank',text:'Neris Quill: “One last order, Captain. Take the flank nearest our ships. Keep the Shadows off that side and the crystal is yours.”',
      objective:{type:'choice'},choices:[
        {id:'stand',label:'Cover the Vorlon flank for Quill',pull:'order',consequence:'You start two kilometres out from White Star 2, on the Vorlon side, and still have to protect her. Quill pays 200 cr, and the Harmonic crystal core on success.',next:'joinV',effects:[flag('ch4.coriana','vorlonFlank'),flag('ch4.patronAnswer','obeyed'),credits(200),remember('valens_relief_intermediary')]},
        {id:'stay',label:'Take the close escort contract',pull:'ambition',consequence:'You start beside White Star 2, close to the ship you must protect. Give up the crystal for one item from Ves’Tara’s list on success. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','close'),flag('ch4.patronAnswer','defied'),remember('vestara'),...favour('minbari')]}
      ]
    },
    lastOrderS:{
      title:'The Shadow flank',text:'Hadrik Sorel’s relay: “The Shadows are coming up on your flank. Keep the Vorlons off that side of Sheridan’s line. One last favour. One last payment.”',
      objective:{type:'choice'},choices:[
        {id:'stand',label:'Cover the Shadow flank for Sorel',pull:'ambition',consequence:'You start two kilometres out from White Star 2, on the Shadow side, and still have to protect her. Sorel pays 200 cr, and the Veil phase drive on success.',next:'joinS',effects:[flag('ch4.coriana','shadowFlank'),flag('ch4.patronAnswer','obeyed'),credits(200),remember('gorash_supply_broker')]},
        {id:'stay',label:'Stay with Ivanova’s close escort',pull:'order',consequence:'You start beside White Star 2, close to the ship you must protect. Give up the drive for one item from Ves’Tara’s list on success. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','close'),flag('ch4.patronAnswer','defied'),remember('canon_ivanova'),...favour('minbari')]}
      ]
    },
    lastOrderN:{
      title:'The open slot',text:'Ivanova, fleet channel: “Civilian, the Drazi are paying for gun-camera footage out on the flank. I need a close escort. If you can do both, I’ll put in for a second you.”',
      objective:{type:'choice'},choices:[
        {id:'line',label:'Fly close escort for Ivanova',pull:'order',consequence:'You start beside White Star 2, close to the ship you must protect. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','center'),flag('ch4.patronAnswer','unsworn'),remember('canon_ivanova'),...favour('minbari')]},
        {id:'wrecks',label:'Sell the Drazi my combat footage',pull:'ambition',consequence:'+100 cr. You start two kilometres out from White Star 2, on the Shadow side, and still have to protect her. The footage shows how the White Stars fight, and the Minbari will hear you sold it.',next:'joinS',effects:[flag('ch4.coriana','bounty'),flag('ch4.patronAnswer','unsworn'),credits(100),remember('vestara','-'),...favour('drazi','minbari','The Minbari heard you sold footage of the White Stars.')]}
      ]
    },
    join:slot('Join White Star 2',0),joinV:slot('Form up on the Vorlon flank',2200,onFlank('Vorlon')),joinS:slot('Form up on the Shadow flank',-2200,onFlank('Shadow')),
    convergence:{
      title:'Between two fires',instruction:'Hold your place in the fleet and hold your fire.',music:'tension',text:'Hold your place. Both fleets are firing across the asteroids. Hold fire.',
      enter:deployment,
      events:[
        elapsed('arrival',4,[],ivanova('All wings, hold fire. They’re shooting at each other. For once I approve.'),{beat:deathCloud}),
        elapsed('mines',8,[],sheridan('See those asteroids? We tucked a few nuclear devices inside. Let the first ships get right in among them.')),
        // The view is on the rocks about two seconds before the first charge, and stays for the second.
        {id:'rocks-in-view',after:6,unless:'fallback',trigger:{kind:'range',group:'shadow-vanguard',of:'white-two',distance:3900},effects:[],beat:bombShot},
        elapsed('rocks-in-view-late',28,[],null,{unless:'rocks-in-view',beat:bombShot}),
        {id:'detonate',after:8,unless:'fallback',trigger:{kind:'range',group:'shadow-vanguard',of:'white-two',distance:3000},effects:[firstBlast],hail:sheridan('They’re over the first rock. Set it off!')},
        elapsed('fallback',30,[firstBlast],sheridan('Set off the first charge. Let’s get their attention.'),{unless:'detonate'}),
        elapsed('second-blast',4,[secondBlast],null,{following:'detonate'}),
        elapsed('second-blast-fallback',4,[secondBlast],null,{following:'fallback'})
      ],
      objective:{type:'wait',seconds:12,until:{any:[{eventFired:'second-blast'},{eventFired:'second-blast-fallback'}]}},onSuccess:'screen'
    },
    screen:{
      title:'Defend White Star 2',instruction:'Stop both flight leaders within 200 seconds. Keep White Star 2 alive for 150 seconds.',music:'battle',
      text:'Two flights have broken through for Sheridan, one Shadow and one Vorlon. The fleet’s guns are tied up. Destroy both flight leaders within 200 seconds, and keep White Star 2 above 20% hull for 150 seconds.',
      alert:'Only your wing has a shot at the flight leaders. Destroy both within 200 seconds. Hold at least 20% allied strength for a 200 cr bonus.',
      enter:[...engage,outcome('absent')],
      battle:{allies,enemies:fleets},
      events:[
        elapsed('turn',0,[],ivanova('Now we have their attention. Both sides. Escort, two flight leaders are on White Star Two. They’re yours.')),
        {id:'one-leader',after:0,trigger:{kind:'down',group:'shadow-lead'},when:{not:down('vorlon-lead')},effects:[],hail:ivanova('Shadow leader’s gone. The Vorlon one is still on Sheridan. Turn around, Civilian.')},
        {id:'other-leader',after:0,trigger:{kind:'down',group:'vorlon-lead'},when:{not:down('shadow-lead')},effects:[],hail:ivanova('That’s the Vorlon leader. The Shadow one hasn’t taken the hint. Get him off her.')},
        {id:'vorlon-leader-falls',after:0,trigger:{kind:'down',group:'vorlon-lead'},when:{flag:'ch4.coriana',equals:'vorlonFlank'},effects:[]},
        elapsed('quill-flank',6,[],channel('Neris Quill','You were asked to stop the Shadows, Captain. That one was ours.'),{following:'vorlon-leader-falls'}),
        elapsed('defend',32,[],sheridan('Keep that screen tight. If we run, they’ll go right back to killing planets.')),
        {id:'cover-me',after:5,trigger:{...pursuit,atLeast:1},when:{groupDamaged:'white-two'},effects:[],hail:{...sheridan('Captain, I’ve got company on my six. Get them off my back. I need to keep this channel open.'),urgent:true}},
        reserve('shadow-fighters','vorlon-fighters'),
        reserve('vorlon-fighters','shadow-fighters'),
        elapsed('warn',55,[],ivanova('Ninety-five seconds. Stay on those leaders. I am not authorizing any sightseeing.')),
        elapsed('half',75,[],channel('Delenn, White Star 2','There are other races as old as the Vorlons, Captain. We call them the First Ones. Lorien, who is the oldest of all, has gone to ask for their help. I do not know if they will come. Every ship that is here came by choice.')),
        elapsed('last-minute',90,[],ivanova('One minute. Check your six. Then check Sheridan’s.')),
        // With both leaders still flying, the Vorlon vanguard follows them in. White Star 2 can’t outlast that, so a pilot who never fires loses her
        // before the clock runs out. The transports go back to the fleet as soon as one leader falls.
        elapsed('transports-turn',110,[{type:'retarget',group:'vorlon-vanguard',attackGroup:'white-two',otherTargets:[]}],ivanova('Three Vorlon transports just turned on White Star Two. They’re following those leaders in. Escort, now would be good.'),{when:{not:{any:leaders.map(down)}}}),
        ...leaders.map(group=>({id:'transports-back-'+group,after:0,trigger:{kind:'down',group},when:{eventFired:'transports-turn'},effects:[orders('vorlon-vanguard',[...screen,...shadows])]})),
        elapsed('last-pass',122,[],sheridan('Just a little longer. They’ve spent a thousand years telling us how to live. It’s our turn to talk.')),
        elapsed('ten',140,[],ivanova('Ten seconds. All wings, close up!'),{when:{all:leaders.map(down)}}),
        elapsed('overtime',150,[],ivanova('Sheridan can’t talk with a flight leader on his tail. Fifty seconds, Civilian. Finish it.'),{when:{not:{all:leaders.map(down)}}}),
        {id:'flagship-hit',after:0,trigger:{kind:'hull',group:'white-two',fraction:.45},effects:[],hail:ivanova('White Star Two is taking hits. Escort, get those fighters off her!')}
      ],
      objective:{type:'all',objectives:[...leaders.map(group=>({type:'down',group})),{type:'wait',seconds:150,label:'Keep White Star 2 flying'}]},
      // The clock Ivanova reads out: the 150 seconds, then the fifty she allows for a leader who is still flying.
      failWhen:down('white-two'),clock:{seconds:150,label:'Hold for'},clockLabel:'Stop the leaders in',timeout:200,onFailure:'challenge',
      branches:[{when:{not:{battleBelow:{side:'allies',fraction:.2}}},effects:[outcome('held'),credits(200)],next:'challenge'},
        {when:{battleBelow:{side:'allies',fraction:.2}},effects:[outcome('held')],next:'challenge'}],onSuccess:'challenge'
    },
    challenge:{
      title:'Both of you',instruction:'Stay at the marker beside White Star 2 while Sheridan and Delenn talk to both sides.',music:'critical',noRetry:true,
      text:'The fleets break off. Sheridan and Delenn open a channel to both sides. Two Shadow fighters have not stood down.',
      optional:{id:'sunhawk-path',label:'Clear the way for the Drazi ship',after:'holdouts-loose',objective:{type:'destroy',group:holdouts},timeout:52},
      enter:[holdoutsArrive,{type:'ceaseFire',groups:coalition},{type:'ceaseFire',groups:ancientGroups}],
      events:[
        elapsed('rescue',0,[outcome('relieved')],ivanova('White Star Two’s disabled. Rescue wing, take over the screen. Get a tow on her! Civilian, your escort’s over. Stay with the fleet.'),{when:down('white-two')}),
        elapsed('leader-left',0,[],ivanova('Time’s up, Civilian, and there’s still a flight leader on Sheridan. The fleet’s taking over your post. Stay with us.'),{when:{all:[result('absent'),{not:down('white-two')}]}}),
        elapsed('killer-charge-known',0,[{type:'chargeBeam',group:'vorlon-killer',seconds:8}],{...filmWarning,logOnly:true},
          {when:{all:[result('held'),filmed]},beat:{...planetKiller,line:{speaker:filmWarning.speaker,text:filmWarning.text}}}),
        elapsed('killer-charge',3,[{type:'chargeBeam',group:'vorlon-killer',seconds:5}],{...chargeWarning,logOnly:true},
          {when:{all:[result('held'),{not:filmed}]},beat:{...planetKiller,line:{speaker:chargeWarning.speaker,text:chargeWarning.text}}}),
        // After a lost screen Ivanova has just said why: no story shot over it.
        elapsed('killer-charge-quiet',3,[{type:'chargeBeam',group:'vorlon-killer',seconds:5}],chargeWarning,{when:{all:[{not:result('held')},{not:filmed}]}}),
        elapsed('killer-charge-quiet-known',3,[{type:'chargeBeam',group:'vorlon-killer',seconds:5}],filmWarning,{when:{all:[{not:result('held')},filmed]}}),
        elapsed('killer-strike',8,[{type:'scriptedStrike',group:'vorlon-killer',from:point(23000,2500,3800),kind:'beam',ancient:true,windupSeconds:2,seconds:2}],null,impact('vorlon-killer',12,sheridan('Look, where the stars are bending! It’s the First Ones. Lorien asked them to come, and they came!'))),
        elapsed('death-cloud-warning',21,[release([holdouts])],ivanova('The Shadows’ planet-killer, the Death Cloud, has a missile lock on White Star Two. She can’t outrun it.')),
        elapsed('holdouts-turn',21,[orders(holdouts,['sunhawks'])],null,{when:{all:[down('drazi'),{not:down('sunhawks')}]}}),// the one that volunteers is then from the main force
        elapsed('drazi-volunteer',25,[],{...channel('Drazi Sun-Hawk, fleet channel','White Star, keep your course. Drazi ship takes this one.'),speakerGroup:'drazi'},{when:{not:draziGone}}),
        elapsed('holdouts-loose',29,[],ivanova('Two of them don’t care for the cease-fire. They’re on the Sun-Hawk. Civilian, get her there.'),{when:{not:{any:[draziGone,down(holdouts)]}}}),
        {id:'road-clear',after:29,unless:'road-burning',trigger:{kind:'down',group:holdouts},when:{not:draziGone},effects:[flag('ch4.sunhawkCleared',true)],hail:{...channel('Drazi Sun-Hawk, fleet channel','The fighters are gone. Thank you, human. Now we can get between that missile and Sheridan.'),speakerGroup:'drazi'}},
        // The argument itself, heard on the open channel before the missile is launched.
        elapsed('taking-sides',36,[],channel('Sheridan, open channel','Vorlons, Shadows, listen to me. You were supposed to look after the younger races. Instead you made us pick a side, and you killed whoever picked the other one.')),
        elapsed('neither',44,[],channel('Delenn, open channel','One of you demands that we obey. The other demands that we fight. You have forgotten what either was for. We choose neither of you.')),
        elapsed('road-burning',52,[],{...channel('Drazi Sun-Hawk, fleet channel','Our engine is burning. We are going anyway.'),speakerGroup:'drazi'},{unless:'road-clear',when:{any:[{all:[{groupDamaged:'drazi'},{not:down('drazi')}]},{all:[down('drazi'),{groupDamaged:'sunhawks'},{not:down('sunhawks')}]}]}}),
        ...intercept('death-cloud',54,'drazi','sunhawks',ivanova('Missile away! The Drazi crew are putting their ship in front of it. They’re taking it for Sheridan.')),
        elapsed('holdouts-spent',54,[{type:'ceaseFire',groups:[holdouts]}]),
        // They are still on her when the missile lands, and it takes them too.
        elapsed('holdouts-caught',58,[{type:'cripple',group:holdouts,fatal:true}],null,{when:{not:down(holdouts)}}),
        // Both sacrifices are one scene: the Drazi ship, the cruiser that says it is next, and the cruiser.
        volunteer('minbari-volunteer','interceptor'),volunteer('minbari-volunteer-reserve','minbari','interceptor'),
        ...intercept('second-missile',73,'interceptor','minbari',ivanova('Second missile. The Minbari cruiser is crossing the line. Hold your fire!')),
        elapsed('witness',85,[],channel('Delenn, open channel','The Drazi. The Minbari. Each gave a life for a stranger. Which of you ordered them to do that?')),
        elapsed('questions',91,[],channel('Sheridan, open channel','The Vorlons keep asking us who we are. The Shadows keep asking us what we want. Well, look at all these ships! We’re the people who live here, and we want you to leave us alone.')),
        // The ending is one scene, from here until both sides have gone. Lorien speaks from Sheridan's ship.
        elapsed('sheridan-pivot',97,[],channel('Sheridan, open channel','Now get the hell out of our galaxy! Both of you!'),{beat:flagship}),
        elapsed('lorien',102,[],channel('Lorien, open channel','You are afraid to leave, because you think that you must go alone. You do not have to. I was the first of us all, and I will go with you.'),{beat:{...flagship,from:[-.7,.2,-.6],seconds:8}}),
        // First the Death Cloud fades out, then the Vorlons go through their jump points. A ship is gone about three seconds after its order: each shot holds past that.
        elapsed('shadows-seen',110,[],null,{beat:shadowsGo}),
        elapsed('shadows-leave',111.2,shadowGroups.map(depart),null),
        // The First Ones destroyed the planet-killer: its fleet is what is left to see.
        elapsed('vorlons-seen',115,[],null,{when:{not:down('vorlon-fleet')},beat:vorlonsGo('vorlon-fleet')}),
        elapsed('vorlons-seen-rear',115,[],null,{when:{all:[down('vorlon-fleet'),{not:down('vorlon-vanguard')}]},beat:vorlonsGo('vorlon-vanguard')}),
        elapsed('ancients-leave',117,vorlonGroups.map(depart),null)
      ],
      // A place to be while they talk. It asks for nothing: the step ends when the ancients have gone.
      objective:{type:'wait',seconds:0,noHold:true,systemId,position:point(250,-850,100),radius:600,place:'Beside White Star 2',label:'Stand by with White Star 2',until:{all:ancientGroups.map(group=>({any:[down(group),{groupDeparted:group}]}))}},
      branches:[{when:result('held'),next:'quiet'}],onSuccess:'relieved'
    },
    quiet:{
      title:'The empty sky',music:'calm',text:'White Star 2 held the line. The Vorlons and the Shadows have gone beyond the Rim with Lorien. Coriana VI is still there.\n\nVes’Tara is waiting at Mokafa with her list.',
      enter:departure,
      hails:[wayHome,{id:'signed',speaker:'Ivanova, by message',text:'Civilian, I have your escort report. White Star Two came through, and your name is on the page that says why. Sheridan signed it himself.',systemId:'new_harbor',trigger:{kind:'presence'}}],
      voices:[{speaker:'Ves’Tara',text:'I promised I’d cross your name off myself. Here. Watch me.',when:result('held')},
        {speaker:'Ves’Tara',text:'The Drazi asked me for your name. You cleared the way for the ship that took the missile for Sheridan. They want to paint your name inside another ship’s hull, where her crew will see it every day.',when:{flag:'ch4.sunhawkCleared',equals:true}},
        {speaker:'Ves’Tara',text:'There’s a package here for you. It’s your payment for covering that flank. The people who sent it have left the galaxy, so nobody will be asking for it back.',when:{flag:'ch4.patronAnswer',equals:'obeyed'}}],
      objective:{type:'choice'},choices:[{id:'count',next:'success',label:'Sign off the escort',consequence:'Collect the escort fee and Earth standing.',effects:[standDown,reputation('earth',2)],
        epilogue:'You kept White Star 2 in the fight. Sheridan and Delenn spoke for the younger races. The ancients left with Lorien.'}]
    },
    relieved:{
      title:'Relieved of duty',text:'The escort contract failed. Sheridan and Delenn survived. The ancients left with Lorien and Coriana VI is safe.',
      enter:departure,
      hails:[wayHome],
      voices:[{speaker:'Ves’Tara',text:'White Star Two was down to a fifth of her hull. The rescue wing got a tow on her. They brought Sheridan back.',when:result('relieved')},
        {speaker:'Ves’Tara',text:'There was still a flight leader on Sheridan when time ran out. The fleet took over your post and got him through.',when:result('absent')}],
      objective:{type:'choice'},choices:[{id:'names',next:'failure',label:'Acknowledge the report',consequence:'No escort fee.',effects:[standDown],
        epilogue:'A flight leader was still on White Star 2 when time ran out. The fleet closed the screen without you. The ancients left with Lorien.',
        epilogues:[{when:result('relieved'),text:'White Star 2 was disabled at 20% hull. The rescue wing saved Sheridan. The ancients left with Lorien.'}]}]
    }
  }
};
