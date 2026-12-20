// 4.1 • Into the Fire. The player holds Sheridan's screen. The First Ones,
// the two intercepting ships and Sheridan himself still decide the war.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';

const systemId='coriana';
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
const credits=amount=>({type:'credits',amount});
const channel=(speaker,text)=>({speaker,text,systemId});
const ivanova=text=>channel('Ivanova, fleet channel',text);
const sheridan=text=>channel('Sheridan, White Star 2',text);
const cue=(focus,seconds,cue='critical')=>({focus,seconds,cue,line:null});
const chargeWarning=ivanova('The Vorlon planet-killer’s charging. All wings, clear that line!');
const elapsed=(id,after,effects,hail,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...(hail&&{hail}),...extra});
const orders=(group,[attackGroup,...otherTargets])=>({type:'retarget',group,attackGroup,otherTargets});
const advance=(group,destination,speed)=>({type:'maneuver',group,destination,speed});
const release=groups=>({type:'release',groups});
const down=group=>({groupDown:group});
const outcome=value=>flag('ch4.screenOutcome',value);
const result=equals=>({flag:'ch4.screenOutcome',equals});
const departure=[flag('canon.ancientsDeparted',true),flag('canon.zagrosBlockadeLifted',true),flag('canon.proximaIndependence',true)];

// Both ancients cross the gate axis above the planet, on opposite bearings.
// All positions follow the gate's turn, including the concealed rock field.
const point=(across,forward=0,up=0)=>landmarkPoint(systemId,'gate',{across,along:-6700-forward,up:3800+up});
const bearings={
  'shadow-killer':point(-15000,900,800),'vorlon-killer':point(15000,900,800),
  'shadow-fleet':point(-4350,1250),'vorlon-fleet':point(4350,1250),
  'shadow-fighters':point(-4150,400,600),'vorlon-fighters':point(4150,400,600),
  'shadow-vanguard':point(-6000,0),'vorlon-vanguard':point(4850,1800,-500),
  'shadow-strike':point(-9100,-900,-500),'vorlon-strike':point(9100,-900,-500)
};
export const corianaFront={systemId,points:bearings};
const shadows=['shadow-fleet','shadow-fighters','shadow-vanguard','shadow-strike'];
const vorlons=['vorlon-fleet','vorlon-fighters','vorlon-vanguard','vorlon-strike'];
const enemies=[...shadows,...vorlons];
const pursuit={kind:'pressure',group:'white-two',attackers:enemies,distance:3000};
// Let the first strike close. Only one surviving flight can exploit a gap.
const reserve=(group,unless)=>({id:group,unless,after:20,trigger:{...pursuit,atMost:2},effects:[orders(group,['white-two'])]});
const allies=['white-two','fleet','minbari','narn','sunhawks','nials','frazi','taren-tug'];
const screen=allies.slice(1,-1);
const coalition=[...allies,'drazi','interceptor'];
const ancientGroups=[...enemies,'shadow-killer','vorlon-killer'];
const makeShip=(hullId,name,count,faction,role,extra)=>({hullId,name,count,faction,role,canDisable:false,...extra});
const ancient=(group,hullId,name,count,tier='standard')=>{
  const killer=group.endsWith('-killer');
  return {type:'spawn',group,systemId,position:bearings[group],arrival:'vortex',hold:true,formation:'line',
    ...(killer?{hostile:false}:{hostile:true,hostileOnRelease:true,...(group.endsWith('-strike')&&{attackGroup:'white-two',attackPattern:'split'})}),
    ships:[makeShip(hullId,name,count,group.split('-')[0],killer?'set-piece':'attacker',killer?{invulnerable:true}:{tier})]};
};
const friend=(group,position,hullId,name,count,faction,extras={})=>({
  type:'spawn',group,systemId,position,hold:true,formation:'line',hostile:false,attackGroup:'shadow-fighters',
  ships:[makeShip(hullId,name,count,faction,'support',extras)]
});
const army=[
  {...friend('white-two',point(0,-2600),'white-star','White Star 2',1,'minbari',{tier:'elite',toughness:3.5,scriptedHullFloor:.2}),anchored:true},
  friend('fleet',point(0,-2850,500),'white-star','White Star',4,'minbari'),
  friend('minbari',point(1300,-3100,900),'sharlin','Minbari Sharlin',2,'minbari'),
  friend('narn',point(-1400,-3250,700),'gquan','Narn G’Quan',2,'narn'),
  friend('sunhawks',point(-800,-3050,-500),'sun-hawk','Drazi Sun-Hawk',3,'drazi'),
  friend('nials',point(700,-3000,-400),'nial','Minbari Nial',3,'minbari'),
  friend('frazi',point(-500,-2700,150),'frazi','Narn Frazi',2,'narn'),
  // These two fly rear guard until the Cloud attacks. Both can take damage.
  friend('drazi',point(-1500,-3600,-1000),'sun-hawk','Drazi Sun-Hawk',1,'drazi'),
  friend('interceptor',point(1500,-3600,-1200),'sharlin','Minbari Sharlin',1,'minbari'),
  {type:'spawn',systemId,group:'taren-tug',position:point(450,-2600,200),hold:true,formation:'loose',hostile:false,
    defendGroup:'white-two',ships:[makeShip('frazi','Ta’Ren’s tug escort',1,'narn','support')],when:{flag:'ch2.reliefSurvived',equals:true}}
];
const deployment=[
  ...army,
  ancient('shadow-killer','shadow-planet-killer','Shadow Death Cloud',1),
  ancient('vorlon-killer','vorlon-planet-killer','Vorlon planet-killer',1),
  ancient('shadow-fleet','shadow-vessel','Shadow battlecrab',5),
  ancient('shadow-vanguard','shadow-vessel','Shadow battlecrab',3),
  ancient('shadow-fighters','shadow-fighter','Shadow fighter',3),
  ancient('shadow-strike','shadow-fighter','Shadow fighter',3),
  ancient('vorlon-fleet','vorlon-transport','Vorlon transport',5),
  ancient('vorlon-vanguard','vorlon-transport','Vorlon transport',3),
  ancient('vorlon-fighters','vorlon-fighter','Vorlon fighter',3),
  ancient('vorlon-strike','vorlon-fighter','Vorlon fighter',3),
  ...shadows.filter(group=>group!=='shadow-vanguard').map(group=>orders(group,vorlons)),
  ...vorlons.map(group=>orders(group,['shadow-fleet','shadow-fighters','shadow-strike'])),
  advance('shadow-vanguard',point(-2400),250),
  advance('white-two',point(0,-450),160),advance('fleet',point(0,-200,500),180),
  advance('minbari',point(1200,-400,900),150),advance('narn',point(-1200,-500,700),150),
  advance('sunhawks',point(-900,-600,-500),180),advance('frazi',point(-700,-100,200),180),
  advance('nials',point(700,-100,-400),180)
];
const closeCover=group=>orders(group,['shadow-strike','vorlon-strike','shadow-fighters','vorlon-fighters']);
const engage=[
  release(allies),release(enemies),
  // Split orders keep the leaders on the flagship and send wingmen after a close escort.
  ...['shadow-strike','vorlon-strike'].map(group=>({type:'retarget',group,attackGroup:'white-two'})),
  ...['shadow-fleet','shadow-fighters','shadow-vanguard'].map(group=>orders(group,[...screen,...vorlons])),
  ...['vorlon-fleet','vorlon-fighters','vorlon-vanguard'].map(group=>orders(group,[...screen,...shadows])),
  ...['white-two','fleet','frazi'].map(closeCover),
  ...['minbari','narn','sunhawks','nials'].map(group=>orders(group,enemies))
];
const slot=(title,across)=>({title,text:'Join White Star 2 at the marked position. Hold fire until Sheridan gives the order.',
  objective:{type:'travel',systemId,position:point(across,-2300,150),radius:650},onSuccess:'convergence'});
const detonation=(rock,radius)=>({type:'asteroidBlast',group:'shadow-vanguard',rocks:[rock],radius,damage:10000});
const firstBlast=detonation(point(-3150,0,-150),850);
const secondBlast=detonation(point(-2450,0,150),1050);
const impact=(group,seconds,hail)=>({hail:{...hail,logOnly:true},beat:{...cue(group,seconds),camera:'impact',line:{speaker:hail.speaker,text:hail.text}}});
const volley=(group)=>({type:'scriptedStrike',group,by:'shadow-killer',kind:'missile',aimGroup:'white-two',seconds:4});
const depart=group=>({type:'jumpOut',group});
const intercept=(id,after,group,backup,hail)=>[
  elapsed(id,after,[volley(group)],null,{when:{not:down(group)},...impact(group,12,hail)}),
  elapsed(id+'-reserve',after,[volley(backup)],null,{when:{all:[down(group),{not:down(backup)}]},unless:id,...impact(backup,12,hail)})
];

export const intoTheFire={
  id:'ch4-into-the-fire',version:26,kind:'campaign',chapter:4,
  canon:{event:'Sheridan brings the Army of Light between the Shadows and Vorlons at Coriana VI. The First Ones destroy the Vorlon planet-killer. Sheridan and Delenn confront the ancients, who leave with Lorien.',episode:'Into the Fire',year:2261},
  title:'4.1 · Into the Fire',
  contact:{name:'Ves’Tara',role:'Relief convoy organiser',systemId:'copper_exchange',portId:'copper_exchange-port'},
  offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Ves’Tara',approach:'bar'},
  premise:'Sheridan is taking the Army of Light to Coriana VI. Ves’Tara has one place left in his escort.',
  brief:{job:'Join the fleet at Coriana VI and defend Sheridan’s flagship.',success:'Keep the flagship above 20% hull for 150 seconds and earn 45 combat points in the marked area, including at least 15 from enemy damage.',
    failure:'The flagship falls to 20% hull or the wing earns too few combat points.',
    risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing','time-pressure'],recommend:'Bring an upgraded combat ship.'},
  stakes:'900 cr and Earth standing for each eligible pilot. Keep at least 20% of the allied fleet’s strength for an extra 200 cr.',
  requirements:{resolved:['ch3-shadow-dancing'],minYear:2261,maxYear:2261},
  start:'families',
  rewards:{credits:900,failureCredits:0,rewardFamily:'mixed',odds:{Regular:0,Rare:0,Unique:100},namedGear:{vorlon:'crystalReactor',shadow:'phaseDrive'},gearWhen:{flag:'ch4.patronAnswer',equals:'obeyed'}},
  nodes:{
    families:{
      title:'One place left',at:{systemId:'copper_exchange',portId:'copper_exchange-port'},
      departLine:'Ves’Tara folds the list down the middle. “See that I get to cross your name off myself.”',
      text:'Ves’Tara’s list covers both sides of a sheet of paper. She turns it over. There is one empty line.\n\nVes’Tara: “Sheridan’s taking every ship he can find to Coriana Six. Millions of people down there. The Vorlons mean to burn it because the Shadows have a base there. The Shadows will fight them over it, and neither asks who lives in between. If he gets them both to look up here instead, we’ll have their undivided attention.”\n\nShe puts a finger on the blank line. “White Star Two. His ship. I need an escort who’ll stay with him.”',
      voices:[{speaker:'Ves’Tara',text:'Ta’Ren sent a Frazi. He says you’ll know why.',when:{flag:'ch2.reliefSurvived',equals:true}}],
      objective:{type:'choice'},choices:[{id:'go',next:'lift',label:'Put my name down',consequence:'Form up with Sheridan at Coriana VI.'}]
    },
    lift:{
      title:'The Army of Light',text:'Take the gate course to Coriana VI. Report to the fleet at the marked rendezvous.',
      objective:{type:'travel',systemId,position:point(0,-4300),radius:1000},
      branches:[{when:{compact:'vorlon'},next:'lastOrderV'},{when:{compact:'shadow'},next:'lastOrderS'}],onSuccess:'lastOrderN'
    },
    lastOrderV:{
      title:'The Vorlon flank',text:'Neris Quill: “One last order, Captain. Take the flank nearest our ships. Keep the Shadows off that side and the crystal is yours.”',
      objective:{type:'choice'},choices:[
        {id:'stand',label:'Cover the Vorlon flank for Quill',pull:'order',consequence:'You start two kilometres out from White Star 2, on the Vorlon side, and still have to protect her. Earn the Harmonic crystal core on success.',next:'joinV',effects:[flag('ch4.coriana','vorlonFlank'),flag('ch4.patronAnswer','obeyed'),remember('valens_relief_intermediary')]},
        {id:'stay',label:'Take the close escort contract',pull:'ambition',consequence:'You start beside White Star 2, close to the ship you must protect. Give up the crystal. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','close'),flag('ch4.patronAnswer','defied'),reputation('minbari',3),remember('vestara')]}
      ]
    },
    lastOrderS:{
      title:'The Shadow flank',text:'Hadrik Sorel’s relay: “Our friends are coming up on your flank. Keep the Vorlons off that side of Sheridan’s line. One last favour. One last payment.”',
      objective:{type:'choice'},choices:[
        {id:'stand',label:'Cover the Shadow flank for Sorel',pull:'ambition',consequence:'You start two kilometres out from White Star 2, on the Shadow side, and still have to protect her. Earn the Veil phase drive on success.',next:'joinS',effects:[flag('ch4.coriana','shadowFlank'),flag('ch4.patronAnswer','obeyed'),remember('gorash_supply_broker')]},
        {id:'stay',label:'Stay with Ivanova’s close escort',pull:'order',consequence:'You start beside White Star 2, close to the ship you must protect. Give up the drive. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','close'),flag('ch4.patronAnswer','defied'),reputation('minbari',3),remember('canon_ivanova')]}
      ]
    },
    lastOrderN:{
      title:'The open slot',text:'Ivanova, fleet channel: “Civilian, the Drazi are paying for gun-camera footage out on the flank. I need a close escort. If you can do both, I’ll put in for a second you.”',
      objective:{type:'choice'},choices:[
        {id:'line',label:'Fly close escort for Ivanova',pull:'order',consequence:'You start beside White Star 2, close to the ship you must protect. Gain Minbari standing.',next:'join',effects:[flag('ch4.coriana','center'),flag('ch4.patronAnswer','unsworn'),reputation('minbari',3),remember('canon_ivanova')]},
        {id:'wrecks',label:'Sell the Drazi my combat footage',pull:'ambition',consequence:'+250 cr. You start two kilometres out from White Star 2, on the Shadow side, and still have to protect her.',next:'joinS',effects:[flag('ch4.coriana','bounty'),flag('ch4.patronAnswer','unsworn'),credits(250),remember('vestara','-')]}
      ]
    },
    join:slot('Join White Star 2',0),joinV:slot('Form up on the Vorlon flank',2200),joinS:slot('Form up on the Shadow flank',-2200),
    convergence:{
      title:'Between two fires',music:'tension',text:'Stay in formation. Both fleets are firing across the asteroids. Hold fire.',
      enter:deployment,
      events:[
        elapsed('arrival',1,[],ivanova('All wings, hold fire. They’re shooting at each other. For once I approve.'),{beat:cue('shadow-killer',4)}),
        elapsed('mines',7,[],sheridan('See those asteroids? We tucked a few nuclear devices inside. Let the first ships get right in among them.')),
        {id:'detonate',after:8,unless:'fallback',trigger:{kind:'range',group:'shadow-vanguard',of:'white-two',distance:3000},effects:[firstBlast],hail:sheridan('They’re over the first rock. Set it off!')},
        elapsed('fallback',30,[firstBlast],sheridan('Set off the first charge. Let’s get their attention.'),{unless:'detonate'}),
        elapsed('second-blast',4,[secondBlast],null,{following:'detonate'}),
        elapsed('second-blast-fallback',4,[secondBlast],null,{following:'fallback'})
      ],
      objective:{type:'wait',seconds:12,until:{any:[{eventFired:'second-blast'},{eventFired:'second-blast-fallback'}]}},onSuccess:'screen'
    },
    screen:{
      title:'Defend White Star 2',music:'battle',
      text:'Intercept the fighters closing on Sheridan. Score 45 combat points inside the marked area and keep White Star 2 above 20% hull for 150 seconds.',
      alert:'Drawing fire earns up to 30 points for the wing. Deal at least 15 damage. Hold at least 20% allied strength for a 200 cr bonus.',
      enter:[...engage,outcome('absent')],
      battle:{allies,enemies},
      events:[
        elapsed('turn',0,[],ivanova('Now we have their attention. Both sides. Fighters, peel them off White Star Two!')),
        elapsed('defend',32,[],sheridan('Keep that screen tight. If we run, they’ll go right back to killing planets.')),
        {id:'cover-me',after:5,trigger:{...pursuit,atLeast:1},when:{groupDamaged:'white-two'},effects:[],hail:{...sheridan('Captain, I’ve got company on my six. Get them off my back. I need to keep this channel open.'),urgent:true}},
        reserve('shadow-fighters','vorlon-fighters'),
        reserve('vorlon-fighters','shadow-fighters'),
        elapsed('warn',55,[],ivanova('Ninety-five seconds. Stay inside the perimeter. I am not authorizing any sightseeing.')),
        elapsed('half',75,[],channel('Delenn, White Star 2','Every ship here came by choice, Captain. Whatever happens, remember that.')),
        elapsed('last-minute',90,[],ivanova('One minute. Check your six. Then check Sheridan’s.')),
        elapsed('last-pass',122,[],sheridan('Just a little longer. They’ve spent a thousand years telling us how to live. It’s our turn to talk.')),
        elapsed('ten',140,[],ivanova('Ten seconds. All wings, close up!')),
        {id:'flagship-hit',after:0,trigger:{kind:'hull',group:'white-two',fraction:.45},effects:[],hail:ivanova('White Star Two is taking hits. Escort, get those fighters off her!')}
      ],
      objective:{type:'defend',systemId,position:point(0),radius:6000,groups:enemies,minDamage:45,seconds:150,protectGroup:'white-two',drawFireCredit:15,drawFireCap:30},
      failWhen:down('white-two'),timeout:151,onFailure:'challenge',
      branches:[{when:{not:{battleBelow:{side:'allies',fraction:.2}}},effects:[outcome('held'),credits(200)],next:'challenge'},
        {when:{battleBelow:{side:'allies',fraction:.2}},effects:[outcome('held')],next:'challenge'}],onSuccess:'challenge'
    },
    challenge:{
      title:'Both of you',music:'critical',noRetry:true,
      text:'The fleets break off. Sheridan and Delenn open a channel to both sides.',
      enter:[{type:'ceaseFire',groups:coalition},{type:'ceaseFire',groups:ancientGroups}],
      events:[
        elapsed('rescue',0,[outcome('relieved')],ivanova('White Star Two’s disabled. Rescue wing, take over the screen. Get a tow on her!'),{when:down('white-two')}),
        elapsed('killer-charge',3,[{type:'chargeBeam',group:'vorlon-killer',seconds:5}],{...chargeWarning,logOnly:true},
          {beat:{...cue('vorlon-killer',5),line:{speaker:chargeWarning.speaker,text:chargeWarning.text}}}),
        elapsed('killer-strike',8,[{type:'scriptedStrike',group:'vorlon-killer',from:point(23000,2500,3800),kind:'beam',ancient:true,windupSeconds:2,seconds:2}],null,impact('vorlon-killer',12,sheridan('There they are! The other First Ones. They’ve got a clear shot!'))),
        elapsed('death-cloud-warning',21,[],ivanova('Death Cloud has a lock on White Star Two. All wings, clear that line!')),
        elapsed('drazi-volunteer',25,[],channel('Drazi Sun-Hawk, fleet channel','White Star, keep your course. Drazi ship takes this one.'),{when:{not:{all:[down('drazi'),down('sunhawks')]}}}),
        ...intercept('death-cloud',29,'drazi','sunhawks',ivanova('Missile away. All wings, clear the Sun-Hawk’s path!')),
        elapsed('minbari-volunteer',42,[],channel('Minbari Sharlin, fleet channel','The Cloud prepares another launch. White Star Two, we will stand between you and the missile.'),{when:{not:{all:[down('interceptor'),down('minbari')]}}}),
        ...intercept('second-missile',47,'interceptor','minbari',ivanova('Second missile. The Minbari cruiser is crossing the line. Hold your fire!')),
        elapsed('witness',60,[],channel('Delenn, open channel','The Drazi. The Minbari. Each gave a life for a stranger. Which of you ordered them to do that?')),
        elapsed('questions',66,[],channel('Sheridan, open channel','You wanted to know who we are. You wanted to know what we want. Look at those ships. There’s your answer.')),
        elapsed('sheridan-pivot',72,[],channel('Sheridan, open channel','Now get the hell out of our galaxy! Both of you!'),{beat:cue('white-two',5)}),
        elapsed('lorien',78,[],channel('Lorien, open channel','Must the last journey be taken alone? I was the first. I will go with you.')),
        elapsed('ancients-leave',85,ancientGroups.map(depart),null,{beat:cue('shadow-killer',6,'triumph')})
      ],
      objective:{type:'wait',seconds:85,until:{all:ancientGroups.map(group=>({any:[down(group),{groupDeparted:group}]}))}},
      branches:[{when:result('held'),next:'quiet'}],onSuccess:'relieved'
    },
    quiet:{
      title:'The empty sky',music:'calm',text:'White Star 2 held the line. The Vorlons and the Shadows have gone beyond the Rim with Lorien. Coriana VI is still there.',
      enter:departure,
      voices:[{speaker:'Ves’Tara',text:'I promised I’d cross your name off myself. Here. Watch me.',when:result('held')},
        {speaker:'Ves’Tara',text:'There’s a package for you. The sender’s address no longer exists.',when:{flag:'ch4.patronAnswer',equals:'obeyed'}}],
      objective:{type:'choice'},choices:[{id:'count',next:'success',label:'Sign off the escort',consequence:'Collect the escort fee and Earth standing.',effects:[reputation('earth',2)],
        epilogue:'You kept White Star 2 in the fight. Sheridan and Delenn spoke for the younger races. The ancients left with Lorien.'}]
    },
    relieved:{
      title:'Relieved of duty',text:'The escort contract failed. Sheridan and Delenn survived. The ancients left with Lorien and Coriana VI is safe.',
      enter:departure,
      voices:[{speaker:'Ves’Tara',text:'White Star Two was down to a fifth of her hull. The rescue wing got a tow on her. They brought Sheridan back.',when:result('relieved')},
        {speaker:'Ves’Tara',text:'Your wing fell short of the combat requirement. The fleet got Sheridan through without enough help from you.',when:result('absent')}],
      objective:{type:'choice'},choices:[{id:'names',next:'failure',label:'Acknowledge the report',consequence:'No escort fee.',
        epilogue:'The wing fell short of its combat requirement. The fleet held without you. The ancients left with Lorien.',
        epilogues:[{when:result('relieved'),text:'White Star 2 was disabled at 20% hull. The rescue wing saved Sheridan. The ancients left with Lorien.'}]}]
    }
  }
};
