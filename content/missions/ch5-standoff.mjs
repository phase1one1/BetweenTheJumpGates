// "Nobody fires" (5.6, ch5-fall.mjs): the Centauri fleet comes home to a burning city, and two lines of warships face each other over the wreckage.
// The flying is one rule, `standoff` (packages/sim/mission-standoff.mjs): ships about to fire wait while a pilot is in front of them.
// Nobody but the pilot can shoot here: every group holds its fire, and the ships that speak cannot be hurt. The pilot has to park against their guns,
// so they are `silent`: a bump costs them no stock line between their own. If the peace breaks, the exchange is staged.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {flag,is,timed} from './ch5-shared.mjs';

const prime='centauri_prime',place=(across,up,along)=>landmarkPoint(prime,'gate',{across,up,along});
const say=(id,after,speaker,text,extra={})=>({...timed(id,after,prime,speaker,text),...extra});
export const gap=place(-200,350,4600);
const warship=(group,position,hullId,name,faction,extra={})=>({type:'spawn',group,systemId:prime,position,ships:[{hullId,name,role:'support',faction,invulnerable:true,silent:true}],hostile:false,hold:true,formation:'loose',...extra});
const nakesh='Warleader Na’Kesh, Narn heavy cruiser G’Sorra',ghorvat='Warleader Ghorvat, Drazi Sun-Hawk',vorro='Captain Vorro, Centauri fleet',sheridan='Sheridan, fleet channel',londo='Londo Mollari, on every channel';
const homecoming=['vorro','home2','home3','home4'];
// A friend who lowers their guns first.
const eases=amount=>[{type:'standoff',change:-amount}];
const surrender='This is Londo Mollari, Prime Minister of the Centauri Republic. The Regent is dead, so the honour falls to me. … We surrender. Do you hear me, all of you? We surrender.';
const dark=group=>({type:'cripple',group,dark:true});
// The crewless line went dark by itself. These crews do it, and Vorro says so before the first of them does.
const standDown='Vorro to all ships. You heard the Prime Minister. Guns first, then engines, then lights. Every crew, with your own hands.';

// `clear`: effects that take the last of the battle away.
export const standoffNodes=(allies,next,clear=[])=>({
  standoff:{
    title:'Nobody fires',music:'tension',instruction:'Fly in front of any ship whose guns light up, and don’t fire.',
    text:'Every Centauri hull in orbit is dead. Now jump points are opening on the far side of the planet. It is the real Centauri fleet, with real crews, and it has come home to a burning city. Hold between the fleets and don’t fire. When a ship’s guns light, fly in front of them.',
    alert:'One shot starts the war again. If you fire, or the peace runs out, somebody will.',
    enter:[...clear,{type:'ceaseFire',groups:allies},
      warship('gsorra',place(-950,330,3650),'gquan','Narn heavy cruiser G’Sorra','narn',{faces:gap}),warship('ghorvat',place(650,330,3700),'sun-hawk','Drazi Sun-Hawk, Ghorvat','drazi',{faces:gap}),
      warship('seven',place(-150,430,3500),'white-star','White Star Seven','minbari',{faces:gap}),
      warship('vorro',place(0,360,5700),'octurion','Centauri battleship, Captain Vorro','centauri',{arrival:'vortex',faces:gap}),warship('home2',place(-620,320,5750),'vorchan','Centauri warship','centauri',{arrival:'vortex',faces:gap}),
      warship('home3',place(560,400,5800),'vorchan','Centauri warship','centauri',{arrival:'vortex',faces:gap}),warship('home4',place(-150,520,6200),'octurion','Centauri battleship','centauri',{arrival:'vortex',faces:gap})],
    // Three captains, in this order. A pilot who only waits in the gap keeps it quiet between them, and loses it at about 80 s; one who does nothing loses it at 60.
    standoff:{label:'Peace over the city',build:60,settle:6,ease:20,rest:20,stand:230,radius:260,fireJump:60,glow:12,hold:{position:gap,radius:800,falls:1},calls:[
      {group:'gsorra',target:'vorro',hail:{speaker:nakesh,text:'Move your ship, Captain.'}},
      {group:'ghorvat',target:'home3',hail:{speaker:ghorvat,text:'They fired on our freighters first. All this year, they have fired first! I will not sit here and permit them to fire last!'}},
      {group:'vorro',target:'gsorra',hail:{speaker:vorro,text:'My wife is under that smoke. Get out of my way.'}}]},
    events:[
      say('who-did-it',2,vorro,'This is Captain Vorro. I was sent to the border, and there was nothing at the border. I have come back to my own city, and it is on fire. Who did it?',{beat:{camera:'frame',focus:'vorro',with:['home2','home3','home4'],from:'front',seconds:5,line:null}}),
      say('hold',9,sheridan,'Everybody hold. Nobody fires. Captain, get between the Narn and the Centauri. They know your ship, and they won’t shoot through you. Keep your guns off.'),
      say('both-sides',17,nakesh,'Sheridan. When those crews have seen their city, they will not ask which of us burned it. Stand with us and live, or stand there and be shot by both sides.'),
      say('nineteen',0,nakesh,'… My gunner is nineteen. He asks me whether you are mad. I have told him to wait.',{when:{standoff:{calmed:1}}}),
      say('empty',38,sheridan,'Those raiders were empty, Warleader! There was nobody in them! You came all this way to get even with nobody, and now you want to start on the people who live here?'),
      say('green-ninth',0,'Green Ninth’s escort','Ghorvat. At Zagros this captain saved the freighter Green Ninth, with forty Drazi aboard. Put your guns down. I will not ask with my guns. I am asking with my mouth.',{when:{all:[{standoff:{calmed:2}},is('ch5.convoy','clean')]},effects:eases(20)}),
      say('small',0,ghorvat,'You are very small, and you are in my way. … I have told you to move. … Why do you not move?',{when:{all:[{standoff:{calmed:2}},{not:is('ch5.convoy','clean')}]}}),
      say('lamps',64,'Settled Account, House Senn','Vorro, this is the Settled Account. My crew are from the Street of Lamps. We are lowering our guns first, so that someone has.',{when:is('ch5.pod','varo'),effects:eases(20)}),
      say('conduct',66,vorro,'That small ship flies under our palace’s protection, and it came here with the Alliance. … Then what in the gods’ names is happening?',{when:is('ch5.conduct','court'),effects:eases(20)}),
      say('carried-home',68,'Captain Vessani, Centauri warship','I know that ship. When I was wounded at Delta Pavonis, that captain flew me home. All batteries, hold. … I said hold.',{when:is('ch5.gatePods','home'),effects:eases(20)}),
      say('eleven',68,'Drazi lifepod crew, now on the line','Drazi know this ship. At Delta Pavonis it took eleven of us out of a lifepod, and did not ask for money. We stop here.',{when:is('ch5.gatePods','medlab'),effects:eases(20)}),
      say('stand-in',66,'Ranger escort','Captain, I will stand where you cannot. Tell me which one frightens you.',{when:is('ch5.conduct','rangers'),
        effects:[...eases(20),{type:'maneuver',group:'wingmate',destination:place(-100,420,5300),speed:180}]}),
      say('her-name',0,vorro,'… My wife would have asked your name before she shouted at you. No. Don’t tell me. Only stay where you are.',{when:{standoff:{calmed:3}}}),
      {id:'settled',after:6,following:'her-name',trigger:{kind:'elapsed'},effects:[]}],
    objective:{type:'wait',seconds:0,until:{any:[{standoff:'broken'},{eventFired:'settled'}]}},
    branches:[{when:{standoff:'broken'},next:'exchange'}],
    onSuccess:'silence'
  },
  silence:{
    title:'Nobody fires',music:'silent',instruction:'Hold your fire while the fleets stand down.',
    text:'Every channel falls silent together, and one voice speaks. One after another, the Centauri crews put out their own lights.',
    // One ship at a time, from the back, the Centauri fleet puts its lights out. Vorro's is the last,
    // beside the pilot, and White Star Seven comes over to her with her guns shut.
    enter:[flag('ch5.standoff','held'),{type:'ceaseFire',groups:homecoming.concat('gsorra','ghorvat','seven')},{type:'maneuver',group:'seven',destination:place(-90,440,5420),speed:220}],
    // The shot begins on Vorro's order, so that every one of them is seen to go out.
    events:[say('surrender',1,londo,surrender),
      say('hands',7,vorro,standDown,{beat:{camera:'frame',focus:'vorro',with:['home2','home3','home4'],from:'front',seconds:6,line:null}}),
      {id:'dark-1',after:8.5,trigger:{kind:'elapsed'},effects:[dark('home4')]},
      ...['home3','home2','vorro'].map((group,index)=>({id:'dark-'+(index+2),after:9.5+1.25*index,trigger:{kind:'elapsed'},effects:[dark(group)]})),
      say('parking',13,sheridan,'All ships, stand down. It’s over. … Captain, that was the damnedest piece of parking I ever saw. Thank you.')],
    objective:{type:'wait',seconds:17},onSuccess:next
  },
  exchange:{
    title:'Somebody fired',music:'critical',instruction:'Hold your fire while the White Stars go to the burning ship.',
    text:'It lasts four seconds. White Star Seven is hit and drifts. The Centauri ship nearest to you burns, and the other White Stars fly past you to take her crew off. Don’t fire.',
    enter:[flag('ch5.standoff','fired'),{type:'cripple',group:'seven',by:'vorro',hullShown:.25},{type:'cripple',group:'home3',by:'gsorra',hullShown:.2},
      {type:'maneuver',group:'fleet',destination:place(500,420,5450),speed:220}],
    events:[say('cease',1,sheridan,'Cease fire! Cease fire, damn it!'),
      say('surrender',5,londo,surrender),
      say('hands',9.5,vorro,standDown),
      ...['home4','home2','vorro'].map((group,index)=>({id:'dark-'+(index+1),after:10.5+index,trigger:{kind:'elapsed'},effects:[dark(group)]})),
      say('over',13.5,sheridan,'All ships, stand down. It’s over. Somebody get a line on Seven. … Captain, stay close to me.')],
    objective:{type:'wait',seconds:17},onSuccess:next
  }
});
