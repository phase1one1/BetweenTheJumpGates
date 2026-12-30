// Two side missions over a planet's landing site (script docs/plans/scripts/ground-missions.md; cards docs/missions/ch3/side-kiln-street.md and
// docs/missions/ch4/side-yedor-roof.md).
//
// The roof in Yedor (chapter 4, 2261). Canon (Rumors, Bargains and Lies; Moments of Transition): the Minbari castes fight a civil war, and the
// capital burns. The house of healing, its people and the closed sky are original. Nobody says how the war will end.
// The mast on Kiln Street (chapter 3, 2260). Canon (The Long, Twilight Struggle; A Day in the Strife): Narn is occupied, and for each Centauri
// killed by a Narn five hundred Narns are executed. The mast, the street and its people are original.
//
// One fork each, over the place itself, order against ambition: whose turn it is on the lift, and whether to wait for the street to be emptied.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {surfaceFrame} from '../../packages/sim/surface-points.mjs';
import {buildingSpawns} from '../../packages/sim/ground-building.mjs';
import {smallFavour} from './standing.mjs';

const blue={systemId:'epsilon',portId:'station',zone:'blue'},deck={systemId:'epsilon',portId:'station'};
const flag=(key,value)=>({type:'flag',key,value}),is=(key,value)=>({flag:key,equals:value}),credits=amount=>({type:'credits',amount});
const burn=(portId,...ids)=>ids.map(districtId=>({type:'district',portId,districtId,state:'burning'}));
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const over=(systemId,portId)=>surfaceFrame(systemId,landmarkPoint(systemId,portId));
const clock=since=>(id,after,systemId,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed',...(since&&{since})},effects:[],hail:{speaker,text,systemId},...extra});
const held=clock('hold'),timed=clock(),flown=clock('flight');
const near=(id,group,distance,systemId,speaker,text)=>({id,speaker,text,systemId,trigger:{kind:'proximity',group,distance}});
const count=(id,amount)=>[{type:'count',id,amount}];

// ---- The roof in Yedor ---------------------------------------------------------------------------------------------------
const minbar='minbar',yedor=over(minbar,'minbar-surface'),hall={x:38,z:-216};// the house of healing (site-layouts.mjs)
const HOVER=110-landingHeight(minbar,'minbar-surface');// metres above the marker's own height that make 110 over the ground
function landingHeight(systemId,portId){const p=landmarkPoint(systemId,portId),g=surfaceFrame(systemId,p).ground(0,0);return Math.hypot(...p.map((value,axis)=>value-g[axis]));}
export const yedorRoof={systemId:minbar,points:{roof:yedor.over(hall.x,HOVER,hall.z),flyers:yedor.over(hall.x+900,900,hall.z-2600),away:yedor.over(-3000,2600,-2600)}};
const {roof,flyers,away}=yedorRoof.points,ROOF='side.yedorRoof',list=is(ROOF,'list'),quick=is(ROOF,'quick');
const shaal='Shaal, aboard',relenn='Relenn, house of healing',relennRoof='Relenn, on the roof',tavann='Tavann, on the roof',kovann='Kovann, warrior caste flight leader';
// The first ones come up: the roof and the people on it, seen with the ship above them. Looking along the site's own north keeps the horizon level.
const liftDown={beat:{camera:'frame',focus:'hall',from:yedor.north.map((value,axis)=>Math.round((value*.85+yedor.up[axis]*.5)*100)/100),withPilot:true,seconds:6,line:null}};
const people='yedor-people',aboard={id:'aboard',label:'People aboard',total:30,from:0};
const mend='Shaal: “The walls of the house of healing are standing. The roof is gone. When the fire is out, workers will begin to mend it. They will need medical supplies and circuit modules, and few ships will bring them. If you have some, you can land at the terrace in Yedor.”';
const hold=seconds=>({type:'wait',systemId:minbar,position:roof,radius:90,maxSpeed:60,seconds,place:'Over the house of healing'});

const yedorRoofMission={
  id:'side-yedor-roof',version:1,kind:'arc',chapter:4,
  canon:{event:'The warrior caste attacks the Minbari capital during the civil war',episode:'Moments of Transition',year:2261},
  title:'The roof in Yedor',
  side:'none',contact:{name:'Shaal',role:'Minbari maintenance worker',...deck},
  offer:{...blue,by:'Shaal',approach:'person'},
  premise:'The Minbari are fighting a civil war, and their capital, Yedor, is burning. Shaal used to look after the water pipes in a hospital there. Thirty people are trapped on its roof.',
  brief:{job:'Fly to Minbar, hold your ship over the hospital roof while people come aboard, and bring them to the Yedor Delegation Anchorage.',
    success:'The people you took aboard reach the anchorage.',failure:'You leave the roof before the lift is finished, or your ship is lost.',
    risks:['armed-opposition','lasting-choices','faction-standing'],recommend:'A ship that can take some damage'},
  stakes:'420 cr on success, from the healers’ order, and one thing from their stores. Your answer on the roof decides who comes up first, and what else you are given.',
  requirements:{resolved:['ch4-into-the-fire'],when:{not:{resolved:'ch4-endgame'}},access:{stationId:'epsilon',zone:'blue'},minYear:2261,maxYear:2261},
  start:'desk',
  rewards:{credits:420,failureCredits:0,poolFrom:'the healers’ order',pool:[{outfit:'latticeShield',grade:'Rare',odds:50},{outfit:'courierDrive',grade:'Rare',odds:50}]},
  nodes:{
    desk:{
      title:'The pipes in the house of healing',at:deck,
      departLine:'Shaal picks up her bag again. “The healers have wet blankets and one water tank up there, Captain. Please let us go now.”',
      text:'Shaal has her tool bag on her shoulder and her work gloves on.\n\nShaal: “My people are at war with each other, Captain. The warrior caste wants to rule Minbar, and it is driving the religious caste out of the capital, Yedor. Part of the city is burning.”\n\nShe puts the bag down. “There is a hospital in Yedor, the house of healing. I kept its water pipes for six years before I came here. The healer in charge, Relenn, has called me. The fire has reached the building, and the street doors are blocked. She has taken thirty people up to the roof. Nine of them cannot walk.”\n\n“It is a flat roof, but it will not bear the weight of a ship. You would have to stay in the air above it and let your cargo lift down. I can work the lift. I ask you to take me there.”',
      voices:[{speaker:'Shaal',text:'You carried my brother home when a warship stood in your way. I did not have to think for long about whom to ask.',when:is('side.body','rite')},
        {speaker:'Shaal',text:'You gave my brother to the warriors for a fee. I have not forgotten it. But you are a good pilot, and there are thirty people on that roof.',when:is('side.body','claim')}],
      objective:{type:'choice'},
      choices:[continueTo('go','down','Take Shaal to Yedor','Shaal comes aboard to work the lift. Minbar is reached through the jumpgate.')]
    },
    down:{
      title:'Over the city',music:'tension',
      instruction:'Jump to Minbar and fly down to the marker above the house of healing in Yedor.',
      text:'Jump to Minbar and fly down to Yedor, the capital. The marker is above the flat roof of the house of healing, the city’s hospital.',
      alert:'Thirty people are on the roof, and the building under them is on fire.',
      enter:[...burn('minbar-surface','healing','temple'),...buildingSpawns('hall','minbar-surface',[{name:'House of healing',x:hall.x,z:hall.z,up:15,hullId:'rescue-roof',invulnerable:true,faction:'minbari'}])],
      hails:[near('thirty','hall',3000,minbar,relenn,'This is Relenn, healer, on the roof of the house of healing. We see your lights. There are thirty of us. Please come down as close as you can. The blankets are drying out.'),
        near('stair-door','hall',500,minbar,'Tavann, house of healing','I am Tavann. I keep the doors here. I have shut the stair door and put wet cloth under it. The smoke is still coming through.')],
      events:[flown('tank',1,minbar,shaal,'Yedor is on the river, under the smoke. The house of healing is the long building with a flat roof. I know every pipe in it.')],
      objective:{type:'travel',systemId:minbar,position:roof,radius:160,place:'Over the house of healing'},
      onSuccess:'roof'
    },
    roof:{
      title:'Thirty people, one lift',stays:['hall'],
      text:'The roof is below you, in your landing lights. At one end is the water tank. At the other is the door to the stairs, with smoke coming out round its edges. The people stand close together between the two. Nine of them are lying on stretchers.\n\nRelenn: “I have a list. Those who cannot walk are first on it. A stretcher fills your lift, so they must come up one at a time.”\n\nTavann is at the stair door with his back against it. “Healer, there is no time for that. The stairs are burning. Take whoever can stand, four at a time, and let them carry the sick in their arms.”\n\nRelenn: “Dhalen cannot be carried in anyone’s arms. His back is broken. He has to lie flat, and so he would be left until the end.”\n\nShaal has her hand on the lift control. “I can do it either way, Captain. Tell me who is first.”',
      objective:{type:'choice',systemId:minbar},
      choices:[
        {id:'list',label:'Follow the healer’s list',pull:'order',consequence:'The nine who cannot walk come up first, one stretcher at a time. You hold for 80 seconds, long enough for the warrior caste to find you. The last people in the line may have to go down the burning stairs.',
          next:'holdList',effects:[flag(ROOF,'list'),...smallFavour('minbari')]},
        {id:'quick',label:'Take whoever can climb first',pull:'ambition',consequence:'Nearly everybody is out in under a minute. Dhalen, who has a broken back, has to wait until last, and there may be no time left for him. One family pays you 120 cr more.',
          next:'holdQuick',effects:[flag(ROOF,'quick'),credits(120)]}]
    },
    holdList:{
      title:'By the list',music:'tension',stays:['hall'],
      instruction:'Stay at the marker for 80 seconds. If you are attacked, fire back without leaving it.',
      text:'Hold your ship at the marker while Shaal brings the stretchers up. The lift stops if you drift away.',
      alert:'Do not leave the roof. There are people on the lift.',counter:aboard,
      events:[
        held('swing',1,minbar,shaal,'The lift is going down. It will swing if the ship moves, so please keep the ship as still as you can.'),
        held('dhalen',13,minbar,relennRoof,'Dhalen is first. He is a stonecutter with a broken back. Keep him flat, Shaal, and put something under his knees.',{...liftDown,effects:count('aboard',1)}),
        held('stairs',23,minbar,tavann,'The smoke at the stair door has turned black. I can hear the stairs cracking behind it.',{effects:count('aboard',2)}),
        held('four-up',33,minbar,relennRoof,'Four are up. The next is a warrior, a pilot with burned legs. Yes, we treat warriors here. Lift him gently.',{effects:count('aboard',1)}),
        held('flight',37,minbar,'','',{hail:undefined,effects:[{type:'spawn',group:'flyers',systemId:minbar,position:flyers,hostile:true,hold:true,hostileOnRelease:true,formation:'loose',
          ships:[{hullId:'nial',name:'Warrior caste flyer',role:'attacker',faction:'minbari',tier:'green',count:3}]}]}),
        held('closed-sky',42,minbar,kovann,'Ship over the house of healing. The warrior caste has closed the sky above Yedor. Leave it. The people below you may walk out by the north road. We will not harm them there.',{effects:count('aboard',2)}),
        held('handle',52,minbar,tavann,'The door handle has burned my hand through the glove. I am pushing a bed against the door.',{effects:count('aboard',1)}),
        held('engines',60,minbar,kovann,'You were told to leave. I do not fire on Minbari, and you have Minbari aboard, so I will fire only at your engines. Climb away and I will stop.',
          {effects:[...count('aboard',1),{type:'release',groups:['flyers']}]}),
        held('nine',69,minbar,shaal,'All nine stretchers are up. I am sending the lift down for the others now, four at a time.',{effects:count('aboard',1)}),
        held('back-stairs',77,minbar,tavann,'The fire is through the roof beside the water tank. The lift cannot reach us now. There are eight of us left. I know the back stairs. I will take them down.',{effects:count('aboard',13)})],
      objective:hold(80),timeout:230,timeoutImpact:'The roof falls in.',onSuccess:'home',onFailure:'lostRoof'
    },
    holdQuick:{
      title:'Whoever can climb',music:'tension',stays:['hall'],
      instruction:'Stay at the marker over the roof for 50 seconds while people come up.',
      text:'Hold your ship at the marker while Shaal brings people up, four at a time. The lift stops if you drift away.',
      alert:'Do not leave the roof. There are people on the lift.',counter:aboard,
      events:[
        held('rail',1,minbar,shaal,'The lift is going down. Four at a time, Tavann. Tell them to hold the rail with both hands.'),
        held('first-four',10,minbar,tavann,'The first four are on. The glassmaker has a sick child on each arm. Take it up!',{...liftDown,effects:count('aboard',4)}),
        held('stitches',19,minbar,relennRoof,'Careful with that woman, she has stitches. Dhalen, we have not forgotten you. You are last because you must lie flat.',{effects:count('aboard',8)}),
        held('door-burns',29,minbar,tavann,'The stair door is burning. I have let go of it. Everybody is at the lift now except Dhalen and the healer.',{effects:count('aboard',8)}),
        held('stretcher',38,minbar,shaal,'Twenty-eight are aboard. I am sending the stretcher down for Dhalen.',{effects:count('aboard',8)}),
        held('fallen',46,minbar,'Tavann, aboard','The roof has fallen in, at the end where Dhalen was. I have the healer. I pulled her onto the lift. I could not reach him.',{effects:count('aboard',1)})],
      objective:hold(50),timeout:170,timeoutImpact:'The roof falls in.',onSuccess:'home',onFailure:'lostRoof'
    },
    home:{
      title:'Up to the anchorage',stays:['flyers'],enter:[{type:'cargo',id:people,name:'People from the roof',quantity:0,lift:{systemId:minbar,position:roof,radius:300}}],
      instruction:'Leave the city and dock at the Yedor Delegation Anchorage, in orbit above Minbar.',
      text:'The lift is up and the hatch is shut. Take the people to the Yedor Delegation Anchorage, the civil station in orbit above Minbar, and dock.',
      alert:'The flyers will follow you until you are clear of the city.',alertWhen:list,
      events:[
        timed('twenty-two',5,minbar,'Relenn, aboard','I am aboard, with twelve who can walk and nine who cannot. Tavann has the other eight on the back stairs. Please go up, Captain.',{when:list}),
        timed('no-permission',8,minbar,kovann,'Ship leaving Yedor. The warrior caste has closed the sky above the city. You had no permission to land there. Do not come back today.',{when:quick}),
        timed('clear',18,minbar,kovann,'You have left the closed sky. My flight will not follow you. The people who came down the back stairs are on the north road. My warriors have given them water.',
          {when:list,effects:[{type:'ceaseFire',groups:['flyers']},{type:'maneuver',group:'flyers',destination:away,speed:160}]}),
        timed('beds',32,minbar,'Yedor Delegation Anchorage','This is the anchorage. We have beds ready in the dining hall, and healers at the dock. Come straight in. You do not need to ask for a berth.')],
      objective:{type:'deliver',cargo:people,systemId:minbar,portId:'minbar-port'},
      branches:[{when:list,next:'closeList'}],onSuccess:'closeQuick',onFailure:'lostClimb'
    },
    closeList:{
      title:'Twenty-two beds',at:{systemId:minbar,portId:'minbar-port'},
      departLine:'Relenn looks up from the last bed. “Dhalen wishes to know the name of your ship, Captain. He says that he will cut it into the new front step.”',
      text:'The anchorage has moved the tables out of its dining hall and put beds in. Relenn walks from one bed to the next with her list. She touches each hand before she marks the name.\n\nRelenn: “All nine who could not walk are here. Dhalen, the stonecutter, is awake and has asked for soup. Tavann has called me from the north road. Eight of them went down the back stairs, counting himself. Five came out. I have written down the names of the three who did not.”\n\nShaal has taken her gloves off. There is soot up to her elbows.\n\n'+mend,
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave them to rest','The healers’ order pays what it promised.',{epilogue:'Twenty-two people came up from the roof in Yedor, and every patient who could not walk is among them. Three who went down by the stairs were lost. The house of healing has no roof, and the workers need supplies to mend it.'})]
    },
    closeQuick:{
      title:'Twenty-nine beds',at:{systemId:minbar,portId:'minbar-port'},
      departLine:'Tavann is standing by the hatch with a bandaged hand. “I was the one who said to take the others first, Captain. I have told the healer so. I wanted to tell you as well.”',
      text:'The anchorage has moved the tables out of its dining hall and put thirty beds in, one for each name. Relenn is sitting on a bed that nobody needs, with her list on her knees.\n\nRelenn: “Dhalen was a stonecutter. He made the front steps of our house. I told him that he was last because he had to lie flat, and he said that he understood.” She folds the list. “There are twenty-nine people alive in this room. I know that too, Captain.”\n\nThe glassmaker, with a child asleep on his shoulder, says that you must keep the 120 credits. He will not take them back.\n\n'+mend,
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave them to rest','The healers’ order pays what it promised.',{epilogue:'Twenty-nine people came up from the roof in Yedor. Dhalen, a stonecutter with a broken back, was left until last and died there. The house of healing has no roof, and the workers need supplies to mend it.'})]
    },
    lostRoof:{
      title:'The roof fell',at:deck,requirePresence:true,
      text:'Shaal is back at work in Blue Sector, with a wall panel open in front of her. She has not started on the pipe behind it.\n\nShaal: “Relenn has called me. Nineteen of the thirty are alive. Most of them followed Tavann down the back stairs. The roof fell in on the others, and one of those was Dhalen, a stonecutter with a broken back.”\n\nShe picks up a wrench and looks at it. “The lift was working. The people were calm. We needed to stay longer, and we did not. I was on that ship too, Captain, so I say this of both of us.”\n\n“Relenn asks me to thank you for coming. She said that no other ship did.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Leave her to her work','No fee.',{epilogue:'The roof of the house of healing in Yedor fell in before everyone was off it. Nineteen of the thirty are alive.'})]
    },
    lostClimb:{
      title:'Short of the anchorage',at:deck,requirePresence:true,
      text:'Shaal has one arm in a sling. She has come to find you, and she stays standing.\n\nShaal: “The anchorage sent its tugs for us, Captain. They cut open your hold and took the people out. Four were dead. The healers have the others, and they will live.”\n\nShe waits until somebody has walked past. “I have asked myself whether they would have been safer on the north road. I do not know. The healers cannot pay you. They have spent what they had on the tugs.”\n\n“I must go back to work. There is a leak on level nine, and I can mend a leak with one hand.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Let her go','No fee.',{epilogue:'Your ship was lost above Yedor with the people from the roof aboard. Tugs from the anchorage reached them. Four had died.'})]
    }
  }
};

// ---- The mast on Kiln Street ---------------------------------------------------------------------------------------------
const narn='narn',city=over(narn,'narn-surface'),mast={x:352,z:120};
export const kilnStreet={systemId:narn,points:{marker:city.over(mast.x-230,150,mast.z-60),patrol:city.over(2600,1500,-2200),late:city.over(3800,2300,-3600),mast:city.ground(mast.x,mast.z).map((value,axis)=>value+city.up[axis]*23)}};
const {marker,patrol,late}=kilnStreet.points,STREET='side.kilnStreet',waited=is(STREET,'wait'),fired=is(STREET,'fire');
const taren='Ta’Ren, by relay',dranel='Dra’Nel, Kiln Street',noise='Radio, broken up';
const homes=[[-70,-28],[-70,40],[0,74],[70,40],[70,-28],[0,-68]].map(([x,z],index)=>({name:index===3?'The bakery on Kiln Street':'House on Kiln Street, number '+(index+1),x:mast.x+x,z:mast.z+z,up:5,hullId:'ground-house',faction:'narn'}));
const fighters=position=>({type:'spawn',group:'patrol',systemId:narn,position,hostile:true,hold:true,awake:true,attackPattern:'intercept',formation:'loose',
  ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',faction:'centauri',takeAlive:true,count:2}]});
const lamp=buildingSpawns('lamp','narn-surface',[{name:'Dra’Nel’s lamp',x:mast.x+70,z:mast.z+40,up:12.5,hullId:'roof-lamp',faction:'narn',invulnerable:true}]).map(effect=>({...effect,when:waited}));
const call=(id,after,speaker,text)=>{const event=timed(id,after,narn,speaker,text);return {...event,hail:{...event.hail,anywhere:true}};};
const listening='There are thirty Narns in the corridor, and one radio on a chair. A girl’s voice is reading names. Each time somebody knows one, a hand goes up, and Ta’Ren writes today’s date on his list.\n\n';

const kilnStreetMission={
  id:'side-kiln-street',version:1,kind:'arc',chapter:3,
  canon:{event:'The Centauri occupy Narn after its surrender',episode:'The Long, Twilight Struggle',year:2260},
  title:'The mast on Kiln Street',
  side:'none',contact:{name:'Ta’Ren',role:'Narn community elder',...deck},
  offer:{...blue,by:'Ta’Ren',approach:'person'},
  premise:'The Centauri occupy Narn. In the ruined capital they have built a mast that jams every radio, so nobody there can call for help. It stands in a street full of homes.',
  brief:{job:'Fly to Narn, destroy the jamming mast in the capital without hitting a house, and come back to Babylon 5.',success:'The mast is down, no home is hit, and you dock at Babylon 5.',
    failure:'You hit a home, or the garrison closes the sky before the mast is down.',risks:['armed-opposition','lasting-choices','faction-standing'],recommend:'A ship with guns you can aim well. Leave missiles alone near the houses'},
  stakes:'300 cr on success, collected by the Narns on Babylon 5, and one thing from the resistance. Your answer above the street decides whether the people in it are warned.',
  requirements:{resolved:['ch2-twilight'],when:{not:{resolved:'ch3-shadow-dancing'}},access:{stationId:'epsilon',zone:'blue'},minYear:2260,maxYear:2260},
  start:'desk',
  rewards:{credits:300,failureCredits:0,poolFrom:'the Narn resistance',pool:[{outfit:'precisionEmitter',grade:'Rare',odds:50},{outfit:'gimbalJets',grade:'Rare',odds:50}]},
  nodes:{
    desk:{
      title:'A list of old dates',at:deck,
      departLine:'Ta’Ren turns the list over so that the names are on top again. “G’Kar has asked me twice today whether I have found a pilot. Now I can tell him yes.”',
      text:'Ta’Ren has a list of names in front of him. Beside each one he has written a date, and all the dates are old.\n\nTa’Ren: “These are the families of Narns on this station. Since the Centauri conquered our world, they have jammed every radio in the capital. If a house falls or a child is sick, nobody there can call for help. Nobody here knows who is alive.”\n\nHe draws a street on the back of the list. “The jamming comes from one mast. They built it on Kiln Street, in the middle of the houses, so that no one would dare to shoot at it. At night it has no crew. That matters. For each Centauri that a Narn kills, they execute five hundred of us, and they begin with his family.”\n\n“So I cannot ask a Narn. I am asking you. Hit the mast. Do not hit a house.”',
      voices:[{speaker:'Ta’Ren',text:'Last year you boarded my people by the list I wrote. Some of their cousins live on Kiln Street.',when:is('ch2.berths','list')},
        {speaker:'Ta’Ren',text:'Dra’Nel is the warden of that street. She wants to empty the houses first, and she will light a lamp on the bakery roof when it is done. The resistance says: do not wait, a patrol flies over every hour.'}],
      objective:{type:'choice'},
      choices:[continueTo('go','down','Fly to Narn','The mast is in the lower town of the capital. Narn is reached through the jumpgate.')]
    },
    down:{
      title:'The lower town',music:'tension',enterOnArrival:narn,
      instruction:'Jump to Narn and fly down to the marker above Kiln Street, in the ruined capital.',
      text:'Jump to Narn and fly down to the capital. The marker is above Kiln Street in the lower town, a safe distance from the jamming mast.',
      alert:'Hold your fire. There are people in the houses all round the mast.',
      enter:[...buildingSpawns('homes','narn-surface',homes),...buildingSpawns('mast','narn-surface',[{name:'Centauri jamming mast',...mast,up:23,hullId:'signal-mast',faction:'centauri'}],{hostile:true})],
      hails:[near('eleven','mast',1800,narn,noise,'…Kiln Street… is anyone… (noise) …eleven still in their… (noise) …not yet, not… the lamp…'),
        near('hear-a-ship','mast',900,narn,noise,'(noise) …hear a ship… (noise)')],
      events:[flown('lose-me',1,narn,taren,'You will lose me when you go down, Captain. The mast drowns everything near the city. Look for a tall thin tower with a red light, and low roofs all round it.')],
      objective:{type:'travel',systemId:narn,position:marker,radius:180,place:'Above Kiln Street'},
      failWhen:{groupDamaged:'homes'},
      onSuccess:'street',onFailure:'lostHouse'
    },
    street:{
      title:'Before the shot',stays:['homes','mast'],alert:'Hold your fire. There are still people in the houses.',
      text:'The mast stands in a yard between low houses. It is a thin steel tower with a red light on top. There is nobody at the foot of it.\n\nThere are people in the houses. You can see a cooking fire through one window. A door opens, and a woman hurries an old man and two children across the street and down some cellar steps. Then she runs back for the next house. That must be Dra’Nel, the warden. She has done about half of the street.\n\nShe looks up at your ship and points to the bakery roof. The lamp there is not lit yet.\n\nYour radio gives you nothing but noise. The sky is empty for now. The next Centauri patrol cannot be far away.',
      objective:{type:'choice',systemId:narn},
      choices:[
        {id:'wait',label:'Wait for Dra’Nel’s lamp',pull:'order',consequence:'Everybody is in the cellars before you fire. It takes about 40 seconds, and the Centauri patrol will be in the air by then.',next:'lamp',effects:[flag(STREET,'wait'),...smallFavour('narn')]},
        {id:'fire',label:'Fire now',pull:'ambition',consequence:'The Centauri are taken by surprise, and their patrol is late. The resistance pays 120 cr more for that. The people still in their houses get no warning, and somebody may be hurt.',next:'mast',effects:[flag(STREET,'fire'),credits(120)]}]
    },
    lamp:{
      title:'The lamp',stays:['homes','mast'],
      instruction:'Hold your fire and stay at the marker for 40 seconds, until the lamp is lit.',
      text:'Hold your place and hold your fire. Dra’Nel is emptying the last houses. She will light a lamp on the bakery roof when the street is clear.',
      alert:'Two Centauri fighters are on your scanner, coming towards the city.',alertWhen:{eventFired:'patrol-up'},
      events:[held('patrol-up',26,narn,'','',{hail:undefined,effects:[fighters(patrol)]})],
      objective:{type:'wait',systemId:narn,position:marker,radius:200,seconds:40,place:'Above Kiln Street'},
      failWhen:{groupDamaged:'homes'},timeout:200,timeoutImpact:'The patrol finds you first.',
      onSuccess:'mast',onFailure:'lostShip',failureBranches:[{when:{groupDamaged:'homes'},next:'lostHouse'}]
    },
    mast:{
      title:'The mast',music:'battle',stays:['homes','mast','patrol'],
      instruction:'Destroy the jamming mast with your guns, and do not hit any of the houses around it.',
      text:'Shoot down the mast. Come in from above, so that a miss goes into the yard at its foot.',
      alert:'One hit on a house ends the mission.',enter:lamp,
      instructions:[{when:waited,text:'The lamp is lit. Destroy the jamming mast with your guns, and do not hit any house.'}],
      objective:{type:'destroy',group:'mast'},
      failWhen:{groupDamaged:'homes'},
      timeout:300,timeoutImpact:'The garrison closes the sky.',onSuccess:'voices',onFailure:'lostShip',failureBranches:[{when:{groupDamaged:'homes'},next:'lostHouse'}]
    },
    voices:{
      title:'The first voices',music:'battle',stays:['homes','lamp'],
      instruction:'Get clear of the two Centauri fighters, jump to Epsilon and dock at Babylon 5.',
      text:'The mast is down, and people in the city can use their radios again. Two Centauri fighters are coming up after you. Beat them, or get to the jumpgate before they stop you. Ta’Ren is waiting in Blue Sector.',
      events:[
        timed('street-clear',2,narn,dranel,'Kiln Street to the pilot. The mast is down and every house is standing. All my people are in the cellars, and nobody is hurt. Now go! There are two fighters behind you.',{when:waited,effects:[{type:'release',groups:['patrol']}]}),
        timed('no-warning',2,narn,dranel,'Kiln Street to the pilot. The mast is down. There were people in their beds! Every window is broken, and Ko’Vel has glass in his arm. I needed one more minute.',{when:fired}),
        timed('late-patrol',8,narn,'','',{when:fired,hail:undefined,effects:[{...fighters(late),hold:undefined}]}),
        timed('arrested',13,narn,'Centauri patrol leader','To the ship above the lower town. You have destroyed property of the Centauri Republic. Kindly land at once and be arrested, or I shall have the honour of shooting you down.'),
        call('fever',24,'Clinic under the market square','This is the clinic under the market square. Can anyone hear us? We have forty people with fever, and medicine for two days. Any ship that can hear this, please answer.'),
        call('ladder',36,'Tu’Kesh, Kiln Street','Is this working? This is Tu’Kesh, the baker! Somebody on this street borrowed my long ladder before the war. I need it back today. There is a mast lying across my yard!'),
        call('names',48,'Sha’Dal, Quarry Road','I am Sha’Dal, on Quarry Road. My mother says to read who is alive here, for anybody with family far away. Na’Rel. Ko’Dan and both his sons. My grandmother. Me.'),
        {id:'hear-the-city',after:1,trigger:{kind:'down',group:'patrol'},effects:[],hail:{speaker:taren,text:'Captain, I can hear the city! The whole corridor can hear it. Come home before they send more fighters.',systemId:narn}}],
      objective:{type:'dock',...deck,freshArrival:true},
      branches:[{when:waited,next:'closeWait'}],onSuccess:'closeFire'
    },
    closeWait:{
      title:'The dates',at:deck,
      departLine:'Ta’Ren holds up one finger without looking round, because the girl is still reading. “Quarry Road,” he says. “That is my sister’s street.”',
      text:listening+'Ta’Ren: “Nineteen so far. Yesterday I had none.” He does not stop writing. “Dra’Nel called. She wants you to know that she had every person on Kiln Street in a cellar before you fired, and that all of them walked out again. She says that you can wait when you are asked to. From her, that is praise.”\n\nHe puts the pen down at last. “The Centauri will build another mast. That will take them months. The clinic has already found a ship to bring medicine, because it could ask for one. We owe you for that, and we will pay what we owe.”',
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave them to listen','The Narns on Babylon 5 pay what they collected.',{epilogue:'The jamming mast on Kiln Street is down, and nobody in the street was hurt. For the first time since the surrender, families on Babylon 5 can hear who is alive in the capital of Narn.'})]
    },
    closeFire:{
      title:'The dates',at:deck,
      departLine:'Ta’Ren has gone back to his list. “Ko’Vel has a brother on this station,” he says. “I have to go and tell him now.”',
      text:listening+'Ta’Ren: “Nineteen so far. Yesterday I had none.” He holds out a credit chip. “This is from the resistance. The garrison was looking at the mast, and fourteen prisoners walked out of the food depot behind its back. That would not have happened if you had waited.”\n\nHe keeps hold of the chip a moment longer. “Dra’Nel called too. Ko’Vel may not get the use of his hand back. He is a potter. There were children under those windows, and she had not reached them yet. They are alive. She asked me to tell you how loud it was.”',
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave them to listen','The Narns on Babylon 5 pay what they collected.',{epilogue:'The jamming mast on Kiln Street is down, and fourteen prisoners escaped while the Centauri looked the other way. The people in the street had no warning, and a potter named Ko’Vel was badly cut by glass.'})]
    },
    lostHouse:{
      title:'A house on Kiln Street',at:deck,requirePresence:true,
      text:'Ta’Ren has the list in front of him. He has not written on it.\n\nTa’Ren: “You hit a house. Word came out with a freighter crew, because the radios are still jammed. Dra’Nel has dug two people out of it alive. She is still digging.”\n\nHe gets up, and he is taller than you remembered. “The Centauri are showing pictures of that house to the whole city. They say: this is what your friends in space do for you. I cannot answer them. I sent you.”\n\n“I will not shout at you. You went there when nobody else would. But I will not send you to that street again.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Leave him','No fee.',{epilogue:'Your fire hit a house on Kiln Street, and the jamming mast is still standing. The capital of Narn cannot call for help.'})]
    },
    lostShip:{
      title:'No word',at:deck,requirePresence:true,
      text:'Ta’Ren stands up when he sees you, and pushes his own chair across.\n\nTa’Ren: “You are alive. Good. Sit down. The mast is still there. I have listened all night, and there is nothing from the city but noise.”\n\nHe turns his list face down. “The Centauri have doubled the patrols over the lower town, so nobody can try again this month. Dra’Nel will have seen the fighters. She will have put the lamp away and sent everybody back to bed.”\n\n“That has happened to Narns before. We will look for another way. Drink something, Captain. You are shaking.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Rest a while','No fee.',{epilogue:'The jamming mast on Kiln Street is still standing, and the capital of Narn cannot call for help.'})]
    }
  }
};
export const groundMissions=[yedorRoofMission,kilnStreetMission];
