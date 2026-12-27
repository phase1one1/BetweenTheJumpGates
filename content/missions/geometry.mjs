// 2.1 · The Geometry of Shadows (2259). The captain is the trick: a ship that wears the technomages' name draws three hired hunters round
// the Babylon 5 system while the mages, about twenty to a ship, leave by the jumpgate in five ships. Canon: Elric, Londo's coat and the departure itself (docs/missions/ch2/ch2-geometry.md
// lists what is ours). The bait is the engine's `lure` (mission-lure.mjs), the count is its `counter` (mission-counter.mjs).
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
const flag=(key,value)=>({type:'flag',key,value});
const remember=mark=>({type:'contact',contactId:'canon_elric',remember:mark});
const here={systemId:'epsilon',portId:'station'};
const hunter='Hired hunter, open band',spare='Waiting hunter, open band',elric='Elric, technomage',ivanova='Commander Susan Ivanova, Babylon 5 C&C',recorded='Elric, recorded';
const say=(speaker,text)=>({speaker,text,systemId:'epsilon'});
// Out past the station, seven kilometres from the gate. Beyond it lies Epsilon III, and a ship behind the planet cannot see the gate at all: `behindPoint`
// is 7.4 km further on, 740 m above the far side and 1.6 km inside the planet’s shadow as the gate sees it. The straight way there clears the surface.
export const baitPoint=[-3500,150,-1500],huntersPoint=[-5600,250,-2700],behindPoint=[-6450,-1840,5000];
// Two more were waiting their turn, closer in: whatever the captain has shot down, somebody turns for the gate when the trick ends.
export const reservePoint=landmarkPoint('epsilon','gate',{across:-3600,up:260,along:-2900});
// Short of the ships that wait, on the side the pilot comes from after the chase: they and the gate behind them are ahead of him, also when he overshoots.
export const watchPoint=landmarkPoint('epsilon','gate',{across:-1000,up:110,along:-1800});
export const queuePoint=landmarkPoint('epsilon','gate',{across:-520,up:60,along:-1500});
const queue=(across,up,along)=>landmarkPoint('epsilon','gate',{across,up,along});
const throughGate={destination:gateStop('epsilon'),independent:true,gateDeparture:true};
const waiting=(group,position,ships)=>({type:'spawn',group,systemId:'epsilon',position,ships,faces:landmarkPoint('epsilon','gate'),hold:true,route:{...throughGate},formation:'loose',hostile:false});
const mageShip={hullId:'technomage',name:'Mage ship',role:'passenger-ferry',faction:'civilian',friendGuard:true};
// The last two are the ones the hunters can reach. They can be hurt, never lost: every mage leaves, as in the episode.
const lastShip={...mageShip,toughness:2.5,scriptedHullFloor:.15,canDisable:false};
// Elric is gone by the time a lost trick is talked about: his answer is a message.
const elricMessage={name:'Elric',role:'Technomage',channel:'message'};
// Three ships leave while the pilot is the bait, the last two when it is over. Every one that goes is counted, whichever step it goes in.
const bait=['first-mages','second-mages','third-mages'],every=[...bait,'last-mages'];
const COUNT={id:'mages',label:'Mage ships through the gate',total:every.length+1,departures:{groups:every,each:1}},through=atLeast=>({counter:{id:COUNT.id,atLeast}});

export const geometryOfShadows={
  id:'ch2-geometry',version:31,kind:'campaign',chapter:2,
  canon:{event:'Elric and the technomages leave Babylon 5 through the jumpgate to hide from the coming storm, the week Ivanova is promoted to Commander',episode:'The Geometry of Shadows',year:2259},
  title:'2.1 · The Geometry of Shadows',
  contact:{name:'Elric',role:'Technomage',...here},
  offer:{...here,zone:'red',by:'Elric',approach:'person'},
  premise:'A hundred technomages are leaving known space tonight, and somebody has paid three ships to learn where they go. Elric needs a captain for the hunters to look at instead.',
  brief:{job:'Fly as the technomages’ transport and keep the hunters on you, away from the Epsilon jumpgate, until the mages are through it.',
    success:'The technomages leave through the jumpgate and nobody follows them.',failure:'The hunters lose interest in you, reach the gate and damage one of the mages’ ships.',
    risks:['armed-opposition','escort-at-risk','lasting-choices'],recommend:'Combat-capable ship recommended'},
  stakes:'All of it happens in the Babylon 5 system. 320 cr for each eligible pilot, 160 cr more if no mage ship is badly hurt, and a choice at the end that decides who is grateful.',
  requirements:{resolved:['ch1-chrysalis'],minYear:2259,maxYear:2259},
  start:'request',
  rewards:{credits:320,failureCredits:0,gearWhen:{flag:'ch2.elricGift',equals:'tool'},poolFrom:'a well-spoken stranger',pool:[{outfit:'houseReactor',grade:'Rare',odds:100}],
    // Half the fee for a bait that worked, when only the chase was lost.
    bonuses:[{when:{not:{flag:'ch2.lastMages',equals:'hurt'}},credits:160,text:'No mage ship was badly hurt.'},
      {on:'failure',when:{visited:'chase'},credits:160,text:'You held their eyes until the last two ships.'}]},
  nodes:{
    request:{
      title:'A man nobody stands next to',at:here,
      departLine:'Elric is at the hatch before you are, though you never saw him move. “They can only look at you, Captain, if you agree to be seen.”',
      text:'A tall man in a dark robe is sitting at a noodle stall in the Zócalo. The stools on both sides of him are empty, and nobody will take one. He is Elric, a technomage: one of an old order who do with science what other people would call magic.\n\nElric: “Sit, Captain. Do not order the noodles. I did not come for them, and neither did you.”\n\nElric: “There are a hundred of us on this station, and five ships to carry us. Tonight we leave everything you would call known space. A polite man has been asking which road we will take, and he has hired three ships to find out.” He turns his hand over, and there is a small silver ship in it. He turns it again, and there is not. “Every trick needs a place for the audience to look. I would like those three ships to look at yours, Captain, and to follow it, while ours slip away.”',
      voices:[{speaker:elric,text:'A war is coming, and what we know would win it for whoever held us. So we will not be here, and nobody may learn where we went. That is all the magic there is in it, Captain.'}],
      objective:{type:'choice'},
      choices:[{id:'accept',label:'Let them look at me.',consequence:'Your ship will answer to the name of the mages’ transport. Fly out past the station and let the hunters find you.',next:'launch'}]
    },
    launch:{
      title:'Let them see you',instruction:'Undock and fly to the marker past the station, away from the jumpgate.',disguise:'Mage transport',
      text:'Undock and fly to the marker, out past the station and away from the jumpgate. Your ship’s own display now says MAGE TRANSPORT, and so does everybody else’s. The real mages are waiting at the gate behind you.',
      alert:'Fly to the marker, away from the jumpgate. The hunters believe you are the mages’ transport, and they will come to you.',
      // The news goes to the log and not on the radio: it is not about this job, and Ivanova is.
      events:[{id:'isn',after:0,trigger:{kind:'elapsed',since:'flight'},effects:[],hail:{speaker:'ISN, station news',text:'Earthforce has posted Babylon 5’s first commander, Jeffrey Sinclair, to Minbar as Earth’s ambassador. Captain John Sheridan now runs the station. Susan Ivanova, his second, is promoted to Commander.',systemId:'epsilon',logOnly:true}},
        {id:'ivanova',after:2,trigger:{kind:'elapsed',since:'flight'},effects:[],hail:say(ivanova,'Civilian, my board says you’re a transport full of wizards. My eyes disagree. I have Drazi rioting over coloured sashes today, so I’m going to believe the board.')}],
      enter:[
        waiting('first-mages',queue(-260,40,-1150),[mageShip]),
        waiting('second-mages',queue(-700,150,-1300),[mageShip]),
        waiting('third-mages',queue(-180,220,-1500),[mageShip]),
        waiting('last-mages',queuePoint,[lastShip,{...mageShip,name:'Elric’s ship',role:'support',invulnerable:true}])
      ],
      objective:{type:'travel',systemId:'epsilon',position:baitPoint,radius:900},
      onSuccess:'bait'
    },
    bait:{
      title:'Stay where they can see you',instruction:'Lead the hunters behind Epsilon III. Stay within 3 km of them and keep moving.',disguise:'Mage transport',enterOnArrival:'epsilon',
      text:'Lead the hunters behind the planet, Epsilon III. From there nobody can see the gate, and while you hold them there the mages leave, one ship after another. There is one rule: stay where the hunters can see you. If you get three kilometres ahead of them, or sit still, they lose interest and turn for the gate. Go back and they follow you again. Run, fight, or do both. If you beat them all, there is nobody left to hold.',
      alert:'Lead the hunters behind Epsilon III. A mage ship leaves each time the planet hides the gate from them. Stay within 3 km of them and keep moving, or they turn for the gate.',
      enter:[
        {type:'spawn',group:'trackers',systemId:'epsilon',position:huntersPoint,ships:[{hullId:'salt-jackal',name:'Hired hunter',role:'attacker',count:3,tier:'green'}],hostile:true,awake:true,formation:'loose'}
      ],
      lure:{groups:['trackers'],prize:'last-mages',range:3000,patience:5,still:10,replace:{after:7,max:3},hideGate:true},
      counter:COUNT,
      hails:[{id:'told',speaker:elric,text:'They have seen you, Captain. I am sending my ships the course to the place where we are going. Yours carries our name, so it will receive the course too. Pay it no attention.',systemId:'epsilon',trigger:{kind:'presence'}}],
      events:[
        // One ship at a time, and only while the planet hides the gate from every hunter.
        ...bait.map((group,i)=>({id:group+'-go',after:i?14:6,trigger:{kind:'elapsed'},...(i&&{following:bait[i-1]+'-go'}),when:{gateHidden:true},effects:[{type:'release',groups:[group]}]})),
        {id:'orders',after:13,trigger:{kind:'elapsed'},effects:[],hail:say(hunter,'That’s the transport. The man wants to know where it goes, not what it looks like in pieces. Stay on it. Hurt it if it gets clever.')},
        {id:'hidden',after:0,following:bait[0]+'-go',trigger:{kind:'elapsed'},effects:[],hail:say(elric,'Now, Captain. The planet stands between them and the gate, and the first of my ships is leaving. Hold their eyes here, and the others will follow it.')},
        {id:'seen',after:3,following:bait[0]+'-go',trigger:{kind:'elapsed'},when:{all:[{lured:true},{not:{groupDown:'trackers'}},{not:{gateHidden:true}},{not:through(bait.length)}]},effects:[],hail:say(elric,'They can see the gate again, Captain, and no ship of mine will leave while they look. Draw them back behind the planet.')},
        // The spares have to come from somewhere: said once, when the first of them arrives.
        {id:'one-down',after:0,trigger:{kind:'down',group:'trackers',losses:1},effects:[]},
        {id:'spares',after:7,following:'one-down',trigger:{kind:'elapsed'},when:{not:{groupDown:'trackers'}},effects:[],hail:say(hunter,'One of ours is down. Next one in. The man paid for spares.')},
        {id:'board',after:0,trigger:{kind:'elapsed'},when:through(2),effects:[],hail:say(ivanova,'The gate has just opened again, for another ship my board swears isn’t there. I’m Russian, Civilian. We don’t ask a ghost for its flight plan. Carry on.')},
        {id:'doubt',after:25,trigger:{kind:'elapsed'},when:{all:[{lured:true},{not:{groupDown:'trackers'}}]},effects:[],hail:say(hunter,'You ever see a transport fly like that? Twenty old men in robes, and it turns like a fighter.')},
        {id:'nearly',after:9,trigger:{kind:'elapsed'},following:'second-mages-go',effects:[],hail:say(elric,'The last of us are at the gate. This is where a trick is hardest to hold, Captain: at the end, when the hands want to hurry.')},
        {id:'bored',after:6,trigger:{kind:'elapsed'},when:{not:{lured:true}},effects:[],hail:{...say(hunter,'I’ve lost the transport. Forget it. There are ships waiting at that gate, and I want to know whose.'),urgent:true}},
        {id:'burned',after:0,trigger:{kind:'hull',group:'last-mages',fraction:.6},effects:[]}
      ],
      objective:{type:'wait',seconds:0,noHold:true,systemId:'epsilon',position:behindPoint,radius:1200,place:'Behind Epsilon III',until:{any:[through(bait.length),{lureSpent:true}]}},
      failWhen:{eventFired:'burned'},onSuccess:'chase',onFailure:'lost'
    },
    chase:{
      title:'The trick is over',
      instruction:'Stop the marked hunters before they reach the mage ships at the jumpgate.',
      // True however many of the first hunters are left: the pair near the gate always comes.
      text:'The name on your display flickers and goes out. Every hunter still flying can see you now for what you are. Two more of them were waiting near the gate, where the last two mage ships still have to leave. Go after them.',
      alert:'The hunters know. Stop them all before they tear into the last mage ships at the jumpgate.',
      enter:[
        // With every hunter beaten there is nobody left to fool: whoever of the first three is still waiting goes at once.
        {type:'release',groups:bait},
        // The bait can end 15 km out or more. Nobody fires on the mages until a pilot is there to stop them, or has had two minutes to come.
        // The pair waits a little longer after that, so the mage ship is hit when the hunters from the bait arrive, not before.
        {type:'retarget',group:'trackers',attackGroup:'last-mages',escortGraceSeconds:4,escortWaitSeconds:120},
        {type:'spawn',group:'late-trackers',systemId:'epsilon',position:reservePoint,ships:[{hullId:'salt-jackal',name:'Waiting hunter',role:'attacker',count:2,tier:'green'}],hostile:true,awake:true,attackGroup:'last-mages',escortGraceSeconds:15,escortWaitSeconds:120,formation:'loose'}],
      counter:COUNT,
      hails:[
        {id:'all-down',slot:'turn',when:{groupDown:'trackers'},speaker:spare,text:'That’s not a transport. That’s one ship, and it’s just had everybody we sent. Leave it. The gate, both of us, while we still can!',systemId:'epsilon',trigger:{kind:'presence'}},
        {id:'one-ship',slot:'turn',speaker:hunter,text:'That’s not a transport. That’s one ship. It was always one ship. Turn around. Everybody, the gate. Turn around!',systemId:'epsilon',trigger:{kind:'presence'}}],
      events:[
        {id:'unhurt',after:0,trigger:{kind:'elapsed'},effects:[flag('ch2.lastMages','whole')]},// again after a retry
        {id:'two-left',after:21,trigger:{kind:'elapsed'},when:through(bait.length),effects:[],hail:say(elric,'Every illusion ends, Captain. This one lasted long enough for three of our ships. Two are still at the gate, and I am in one of them.')},
        // The hunters' own call (9 s) is heard out first.
        {id:'two-more',after:11,trigger:{kind:'elapsed'},when:{not:{groupDown:'late-trackers'}},effects:[],hail:say(ivanova,'Civilian, two more hunters were sitting near the gate with their engines cold. They have just lit them, and they are going for the last two mage ships.')},
        {id:'hurt',after:0,trigger:{kind:'hull',group:'last-mages',fraction:.6},effects:[flag('ch2.lastMages','hurt')],hail:{...say(ivanova,'Civilian, one of the ships that isn’t on my board is on fire. Get those hunters away from it.'),urgent:true}},
        {id:'burned',after:0,trigger:{kind:'hull',group:'last-mages',fraction:.25},effects:[]}
      ],
      objective:{type:'all',objectives:[{type:'down',group:'late-trackers'},{type:'down',group:'trackers'}]},
      failWhen:{eventFired:'burned'},timeout:240,clockLabel:'Before they are followed',timeoutImpact:'The hunters were still flying when the last mages had to go.',
      onSuccess:'gather',onFailure:'late'
    },
    gather:{
      title:'Come and see them go',
      instruction:'Fly to the jumpgate. Elric and the last of the mages are waiting there.',
      text:'There is nobody left to fool. Fly to the jumpgate. Elric and the last of the mages are waiting for you before they leave.',
      counter:COUNT,
      events:[
        {id:'quiet',after:5,trigger:{kind:'elapsed'},effects:[],hail:say(ivanova,'Civilian, my board says there were never any mages, nobody chased them, and nobody won. The two ships that aren’t there are still at the gate, waiting for you. Go and say goodbye.')},
        {id:'door',after:32,trigger:{kind:'elapsed'},effects:[],hail:say(elric,'Do not hurry, Captain. A door should wait for the one who held it open.')}
      ],
      objective:{type:'travel',systemId:'epsilon',position:watchPoint,radius:900},
      onSuccess:'sight'
    },
    sight:{
      title:'The last of the mages',
      instruction:'Stay and watch the last two mage ships go through the gate.',
      text:'The last two mage ships are going through the gate, one after the other. There is nothing left to shoot and nothing to do but watch.',
      enter:[{type:'release',groups:bait}],
      counter:COUNT,
      hails:[
        {id:'watch-hurt',slot:'watch',when:{flag:'ch2.lastMages',equals:'hurt'},speaker:elric,text:'One of us is burned, and will go through all the same. Stay and watch, Captain. We are dreamers, shapers, singers, and makers. Tonight somebody else did the trick, and paid for it beside us. I did not foresee that.',systemId:'epsilon',trigger:{kind:'presence'}},
        {id:'watch',slot:'watch',speaker:elric,text:'Stay and watch, Captain. We are dreamers, shapers, singers, and makers. Tonight somebody else did the trick, and we were only the audience. I had forgotten what that is like.',systemId:'epsilon',trigger:{kind:'presence'}}
      ],
      events:[
        // One ship, then Elric's. One picture from behind them holds both and the gate, whichever way the pilot faces.
        {id:'they-go',after:3,trigger:{kind:'elapsed'},effects:[{type:'release',groups:['last-mages'],count:1}],beat:{camera:'frame',sequence:'departure',focus:'last-mages',from:'behind',seconds:14,line:null}},
        {id:'elric-goes',after:12,trigger:{kind:'elapsed'},when:through(every.length),effects:[{type:'release',groups:['last-mages']}],beat:{camera:'frame',sequence:'departure',focus:'last-mages',from:'behind',seconds:20,line:null}},
        {id:'farewell',after:0,trigger:{kind:'elapsed'},when:through(every.length),effects:[],hail:say(elric,'Something very old is waking, Captain, and it already knows the name of your station. Ships will vanish first, and then whole colonies. When that begins, do not let anyone tell you that it is chance. Good night.')},
        // The count stands at five of five for two seconds before the page turns.
        {id:'all-through',after:0,trigger:{kind:'elapsed'},when:through(COUNT.total),effects:[]},
        {id:'count-read',after:2,following:'all-through',trigger:{kind:'elapsed'},effects:[]},
        {id:'gone',after:120,trigger:{kind:'elapsed'},effects:[]}
      ],
      objective:{type:'wait',seconds:10,until:{any:[{eventFired:'count-read'},{eventFired:'gone'}]}},
      onSuccess:'coat'
    },
    coat:{
      title:'Something on the coat',at:here,speaker:{name:'Londo Mollari',role:'Centauri ambassador',channel:'local'},
      departLine:'Londo is back at the bottom of the ramp before you can close the hatch. “Great Maker, Captain, one moment! I ask you one small question about my face, and you walk away from it?”',
      text:'Londo Mollari, the Centauri ambassador, is at the foot of your ramp in full court dress. He has spent the week asking the technomages for their blessing. Three small winged creatures are hanging on the back of his coat. One of them waves at you.\n\nLondo: “Captain. All the way from the Zócalo, people have been smiling at me. Smiling! Tell me, is there something on my face?”',
      objective:{type:'choice'},
      choices:[{id:'face',label:'No, Ambassador. Nothing on your face.',consequence:'He thanks you with enormous dignity and goes to find somebody else to ask.',next:'box'}]
    },
    box:{
      title:'The box',at:here,
      departLine:'Elric’s voice follows you to the hatch. “It will wait, Captain. I have already gone, and I am in no hurry.”',
      text:'There is a black box on your console that you have never seen before. It opens by itself. Elric recorded this before he left.',
      voices:[
        {slot:'work',when:{flag:'ch2.lastMages',equals:'hurt'},speaker:recorded,text:'A hundred of us went through, Captain, and one ship was burning when it did. It will mend. By then the hunters knew what you were, and you could not be everywhere at once.'},
        {slot:'work',speaker:recorded,text:'A hundred of us went through, Captain, and nobody followed. It was the best trick I have ever watched, and I knew how it was done.'},
        {speaker:recorded,text:'When you sat down beside me, I listened. This is what I heard.'},
        // What Elric hears is one thing this captain did in chapter 1: the act most likely to come back first. He names it plainly, and what he
        // foretells is something a later scene shows (docs/missions/ch2/ch2-geometry.md lists where).
        ...[
          [{flag:'ch1.ionaRegistered',equals:true},'Iona Vale, the telepath on the dock at Tau Ceti. A young man in black gloves asked which one she was, and you pointed. She wears the gloves now. One day a man from the Corps will thank you for it, and he will use her name.'],
          [{flag:'ch1.ruskHidden',equals:true},'Tomas Rusk, the customs man. You hid him when it would have paid you not to. He is hiding still. One day he will stand up in a hearing and tell the truth, and he will be alive to do it because of you.'],
          [{flag:'ch1.mordenAnswer',equals:'want'},'Morden, the man in the dark suit, at a bar in the Zócalo. He asked you what you wanted, and you told him. He has not forgotten a word of it. He is on this station tonight, and he is coming to ask you for something.'],
          [{flag:'ch1.raiderLog',equals:'londo'},'The flight recorder from Kettle Lamp, with Narn guns on it. You sold it to Ambassador Mollari for a hundred and twenty credits. G’Kar will tell you, to your face, that he wonders what it bought. You will have no answer for him.'],
          [{flag:'ch1.ionaRegistered',equals:false},'Iona Vale, the telepath on the dock at Tau Ceti. The Corps asked you which one she was, and you said there was nobody by that name. She is free because of it. One day she will send you a message, for others who are running as she ran.'],
          [{flag:'ch1.raiderLog',equals:'garibaldi'},'The flight recorder from Kettle Lamp, with Narn guns on it. Ambassador Mollari held out his money, and you gave it to Mr. Garibaldi instead. He will tell G’Kar so. G’Kar trusts very few people, Captain, and he will be inclined to trust you.'],
          [{flag:'ch1.ruskHidden',equals:false},'Tomas Rusk, the customs man. He asked you what to do, and you walked him to the Earthforce post and were paid for a witness. Nobody will say where they are holding him. One day you will meet a ship flying on an order with his stamp on it, and he will ask you to find out who signed.'],
          [{flag:'ch1.mordenAnswer',equals:'duty'},'Morden, the man in the dark suit, at a bar in the Zócalo. He asked you what you wanted, and you said only that you had a job to do. He was not offended. He is on this station tonight, and he has another question for you.'],
          [undefined,'I listened for a long time, and I heard a pilot who has not yet had to choose a side. That will not last, Captain. There is a man at the foot of your ramp, and he has come to ask you.']
        ].map(([when,text])=>({slot:'reading',...(when&&{when}),speaker:recorded,text}))
      ],
      objective:{type:'choice'},
      choices:[{id:'listen',label:'Leave the box open, and answer the knock',consequence:'Somebody is tapping, very politely, on the hull beside your ramp.',next:'navlog'}]
    },
    navlog:{
      title:'Morden wants the mages’ course',at:here,
      departLine:'Morden steps aside at once. “Of course, Captain. I’ll walk you to the lock. It’s one question, and you can answer it there.”',
      text:'The man at the ramp is Morden, who speaks for people he never names. His hands are folded and he is in nobody’s way.\n\nMorden: “Good evening, Captain. Those ships were working for my associates. No hard feelings; it was beautifully done. May I ask you something? If every doctor on this station left in the middle of a plague, would you help them hide?” He waits, as if you might say yes. “A great many people are about to need help. The only ones who could give it have just gone, and your ship was told the way. Would you share it with us? There’s a reactor in it for you, tonight. Or does leaving them hidden seem right to you?”\n\nBehind you, the box is still open. Elric, recorded: “He will ask you kindly. They always do. Your ship knows our road, and if you close this lid it will forget. I could have done it without asking. But then it would have been my choice, Captain, and you would never have known you had one.”',
      objective:{type:'choice'},
      choices:[
        {id:'burn',label:'Close the box. Let the ship forget.',pull:'order',consequence:'The course is gone from your log, and nobody can buy it or take it from you. The box leaves a key in its place: the mages’ haven will let your ship in, and sell you their work.',
          next:'success',effects:[flag('ch2.navLog','burned'),flag('ch2.elricGift','answer'),{type:'permit',permit:'haven'},remember('+')],
          epilogue:'Morden looks at the closed box a moment longer than he looks at you. “Well,” he says. “Thank you for your time, Captain.” He goes down the ramp without hurrying. The last record of the mages’ road is gone. When you lift the lid again there is a key inside, and it is warm.'},
        {id:'keep',label:'Sell Morden the course.',pull:'ambition',consequence:'Morden pays with a reactor, the part that powers your whole ship, and his friends will remember who helped. Elric will know it was you. The mages’ haven stays closed to you.',
          next:'success',effects:[flag('ch2.navLog','kept'),flag('ch2.elricGift','tool'),remember('-')],
          epilogue:'Morden reads the course through once and does not write it down. “You may have saved a lot of lives tonight, Captain. I hope you’ll let yourself believe that.” The reactor is aboard before he has left the bay. On your console, the box has closed by itself, and it will not open again.'}
      ]
    },
    late:{
      title:'The last two',speaker:elricMessage,
      enter:[{type:'release',groups:every}],// they run for the gate, as the text says
      text:'The hunters reached the last two mage ships before you could stop them all, and the two had to run for the gate under fire. Nobody died. The three ships before them are far away, and nobody saw them go.',
      objective:{type:'choice'},
      choices:[{id:'answer',label:'Read Elric’s message',consequence:'Half the fee, 160 cr. The mages’ haven stays closed to you for now.',next:'failure',
        epilogue:'“Three of our ships left unseen, Captain, because the hunters were watching you. The last two had to run for the gate under fire, and I was in one of them. No one died. You did most of what I asked, and I have paid you for it.” Half the fee comes with the message. The mages’ haven stays closed to you for now.'}]
    },
    lost:{
      title:'They looked away',speaker:elricMessage,
      enter:[{type:'release',groups:every}],
      text:'The hunters stopped looking at you, and found the gate. The mages left all the same, faster than they meant to, and one of their ships went through trailing fire. Nobody on it died. Elric had asked you for a little time, and it was not quite enough.',
      objective:{type:'choice'},
      choices:[{id:'pity',label:'Read Elric’s message',consequence:'No fee. The mages’ haven stays closed to you for now.',next:'failure',
        epilogue:'Elric’s message is three lines long. “They looked away, Captain. It is the oldest sorrow of my trade. One of mine is burned, and will mend.” There is no fee, and the mages’ haven stays closed to you for now.'}]
    }
  }
};
