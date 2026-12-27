// The Folding Chair (chapter 1, 2258): the raiders' hiding place, found by the pilot in the case `raider-yard`
// (design card docs/missions/ch1/side-raider-yard.md; script docs/plans/scripts/case-1.md).
//
// Canon (Signs and Portents): the raiders' small boats cannot open a jump point, and the big ship that carried them is gone. The boats,
// the freighter Tamarind, her crew and the yard are original. No canon character speaks.
//
// A short job: find Tamarind at Coriana and keep two boats from shooting her to pieces. A pilot who named a wrong system first finds two
// more raiders on the way in. One fork on the ground at the end, order against ambition: the raiders' book to the patrol, or to a clerk.
import {gatePoint} from '../../packages/sim/mission-routes.mjs';
import {smallFavour} from './standing.mjs';

const systemId='coriana',CASE='raider-yard';
const tau={systemId:'wayfarer',portId:'wayfarer-port'};
const missed={case:{id:CASE,is:'missed'}};
const flag=(key,value)=>({type:'flag',key,value});
const credits=amount=>({type:'credits',amount});
const vega={type:'security',systemId:'meridian_spur',level:2,until:'year'};// fewer raiders on the next lane in, for the rest of the year
const is=(key,value)=>({flag:key,equals:value});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const kessa='Kessa Dorn, by relay',hanne='Hanne Roth, Tamarind',boatman='Red-patched raider, first boat';
const hail=(speaker,text,speakerGroup)=>({speaker,text,systemId,...(speakerGroup&&{speakerGroup})});
const timed=(id,after,speaker,text,extra={},group)=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:hail(speaker,text,group),...extra});

const there={trigger:{kind:'elapsed',since:'flight'}};
const counted='Cutter to Tau Ceti. Five aboard, all walking. One bad hand. Say it back to me, Kessa, so I know you’ve got it.';

const gate=gatePoint(systemId);
// Five kilometres past the gate, away from the planet: clear of its surface and of the gate's lane.
export const drive=[6846,1050,-2137];
const near=(x,y,z)=>[drive[0]+x,drive[1]+y,drive[2]+z];
const across=[Math.round((gate[0]+drive[0])/2),Math.round((gate[1]+drive[1])/2),Math.round((gate[2]+drive[2])/2)];// the guards' post, across the pilot's way
const boatsPost=near(400,40,0);
// The rescue cutter waited at the gate. She comes in above the lane, so a pilot on the way out sees her go by.
const along=(metres,up)=>{const way=drive.map((value,axis)=>value-gate[axis]),long=Math.hypot(...way);return gate.map((value,axis)=>Math.round(value+way[axis]/long*metres+(axis===1?up:0)));};
const cutterFrom=along(350,130),cutterStop=along(Math.hypot(...drive.map((value,axis)=>value-gate[axis]))-150,90);
export const raiderYard={systemId,points:{drive,across,boats:boatsPost}};
const raider=(extra={})=>({hullId:'salt-jackal',name:'Red-patched raider',role:'attacker',tier:'standard',...extra});

export const raiderYardMission={
  id:'side-raider-yard',version:8,kind:'arc',chapter:1,side:'none',
  canon:{event:'Raiders lose the carrier that let their fighters strike away from the jumpgates',episode:'Signs and Portents',year:2258},
  title:'The crew of the Tamarind',
  contact:{name:'Kessa Dorn',role:'Rescue dispatcher',...tau},
  offer:{...tau,by:'Kessa Dorn',approach:'person'},
  premise:'The raiders’ hiding place is found. Tamarind, a freighter overdue since spring, is there with her drive running, and somebody has to be aboard to run it.',
  brief:{job:'Fly to Coriana, find Tamarind and keep her in one piece until the raiders are beaten.',success:'The people aboard Tamarind are alive.',
    failure:'Tamarind is destroyed.',risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Any armed ship'},
  stakes:'Three jumps out and three back. 180 cr on success, and one thing from the raiders’ own stores. With the raiders gone, the Vega lane is quieter for the rest of the year.',
  requirements:{when:{case:{id:CASE,is:'solved'}},minYear:2258,maxYear:2259},
  start:'desk',
  rewards:{credits:180,failureCredits:0,poolFrom:'the raiders’ stores',
    pool:[{outfit:'ablativePlating',grade:'Unique',odds:35},{outfit:'lightLauncher',grade:'Unique',odds:35},{outfit:'vernierJets',grade:'Unique',odds:30}]},
  nodes:{
    desk:{
      title:'The chair',at:tau,
      departLine:'Kessa has already put her headset back on. “I’ll keep the channel open. I keep it open anyway.”',
      text:'There is a folding chair beside Kessa Dorn’s desk, with nobody in it. She keeps it free for the next person her rescue cutters bring in.\n\nKessa: “Coriana. There’s a small settlement on the sixth planet and a field to land on. No port, so there’s no harbour office, and nobody writes down who comes and goes. The Tamarind is a long way out, past the gate. That’s her drive my cutter heard, and a drive needs an engineer. She had a crew of five.”\n\nShe turns her screen so that you can see the date on it. “I’ve had five berths marked late since April. My cutters carry stretchers. They don’t carry guns. You do.”',
      voices:[{speaker:'Kessa Dorn',text:'The raiders have heard that you’re looking for them. My cutter counted four boats out there, and two of them are sitting by the gate. They’ll shoot as soon as you come through.',when:missed}],
      objective:{type:'choice'},
      choices:[continueTo('go','quiet','Fly to Coriana','The yard is three jumps away, by Ross 128 and Vega.')]
    },
    quiet:{
      title:'Find the Tamarind',
      instruction:'Fly to Coriana and find the marked drive signal, far out past the jumpgate.',
      text:'Fly to Coriana and find the drive signal, a long way out past the jumpgate, on the side away from the planet.',
      enter:[
        {type:'spawn',group:'tamarind',systemId,position:drive,hostile:false,formation:'loose',
          ships:[{hullId:'bulk-freighter',name:'Freighter Tamarind',role:'freighter',friendGuard:true,battleDamage:.6,canDisable:false}]},
        {type:'spawn',group:'boats',systemId,position:boatsPost,hostile:true,hold:true,formation:'loose',ships:[raider({name:boatman}),raider({name:'Red-patched raider, second boat',tier:'green'})]}],
      hails:[{id:'welder',speaker:hanne,text:'Is somebody there? This is a suit radio, I haven’t got long. I’m Hanne Roth, engineer, off the Tamarind. There are five of us. They keep us to do the welding. Please say you’re not one of them.',systemId,trigger:{kind:'proximity',group:'tamarind',distance:3500}}],
      // The words wait until the pilot is at Coriana to hear them; the guards are there before.
      events:[timed('board',4,kessa,'You’re on my board, Captain. The drive is out past the gate, away from the planet. Go gently.',there),
        timed('met',11,boatman,'There’s the one who’s been asking. You went round every bar with your questions, Captain. Did you think we don’t drink?',{...there,when:missed},'boats'),
        {id:'guards',after:6,trigger:{kind:'elapsed'},when:missed,
          effects:[{type:'spawn',group:'guards',systemId,position:across,hostile:true,awake:true,attackPattern:'intercept',formation:'loose',ships:[raider({count:2})]}]}],
      objective:{type:'travel',systemId,position:drive,radius:1500},
      // A pilot who shoots at the boats from farther out has begun the fight.
      failWhen:{groupDamaged:'boats'},
      onSuccess:'yard',onFailure:'yard',failureBranches:[{when:{groupDamaged:'boats'},next:'yard',turn:true}]
    },
    yard:{
      title:'No witnesses',
      instruction:'Stop the two raiders before they break up the freighter.',
      text:'The two raiders by the freighter are shooting into her. Beat them before she breaks up.',
      alert:'Five people are inside Tamarind. If she is destroyed, they are lost.',
      enter:[{type:'release',groups:['boats']},{type:'retarget',group:'boats',attackGroup:'tamarind',escortGraceSeconds:15}],
      hails:[{id:'holes',speaker:boatman,text:'Put holes in the freighter. All of it. If there’s nobody to talk, nobody can say we were here.',systemId,speakerGroup:'boats',trigger:{kind:'presence'}}],
      events:[
        timed('engine-room',12,hanne,'They’re shooting at us. We’re in the engine room, right at the back. The plate’s thin there. I know, because I cut it myself, for their boats.'),
        {id:'through',after:0,trigger:{kind:'hull',group:'tamarind',fraction:.6},effects:[],hail:hail(hanne,'That one came through! Nils has got his hand on it. His actual hand. Hurry, please.')},
        // Said by a man whose boat is hit and still flies.
        {id:'carrier',after:8,trigger:{kind:'hull',group:'boats',fraction:.5},effects:[],hail:hail(boatman,'We had a carrier. We had sixty men and a doctor. She went out in the summer and she never came back, and now I’m being shot at by a delivery pilot.','boats')},
        {id:'boats-down',after:0,trigger:{kind:'down',group:'boats'},effects:[],hail:hail(hanne,'It’s stopped. Is it stopped? … There’s a boy in the second boat, he’s no more than nineteen. If he’s alive, would you tell your people that he used to bring us soup?')},
        timed('cutter',55,kessa,'I have a cutter at the gate with stretchers ready. He can’t come in while they’re firing. It’s up to you.',{unless:'boats-down'})],
      objective:{type:'down',group:'boats'},
      failWhen:{groupDestroyed:'tamarind'},
      onSuccess:'home',onFailure:'lost'
    },
    home:{
      title:'All walking',stays:['tamarind'],nameTags:['cutter'],
      enter:[{type:'spawn',group:'cutter',systemId,position:cutterFrom,hostile:false,formation:'loose',ships:[{hullId:'cargo',name:'Rescue cutter',role:'set-piece',faction:'civilian',invulnerable:true}]},
        {type:'maneuver',group:'cutter',destination:cutterStop,speed:250}],
      instruction:'Fly to Tau Ceti, three jumps away, and dock at Cutter Anchorage.',
      text:'The rescue cutter is on its way to take Tamarind’s crew off. Fly to Cutter Anchorage at Tau Ceti, three jumps, and dock.',
      // He waited at the gate, so he needs a while to reach her. A pilot who has jumped by then hears the two of them at Vega.
      events:[{id:'cutter-in',after:12,...there,effects:[],beat:{camera:'frame',focus:'cutter',from:'front',seconds:5,label:true,line:null}},
        timed('count',35,'Rescue cutter',counted,there),timed('back',6,kessa,'Five aboard. All walking.',{following:'count'})],
      hails:[['count','Rescue cutter',counted],['back',kessa,'Five aboard. All walking.']].map(([id,speaker,text])=>
        ({id:id+'-vega',speaker,text,systemId:'meridian_spur',trigger:{kind:'presence'},when:{not:{eventFired:id}}})),
      objective:{type:'dock',...tau,freshArrival:true},
      onSuccess:'chair'
    },
    chair:{
      title:'Five berths',at:tau,
      departLine:'Kessa puts her finger on the page to keep the place. “The book can’t go on lying here, Captain. Somebody will want it.”',
      text:'There is a woman in the folding chair. She has a blanket round her and a mug in both hands, and welding burns up to the elbow.\n\nKessa is taking five lines off a list, one at a time. She doesn’t hurry it.\n\nHanne Roth: “They kept a book. Who bought from them, and what, and what they paid. I took it when we left. I thought that somebody ought to be sorry.” She puts it on the desk.\n\nKessa turns the pages. “Two brokers. A shipping office. Half of these knew exactly what they were buying. And here’s Bridie Cobb, at Mokafa, for fuel. She wasn’t buying. She sold them the cans. There’s a clerk at Brakir, Mova Kur, who’d pay for this and keep it quiet.”',
      // Hanne asked for him over the radio: he is alive if his boat was stopped and not blown up.
      voices:[{speaker:'Kessa Dorn',text:'The boy from the second boat is alive, the one who brought them soup. He asked my medic whether the welders got out.',when:{shipDisabled:{group:'boats',ship:2}}}],
      objective:{type:'choice'},
      choices:[
        {id:'patrol',label:'Give the book to the patrol',pull:'order',consequence:'Earth’s patrol calls on everybody in it. The brokers lose their licences. Bridie Cobb is in it too, and will be questioned for an afternoon.',
          next:'success',effects:[vega,flag('side.yardBook','patrol'),...smallFavour('earth'),...smallFavour('civilian')],
          epilogue:'Tamarind’s crew are home. Two brokers have lost their licences, and Kessa Dorn has folded the chair away. She will have it out again by morning.'},
        {id:'sold',label:'Sell the book to Mova Kur',pull:'ambition',consequence:'+160 cr. The insurance clerk at Brakir makes the buyers pay the owners back, quietly. Nobody is arrested, and the brokers stay in business.',
          next:'success',effects:[vega,flag('side.yardBook','sold'),credits(160),...smallFavour('civilian')],
          epilogue:'Tamarind’s crew are home, and her owners have been paid for the plate. Nobody has asked the brokers anything. Kessa Dorn has folded the chair away. She will have it out again by morning.'}
      ]
    },
    lost:{
      title:'Five names',at:tau,
      text:'Kessa Dorn has heard it already. She writes five names in the log, in full, with the time.\n\nKessa: “All five of them are dead, Captain. But you found them. Since April I haven’t known what to write beside those names. Now I do. I can’t thank you tonight. I know that you tried.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Leave her to it','No fee.',{epilogue:'Tamarind broke up at Coriana with her crew aboard. The raiders have gone.'})]
    }
  }
};
