// The breakers' yard at Zhabar (5.5, ch5-movements.mjs): the Drazi blow up the evidence one wreck at a time while the pilot flies down the row.
// yard (or service, with the rivet) -> aboard -> hunt. The wrecks break from inside (`scriptedStrike` internal), nearest the port first.
// Two ways to lose her: the row reaches her before the pilot does, or a demolition crew stays on her hull. Both end in `broken`.
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {continueTo,flag,is,timed} from './ch5-shared.mjs';

const zhabar='zhabar';
const spawn=(group,position,ships,extra={})=>({type:'spawn',group,systemId:zhabar,position,ships,hostile:false,...extra});
const cue=(id,trigger,speaker,text,extra={})=>({id,after:0,trigger,effects:[],hail:{speaker,text,systemId:zhabar},...extra});
const say=(id,after,speaker,text,extra={})=>({...timed(id,after,zhabar,speaker,text),...extra});
const flown={trigger:{kind:'elapsed',since:'flight'}};

// The yard begins more than a kilometre behind the port, away from the gate and the planet, so that the first wreck goes up in front of a pilot who has just launched. Two rows of dead ships lie nose to tail with a lane between
// them; Writ of Ash is moored past the last ship of the right-hand row.
const inRow=(side,place)=>[side*190,side>0?20:-20,-900-place*430];
export const breakersYard={systemId:zhabar,points:{writ:inRow(1,4.75),wing:[420,90,-3060],hawks:[-1100,300,-3800],beside:[60,-60,-2780],
  cutter:[1500,420,-1800],second:[-1700,520,-2000],clamp:[-20,0,-2860]}};
const {points:yard}=breakersYard;
// In the order in which they go. The first is the second of the left-hand row: it goes up ahead of a pilot who has just launched, not beside him.
const deadShips=[[-1,1],[1,1],[-1,2],[1,2],[-1,3],[1,3],[-1,0],[1,0],[-1,4],[-1,5]];
const moored=deadShips.map(([side,place],index)=>spawn('moored',inRow(side,place),[{hullId:'octurion',name:'Moored Centauri warship',role:'set-piece',faction:'centauri',invulnerable:true,unlit:true}],{hold:true,...(index&&{join:true})}));
// Everything in the yard, whichever way the pilot comes in: later steps name these groups.
const yardShips=[...moored,
  // Tough enough that a strong late ship needs about 40 s to stop her (owner 2026-12-25: his took 18 s).
  {type:'spawn',group:'writ',systemId:zhabar,position:yard.writ,ships:[{hullId:'vorchan',name:'Writ of Ash',role:'attacker',faction:'centauri',tier:'green',toughness:9,unlit:true}],
    route:{destination:gateStop(zhabar),speed:30,independent:true,gateDeparture:true,pace:true},hostile:true,hostileOnRelease:'protected',hold:true,formation:'loose'},
  {type:'spawn',group:'writ-wing',systemId:zhabar,position:yard.wing,ships:[{hullId:'sentri',name:'Crewless fighter',role:'attacker',count:2,faction:'centauri',tier:'green',unlit:true}],hostile:true,hostileOnRelease:'protected',hold:true,formation:'loose'}];
// The next wreck of the row goes up, a second after its charge.
const goes=(id,after,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[{type:'scriptedStrike',group:'moored',kind:'internal'}],...extra});
const lowEmber={id:'low-ember',speaker:'Your scanner',text:'The hull’s transponder is sending the name Low Ember. You found her drifting in 2258. Somebody has flown her name ever since.',systemId:zhabar,when:is('secret.ch1.lowEmber',true),trigger:{kind:'proximity',group:'writ',distance:600}};
const kind={visited:'service'},hurried={not:kind};// the doctor held the charges back, or nobody did
const cutter=(name,position,extra={})=>({type:'spawn',group:'cutters',systemId:zhabar,position,ships:[{hullId:'sun-hawk',name,role:'attacker',faction:'drazi',tier:'green'}],hostile:true,awake:true,post:yard.clamp,formation:'loose',...extra});
const crew='Drazi demolition captain',doctor='Drazi doctor, by radio';
const lost='The ship was destroyed before anyone else could look inside it. Franklin has written down what he saw. Nobody has to believe a doctor.';
export const nothingToShow=lost;
// What they carry when the ship is lost: nothing, if nobody got across to her. Once Franklin has cut the piece out, it lives only as long as she does.
const carried=[{when:is('ch5.piece','cut'),text:'The piece in Franklin’s coat died with the ship. He has written down what he saw. Nobody has to believe a doctor.'},
  {when:{not:{visited:'aboard'}},text:'The ship was destroyed before anyone could look inside it. Nobody has to believe a doctor.'}];
// That the raiders fly empty is known since 5.3; what is new here is the thing that flies them.
const nobodyThere='Garibaldi was right. There’s nobody aboard, not on any of them. But there’s something in the last one. It isn’t a person. I can hear it waiting.';

// `next`: the steps after the chase, once she is stopped.
export const yardNodes=(next,branches)=>({
  yard:{
    title:'The breakers’ yard',music:'battle',instruction:'Fly down the row to Writ of Ash and stop beside her before the explosions reach her.',
    text:'Ten dead Centauri warships lie in two rows behind the port, and the Drazi are blowing them up one after another. Writ of Ash is moored at the far end. Franklin and Lyta need you to stop beside her, so that they can cross over in their suits.',
    alert:'If nobody reaches Writ of Ash in time, she goes up with the rest.',
    enter:yardShips,
    hails:[lowEmber],
    events:[
      // The first five go just ahead of a fast ship coming down the lane; the rest while the doctors are aboard.
      goes('charge-1',.3,{...flown,hail:{speaker:'Zhabar traffic',text:'Yard is closed. Civilian ships, stay away from yard.',systemId:zhabar}}),
      ...[1.2,2.2,3.2,4.4].map((after,index)=>goes('charge-'+(index+2),after,flown)),
      say('drifting',3.5,'Franklin','Those are the ships! They told me there were only pieces. Captain, the last one in the row!',flown),
      say('nobody',10,'Lyta',nobodyThere,flown)],
    objective:{type:'wait',seconds:3,systemId:zhabar,position:yard.beside,radius:350,maxSpeed:80},
    timeout:75,clockFrom:'charge-1',clockLabel:'Charges reach her',onSuccess:'aboard',onFailure:'broken'
  },
  // The other way in (the rivet, from the gossip case It isn't them): the doctor holds the charges back, and only one crew comes.
  service:{
    title:'The road for the dead',music:'tension',instruction:'Follow the row of lamps down the yard and stop beside Writ of Ash.',
    text:'He looks at the rivet for a long time. He doesn’t touch it. “I was told that nobody outside had seen one,” the doctor says. “I have a card with a sentence on it. There is no sentence for this.” He takes a key from round his neck and puts it in his pocket. “They cannot begin without the key. I will be looking for it.”\n\nFollow the row of lamps down the yard to Writ of Ash.',
    enter:yardShips,
    hails:[lowEmber],
    events:[say('lamps',2,doctor,'Stay on the row of lamps. We light it for the dead. They have asked me for the key. I have said that I am looking for it.',flown),
      say('card',11,'Franklin','Ten ships, and hardly a mark on them. You found them drifting, with nobody aboard. And somebody handed you a card, and told you to say there were only pieces.',flown),
      say('washed',19,doctor,'I have washed my hands nine times today, Doctor, so that you would think I had seen bodies. There were never any bodies.',flown)],
    objective:{type:'wait',seconds:3,systemId:zhabar,position:yard.beside,radius:350,maxSpeed:80},
    onSuccess:'aboard'
  },
  aboard:{
    title:'The thing in the wall',music:'battle',instruction:'Shoot down the Drazi crews before they fix charges to Writ of Ash.',
    text:'Franklin and Lyta are aboard Writ of Ash, looking for whatever flies her. The Drazi are sending crews to blow her up. Keep them off until the two are back with you.',
    alert:'A crew that is left alone on her hull blows her up, and the proof goes with her.',
    enter:[flag('ch5.piece','none'),cutter('Drazi demolition cutter',yard.cutter)],
    events:[
      ...[1,4,7.5,11,15].map((after,index)=>goes('charge-'+(index+6),after,{when:hurried})),
      ...[12,15,18,21,24,27].map((after,index)=>goes('late-'+(index+1),after,{when:kind})),
      say('across',.3,'Franklin, suit radio','We’re out of the airlock and going across to her. Cover us, Captain!'),
      say('condemned',4,crew,'Civilian ship, stand away. That wreck is condemned. We were told that it is empty.',{when:hurried}),
      say('key',4,doctor,'They have found another key. I am sorry. I can only see one crew going out.',{when:kind}),
      say('wall',7.5,'Franklin, suit radio','We’re behind the bridge. There’s something in the wall. It’s wet, it goes all the way up, and it’s … Captain, it’s breathing. This thing’s alive!'),
      {id:'second',after:9,trigger:{kind:'elapsed'},when:hurried,effects:[cutter('Drazi demolition cutter',yard.second,{join:true})]},
      say('felt',15,'Lyta, suit radio','It felt me. It’s waiting to be told what to do, and it can hear that I’m not them. … Doctor. Cut faster.'),
      say('cut',21.5,'Franklin, suit radio','I’ve got a piece of it! It’s bleeding all over my coat. Lyta, out, out, go!',{effects:[flag('ch5.piece','cut')]}),
      say('out',26,'Lyta','We’re off her. We’re back with you. Captain, she’s waking up, and there’s nobody in there to wake.'),
      {id:'charges-fixed',after:0,trigger:{kind:'posted',group:'cutters',seconds:20},effects:[{type:'scriptedStrike',group:'writ',kind:'internal',seconds:3}],hail:{speaker:crew,text:'Charges are fixed. All ships, stand back.',systemId:zhabar}}],
    objective:{type:'all',objectives:[{type:'down',group:'cutters'},{type:'wait',seconds:26,label:'Franklin and Lyta are aboard'}]},
    failWhen:{groupDestroyed:'writ'},
    onSuccess:'hunt',onFailure:'broken'
  },
  hunt:{
    title:'Catch it, don’t kill it',music:'battle',instruction:'Disable Writ of Ash before she reaches the gate. Don’t destroy her.',
    text:'Writ of Ash has torn loose from her moorings with nobody aboard, and she is running for the gate. Stop her in one piece. The Drazi want her destroyed.',
    alert:'Do most of the damage yourself: then she stops in one piece. If the Drazi do most of it, she breaks up. You can’t hurt the two Drazi warships, so don’t waste a shot on them.',
    enter:[{type:'release',groups:['writ','writ-wing']},
      spawn('hawks',yard.hawks,[{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'support',faction:'drazi',count:2,invulnerable:true,noQuarter:true}],{attackGroup:'writ',formation:'loose'})],
    events:[say('property',3,'Drazi captain, Sun-Hawk','Civilian! Stand away from that ship! It is the property of the Drazi government, and you have not seen it!'),
      say('chairs',9,'Franklin','There’s nobody in it! You’ve gone to war with a lot of empty chairs! Captain, stop that ship, and don’t let him break it.'),
      say('silence',17,'Drazi captain, Sun-Hawk','For a hundred years the Centauri have taken our trade. Now no one will buy from them. No one! And it cost us only our silence. Would you give that back?'),
      cue('half',{kind:'hull',group:'writ',fraction:.6},'Lyta','He doesn’t want to stop her. He wants to break her up, so nobody can look inside. Captain, hit her engines before he does!'),
      cue('slowing',{kind:'hull',group:'writ',fraction:.32},'Franklin','She’s slowing! Ease off, ease off. This thing in my coat is still beating in time with her. If she dies before it can beat on its own, it dies, and all I’ve got is a dirty coat.'),
      cue('gate',{kind:'range',group:'writ',of:'gate',distance:1200},'Zhabar traffic','Ship at the gate is not answering. Ship at the gate is not even breathing.')],
    objective:{type:'disable',group:'writ'},
    failWhen:{any:[{groupExited:{group:'writ',kind:'gate'}},{groupDestroyed:'writ'}]},
    branches,onSuccess:next,onFailure:'escaped',failureBranches:[{when:{groupDestroyed:'writ'},next:'broken'}]
  },
  broken:{
    title:'An accident',
    text:'Writ of Ash comes apart in front of you. The Drazi captain sounds almost sorry. “An accident. In a war, there are accidents.”',
    objective:{type:'choice'},
    choices:[continueTo('report','failure','Fly them home','No fee.',{epilogue:lost,epilogues:carried})]
  },
  escaped:{
    title:'Talking to nobody',
    text:'Writ of Ash is through the gate with whatever was flying her. The last anyone saw of her, she was passing Mokafa with all her lights on, talking to nobody. By morning the yard is empty.',
    objective:{type:'choice'},
    choices:[continueTo('report','failure','Fly them home','No fee.',{epilogue:'The ship got away. The Drazi cleared the yard that night. Franklin still has the piece he cut out of her. Without the ship it came from, nobody has to believe a doctor. Vir is still asking for one body, and the war has not waited for him.'})]
  }
});
// The gate behind the pilot, once she is stopped: the groups that stand down.
export const yardStandsDown={type:'ceaseFire',groups:['hawks','cutters','writ-wing','moored']};
export const atTheGate=(across,up,along)=>landmarkPoint(zhabar,'gate',{across,up,along});
