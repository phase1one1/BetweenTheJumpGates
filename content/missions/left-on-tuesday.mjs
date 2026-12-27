// He Left on Tuesday (chapter 5, 2262): G'Kar and Lyta leave Babylon 5 (design card docs/missions/ch5/side-tuesday.md).
// One short flight among the farewells of 5.6: offered once Londo is Emperor and until 5.6 is resolved. Nothing requires it.
//
// Canon (Objects in Motion): a Narn follower tries to shoot G'Kar and hits Lise; G'Kar has bought a long-range survey ship and leaves at once.
// Lyta comes to the bay in handcuffs and takes them off herself. She looks round, and nobody is there to see her off. Zack is, behind the crates.
//
// No fork and no fighting. The Corps ship at the gate reads the survey ship's engines unless a pilot flies between them (`standoff` with
// `guard:'target'`, packages/sim/mission-standoff.mjs). A captain the telepaths trust is not alone for long.
import {gatePoint,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour} from './standing.mjs';

const systemId='epsilon',station={systemId,portId:'station'};
const flag=(key,value)=>({type:'flag',key,value});
const is=(key,value)=>({flag:key,equals:value});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const timed=(id,after,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:{speaker,text,systemId},...extra});
const gkar='G’Kar, survey ship Open Question',lyta='Lyta Alexander, survey ship Open Question',corps='Psi Corps ship Fair Hearing';

// What the telepaths remember. The runaway of 5.1 is the last word; the older cases speak for a captain who left that one open.
const helped={any:[is('ch5.sera','hidden'),is('ch1.ionaRegistered',false),is('side.sera','fled'),is('side.missing','fixer'),is('ch3.manifest','kept'),is('ch4.darkness','franklin'),{road:{min:3}}]};
const served={any:[is('ch1.ionaRegistered',true),is('side.sera','lawful'),is('side.missing','liaison'),is('ch3.manifest','bester'),is('ch4.darkness','corps')]};
const gaveUp=is('ch5.sera','corps');
export const telepathsTrust={all:[{not:gaveUp},helped]};
export const servedTheCorps={any:[gaveUp,{all:[{not:helped},served]}]};
const neither={all:[{not:gaveUp},{not:helped},{not:served}]};

const lane=(share,across,up=0)=>{// a point on the way from the station to the gate, `across` metres to one side
  const from=landmarkPoint(systemId,'station',{up:60,along:300}),to=gatePoint(systemId);
  const [dx,dz]=[to[0]-from[0],to[2]-from[2]],length=Math.hypot(dx,dz);
  return [from[0]+dx*share+dz/length*across,from[1]+(to[1]-from[1])*share+up,from[2]+dz*share-dx/length*across].map(Math.round);
};
export const quietLane=lane;
// Their places round G'Kar's ship: the far side from the Psi Corps ship, above and beneath, so none of them flies where the pilot is told to be.
const beside=(right,up,ahead)=>{const [a,b]=[lane(0,0),lane(1,0)],dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz);return [(dx*ahead+dz*right)/l,up,(dz*ahead-dx*right)/l].map(Math.round);};
const small=(id,after,share,across,up,hullId,slot,hail)=>({...timed(id,after,hail?.[0]??'',hail?.[1]??''),...(!hail&&{hail:undefined}),
  effects:[{type:'spawn',group:id,systemId,position:lane(share,across,up),hostile:false,defendGroup:'survey',slot:beside(...slot),formation:'loose',ships:[{hullId,name:'Small ship, no name given',role:'set-piece',faction:'civilian',invulnerable:true}]}]});
const flight=(events,extra={},fields={})=>({
  title:'Side by side',
  instruction:'Stay between G’Kar’s ship and the Psi Corps ship until she reaches the jumpgate.',
  nameTags:['fair-hearing'],
  alone:true,// and not in the middle of the farewell flight of 5.6: two farewells at one launch drown each other
  enterOnArrival:systemId,// she leaves when the captain has launched, not while the captain is still docked
  text:'Fly beside G’Kar’s ship to the jumpgate. The Psi Corps ship will try to read her engines as she passes, so that it can find her again anywhere. Keep to the marker between them, and it reads your ship instead.',
  enter:[{type:'spawn',group:'survey',systemId,position:lane(0,0),hostile:false,formation:'loose',ships:[{hullId:'cargo',name:'Survey ship Open Question',role:'freighter',faction:'narn',invulnerable:true}],
      route:{destination:gatePoint(systemId),speed:27,independent:true,gateDeparture:true,pace:true}},
    {type:'spawn',group:'fair-hearing',systemId,position:lane(.62,620,60),hostile:false,hold:true,formation:'loose',ships:[{hullId:'hyperion',name:corps,role:'support',faction:'earth',invulnerable:true}]}],
  standoff:{label:'Engines still unread',guard:'target',build:50,stand:190,radius:230,calls:[{group:'fair-hearing',target:'survey'}],until:{eventFired:'unread'},...extra},
  events:[timed('instinct',3,gkar,'We are away. I have found the lights and the heating. The gentlemen by the gate would like to read our engines, so that they may always know where we are. Do stand in their light, Captain.'),
    timed('routine',13,corps,'Good afternoon. Fair Hearing, on a routine stop. We’ve no business with you, Ambassador. We’re only looking.',{beat:{camera:'frame',focus:'fair-hearing',from:'front',seconds:4,line:null,label:true}}),
    ...events,
    timed('argument',70,gkar,'Captain. I came here to win an argument with one man. I have mislaid the argument, and I find that I shall miss the man. You were good company on the road. Look after the ones who stay.'),
    timed('unread',81,lyta,'It didn’t get us. It got you, about forty times. Goodbye, Captain.',{when:{not:{standoff:'broken'}}}),
    timed('read',81,lyta,'They have her engines now. It’s all right. They’ll have to come a very long way to use it. Goodbye, Captain.',{when:{standoff:'broken'}})],
  objective:{type:'escort',group:'survey',systemId,destination:gatePoint(systemId),radius:1200,minSurvivors:1},
  branches:[{when:{standoff:'broken'},next:'back',effects:[flag('side.tuesday','read')]}],
  onSuccess:'clear',
  ...fields
});

export const tuesdayMissions=[{
  id:'side-tuesday',version:5,kind:'arc',chapter:5,
  canon:{event:'G’Kar leaves Babylon 5 in a long-range survey ship he has bought, and takes Lyta Alexander with him',episode:'Objects in Motion',year:2262},
  title:'He Left on Tuesday',
  contact:{name:'G’Kar',role:'Narn author, once ambassador',...station},
  offer:{...station,zone:'red',by:'G’Kar',approach:'person'},
  premise:'G’Kar is leaving Babylon 5 for good, and he is taking Lyta Alexander with him. There is a Psi Corps ship parked beside the jumpgate. He would like some company as far as that.',
  brief:{job:'Fly beside G’Kar’s ship from Babylon 5 to the jumpgate, then come back to the station.',success:'G’Kar and Lyta go through the jumpgate.',failure:'This mission cannot fail.',risks:['psi-attention']},
  stakes:'One short flight from the station to the gate, with no fighting. 300 cr for each eligible pilot, and G’Kar’s good word among the Narn.',
  requirements:{resolved:['ch5-movements'],when:{all:[is('canon.londoEmperor',true),{not:{resolved:'ch5-fall'}}]},minYear:2262,maxYear:2262},
  start:'chair',
  rewards:{credits:300,failureCredits:0,poolFrom:'G’Kar',
    pool:[{outfit:'regimeMarines',grade:'Unique',odds:35},{outfit:'regimePlating',grade:'Unique',odds:30},{outfit:'heavyParticle',grade:'Unique',odds:35}]},
  nodes:{
    chair:{
      title:'An empty chair',at:station,
      departLine:'G’Kar puts a coin beside the cup and then, after some thought, a second one. “For the wall.”',
      text:'G’Kar was the Narn ambassador here. Then he wrote a book, and his people have begun to treat it as holy. He is alone at a café table, with a scorch mark on the wall behind him.\n\nG’Kar: “Captain. Forgive me if I don’t offer you the chair. The last shot meant for me found somebody else. She will live.” He turns his cup a little. “He was a Narn. He had read every page. He sold small statues of me, and he told me that I owed him a prophet. I broke one of the statues, which I regret. It was not a good likeness, but he had carried it a long way. So I have bought a survey ship, and I am going where nobody has read anything.\n\n“I won’t be alone. You know Lyta Alexander. The Vorlons made her the strongest telepath alive, and the law has just caught her paying people to attack the Psi Corps. She can’t go home, and she can’t stay here. I have the same difficulty. So I have offered her the other seat, and everybody was so relieved that nobody asked the Corps.\n\n“The Corps has a ship by the gate. It is breaking no law. Would you fly beside us, as far as that?”',
      objective:{type:'choice'},
      choices:[continueTo('beside','bay','Say you’ll fly with him','Meet him in the docking bay.',{effects:[flag('side.tuesday','asked')]})]
    },
    bay:{
      title:'The docking bay',at:station,
      text:'Two guards bring Lyta to the foot of the ramp in handcuffs. G’Kar asks whether they are necessary. She opens them herself, without touching them, and hands them back.\n\nLyta: “I didn’t mind them. Everyone else looked so much calmer.” She watches G’Kar go up the ramp. “I asked him what he wanted from me for this. He just looked sorry.” Then she looks round the bay, at the crates and a cleaning cart, and at you. “He asked you to come. It’s not the same, but it’s nice.”',
      voices:[{speaker:'Lyta Alexander',text:'They told me about you. The ones you hid. They don’t say thank you. They say your name to each other, so that somebody has it.',when:telepathsTrust},
        {speaker:'Lyta Alexander',text:'You gave some of them to the Corps. I know which ones. I’m not going to do anything about it. I want you to know that I could.',when:servedTheCorps},
        {speaker:'Lyta Alexander',text:'You never took a side about us, Captain. I used to think that was the worst thing a person could do. It isn’t.',when:neither}],
      objective:{type:'choice'},
      choices:[continueTo('fly','besideAlone','Go to your ship','Fly beside them to the jumpgate.')],
      branches:[{when:telepathsTrust,next:'besideFriends'}]
    },
    besideFriends:flight([
      small('quiet-one',24,.42,-520,90,'salt-jackal',[-210,40,60]),
      timed('friend',30,gkar,'Captain, is that a friend of yours? It won’t say.'),
      small('quiet-two',35,.55,-420,-300,'cargo',[-70,-170,-60]),
      timed('quiet',44,lyta,'Don’t call them. They’ve spent their whole lives being quiet. Let them do it for something.'),
      small('quiet-three',46,.66,-430,140,'frazi',[-150,130,-150]),small('quiet-four',52,.72,120,480,'salt-jackal',[40,200,40]),
      timed('identify',54,corps,'Fair Hearing to the small craft ahead. Identify yourselves. Any of you.',{beat:{camera:'frame',focus:'quiet-four',with:['quiet-one','quiet-two','quiet-three','survey'],seconds:5,line:null}}),// a short look at who has come
      timed('aside',60,corps,'Control, Fair Hearing. We’re moving off. No, nobody’s threatened us. Nobody has said anything at all.',{effects:[{type:'maneuver',group:'fair-hearing',destination:lane(.55,2100,420),speed:60}]}),
      timed('drumming',65,gkar,'When my people honour someone, there is drumming. I believe I like this better.')],{until:{eventFired:'aside'}},
      {instructions:[{when:{eventFired:'aside'},text:'Fly with G’Kar’s ship to the jumpgate. The Psi Corps ship has moved off.'}]}),
    besideAlone:flight([
      timed('help',28,corps,'And you, Captain. You’ve been a help to us before. You could just drift a little to one side.',{when:servedTheCorps}),
      timed('note',28,corps,'You’re in our way, Captain. It isn’t an offence. I’m only making a note of it.',{when:neither}),
      timed('means-it',44,lyta,'He means it. You could. I’d even understand it.',{when:servedTheCorps}),
      timed('nervous',44,lyta,'He’s nervous. There are four of them aboard, and they’ve all been told what I can do.',{when:neither}),
      timed('rights',57,gkar,'He is entirely within his rights. Of all the things I leave behind, I shall miss that the least.')]),
    clear:null,
    back:null,
    crates:{
      title:'Behind the crates',at:station,
      text:'The bay is empty. Zack Allan, the station’s chief of security, is sitting on one of the crates at the back, where nobody at the ramp could have seen him.\n\nZack: “I was here the whole time. I had something to say. It was pretty good, too.” He looks at the ramp. “She looked round for somebody. I saw her look.”',
      objective:{type:'choice'},
      choices:[continueTo('tell','success','Tell him they got away','G’Kar’s people hear that you flew beside him.',{effects:favour('narn'),
        epilogue:'G’Kar left on Tuesday, with Lyta. The Corps has a very good reading of your ship.',
        epilogues:[{when:is('side.tuesday','read'),text:'G’Kar left on Tuesday, with Lyta. The Corps knows her engines now, wherever they are.'},
          {when:telepathsTrust,text:'G’Kar left on Tuesday, with Lyta. Four small ships went back to wherever they live. None of them called you. One of them flashed its lights.'}]})]
    }
  }
}];
const home=enter=>({title:'The way back',instruction:'Fly back to Babylon 5 and dock.',text:'G’Kar and Lyta are gone. Fly back to Babylon 5 and dock.',...(enter&&{enter}),
  hails:[{id:'berth',speaker:'Babylon 5 traffic',text:'Survey ship’s through the gate, no destination filed. Your bay’s open, Captain. Same one. It’s quiet down there.',systemId,trigger:{kind:'presence'}}],
  objective:{type:'dock',...station},onSuccess:'crates'});
const nodes=tuesdayMissions[0].nodes;
nodes.clear=home([flag('side.tuesday','clear'),flag('side.gkarLeft',true)]);nodes.back=home([flag('side.gkarLeft',true)]);// he is no longer in the bar (canon-speakers.json, `back`)
for(const node of [nodes.besideFriends])for(const event of node.events)if(event.hail===undefined)delete event.hail;
