// 5.4 No Answer (chapter 5, 2262): how the Centauri war begins (design card docs/missions/ch5/ch5-no-answer.md).
// 5.3 showed that nobody is aboard the raiders. The Alliance blames the Centauri all the same, and here the war starts. It leads to 5.5; it is
// offered only until 5.5 is resolved.
//
// Canon (And All My Dreams, Torn Asunder): a White Star following a Centauri convoy calls Garibaldi, who holds the list of ships that should
// stand between the convoy and the Alliance warships at the gate. He has passed out and nobody answers. The shooting starts, and Sheridan
// declares war. Nobody in the episode says who fired first; nobody here does either.
//
// The flying is one rule, `standoff` (packages/sim/mission-standoff.mjs): ships about to fire wait while a pilot is in front of them. The gate
// never holds in the end. What the pilot's time buys is freighters: each one needs so many seconds to reach the gate. One warship and one
// trader teach the rule first, while the call that nobody answers plays on the radio.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,smallFavour} from './standing.mjs';

const systemId='selari_crossing';
const flag=(key,value)=>({type:'flag',key,value});
const at=(system,portId)=>({systemId:system,portId});
const is=(key,value)=>({flag:key,equals:value});
const not=test=>({not:test});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const timed=(id,after,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:{speaker,text,systemId},...extra});
const present=(id,speaker,text,extra={})=>({id,speaker,text,systemId,trigger:{kind:'presence'},...extra});
const told=is('ch5.flask','told');

const vrashek='Captain Vrashek, Drazi warship Winter Teeth',teral='Anla’shok Teral, White Star Five',vessani='Captain Vessani, Centauri warship Valerian',corwin='Lt. Corwin, Babylon 5 control';
// The lane runs into the gate from the inner side, where a ship lines up for it (ward-gate.mjs), so the freighters fly it straight. The Drazi line lies on one side of it, the convoy's escorts on the other.
const lane=(across,up,along)=>landmarkPoint(systemId,'gate',{across,up,along:-along});
export const deltaGate={systemId,points:{
  winter:lane(-750,0,2600),knife:lane(-720,60,2200),memory:lane(-720,-50,1850),stone:lane(-760,80,1500),
  valerian:lane(750,60,2500),cassian:lane(740,-20,1900),fighters:lane(620,220,2300),
  middle:lane(0,40,1900),nine:lane(0,190,3100),twelve:lane(-200,260,3400),
  first:lane(40,0,1700),second:lane(-40,-10,2950),third:lane(40,0,3750),
  meet:lane(250,140,3200),container:lane(0,60,900),drazipod:lane(60,-110,2450),centauripod:lane(74,-112,2456),amber:lane(150,20,1200),fair:lane(-330,-30,1600)}};
const {points}=deltaGate;
const drazi=['winter','knife','memory','stone'],centauri=['valerian','cassian'],freighters=['first','second','third'];
const warship=(group,hullId,name,faction,extra={})=>({type:'spawn',group,systemId,position:points[group],hostile:true,hold:true,hostileOnRelease:'protected',formation:'loose',
  // Nobody can stop one that is never beaten (`scriptedHullFloor`), so no marker calls it a target.
  ...(extra.scriptedHullFloor&&{background:true}),
  ships:[{hullId,name,role:'attacker',faction,tier:'standard',canDisable:false,...extra}]});
const trader=(group,name,faction)=>({type:'spawn',group,systemId,position:points[group],hostile:false,formation:'loose',arrival:'vortex',
  ships:[{hullId:'cargo',name,role:'freighter',faction}],
  route:{destination:landmarkPoint(systemId,'gate',{}),speed:32,independent:true,gateDeparture:true,pace:true}});
const waiting=(group,name,faction)=>({type:'spawn',group,systemId,position:points[group],hostile:false,hold:true,formation:'loose',ships:[{hullId:'cargo',name,role:'freighter',faction}]});
const pod=(group,name)=>({type:'spawn',group,systemId,position:points[group],hostile:false,hold:true,formation:'loose',ships:[{hullId:'cargo-crate',name,role:'passenger-ferry',stock:0,credits:0}]});
// Nobody sees who fired: the camera is beside a loose container before the two lines, with ships of both behind it, when it bursts.
// The guns open after that.
const toCamera=lane(0,72,800).map((value,i)=>Math.round(value-points.container[i])/100);
const looseContainer={type:'spawn',group:'container',systemId,position:points.container,hostile:false,hold:true,formation:'loose',ships:[{hullId:'cargo-crate',name:'Loose container',role:'set-piece',faction:'civilian',invulnerable:true}]};
const firstShot=after=>[{id:'first-shot',after,trigger:{kind:'elapsed'},effects:[{type:'scriptedStrike',group:'container',kind:'internal',seconds:2}]},// it bursts three seconds after that
  {id:'container-bursts',after:after+1.5,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',systemId,position:points.container,radius:30,from:toCamera,seconds:5}}];
const call=(group,target,speaker,text)=>({group,target,hail:{speaker,text}});
const pickUp=after=>({
  title:'Nobody won',instruction:'Fly to the marker and stay beside the two lifepods until both are aboard.',
  text:'Both sides have stopped, and the ships that can still fly are leaving. A Drazi lifepod and a Centauri lifepod are drifting side by side. Fly to the marker and stay there for eight seconds while both come aboard.',
  enter:breakOff,hails:podCalls,events:[after],objective:{type:'wait',seconds:8,systemId,position:points.drazipod,radius:300},onSuccess:'whose'
});
const breakOff=[{type:'ceaseFire',groups:[...drazi,...centauri]},{type:'release',groups:[...drazi,...centauri],depart:true},
  // The White Stars leave too. One whose engines are gone still has her jump drive.
  {type:'jumpOut',group:'nine'},{type:'jumpOut',group:'twelve'},pod('drazipod','Drazi lifepod'),pod('centauripod','Centauri lifepod')];
const podCalls=[present('drazi-pod','Drazi lifepod','Pod. Eleven Drazi, four hurt. A Centauri pod has tied on to us. We let it.'),
  present('crowded','Centauri lifepod','Please, we’re nineteen in a pod for ten. The captain’s hands are burned and he keeps apologising to us. Please come.')];
const goodbye=present('tuzanor',teral,'I must take my dead home. At Tuzanor, where Rangers are trained, I will tell them that a stranger came when I called.',{when:not({visited:'ninelost'})});
// The call that nobody answers. It ends with the convoy, whether the pilot is there to meet it or not. `from`: how late it goes on after the trader has had the last word, or has been shot.
const unanswered=(from,extra={})=>({
  title:'The call',instruction:'Fly to the marker where the Centauri convoy will come out.',clockLabel:'Convoy in',
  text:'A White Star is following a Centauri convoy through hyperspace, and she needs ships to stand between it and the Drazi. Only Mr. Garibaldi, the Alliance’s head of intelligence, can send them. He isn’t answering. Fly to where the convoy will come out.',
  ...extra,
  events:[...(extra.events??[]),
    timed('teral-again',from+1,teral,'Mr. Garibaldi, this is Teral. We flew together at Zagros. You have ships near me, and I do not know where. Please answer.'),
    timed('running',from+11,corwin,'White Star Five, still ringing. Mr. Allan’s on his way down there now. He’s running.',{when:told}),
    timed('ringing',from+11,corwin,'White Star Five, still ringing. I don’t know why. The computer says he’s in there.',{when:not(told)}),
    timed('anybody',from+20,teral,'Their jump engines are charging. Is anybody at the Delta Pavonis gate? Any ship at all. Please answer.')],
  objective:{type:'all',objectives:[{type:'travel',systemId,position:points.meet,radius:400},{type:'wait',seconds:0,until:{eventFired:'anybody'}}]},
  timeout:from+45,alert:'The convoy comes through whether anybody answers or not.',onSuccess:'between',onFailure:'between'
});

export const noAnswerMissions=[{
  id:'ch5-no-answer',version:13,kind:'campaign',chapter:5,side:'none',
  canon:{event:'A White Star calls Garibaldi for the ships that should stand between a Centauri convoy and the Alliance warships at a jumpgate; he has passed out and never answers, the shooting starts, and Sheridan declares war',episode:'And All My Dreams, Torn Asunder',year:2262},
  title:'5.4 · No Answer',
  contact:{name:'Zack Allan',role:'Babylon 5 chief of security',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Zack Allan',approach:'person'},
  premise:'The raiders that burn Alliance freighters are Centauri warships, so the Interstellar Alliance blames the Centauri Republic. It has voted to stop all cargo to and from the Republic, and both sides have sent warships to the jumpgates. Zack Allan, the security chief on Babylon 5, wants a neutral ship at one of them.',
  brief:{job:'Go to the Delta Pavonis gate, where four Drazi warships are waiting, and stay where both sides can see you.',
    success:'You bring the survivors in. The longer you keep the peace at the gate, the more ships get through it.',failure:'This mission cannot fail, but ships can be lost.',
    risks:['armed-opposition','war-lane','time-pressure','lasting-choices','faction-standing'],recommend:'A ship that turns well and can fight'},
  stakes:'Two jumps to a tense gate. 750 cr for each eligible pilot, 150 cr more if the gate holds, and 150 cr more if the ship you fly beside survives.',
  requirements:{resolved:['ch5-ragged-edge'],when:{not:{resolved:'ch5-movements'}},minYear:2262,maxYear:2262},
  // The Centauri patrol takes no side here: it stays on the far side of the port, out of the line of fire.
  patrolPost:{systemId,position:lane(0,0,7500)},
  start:'ask',
  rewards:{credits:750,failureCredits:0,poolFrom:'Zack, from the evidence lockers',
    pool:[{outfit:'portMarines',grade:'Unique',odds:30},{outfit:'defenseMinigun',grade:'Unique',odds:25},{outfit:'pulseHead',grade:'Unique',odds:25},{outfit:'gridTurret',grade:'Rare',odds:20}],
    bonuses:[
    {when:is('ch5.gate','held'),credits:150,text:'All three freighters reached the gate.'},
    {when:not({visited:'ninelost'}),credits:150,text:'White Star Five came home.'}]},
  nodes:{
    ask:{
      title:'A ship both sides can see',at:at('epsilon','station'),
      departLine:'Zack holds the lift door. “So that’s a yes? About the Delta Pavonis gate? I’ve had guys nod at me and then go get lunch.”',
      text:'The screen on the security office wall has its sound off. It shows jumpgates, with warships parked beside them.\n\nZack Allan is the station’s chief of security. “Mr. Garibaldi says there’s nobody aboard those raiders. The Rangers went through one, and all it had was empty seats. So who sent them? He asked the Alliance council that last week, and nobody had an answer. What they had was Centauri warships and a button off a Centauri uniform, and for most of them that was plenty. They voted: no cargo in or out of Centauri space. I was on the door. My job was keeping Londo Mollari out. Their prime minister. I’ve known the guy three years. That night the Centauri quit the Alliance, and they say anybody who shoots at their freighters has started a war.” He turns a chair round and doesn’t sit in it. “Mr. Garibaldi’s supposed to put White Stars in the middle. He hasn’t got enough, and he hasn’t called me back. There’s four Drazi warships at the Delta Pavonis gate and nobody there to tell ’em to breathe. I’m not asking you to stop a war. Just be there, where both sides can see you. Anything goes wrong out there, you call here. Somebody’ll pick up.”',
      voices:[{speaker:'Zack Allan',text:'You flew with Mr. Garibaldi, at Zagros, and you told the President he’s drinking. So I’m looking in on him. I keep looking in on him.',when:told},
        {speaker:'Zack Allan',text:'You flew with Mr. Garibaldi, at Zagros. He seem okay to you? … You’d tell me if he didn’t, right? … Yeah. Okay.',when:is('ch5.flask','kept')}],
      objective:{type:'choice'},
      choices:[continueTo('go','post','Take the post','Fly to Delta Pavonis and wait at the gate.')]
    },
    post:{
      title:'The Delta Pavonis gate',instruction:'Fly to the marker by the Drazi warships at the Delta Pavonis gate.',
      text:'Fly to Delta Pavonis, two jumps, and report to the Drazi warships beside the gate.',
      enter:[warship('winter','sun-hawk','Drazi warship Winter Teeth','drazi',{scriptedHullFloor:.25}),warship('knife','sun-hawk','Drazi warship Red Knife','drazi',{scriptedHullFloor:.25}),
        warship('memory','sun-hawk','Drazi warship Long Memory','drazi',{scriptedHullFloor:.25}),warship('stone','sun-hawk','Drazi warship Stone Hand','drazi'),
        waiting('amber','Freighter Amber Road','civilian'),{...waiting('fair','Brakiri trader Fair Weight','civilian'),route:{destination:landmarkPoint(systemId,'gate',{}),speed:28,independent:true,gateDeparture:true,pace:true}}],
      hails:[present('small',vrashek,'You are the neutral. You are small. Good. Small ship frightens nobody. Come where Drazi can see you.')],
      objective:{type:'travel',systemId,position:points.middle,radius:900},
      onSuccess:'holds'
    },
    holds:{
      title:'Seed potatoes',instruction:'Fly up to the freighter Amber Road, slow down and scan her hold.',
      text:'The Drazi think every freighter is carrying guns to the Centauri, and they let nobody through. Fly up to the freighter Amber Road, slow down and scan her hold. If she is clean, the Drazi will let her go.',
      hails:[present('amber','Freighter Amber Road','Six hours we’ve sat here with a warship pointed at us. It’s seed potatoes. Scan it. Please, scan it.')],
      events:[timed('fruit',8,vrashek,'Drazi have stood here nine days. Nine days of ration bar. The bar is brown. It says that it is fruit.'),
        timed('slow',40,vrashek,'Small ship is slow. Good. Look twice.')],
      objective:{type:'scan',group:'amber',systemId,radius:450,duration:6,maxSpeed:80},
      onSuccess:'trader'
    },
    trader:{
      title:'The trader runs',instruction:'Stay in front of the Drazi warship Red Knife until the trader has jumped.',
      text:'Amber Road is clean and may go. The other freighter, a Brakiri trader, has stopped waiting for permission and is flying for the gate. Red Knife is about to fire on her. Get in front of Red Knife and stay there until the trader is through.',
      enter:[{type:'release',groups:['amber'],depart:true},{type:'release',groups:['fair'],resume:true}],
      hails:[present('fair','Brakiri trader Fair Weight','Nine days I have paid a crew to sit here. I am carrying wool, I have a contract, and I am leaving. Good day to you.')],
      standoff:{label:'Until Red Knife fires',build:26,stand:230,radius:260,fireJump:50,glow:10,calls:[call('knife','fair','Drazi warship Red Knife','Brakiri runs! Why does he run? He has guns aboard! Red Knife stops him!')]},
      events:[timed('nine',9,teral,'Babylon 5, this is White Star Five, Teral commanding. I am behind a Centauri convoy. Three freighters and two warships. They will come out at Delta Pavonis, in front of the Drazi. I am one ship. Send me others. Please answer.'),
        timed('through',21,corwin,'White Star Five, Babylon Control. Mr. Garibaldi has the ship assignments, nobody else does. I’m putting you through to his quarters. Stand by.'),
        timed('tone',30,'Open channel','The call tone sounds. It sounds again. Nobody picks up.')],
      objective:{type:'wait',seconds:0,until:{groupDeparted:'fair'}},
      failWhen:{all:[{standoff:'broken'},not({groupDeparted:'fair'})]},onSuccess:'call',onFailure:'traderLost'
    },
    call:unanswered(9,{events:[timed('away',.5,'Brakiri trader Fair Weight','I am through. Nine days late, and with all my wool. If you are ever cold, Captain, ask for me.')]}),
    traderLost:unanswered(9,{enter:[{type:'cripple',group:'fair',by:'knife',fatal:true}],events:[timed('wool',1,vrashek,'Red Knife has killed the Brakiri. We look in the wreck. There are no guns. There is wool.')]}),
    between:{
      title:'Between them',instruction:'Fly in front of each ship that is about to fire, until three freighters are through.',alert:'If the peace runs out, somebody fires.',
      text:'Three Centauri freighters have to pass the Drazi line to reach the gate. When a captain is about to shoot, fly to the marker in front of that ship and stay there until the captain backs down. If the peace runs out, somebody fires.',
      enter:[{...warship('valerian','vorchan','Centauri warship Valerian','centauri',{scriptedHullFloor:.3}),arrival:'vortex'},{...warship('cassian','vorchan','Centauri warship Cassian','centauri',{scriptedHullFloor:.3}),arrival:'vortex'},
        trader('first','Centauri freighter Early Harvest','centauri'),trader('second','Centauri freighter Dovinia’s Gift','centauri'),trader('third','Centauri freighter Patient Wife','centauri'),
        {type:'spawn',group:'nine',systemId,position:points.nine,hostile:false,hold:true,arrival:'vortex',formation:'loose',ships:[{hullId:'white-star',name:'White Star Five',role:'support',faction:'minbari',tier:'veteran',toughness:2,canDisable:false}]}],
      standoff:{label:'Peace at the gate',build:55,settle:5,ease:10,rest:3,stand:230,radius:260,fireJump:50,glow:10,calls:[
        call('knife','cassian','Drazi warship Red Knife','Centauri has a lock on us! Drazi lock back!'),
        call('cassian','memory','Centauri warship Cassian','That Drazi has turned her guns on me. Half my crew are boys, sir. Move her, or I shall have to.'),
        call('memory','valerian','Drazi warship Long Memory','My brother burned in a grain ship. Do not tell me to wait.'),
        call('valerian','winter',vessani,'You have parked in front of my guns. I’m told that is courage. I’ll give you a moment to reconsider it, and myself as well.'),
        call('stone','cassian','Drazi warship Stone Hand','Their gun moved! You saw it move!'),
        call('cassian','stone','Centauri warship Cassian','They’re singing at us on the open band. My gunners can hear it. What are they singing?'),
        call('winter','valerian',vrashek,'Get out of the way, small ship. Drazi like you. Get out of the way.')]},
      // Teral's last call and Red Knife's threat are read out first.
      events:[timed('vessani',8.3,vessani,'This is Captain Vessani of the Valerian. Our freighters carry flour and medicine to our own people. With the greatest respect, whoever fires on them will be fired upon.'),
        timed('stranger',14.5,teral,'I hear you, Captain. Then it is you and I. You saw what they are ready to do. I cannot turn quickly enough to stand in front of them all. You can. Go where I mark.'),
        {id:'one',after:0,trigger:{kind:'departed',group:'first'},effects:[],hail:{speaker:teral,text:'The first is through the gate. Two more.',systemId}},
        {id:'two',after:0,trigger:{kind:'departed',group:'second'},effects:[],hail:{speaker:'Centauri freighter Dovinia’s Gift',text:'We’re through! Great Maker, we’re through. Look after the last one, she’s slow.',systemId}},
        // The longest it can be held.
        {id:'late',after:200,trigger:{kind:'elapsed'},effects:[]}],
      objective:{type:'wait',seconds:0,until:{groupDeparted:'third'}},
      // The peace ran out with freighters still in the lane.
      failWhen:{all:[{any:[{standoff:'broken'},{eventFired:'late'}]},not({groupDeparted:'third'})]},
      onSuccess:'through',onFailure:'crossfireEarly'
    },
    // The last freighter is away: nobody is left to stand in front of. Then it starts anyway.
    through:{
      title:'Between them',instruction:'Hold your fire. All three freighters are through.',text:'All three freighters are through the gate. The warships are still there.',
      enter:[flag('ch5.gate','held'),looseContainer],hails:[present('three',teral,'All three are away. Now, if everyone will only go home.')],
      events:firstShot(6),
      objective:{type:'wait',seconds:10},onSuccess:'crossfire'
    },
    // The same fight. When the peace broke early, the freighters still in the lane are the first to burn.
    crossfireEarly:{},
    crossfire:{},
    pods:pickUp(timed('stop',1,vrashek,'Nobody wants to be the last one dead. Drazi stop. They stop. We go home and say we won.')),
    ninelost:pickUp(timed('middle',1,vrashek,'The White Star is gone. She was in the middle. Middle is the worst place. Drazi stop now.')),
    whose:{
      title:'Two calls',enter:[{type:'collect',group:'drazipod'},{type:'collect',group:'centauripod'}],
      text:'Thirty people are sitting on your cargo deck, Drazi along one wall and Centauri along the other. Nobody is talking. Captain Vessani’s hands are wrapped in somebody’s shirt.\n\nDr. Franklin, Babylon 5’s chief doctor, by message: “I’ve got beds for all of them, and I don’t want to know who’s from where. Two jumps. The worst ones first. That’s the only line there is.”\n\nVessani: “Captain. My wife’s house has the finest surgeon on Centauri Prime, and it’s one jump. By tomorrow there will be a war, and I’d wake up in it a prisoner. A very well treated one, I’m sure.” He looks at the Drazi. “They’d have to wait here for their own ships. I know what I’m asking. My family would be grateful, and it knows how to be.”',
      objective:{type:'choice'},
      choices:[
        {id:'medlab',label:'Everybody to Babylon 5',pull:'order',consequence:'Both sides are treated together. Vessani will sit out the war there.',next:'medlab',
          effects:[flag('ch5.gatePods','medlab'),...smallFavour('civilian'),...smallFavour('drazi')]},
        {id:'home',label:'Take the Centauri home',pull:'ambition',consequence:'+100 cr from his family. The Drazi wait for their own ships, where there’s no surgeon.',next:'home',
          effects:[flag('ch5.gatePods','home'),{type:'credits',amount:100},...favour('centauri','drazi','You left the Drazi wounded to wait and flew the Centauri home.')]}
      ]
    },
    medlab:{
      title:'Two jumps to Medlab',instruction:'Fly both crews to Babylon 5 and dock.',text:'Take both crews to Babylon 5, two jumps, and dock.',
      hails:[goodbye,present('water','Centauri gunner, cargo deck','The Drazi gave me his water. I don’t know what to say to him. What do you say?')],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},onSuccess:'report'
    },
    report:{
      title:'Nobody picked up',at:at('epsilon','station'),
      text:'Stretchers go past in both directions. Dr. Franklin walks beside one with his fingers on somebody’s pulse. He doesn’t look to see whose.\n\nThe screen on the security office wall still has its sound off. The Alliance has declared war on the Centauri Republic.\n\nZack: “The President found out about Delta Pavonis from the news. Not from us.” He turns his chair round, and this time he sits in it.',
      voices:[{speaker:'Zack Allan',text:'I ran down to Mr. Garibaldi’s quarters. From the hall you could hear that White Star calling him. He was in there, drunk, out cold, with the screen ringing a foot from his head. I got one ship sent to you. Then I went back. There were oranges all over his floor, real ones, so I picked them up.',when:told},
        {speaker:'Zack Allan',text:'Mr. Garibaldi told the President it’s a big operation, and these things happen. I’ve got the log. That White Star kept calling his quarters, and he was in there. … You’d have told me, right? If you’d seen something wrong with him, out at Zagros?',when:not(told)},
        {speaker:'Zack Allan',text:'Three freighters got through that gate because of you. I put it in the report. Somebody ought to read one good line today.',when:is('ch5.gate','held')},
        {speaker:'Zack Allan',text:'The Brakiri ambassador came by about that trader. He wanted to know if she was running guns. I had to tell him it was wool.',when:{visited:'traderLost'}}],
      objective:{type:'choice'},
      choices:[continueTo('tell','success','Tell him what you saw','Your log goes in with his.',{epilogue:'The war with the Centauri Republic began at Delta Pavonis. Both sides say the other fired first, and your log can’t settle it. It has a call that rang and rang, and nobody picking up.'})]
    },
    home:{
      title:'One jump to Centauri Prime',instruction:'Fly Captain Vessani and his crew to the Centauri Prime station and dock.',text:'Take Captain Vessani and his crew to Centauri Prime, one jump, and dock.',
      hails:[goodbye,{id:'wounded',speaker:'Centauri Prime traffic',text:'Neutral vessel, you’re carrying our wounded. Come straight in. All other ships are to stand aside. Kindly don’t make us say it twice.',systemId:'centauri_prime',trigger:{kind:'presence'}}],
      objective:{type:'dock',systemId:'centauri_prime',portId:'centauri_prime-port'},onSuccess:'family'
    },
    family:{
      title:'The Vessani house',at:at('centauri_prime','centauri_prime-port'),
      text:'A surgeon and four servants are waiting at the berth, with a woman in a travelling cloak who has plainly run part of the way. Behind the glass, warships are going out one after another.\n\nLady Vessani: “They told me his ship was lost. Then they told me a stranger had him.” She looks at the bandages and doesn’t touch them. “You might have been paid by either side to leave him there. I shan’t forget it. Nor will his crew’s mothers. There are nineteen of them.”\n\nOn the screen above the berth, the Regent’s court announces that the Republic is at war with the Interstellar Alliance.',
      voices:[{speaker:'Zack Allan, by message',text:'They’re cutting every channel between us and Centauri Prime, so I’ve got about a minute. That call to Mr. Garibaldi you heard? It rang and rang, and he was in there the whole time. … Come home, okay?'},
        {speaker:'Captain Vessani',text:'Three freighters of flour got through that gate, because you would not get out of the way of our guns. I counted them. I should like you to know that I was counting.',when:is('ch5.gate','held')}],
      objective:{type:'choice'},
      choices:[continueTo('leave','success','Go back to your ship','The Vessanis take him home.',{epilogue:'The war with the Centauri Republic began at Delta Pavonis. Both sides say the other fired first. Captain Vessani is alive, and so is his crew. Two of the Drazi you left behind were not, by the time their own ships came.'})]
    }
  }
}];

const nodes=noAnswerMissions[0].nodes;
const burning=[['second',8.5,'Centauri freighter Dovinia’s Gift','They’re shooting at us! We can see the gate from here! We can see it!'],['third',14,'Centauri freighter Patient Wife','We’re hit! We’re only carrying flour! It’s only flour!']]
  .map(([group,after,speaker,text])=>({...timed(group+'-burns',after,speaker,text),when:not({groupDeparted:group}),effects:[{type:'cripple',group,by:'knife',fatal:true}]}));
const fight=early=>({
  title:'It starts anyway',instruction:'Stop Stone Hand and the three Centauri fighters before White Star Five is lost.',battle:{allies:['nine'],enemies:['stone','fighters']},
  text:'A shot has burst a loose container between the two lines'+(early?', with freighters still in the lane':'')+'. Each side says that the other fired it.'+' White Star Five is caught in the middle. Put down the ships that are attacking her. You can’t stop the big ones.',
  enter:[...(early?[looseContainer]:[]),
    {type:'spawn',group:'fighters',systemId,position:points.fighters,hostile:true,hold:true,attackGroup:'nine',formation:'loose',ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:3,faction:'centauri',tier:'standard'}]}],
  events:[...(early?firstShot(0):[]),
    {id:'guns',after:early?5.3:.8,trigger:{kind:'elapsed'},effects:[{type:'release',groups:[...drazi,...centauri,'nine','fighters']},
    ...['winter','knife'].map(group=>({type:'retarget',group,attackGroup:'valerian',otherTargets:['cassian']})),{type:'retarget',group:'memory',attackGroup:'cassian',otherTargets:['valerian']},
    {type:'retarget',group:'valerian',attackGroup:'knife',otherTargets:['winter','memory']},{type:'retarget',group:'cassian',attackGroup:'memory',otherTargets:['winter','knife']},
    {type:'retarget',group:'stone',attackGroup:'nine'},{type:'retarget',group:'nine',attackGroup:'fighters',otherTargets:['stone']}]},
    timed('drazi-say',early?5.6:1.1,vrashek,'They fired first! Every Drazi here saw it!'),
    ...(early?burning:[]),
    timed('centauri-say',early?21:6,vessani,'The Drazi fired on us. My officers will swear to it. Great Maker, all batteries!'),
    timed('teral-says',early?28:13,teral,'I did not see who. I was watching, and I did not see. They are shooting at me now, Captain. Both of them.'),
    {...timed('twelve',early?36:24,'Anla’shok Merrin, White Star Twelve','White Star Five, this is Twelve. Mr. Allan got a door open and got us an order. We are here.',{when:told}),
      effects:[{type:'spawn',group:'twelve',systemId,position:points.twelve,arrival:'vortex',hostile:false,attackGroup:'fighters',formation:'loose',ships:[{hullId:'white-star',name:'White Star Twelve',role:'support',faction:'minbari',tier:'standard',canDisable:false}]}]},
    // She keeps one of the big ones busy when the fighters are down. Stone Hand is left to the pilot.
    {id:'twelve-turns',following:'twelve',after:6,trigger:{kind:'elapsed'},when:told,effects:[{type:'retarget',group:'twelve',attackGroup:'fighters',otherTargets:['knife']}]},
    timed('nobody',early?36:24,corwin,'White Star Five, nobody’s come to the door. I’ve got no ships I’m allowed to send you. I’m sorry.',{when:not(told)}),
    {...timed('valerian-lost',48,vessani,'Valerian to all ships. We’re finished. Take to the pods. Quickly, please. The boys first.'),effects:[{type:'cripple',group:'valerian',by:'winter',fatal:true}]},
    // The camera is on her three seconds before that, so that the pilot sees whose ship it is.
    {id:'valerian-seen',after:45,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'valerian',from:'side',seconds:9,label:true}},
    timed('hold-on',78,teral,'They are fewer now. Do not stop, Captain. I do not think they will stop first.'),
    // She is seen to suffer while Stone Hand is still firing on her.
    ...[[45,.8],[90,.6]].map(([after,hullShown])=>({id:'five-hit-'+after,after:after+(early?15:0),trigger:{kind:'elapsed'},when:not({groupDown:'stone'}),effects:[{type:'cripple',group:'nine',by:'stone',underway:true,hullShown}]})),
    // An escort must need its pilot: with these four still shooting, White Star Five is lost.
    {...timed('engines',early?160:145,teral,'Our engines are gone. I cannot move out of their way. Captain, please.'),effects:[{type:'cripple',group:'nine',by:'stone',hullShown:.35}]},
    {...timed('five-lost',early?205:190,teral,'We gave them time. It was not enough. Move away from us now, Captain. Thank you for coming.'),effects:[{type:'cripple',group:'nine',by:'stone',fatal:true}]}],
  objective:{type:'all',objectives:[{type:'down',group:'fighters'},{type:'down',group:'stone'}]},
  alert:'White Star Five cannot last long between them. Stop the ships that are firing on her within three minutes.',
  // She goes when the script says so, well before the step's own limit.
  clock:{seconds:early?205:190,label:'White Star Five can hold'},
  failWhen:{groupDestroyed:'nine'},timeout:240,onSuccess:'pods',onFailure:'ninelost',
  failureBranches:[{cause:'timeout',next:'pods'}]
});
nodes.crossfire=fight(false);nodes.crossfireEarly=fight(true);
