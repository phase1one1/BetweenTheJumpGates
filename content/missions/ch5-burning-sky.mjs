// Centauri Prime on the night the guard fleet is sent away (5.5, ch5-movements.mjs; the finale fires at the same planet, ch5-fall.mjs).
// approach -> lift -> landing. The fleets jump in behind the pilot, fly past, end two warships that stayed, stop two kilometres above the palace,
// turn their bows down and fire their own guns at it (`bombard` with `aims` and `nose`). Nothing here can stop them. The pilot's job is the six
// family ships that climb out of the city meanwhile: every shot comes from a ship, and every hit lands where it was aimed.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {palaceAimPoints} from '../../packages/sim/palace-site.mjs';
import {surfaceFrame} from '../../packages/sim/surface-points.mjs';
import {continueTo,flag,is,timed} from './ch5-shared.mjs';

const prime='centauri_prime',court=[-1844,1336,4487];
export const palacePort='centauri_prime-surface';
const {over,ground,up,east,north}=surfaceFrame(prime,court);// up is away from the planet there, not world Y
const fromGate=(across,up,along)=>landmarkPoint(prime,'gate',{across,up,along});
export const burningSky={systemId:prime,points:{marker:over(-700,1700,1900),fleet:fromGate(450,170,-1500),away:fromGate(1500,900,5200),
  // Out of the north behind the marker, and down past it on both sides.
  jump:[over(-1250,2550,3500),over(-650,2850,4000),over(-150,2450,3350),over(450,2750,3800)],drazi:[over(-1700,2250,3300),over(900,2200,3400)],
  // On station: the cruisers two kilometres up, no two at one height, and the Sun-Hawks under them, inside the reach of their short guns.
  posts:[over(-800,2050,500),over(-250,2250,950),over(260,1950,350),over(760,2200,820)],low:[over(-900,1080,260),over(620,1050,-420)],
  holdouts:[over(-650,1450,1500),over(350,1350,900)],drift:[over(-1000,1650,1900),over(100,1600,1300)],
  field:[over(-420,40,-260),over(-560,40,-420),over(-300,40,-480),over(-700,40,-240),over(-480,40,-620),over(-820,40,-460)],clear:[0,1,2,3,4,5].map(i=>over(-3000+(i%2)*260,2350+(i%3)*170,700+i*150)),climb:over(-1500,1150,150),
  wave:[over(-300,2350,3300),over(200,2350,3500)],ready:[over(150,1500,700),over(900,1650,350)]}};
const {points:sky}=burningSky;
const around=points=>points.map(([east,north])=>ground(east,north).map((value,i)=>value-court[i]));// as `aims` count them: from the berth
// Where the shots land, from the berth in the system's axes: the great dome, the harbour quarter and the east shore. These are the palace's own
// points. Each ship walks its fire a little way round them, `[east, north]`.
export const palacePoints=palaceAimPoints({x:court[0],y:court[1],z:court[2]}).map(({x,y,z})=>[x,y,z].map(value=>Math.round(value*10)/10));
const [dome,harbour,shore]=palacePoints,near=(point,e=0,n=0)=>point.map((value,i)=>value+east[i]*e+north[i]*n);
const palaceAims=[[dome,near(harbour,-60,40),near(dome,-70,-40),near(shore,50,30)],[near(shore,-40,-50),near(dome,60,-50),harbour,near(dome,10,-90)],
  [near(dome,20,-60),shore,near(harbour,40,-70),dome],[near(harbour,70,60),near(dome,-50,-80),near(shore,70,-40),near(dome,70,-20)]];
const lowAims=[[harbour,near(harbour,-90,-50),near(harbour,60,80)],[shore,near(shore,80,60),near(shore,-60,90)]];
const yards=[[1500,-900],[1750,-700],[1650,-1150]];// the shipyards, along the coast
const cruisers=['narn-1','narn-2','narn-3','narn-4'],hawks=['drazi-1','drazi-2'];
const canon=(group,position,hullId,name,faction,extra={})=>({type:'spawn',group,systemId:prime,position,ships:[{hullId,name,role:'set-piece',faction,invulnerable:true,...extra}],hostile:false,hold:true,arrival:'vortex',formation:'loose'});
const fire=(group,aims,extra={})=>({type:'bombard',systemId:prime,portId:palacePort,group,aims,nose:true,...extra});
/** The order every later step gives again, because a step ends the orders of the one before it. */
export const palaceUnderFire=[...cruisers.map((group,i)=>fire(group,palaceAims[i],{burn:1.8,delay:i*1.1})),...hawks.map((group,i)=>fire(group,lowAims[i],{delay:i*.8}))];
const yardsUnderFire=cruisers.map((group,i)=>fire(group,around(yards),{burn:1.8,delay:i*1.1}));
const wave=(group,index)=>({type:'spawn',group,systemId:prime,position:sky.wave[index],ships:[{hullId:'sun-hawk',name:'Drazi fighter',role:'attacker',faction:'drazi',tier:'veteran',count:3}],
  hostile:true,hold:true,hostileOnRelease:'protected',attackGroup:'families',arrival:'vortex',formation:'loose'});
const jumpIn=[canon('narn-1',sky.jump[0],'gquan','Narn cruiser G’Sorra','narn'),...[1,2,3].map(i=>canon(cruisers[i],sky.jump[i],'gquan','Narn heavy cruiser','narn')),
  ...hawks.map((group,i)=>canon(group,sky.drazi[i],'sun-hawk','Drazi Sun-Hawk','drazi',{count:2})),wave('fighters-1',0),wave('fighters-2',1)];
const underWay=[...cruisers.map((group,i)=>({type:'maneuver',group,destination:sky.posts[i],speed:200,within:60})),...hawks.map((group,i)=>({type:'maneuver',group,destination:sky.low[i],speed:200,within:60})),
  // Under way they fire on the two who stayed, and those two fire back.
  ...cruisers.map((group,i)=>({type:'bombard',systemId:prime,group,at:'holdout-'+(1+i%2),burn:1.2,delay:3+i*.7})),
  ...[1,2].map(i=>({type:'bombard',systemId:prime,group:'holdout-'+i,at:'narn-'+i,burn:1.2,delay:3}))];
const holdout=(index,extra={})=>({type:'spawn',group:'holdout-'+(index+1),systemId:prime,position:sky.holdouts[index],ships:[{hullId:'octurion',name:index?'Centauri battleship':'Centauri battleship, Captain Dessi',role:'support',faction:'centauri',killableBy:'story'}],
  hostile:false,hold:true,formation:'loose',...extra});
const familyShips=sky.field.map((position,index)=>({type:'spawn',group:'families',systemId:prime,position,ships:[{hullId:'cargo',name:'Centauri family ship',role:'freighter',faction:'centauri',canDisable:false}],hostile:false,hold:true,formation:'loose',
  route:{destination:sky.clear[index],speed:60,independent:true,departs:true},...(index&&{join:true})}));
const pair={type:'release',groups:['families'],count:2};

// The four cruisers with their bows down and what they are firing at, seen from beside them: they turn
// over, and the beams start three seconds in. Nobody shoots at the pilot yet.
const bowsDown=(id,position,radius,when)=>({id,after:32.5,trigger:{kind:'elapsed'},when,effects:[],beat:{camera:'frame',focus:'narn-1',with:['narn-2','narn-3','narn-4'],position,radius,from:north.map((value,i)=>Math.round((value+up[i]*.25)*100)/100),seconds:8}});
const say=(id,after,speaker,text,extra={})=>({...timed(id,after,prime,speaker,text),...extra});
const approachControl='Centauri Prime approach',nakesh='Warleader Na’Kesh, Narn cruiser G’Sorra',leader='Drazi fighter leader';
export const yardsSold=is('ch5.columnLog','nakesh');
export const familiesSaved=count=>is('ch5.families',count);

// `clears`: extra branches out of the landing (when, next, effects), then `next`.
export const skyNodes=(next,branches)=>({
  approach:{
    title:'Every door open',instruction:'Fly to Centauri Prime and take the marked approach above the palace.',
    text:'Fly to Centauri Prime, by Beta Hydri and Delta Pavonis, and go to the marked approach. Your ship sends Vir’s landing code.',
    enterOnArrival:prime,
    enter:[{type:'spawn',group:'guard-fleet',systemId:prime,position:sky.fleet,ships:[{hullId:'octurion',name:'Centauri battleship',role:'set-piece',faction:'centauri',count:3,invulnerable:true},{hullId:'vorchan',name:'Centauri warship',role:'set-piece',faction:'centauri',count:4,invulnerable:true}],
      hostile:false,formation:'loose',route:{destination:sky.away,speed:110,independent:true,departs:true}},holdout(0),holdout(1)],
    events:[say('lane',1,'Centauri fleet captain','Out of the lane, civilian. The Regent rules us until there is an emperor, and he has sent every ship to the border. An emergency. No one has told me what it is.'),
      // The marker is six seconds away for a fast ship: both lines have to start before that.
      say('doors',4,'Centauri fleet captain','All of us. That leaves nobody to guard the planet, not one ship. Who leaves a house with every door open?')],
    objective:{type:'travel',systemId:prime,position:sky.marker,radius:500,place:'Approach above the palace'},
    onSuccess:'lift'
  },
  lift:{
    title:'The family ships',music:'battle',instruction:'Stay with the family ships and shoot down the Drazi fighters that come for them.',
    text:'The Narn and the Drazi have come to burn the city, and nobody can stop their cruisers. Six family ships are climbing out of it with people aboard. Keep the Drazi fighters off them.',
    alert:'At least three of the six family ships must get away. Leave the cruisers alone: you can’t hurt them.',
    // A second try finds the two who stayed at their posts again.
    enter:[...[0,1].map(index=>holdout(index,{join:true,when:{groupDestroyed:'holdout-'+(index+1)}})),...familyShips],
    counter:{id:'families',label:'Family ships away',total:6,from:0,departures:{group:'families',each:1}},
    events:[
      say('code',1,approachControl,'Code accepted. That is Vir Cotto’s own. Captain, six family ships are waiting to leave the city, and our warships have all been sent away. Please, will you guard them?'),
      say('grid',8.5,approachControl,'How strange. The defence grid has just gone off. I didn’t do that. Did someone—'),
      {id:'fleets-early',after:4,trigger:{kind:'elapsed'},when:yardsSold,effects:jumpIn},
      {id:'fleets',after:7,trigger:{kind:'elapsed'},when:{not:yardsSold},effects:jumpIn},
      {id:'pair-1',after:25,trigger:{kind:'elapsed'},effects:[pair]},
      {id:'under-way',after:10,trigger:{kind:'elapsed'},effects:underWay},
      say('stayed',13,'Captain Dessi, Centauri battleship','We were ordered to the border with the others. Two of us could not do it. My crew’s children live under this ship.',{effects:[1,2].map(i=>({type:'maneuver',group:'holdout-'+i,destination:sky.drift[i-1],speed:35}))}),
      say('field',19,approachControl,'I am sending the family ships up now, two at a time. Stay close to them, please. They have no guns.'),
      say('quadrant',28,nakesh,'Centauri Prime. You gave our colony at Quadrant 14 no warning, and no time to run. We have had three years to learn how that is done.'),
      {id:'first-falls',after:22,trigger:{kind:'elapsed'},effects:[{type:'cripple',group:'holdout-1',by:'narn-1',fatal:true}]},
      {...say('dessi',1.5,approachControl,'Captain Dessi? … Captain Dessi, please answer. … He had four hundred people on that ship.'),following:'first-falls'},
      {id:'second-falls',after:28,trigger:{kind:'elapsed'},effects:[{type:'cripple',group:'holdout-2',by:'narn-3',fatal:true}]},
      {id:'yards',after:31,trigger:{kind:'elapsed'},when:yardsSold,effects:[...yardsUnderFire,...palaceUnderFire.slice(4)],hail:{speaker:nakesh,text:'The shipyards first. A captain once sold me a sensor log that shows the way to them. Wherever that captain is tonight, thank you.',systemId:prime}},
      {id:'then-the-palace',after:20,following:'yards',trigger:{kind:'elapsed'},effects:palaceUnderFire.slice(0,4)},
      {id:'guns-down',after:31,trigger:{kind:'elapsed'},when:{not:yardsSold},effects:palaceUnderFire},
      bowsDown('bows-down',court,350,{not:yardsSold}),bowsDown('bows-down-yards',ground(1650,-900).map(Math.round),300,yardsSold),
      // The first fighters wait until the cruisers have opened fire in front of the pilot.
      say('break-off',40,leader,'Ships are running. Nobody gave us time to run. After them!',{effects:[{type:'release',groups:['fighters-1']}]}),
      {id:'pair-2',after:39,trigger:{kind:'elapsed'},effects:[pair]},
      {id:'alight',after:38,trigger:{kind:'elapsed'},effects:[flag('ch5.palace','burning')]},
      say('straight-down',39.5,approachControl,'They’re firing on the palace. They’ve stopped right over it and they’re firing straight down. Captain, please, the ships. Somebody ought to get out.',{when:{not:yardsSold}}),
      {...say('straight-down-late',2,approachControl,'They’re firing on the palace now. They’ve stopped right over it and they’re firing straight down. Captain, please, the ships. Somebody ought to get out.'),following:'then-the-palace'},
      {id:'pair-3',after:53,trigger:{kind:'elapsed'},effects:[pair]},
      say('second-wave',67,leader,'Second flight, go! Leave the armed one. Take the slow ones!',{effects:[{type:'release',groups:['fighters-2']}]}),
      // The city calls while the palace burns: the flight down is too short for it, and docking clears the radio.
      say('lamps',78,'A voice on every channel','Is anybody there? This is the Street of Lamps. We have children here. Is there anybody at all?'),
      say('bridge',88,'Another voice','Third bridge. The third bridge is down. We can’t get across. Hello?'),
      {...say('first-lost',0,approachControl,'They’ve hit one of the family ships. She’s gone. There were ninety people on her. … Captain, please, stay with the others.'),trigger:{kind:'down',group:'families',losses:1}},
      {...say('third-lost',0,approachControl,'That’s three of them gone, Captain. Three! Please don’t let them take another one.'),trigger:{kind:'down',group:'families',losses:3}},
      {id:'lost',after:0,trigger:{kind:'down',group:'families',losses:4},effects:[]},
      {id:'over',after:1,trigger:{kind:'fleetClear',group:'families'},effects:[]}],
    objective:{type:'wait',seconds:0,noHold:true,label:'Keep the fighters off the family ships',systemId:prime,position:sky.climb,radius:1200,until:{all:[{eventFired:'over'},{counter:{id:'families',atLeast:3}}]}},
    failWhen:{eventFired:'lost'},
    branches:[6,5,4,3].map(count=>({when:{counter:{id:'families',atLeast:count}},next:'landing',effects:[flag('ch5.families',count)]})),
    onSuccess:'landing',onFailure:'taken'
  },
  taken:{
    title:'Four ships',
    enter:palaceUnderFire,
    hails:[{id:'fourth-lost',speaker:approachControl,text:'That’s four ships gone. They had families aboard, every one of them. … I’m going to read out the ships’ names now. Somebody ought to.',systemId:prime,urgent:true,trigger:{kind:'presence'}}],
    text:'Four of the six family ships are gone. The approach controller reads the ships’ names over the open channel, because somebody ought to, and then she stops.',
    objective:{type:'choice'},
    choices:[continueTo('report','failure','Tell Vir','No fee.',{epilogue:'The President believes Franklin, six hours too late. Most of the family ships never left Centauri Prime. The city burned that night, and Vir’s message was still in your hold.'})]
  },
  landing:{
    title:'Land at the palace',music:'silent',instruction:'Land at the palace court with Vir’s message, down beside the beams.',
    text:'The cruisers are still firing on the palace. Fly down beside the beams and land at the court with Vir’s message for Londo Mollari.',
    enter:[flag('ch5.palace','burning'),{type:'ceaseFire',groups:['fighters-1','fighters-2']},...palaceUnderFire,
      ...['fighters-1','fighters-2'].map((group,i)=>({type:'maneuver',group,destination:sky.wave[i],speed:160}))],
    events:[say('last-away',.5,approachControl,'That’s the last of the family ships, Captain. The ones that got through are away. They’re safe. … Thank you.'),
      say('children',7,nakesh,'Fighters, let the rest of them go. There are children in those ships. There were children at Quadrant 14, and nobody called anyone back. … I am calling you back.'),
      say('sixty',16,approachControl,'I have sixty calls. I’m one person. I’m answering them in order. Hello, Street of Lamps. Hello. I’m here.')],
    objective:{type:'deliver',cargo:'vir-message',systemId:prime,portId:palacePort},
    branches,onSuccess:next,onFailure:'grounded'
  },
  grounded:{
    title:'Glass on the deck',
    text:'Your ship comes down burning, and Vir’s crystal is glass on the deck. Somebody pulls you out and puts you on one of the last ships to leave.',
    objective:{type:'choice'},
    choices:[continueTo('report','failure','Tell Vir','No fee.',{epilogue:'The raider was caught, and Franklin went home with what he had seen. Vir’s message never reached Londo Mollari. Centauri Prime burned that night with nobody to tell it why.'})]
  }
});
