// 5.0 The Cheap Seats (script docs/plans/scripts/ch5-cheap-seats.md, design card docs/missions/ch5/ch5-cheap-seats.md).
// The battle of "A View from the Gallery", flown close against Babylon 5's hull, with two maintenance men on an open handset.
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,wronged} from './standing.mjs';
import {flag,at,continueTo,is} from './ch5-shared.mjs';

// How far a breacher's centre is from the hull when the clamps on its nose hold it (metres); cheap-seats.test.mjs checks that they touch.
const CLAMPED=11;

// Everything here is metres from the station's marker, which stands at (0, 0, -110). The hull runs from about 200 to 2,500 m behind it.
const epsilon='epsilon';
const off=(x,y,z)=>[x,y,z-110];
const along=([x,y,z],[dx,dy,dz],far)=>{const size=Math.hypot(dx,dy,dz);return [x+dx/size*far,y+dy/size*far,z+dz/size*far];};
// Parts of the hull that do not turn: where the skin is, which way it faces, and the way a craft comes in (never through the hull). Each lies where
// the drawn plating and the hull that ships collide with are within 4 m of each other, so the flame cuts the plating the craft holds on to.
const hold=(skin,out,from)=>({skin,out,from,post:along(skin,out,CLAMPED)});
export const seats={
  nose:hold(off(81.5,20,-320),[1,0,0],[.8,.1,.6]),
  arm:hold(off(0,209,-600),[0,1,0],[.1,.85,.5]),
  spine:hold(off(5,-70,-1695),[0,-1,0],[.2,-.85,.5]),
  tail:hold(off(-91,0,-2150),[-1,0,0],[-.85,.1,.5]),
  windows:off(59,14,-1951),redOne:off(165,0,-1390),
  readsFrom:off(328,0,-700),readsNext:off(328,0,-1200),readsTail:off(313,0,-2150),gate:landmarkPoint(epsilon,'gate')
};
const {windows,redOne}=seats;
const toRedOne=metres=>along(windows,redOne.map((value,i)=>value-windows[i]),metres);
// The wreck's landing points: the middle of the thirty windows, then towards Red One with each tank that blows. Nobody
// steers her, so she turns aside for nothing; she burns when she is 150 m from a landing point.
// She starts six seconds farther out than she has to: that is what the two looks at her (`swing`) take from the pilot before the last hit.
export const wreckPath={start:along(windows,[.93,.3,-.2],3000),landings:[windows,toRedOne(140),toRedOne(240),redOne]};
// Each time she swings: the wreck, large, from the side. The windows have a picture of their own if she takes them.
const swing={beat:{camera:'frame',focus:'big-two',from:[.35,.3,.88],seconds:3,line:null}},taken={beat:{camera:'frame',focus:'big-two',position:windows,radius:60,from:[.35,.3,.88],seconds:4,line:null}};
const beside=([x,y,z])=>[x+65,y,z];
const cleared={type:'count',id:'windows',amount:10};
const fall=stage=>fly('big-two',wreckPath.landings[stage],40,{blind:true});
// Tough enough to go on fighting one White Star and the station's guns until the other four arrive.
const BIG_ONE=40;
// Light enough that a White Star as she is delivered can push it clear of all thirty windows, if she keeps hitting it.
const WRECK=2.6;
// What the scope shows of her hull once the station's guns have killed her. Nobody can shoot her below that before.
const SHOWN=.3;
const bigOne=along(off(0,0,-1200),[.75,.25,.6],2600);

const mack='Mack, on the handset',bo='Bo, on the handset',corwin='Lt. Corwin, Babylon 5 control',lochley='Captain Lochley',zack='Zack Allan, on the handset',ranger='White Star leader';
const here=(id,speaker,text,extra={})=>({id,speaker,text,systemId:epsilon,trigger:{kind:'presence'},...extra});
const says=(speaker,text)=>({hail:{speaker,text,systemId:epsilon}});
// Clocks run from the moment somebody is flying, so nothing happens to the hull while the pilot is still in the bay.
const flying=(id,after,line,effects=[],extra={})=>({id,after,trigger:{kind:'elapsed',since:'flight'},effects,...(line&&says(...line)),...extra});
const then=(id,following,after,line,effects=[],extra={})=>({id,after,following,trigger:{kind:'elapsed'},effects,...says(...line),...extra});
const cue=(id,trigger,line,effects=[],extra={})=>({id,after:0,trigger,effects,...(line&&says(...line)),...extra});
const seen=id=>({eventFired:id}),not=predicate=>({not:predicate}),down=group=>({type:'down',group});
const spawn=(group,position,ship,extra={})=>({type:'spawn',group,systemId:epsilon,position,ships:[ship],formation:'loose',...extra});
const fly=(group,destination,speed,extra={})=>({type:'maneuver',group,destination,speed,presses:true,...extra});
const grid=(group,delay)=>({type:'stationFire',systemId:epsilon,portId:'station',group,...(delay&&{delay})});
const lights=(row,state,extra={})=>({type:'stationLights',systemId:epsilon,portId:'station',row,state,...extra});
const starfuries=(group,extra)=>spawn(group,off(150,120,600),{hullId:'starfury',name:'Babylon 5 Starfury',role:'support',count:3,faction:'earth'},{hostile:false,returnPortId:'station',...extra});
const whiteStar=(group,position,name)=>spawn(group,position,{hullId:'white-star',name,role:'support',faction:'minbari',invulnerable:true},{hostile:false,arrival:'vortex',attackGroup:'big-one',afterTargets:'circle'});
const warship=(group,extra)=>({hullId:'gallery-carrier',name:'Alien warship',role:'attacker',canDisable:false,toughness:4,...extra});

// Boarding craft: each flies to its place on the hull, touches it, and cuts for 35 s. Only a pilot can get it off.
const FLIES=90,CUTS=35,ABOARD=20,LIMIT=80;
// Where each one is going stands in its name, so the marks and the checklist say which end of the station to fly to.
const placeNames={nose:'nose',arm:'docking arm',tail:'tail',spine:'underside'};
const craft=(group,place,far)=>spawn(group,along(seats[place].post,seats[place].from,far),{hullId:'gallery-breacher',name:'Boarding craft ('+placeNames[place]+')',role:'attacker',canDisable:false,sectorGuard:true},{hostile:true});
const clamps=(...rows)=>flying('landing',0,null,rows.map(([group,place])=>fly(group,seats[place].post,FLIES,{within:2,cuts:CUTS,facing:seats[place].out.map(value=>-value)})));
const through=(id,group,text)=>cue(id,{kind:'posted',group,seconds:CUTS},[zack,text],[{type:'count',id:'boarders',amount:ABOARD}]);
const boarders=extra=>({id:'boarders',label:'Boarders inside',total:LIMIT,...extra});
const overrun={counter:{id:'boarders',atLeast:LIMIT}};
const hullAlert='Each craft that cuts through puts 20 soldiers inside. At 80, security can’t hold them.';

// The class of her hull pays 150 cr and her purse the rest of the 250.
const PURSE=100;
const runner=(group,position,speed,ship)=>spawn(group,position,{role:'attacker',sectorGuard:true,...ship},{hostile:true,hold:true,route:{destination:gateStop(epsilon),speed,independent:true,gateDeparture:true,pace:true}});
const PAIL='Captain? It’s Bo. My handset’s in the pail, next to the spoo. The button sticks, so it’s always on. Is that all right?';
const gone=group=>({groupExited:{group,kind:'gate'}});
const fliesOne={flies:'white-star'};
const lit=is('ch5.windows','lit'),dark=is('ch5.windows','dark'),burned=is('ch5.gallery','burned'),boarded=is('ch5.gallery','boarded');
const standDown=(title,text,epilogue)=>({title,text,objective:{type:'choice'},choices:[continueTo('stand-down','failure','Stand down','No fee.',{epilogue})]});

// The last boarding craft is destroyed by the station whether or not a team got across; only a team that did has something to say.
const lochleyFires=hails=>({
      title:'Move away',instruction:'Move away from the boarding craft.',stays:['star','relief'],
      text:'Move away from the boarding craft.',
      ...(hails&&{hails}),
      events:[{id:'fired',after:10,trigger:{kind:'elapsed'},effects:[grid('last')],...says(lochley,'Time. All batteries.')},
        {id:'burst',after:2,following:'fired',trigger:{kind:'elapsed'},effects:[{type:'cripple',group:'last',fatal:true}]}],
      objective:{type:'wait',seconds:1,until:seen('burst')},onSuccess:'home'
    });

export const cheapSeats={
  id:'ch5-cheap-seats',version:11,kind:'campaign',chapter:5,side:'none',
  canon:{event:'A fleet of unknown origin probes Babylon 5 for a weak place; Lochley holds the station until the White Stars return, while two maintenance workers see the battle from inside',episode:'A View from the Gallery',year:2262},
  title:'5.0 · The Cheap Seats',
  contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:epsilon,portId:'station'},
  offer:{systemId:epsilon,portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
  premise:'Strangers with a large fleet are looking for somewhere weak to invade. Babylon 5 has a new commander, and she has asked the dock office for a list of every armed ship in its bays. Mara Venn has put you on it.',
  brief:{job:'Launch from Babylon 5 and help defend it, close to the hull.',
    success:'The station holds, and no enemy ship gets home.',failure:'A ship escapes through the gate, or too many boarders get inside.',
    risks:['armed-opposition','war-lane','time-pressure','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'No jumps; the fight is at Babylon 5. 900 cr for each eligible pilot, and 150 cr more if nobody has to replace the windows. The year turns when you take the job.',
  requirements:{resolved:['ch4-endgame'],minYear:2261,maxYear:2261},
  start:'berth',
  rewards:{credits:900,failureCredits:0,poolFrom:'the station armory, on Lochley’s signature',
    pool:[{outfit:'escortScreen',grade:'Unique',odds:35},{outfit:'latticeShield',grade:'Unique',odds:25},{outfit:'fusionReactor',grade:'Unique',odds:25},{outfit:'railgun',grade:'Rare',odds:15}],
    bonuses:[{when:lit,credits:150,text:'Thirty windows, none broken.'},{when:dark,credits:0,text:'Thirty windows, broken. No bonus.'}]},
  nodes:{
    berth:{
      title:'Your ramp',at:at(epsilon,'station'),
      enter:[{type:'year',value:2262},flag('canon.allianceFounded',true),flag('ch5.gallery','called')],
      departLine:'Lochley, on the wall screen: “Whoever’s in Bay Eleven, I can see you haven’t left. I have a very good view of my own docks.”',
      text:'The year turns: 2262. The Shadow War is over, Earth is free, and the worlds that fought beside each other have founded an Interstellar Alliance here on Babylon 5. John Sheridan is its first President. Somebody else has his old job.\n\nTwo maintenance men have their heads under your ramp. The older one backs out first. His name is Mack.\n\nMack: “Your clamp sticks, Captain. It isn’t the clamp. It’s the seal behind the clamp. They put it in backwards in 2256, and I have been writing them notes about it since 2257.” He sits down on your ramp and opens a lunch pail. Inside is spoo, a pale, damp meat from off-world. “Ten credits an ounce. For that.”\n\nThe younger one, Bo, unclips the handset from his belt and puts it in the pail so that he can use both hands. “How come it’s always wet?”\n\nEvery light in the bay turns red. A woman in an Earthforce uniform comes up on the wall screen.\n\nCaptain Elizabeth Lochley: “This is Captain Lochley. There’s a large fleet out there, shopping for somewhere weak to invade. They’ve already been to see the Gaim. Three of their scouts are opening our jumpgate now. I don’t have to beat that fleet. I have to convince it that we cost too much.” She looks down at a list. “Which brings me to the docks. If you’re parked on my station and you own a gun, you work for me until I say otherwise.”\n\nMack is wanted in Command, and Bo in Medlab. They go at a run, in different directions. The pail stays on your ramp.',
      objective:{type:'choice'},
      choices:[continueTo('launch','scouts','Launch','Three scouts are coming through the jumpgate.')]
    },
    scouts:{
      title:'The one that looks',instruction:'Stop all three alien scouts. Take the one flying along the station’s hull first.',music:'battle',
      text:'Two of the scouts are attacking. The third is flying along the hull and reading it. Stop the third one before it gets back to the gate.',
      alert:'If the third scout reaches the gate, their whole fleet will have the codes for the station’s guns.',alertWhen:not({groupDown:'looker'}),
      enter:[starfuries('b5-wing'),spawn('noisy',off(1500,150,2000),{hullId:'gallery-scout',name:'Alien scout',role:'attacker',count:2},{hostile:true,arrival:'gate',attackGroup:'b5-wing',attackPattern:'split'}),
        {type:'retarget',group:'b5-wing',attackGroup:'noisy'},grid('noisy',15),
        spawn('looker',seats.readsFrom,{hullId:'gallery-scout',name:'Third alien scout',role:'attacker',sectorGuard:true,canDisable:false,scriptedHullFloor:.2,toughness:2},{hostile:true,hold:true})],
      hails:[here('civilians',corwin,'Babylon 5 control to all armed civilians. Three scouts. Our fighters are holding off two. Please, uh, please find the third, and then come back for those two.'),
        here('crawlers',mack,'I’m in Command. The backup gun console has crawlers in it. Bugs, Captain. They’ve eaten the insulation. Two minutes.')],
      events:[flying('comes-in',0,null,[fly('looker',seats.readsNext,45)]),
        flying('third',20,[corwin,'Two of them are shooting. The third one isn’t. It’s slowing down along the hull. I think I like that one less.'],[],{unless:'stopped'}),
        flying('reads',38,[lochley,'The other two came to make noise. That one’s after the codes for my guns. Get it off my hull.'],[fly('looker',seats.readsTail,45)],{unless:'stopped'}),
        flying('runs',72,[corwin,'It’s finished. It’s running for the gate, and the backup guns are still down. Civilian, please don’t let it.'],[fly('looker',seats.gate,75)],{unless:'stopped'}),
        cue('stopped',{kind:'down',group:'looker'},[lochley,'That’s stopped it. Leave it there, Captain, right in front of my guns. You in the console. What’s your name? Mack. Any time, Mack.']),
        then('now','stopped',8,[mack,'Try it now. … Take your foot off the cable, son. Now try it.'],[grid('looker')]),
        then('gone','now',5,[corwin,'Third scout destroyed. That was the backup guns, sir. That was, uh, that was maintenance.'],[{type:'cripple',group:'looker',fatal:true}]),
        // Bo waits until the bugs and the guns are settled. A pilot who is already done hears him on the way home.
        then('pail','gone',7,[bo,PAIL]),
        cue('away',{kind:'range',group:'looker',of:'gate',distance:300},null,[],{following:'runs',unless:'stopped'})],
      objective:{type:'all',objectives:[down('looker'),down('noisy'),{type:'wait',seconds:1,until:seen('gone')}]},
      failWhen:seen('away'),onSuccess:'rearm',onFailure:'gotaway'
    },
    gotaway:standDown('Through the gate','Captain Lochley: “It reached the gate. Zeta Wing was on its way home and flew straight into it on the other side. That’s luck. I’ll take it, but I can’t put it on a duty roster, and I can’t put you on one either.”',
      'The third scout got through the gate with the station’s codes, and a returning patrol caught it in hyperspace. Babylon 5 held the next day, without you.'),
    rearm:{
      title:'Back to the bay',
      instruction:'Dock at Babylon 5 to rearm.',
      text:'Dock at Babylon 5. The dock crews will rearm you.',
      hails:[here('pail',bo,PAIL,{when:not({hailed:'pail'})}),here('any-air',bo,'I’m in Medlab. Doc Franklin had me fix a room so it holds any kind of air. It’s for them. I mean, the ones shooting at us. I asked him how come, and he told me, and I’m still thinking about it.')],
      objective:{type:'dock',systemId:epsilon,portId:'station'},onSuccess:'lull'
    },
    lull:{
      title:'Eleven hours',at:at(epsilon,'station'),
      departLine:'Mack doesn’t look up from the clamp. “It’ll hold you now. Just don’t lean on the left side of it.”',
      text:'Nobody sleeps much. By the eleventh hour Mack is under your ramp again, and the clamp has stopped sticking.\n\nMack: “I’m flat on my back in that console. Three scouts, everybody yelling, and she’s standing right over me. You know what she does? She moves her feet, so I can get at the junction box. Twenty-two years, Captain. Nobody ever moved their feet.”\n\nBo: “They say she fought for President Clark, though. Against us. In the war.”\n\nMack: “Lots of people did. They come home and their sink leaks, same as yours.”\n\nLochley has come down the ladder in time to hear that, and lets it go. “Here’s what’s next. Big ships, and small ones full of soldiers. The big ones are mine. The small ones will grab on and cut their way in, and I can’t fire my guns at my own hull. So the small ones are yours. President Sheridan’s warships, the White Stars, are flying home from guarding somebody else. They’ll be here when they’re here.” She stops beside the pail. “Mack. The console worked.”\n\nWhen she has gone, Bo puts the handset back in the pail. “You keep it, Captain. When the shelters fill up there’s nobody on our desk. I’d just like it if there was somebody.”',
      objective:{type:'choice'},
      choices:[continueTo('go','hull','Launch','Their fleet is coming through the gate.')]
    },
    hull:{
      title:'Knock them off',instruction:'Shoot or scrape all four boarding craft off Babylon 5’s hull before they cut through.',music:'battle',
      text:'Boarding craft are landing on the hull to cut their way in. Shoot them off, or scrape them off with your ship, before they are through.',
      alert:hullAlert,counter:boarders({from:20}),
      enter:[spawn('big-one',off(1500,300,2100),warship('big-one',{scriptedHullFloor:.3,toughness:BIG_ONE}),{hostile:true,arrival:'gate',post:bigOne}),
        spawn('big-two',off(2300,300,1900),warship('big-two',{sectorGuard:true,toughness:WRECK,scriptedHullFloor:SHOWN}),{hostile:true,hold:true,arrival:'gate',post:wreckPath.start}),
        {type:'bombard',systemId:epsilon,portId:'station',group:'big-one',aim:[0,0,-1200]},grid('big-one'),
        craft('c1','nose',3600),craft('c2','tail',6000),craft('c3','arm',6600),craft('c4','spine',9000),flag('ch5.liftNine',true),
        spawn('escort',off(1300,250,1900),{hullId:'gallery-scout',name:'Alien fighter',role:'attacker',count:2},{hostile:true,awake:true,attackPattern:'intercept'}),
        starfuries('hull-wing',{attackGroup:'escort'})],
      hails:[here('through-gate',corwin,'They’re through the gate. Two warships, and boarding craft in front. One’s already on us, on the far side. Mr. Allan has it. He says he has it.')],
      events:[clamps(['c1','nose'],['c2','tail'],['c3','arm'],['c4','spine']),
        flying('drum',12,[mack,'They’ll go for the parts that don’t turn, Captain. Nose, tail and the docking arm. Try holding on to the drum and it’d throw you.']),
        flying('desk',23,[mack,'Maintenance desk, this is Mack. Lift nine is stuck between floors, and there’s shooting on both of them. Desk. … Desk?']),
        flying('picked-up',33,[bo,'They’re all in the shelters, Mack. … Captain, are you still there? You don’t have to do anything. I just wanted somebody to know where we are.']),
        cue('cutting',{kind:'posted',group:'c1',seconds:1},[corwin,'There’s one on the nose. It’s cutting. We make it half a minute to the inside. Slightly, uh, slightly over half.'],[],
          // One look at what a craft does to the hull. From farther off the flame is behind the aiming marks.
          {beat:{camera:'frame',focus:'c1',from:'side',seconds:3,line:null}}),
        cue('off',{kind:'down',group:'c1'},[corwin,'The nose is clear. Thank you. Please, uh, please don’t stop.']),
        flying('one-each',45,[lochley,'Captain, there’s one for my tail and one for my docking arm. I know you can’t be in both places. Pick one, and be quick about it.'],[],{when:not({any:[{groupDown:'c2'},{groupDown:'c3'}]})}),
        // With their own fighters gone, the Starfuries go for the warship.
        cue('wing-free',{kind:'down',group:'escort'},null,[{type:'retarget',group:'hull-wing',attackGroup:'big-one'}]),
        flying('star',57,null,[whiteStar('star',along(bigOne,[.7,.3,.5],900),'White Star')]),
        flying('star-one',57,[corwin,'A White Star, sir! One. Just the one. It says the others are behind it. I asked how far. It hasn’t said.'],[],{when:not(fliesOne)}),
        flying('star-another',57,[corwin,'A White Star, sir! Another one, I mean. Not the, uh, not the one we’ve got. It says the others are behind it.'],[],{when:fliesOne}),
        flying('underside',68,[corwin,'There’s one going in underneath us, by Brown Sector. I’m, uh, I’m sorry. There’s nobody else down there.'],[],{when:not({groupDown:'c4'})}),
        flying('let-in',80,[bo,'Mr. Allan sent us back here, and there’s people living here. Sixty, maybe. They’re sitting on the floor, and they moved up to make room. Nobody asked us who we were.']),
        flying('lunch',93,[mack,'They’re telepaths. One of them told me my lunch is safe. I never said I had a lunch.']),
        // She named the tail and the docking arm. This is for the captain who saved one of the two and lost the other.
        flying('slower',0,null,[],{when:{all:[seen('one-each'),{any:[{all:[seen('in-2'),not(seen('in-3')),{groupDown:'c3'}]},{all:[seen('in-3'),not(seen('in-2')),{groupDown:'c2'}]}]}]}}),
        then('picked','slower',4,[lochley,'That’s twenty of them on my decks. I told you to pick one, and you did. Now get me the next.']),
        through('in-1','c1','They’re through the nose! Everybody up there, now! Now!'),
        through('in-2','c2','Tail section! They’re in the tail! Seal it, seal it!'),
        through('in-3','c3','They’re coming down the arm! Get back from the door! Back!'),
        through('in-4','c4','Brown Sector! They’re cutting into Brown! Move, move!')],
      objective:{type:'all',objectives:['c1','c2','c3','c4'].map(down)},
      failWhen:overrun,onSuccess:'wreck',onFailure:'overrun'
    },
    overrun:standDown('Eighty','Captain Lochley: “There are eighty of them on my decks. Mr. Allan will throw them out. It’ll cost him people it didn’t have to, and I’m the one who writes to their families. Put down wherever there’s room, Captain.”',
      'The White Stars came in time, and security retook the corridors one at a time. Mack and Bo spent the night behind somebody else’s door. The list of the dead was longer than it should have been.'),
    wreck:{
      title:'Thirty windows',instruction:'Keep hitting the wrecked alien warship until it swings past the station’s windows.',music:'battle',
      text:'You can’t stop the wreck. Keep hitting it: each time something big gives way, it swings further off its line. Push it past the windows.',
      alert:'There are about sixty people behind those windows.',counter:{id:'windows',label:'Windows out of her path',total:30,from:0},stays:['big-one','star','hull-wing'],
      // `lit` stands from the start: a wreck that is destroyed before it lands has missed the windows too.
      enter:[flag('ch5.windows','lit'),lights('outer-lock-windows','on',{color:'warm'}),
        // A lone ship stands 35 m to the left of its point, so these are moved out beside the hull.
        ...wreckPath.landings.slice(0,3).map((point,i)=>spawn('cart',beside(point),{hullId:'cargo-crate',name:'Maintenance cart',role:'set-piece',invulnerable:true},{hostile:false,hold:true,...(i&&{join:true})})),
        ...[-25,25].map((z,i)=>spawn('bots',beside(along(redOne,[0,0,1],z)),{hullId:'cargo-crate',name:'Repair drone',role:'set-piece',invulnerable:true},{hostile:false,hold:true,...(i&&{join:true})}))],
      hails:[here('miss',lochley,'My guns have killed that ship and it’s still coming. It’ll land on the tail. I can’t stop it, and neither can you. Make it miss.')],
      events:[flying('falls',0,null,[{type:'cripple',group:'big-two',wreck:true,hullShown:SHOWN},{type:'release',groups:['big-two']},{type:'ceaseFire',groups:['big-one','big-two']},fall(0)]),
        flying('tanks',9,[corwin,'Keep hitting her, please. When something big breaks, she swings. It’s, uh, it’s not very much. It’s something.']),
        cue('kick-1',{kind:'hull',group:'big-two',fraction:SHOWN*.8},null,[fall(1),cleared],swing),
        flying('row',18,[bo,'There’s a big row of windows here, Captain, thirty of them. We’re behind them. So are all these people.'],[lights('outer-lock-lamp','flash',{times:3})]),
        cue('kick-2',{kind:'hull',group:'big-two',fraction:SHOWN*.6},[corwin,'She’s swinging! That’s ten windows now, not thirty. Ten. Please do that again.'],[fall(2),cleared],swing),
        flying('door',34,[mack,'There’s an inner door. Two tons, and the motor’s dead. I’ve got forty people pushing. If I stop talking, that’s why.'],[],{unless:'clear'}),
        cue('clear',{kind:'hull',group:'big-two',fraction:SHOWN*.4},[corwin,'All thirty clear! She’ll come down on Red One. There’s nobody in Red One. There’s, uh, there’s quite a lot of fuel.'],[fall(3),cleared],{unless:'struck',...swing}),
        cue('struck',{kind:'range',group:'big-two',of:'cart',distance:150},[bo,'The windows are gone. We got the door shut. Everybody’s on this side of it. I counted, and then Mack counted.'],
          [flag('ch5.windows','dark'),{type:'cripple',group:'big-two',fatal:true}],{unless:'clear',...taken}),
        cue('burns',{kind:'range',group:'big-two',of:'bots',distance:150},[mack,'Felt that one in my teeth. We’re all here. Red One’s burning, and I know exactly who they’ll send.'],[{type:'cripple',group:'big-two',fatal:true}],{following:'clear'})],
      // The mission goes on when she hits the windows, but nobody did it well.
      objective:{...down('big-two'),label:'Push the Alien warship off its line'},failWhen:dark,onSuccess:'runners',onFailure:'runners'
    },
    runners:{
      title:'Nobody goes home',instruction:'Stop both alien ships before the jumpgate. Take the scout first: it is faster.',music:'battle',
      text:'A scout and a boarding craft are running for the jumpgate. The scout is faster, so stop it first. Then disable the boarding craft.',
      alert:'One ship through the gate is enough to bring the whole fleet back.',stays:['star'],
      enter:[...[[900,350,500],[1300,150,-300],[700,-250,900],[1200,500,300]].map(([x,y,z],i)=>whiteStar('relief',bigOne.map((value,n)=>value+[x,y,z][n]),'White Star')).map((effect,i)=>i?{...effect,join:true}:effect),
        runner('r1',off(0,320,-590),65,{hullId:'gallery-scout',name:'Alien scout'}),runner('last',off(100,-330,-800),36,{hullId:'gallery-breacher',name:'Last boarding craft',boardingRetry:true,credits:PURSE,stock:0})],
      hails:[here('jump-points',corwin,'Jump points! Three. Four. They’re White Stars. They’re ours, sir, and the aliens are turning round.')],
      events:[{id:'windows-dark',after:1,trigger:{kind:'elapsed'},when:dark,effects:[lights('outer-lock-windows','off')]},// while the picture of them is still up
        flying('they-run',0,null,[{type:'release',groups:['r1','last']},{type:'release',groups:['big-one'],resume:true}]),
        flying('home',13,[lochley,'Two of them are running. If one gets home and says how close that was, the whole fleet comes. Nobody gets to that gate.']),
        flying('leader',22,[ranger,'We will finish the warship, Captain. The other two are yours. We are too far away.']),
        flying('finished',34,[ranger,'Their warship is destroyed, Captain. We are coming to you.'],[{type:'cripple',group:'big-one',fatal:true}],{when:{not:{groupDestroyed:'big-one'}}}),
        cue('metres',{kind:'range',group:'r1',of:'gate',distance:1200},[corwin,'The scout’s twelve hundred metres from the gate. Eleven hundred. I’m going to stop reading these out. A thousand.']),
        flying('look',50,[bo,'I can see all of them from here! Mack, come and look. … He says he can hear them fine.'],[],{when:lit}),
        flying('look-dark',50,[bo,'We can’t see out any more. Can you tell us what’s happening? Is it them? Is it the White Stars?'],[],{when:dark}),
        flying('piece',66,[corwin,'The slow one’s a boarding craft. It’s dragging something in its clamps. That’s, uh. Sir, that’s a piece of us.'])],
      objective:{type:'all',objectives:['r1','last'].map(down)},
      failWhen:{any:['r1','last'].map(gone)},
      // A pilot who shoots the last one to pieces has done what Lochley was going to ask.
      branches:[{when:{groupDestroyed:'last'},next:'home',effects:[flag('ch5.gallery','burned')]}],
      onSuccess:'adrift',onFailure:'reported'
    },
    reported:standDown('One got through','Captain Lochley: “One got through. There was a White Star coming the other way, so it’s dead. We were that close to having all of them back here, and I don’t like being that close to anything.”',
      'The last runner met a White Star on the far side of the gate. Nobody carried word of Babylon 5 home. It was not your doing.'),
    adrift:{
      title:'Four square metres',stays:['big-one','star','relief'],
      // Whoever stopped both runners quickly finds the White Stars done as well: nothing is left to fight here.
      enter:[{type:'cripple',group:'big-one',fatal:true}],
      text:'The White Stars have destroyed the alien warship. The last boarding craft turns slowly with its lights out. In its clamps is a torn square of Babylon 5’s hull.\n\nCaptain Lochley: “Destroy it, Captain. Right now that fleet has lost some ships and doesn’t know where or how. That’s the best defense I’ve got, and it lasts until something in there calls home.”\n\nBo, on the handset: “Doesn’t anybody want to know who they were?”',
      // What the two are talking about, seen before the answer.
      events:[{id:'plate-seen',after:0,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'last',from:'front',label:true,seconds:4,line:null}}],
      objective:{type:'choice',group:'last'},
      choices:[continueTo('burn','burn','Destroy it now, as Lochley asks','Earth +8. Nobody will ever know what was aboard.',{pull:'order',effects:[flag('ch5.gallery','burned'),...favour('earth')]}),
        continueTo('board','board','Board it first','About 250 cr of salvage, and any equipment you can unbolt. Lochley gives you five minutes, and she will remember it. Earth −3.',{pull:'ambition',
          effects:[flag('ch5.gallery','boarded'),...wronged('earth','You boarded the last alien ship after Captain Lochley told you to destroy it.')]})]
    },
    burn:{
      title:'Leave nothing',instruction:'Destroy the last boarding craft.',stays:['star','relief'],
      text:'Destroy the last boarding craft.',
      hails:[here('plate',mack,'That’s a hull plate in there. Four square metres. I’d have liked that back. Go ahead.')],
      objective:{type:'destroy',group:'last'},onSuccess:'home'
    },
    board:{
      title:'Five minutes',instruction:'Get within 150 m of the last boarding craft, match its speed and send your team across.',stays:['star','relief'],
      text:'Match speed with the last boarding craft, close to 150 m and send your team across.',
      hails:[here('five',lochley,'Five minutes. I heard what you said, I don’t agree with it, and I’m giving you five minutes. Then I fire.')],
      events:[flying('number',20,[mack,'While you’re in there, Captain. That plate in the clamps is ours. It has a number on the back.']),
        flying('alive',45,[bo,'Is anybody alive in there? I mean, if there is, Doc’s still got that room ready.'])],
      objective:{type:'board',group:'last'},
      timeout:300,clockLabel:'Lochley fires in',timeoutImpact:'Lochley’s five minutes are over, and your team never got across.',
      onSuccess:'clear',onFailure:'outOfTime',failureBranches:[{when:{groupDestroyed:'last'},next:'home',turn:true},{when:not({groupDestroyed:'last'}),next:'outOfTime',turn:true}]
    },
    clear:lochleyFires([here('scratched','Your boarding team','Two crew, both dead. Twenty empty bunks. Somebody’s scratched the station on the wall, and five more places under it. We don’t know any of them.')]),
    outOfTime:lochleyFires(),
    home:{
      title:'Plenty of room',instruction:'Dock at Babylon 5.',stays:['star','relief'],
      text:'Dock at Babylon 5.',
      enter:[{type:'cripple',group:'big-one',fatal:true}],
      // Said when the last one is destroyed, by whoever did it: true only then, and not under the question whether to destroy it.
      hails:[here('nobody',corwin,'That’s both of them. Nobody got out. I’d like to say that again, sir. Nobody got out.'),
        here('late',ranger,'Babylon 5, the warships are destroyed. We regret that we were late. Seven of your pilots did not wait for us, and we will learn their names.'),
        here('bays',corwin,'Come in whenever you like, Captain. Bay Eleven. We’ve, uh, we’ve got rather a lot of bays free.',{trigger:{kind:'port',portId:'station',distance:1500}})],
      objective:{type:'dock',systemId:epsilon,portId:'station'},onSuccess:'mess'
    },
    mess:{
      title:'Fifteen credits an ounce',at:at(epsilon,'station'),
      text:'The pail is where they left it. Mack and Bo sit down on your ramp, one on each side of it, and for a while nobody opens it.\n\nBo: “I was in Medlab, after. Doc’s got them in rows, under sheets. Ours, and then theirs. He goes along and closes their eyes. He’s doing it himself. He did theirs the same as ours.” He looks at his hands. “And in the middle of all that, on the stairs, Delenn stopped and asked what our names were. The President’s wife. Both of us. She waited till we told her.”\n\nMack doesn’t say anything about that. He lines up his spanners by size, and then he does it again.\n\nMack: “We’re up in Command with a mop. I hear Corwin tell her that not one of them got away. And I said it. Out loud, in front of the whole watch. I said, Captain, I’m glad you’re on our side.” He opens the pail. “She said thank you. I had more, but she’d said thank you, so I stopped.” He looks at the spoo. “This is fifteen credits an ounce now. It was ten on Tuesday.”\n\nBo has moved over to make room on the ramp. “We only ever see it through a window. What’s it look like, Captain? From out there?”',
      voices:[{speaker:'Mack',text:'All thirty still in. I went along and checked. They’re a hundred and ten kilos each, and I’m the one who carries them.',when:lit},
        {speaker:'Mack',text:'Thirty panes. We have eleven in stores. I’ll have the other nineteen cut by Friday, if I have to cut them myself.',when:dark},
        {speaker:'Captain Lochley, on the wall screen',text:'I told you to destroy that last ship, and you did it when I asked. I’ve had officers who could only manage half of that.',when:burned},
        {speaker:'Captain Lochley, on the wall screen',text:'No harm came of your going aboard that last ship, I’ll grant you that. I’d still told you to destroy it, Captain, and I still had to wait five minutes.',when:boarded}],
      objective:{type:'choice'},
      choices:[continueTo('done','success','Sit down and tell them','Mack passes you a fork.',{
        epilogue:'The fleet that came for Babylon 5 never came back, and nobody ever learned what it called itself. Seven pilots’ names went up on the wall in Blue Sector. Lift nine is still stuck between floors.'})]
    }
  }
};
