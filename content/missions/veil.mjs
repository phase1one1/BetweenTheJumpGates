// 5.2 The Lady in the Veil (chapter 5, 2262): the season's stealth flight (design card docs/missions/ch5/ch5-veil.md).
//
// Canon (A Tragedy of Telepaths): Londo and G'Kar walk Na'Toth out of the palace dressed as a Centauri lady and put her on a ship bound for
// Babylon 5. The captain is that ship. She gets out whatever the pilot does; the fee and the sensor log depend on nobody having noticed.
//
// The flying is one rule, `cover` on the smuggle objective (packages/sim/mission-cover.mjs): the guard cutters cannot see a ship that keeps
// close beneath a battleship, and twice they fly the length of her with their search lights lit (`sweeps`, mission-sweep.mjs). The column waits
// dark in the yards beside the palace from the first node (`hold`) and sails (`sail`) when the pilot lifts off, so it passes the court ten seconds later.
// Three short steps, about a minute from the pad to the gate: `column` (get beneath her), `beneath` (stay there), `run`.
// The question the mission leaves is who flies those ships. Nobody here answers it, and no line may say that they look empty: 5.3 shows that.
import {gateArrival,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour,smallFavour} from './standing.mjs';

const prime='centauri_prime',crossing='selari_crossing';
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:0,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=contactId=>({type:'contact',contactId,remember:'+'});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const is=(key,value)=>({flag:key,equals:value});
const present=(id,systemId,speaker,text)=>({id,speaker,text,systemId,trigger:{kind:'presence'}});
// Counted from lifting off, so a captain who lingers on the pad misses nothing.
const timed=(id,after,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed',since:'flight'},effects:[],hail:{speaker,text,systemId:prime},...extra});
// A line meant for the pilot wherever he has got to: a jump does not lose it.
const follows=(...args)=>{const event=timed(...args);return {...event,hail:{...event.hail,anywhere:true}};};

const guard='Lieutenant Drusil, Palace Guard',natoth='Na’Toth, passenger couch',nakesh='Captain Na’Kesh, Narn transport Kha’Mak';
// The yards lie beside the palace, on the side away from the gate. The column runs in past the landing court toward the gate, and turns away short of it.
export const veilColumn={systemId:prime,points:{yards:[-1650,1850,3900],heading:[4350,250,-1380],away:[-2600,2300,-9000],
  cutters:[900,600,2700],gate:gateArrival(prime),rendezvous:landmarkPoint(crossing,'gate',{across:200,up:60,along:2400})}};
const {points}=veilColumn,SPEED=80;// 100 m/s in flight (ship-speed.mjs)
// `departs` keeps them sailing when the pilot is far away (they slow for nobody). `behind`: how far astern of the leaders a group sails, as a share of the whole course.
const warship=(group,behind,ships)=>({type:'spawn',group,systemId:prime,position:points.yards.map((v,i)=>Math.round(v+(v-points.heading[i])*behind)),ships,hostile:false,hold:true,
  route:{destination:points.heading,speed:SPEED,independent:true,departs:true}});
// She crosses while the pilot holds beside the transport; then she is off the ship, so customs at Babylon 5 has nothing to find.
const crossover=text=>({title:'Hand her over',instruction:'Come alongside the Kha’Mak, slow down and hold there while Na’Toth crosses.',
  text:'The Narn transport Kha’Mak has its hatch open and its lights on. Come alongside, slow down and hold there while Na’Toth crosses.',
  hails:[present('unveiled',crossing,natoth,text)],objective:{type:'wait',seconds:10,systemId:crossing,position:points.rendezvous,radius:350,maxSpeed:60}});
const turnAway=(group,[dx,dy,dz])=>({type:'reroute',group,destination:[points.away[0]+dx,points.away[1]+dy,points.away[2]+dz],speed:SPEED});
// The whole column on its course at another speed.
const sail=speed=>['column','escorts'].map(group=>({type:'reroute',group,destination:points.heading,speed}));
const cutterRun={cargo:'lady',mustAvoidDetection:true,detectorGroup:'cutters',detectionRadius:500,pursueOnActivation:true,scannerLabel:'Palace Guard cutters',scanSeconds:8};
// Seconds the pilot has been beneath her: the search lights pass from 4 and from 12, she sails at 40 m/s from 8.5 to 18, so a pilot who
// only holds a course is out from under her when the second lights come, and the column turns away at 25.
const under={group:'column',within:120,below:true},TURN=25;

export const veilMissions=[{
  id:'ch5-veil',version:13,kind:'campaign',chapter:5,side:'none',// a secret: no navy sees whose errand it is
  canon:{event:'G’Kar finds his aide Na’Toth in a cell beneath the imperial palace, two years forgotten; Londo dresses her as a Centauri lady, plays the drunk and walks her to the cruiser for Babylon 5, and a Narn transport meets her on the way',episode:'A Tragedy of Telepaths',year:2262},
  title:'5.2 · The Lady in the Veil',
  contact:{name:'Vir Cotto',role:'Speaks for the Centauri Republic',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Vir Cotto',approach:'person'},
  premise:'Mollari, the Centauri ambassador for four years, is prime minister at home now, and his heart nearly killed him this year. Vir Cotto, his old aide, wants his medicine taken to the palace on Centauri Prime by somebody who won’t talk about it.',
  brief:{job:'Take a small case of medicine to the palace landing court on Centauri Prime. Land on the planet, not at the station above it.',
    success:'The night’s work at the palace is finished and the Palace Guard has no scan of your ship.',failure:'The Palace Guard finishes a scan of your ship, or you take too long on the way out.',
    risks:['cargo-inspection','time-pressure','lasting-choices','faction-standing'],recommend:'Any ship that turns well'},
  stakes:'A small delivery, and one evening at the palace. 1,000 cr for each eligible pilot if the evening goes unnoticed. If it doesn’t, 250 cr for the medicine.',
  // A save already past the next mission is not sent back for this one.
  requirements:{resolved:['ch5-tragedy'],when:{not:{any:[{resolved:'ch5-ragged-edge'},{resolved:'ch5-movements'}]}},minYear:2262,maxYear:2262},
  start:'errand',
  rewards:{credits:1000,failureCredits:250,poolFrom:'Vir, from the House stores',pool:[{outfit:'houseDrive',grade:'Unique',odds:30},{outfit:'mediumLauncher',grade:'Unique',odds:35},{outfit:'houseEmitter',grade:'Unique',odds:35}]},
  nodes:{
    errand:{
      title:'Something for his heart',at:at('epsilon','station'),
      departLine:'Vir follows you as far as the lift. “The court is on the planet. Down, not up. The lamps should be on. If they’re not on, um. They should be on.”',
      text:'Brown Sector is still closed off after the telepaths, and that is where everybody on the station is looking. Vir Cotto has asked you to come to the other end of it.\n\nVir was Londo Mollari’s aide for years. Now that Londo is away at the palace, Vir speaks for the Centauri on Babylon 5, and he still looks surprised when anyone listens. He shuts the office door, opens it to see whether anyone is outside, and shuts it again.\n\nVir: “Captain. Hi. You know Londo. Everybody knows Londo. He’s the prime minister now. And this year his heart stopped. It’s fine! It’s not fine. He says it’s fine.” He holds out a small lacquered case in both hands. “This is his medicine. If I send it by courier, somebody at court writes it down, and then they know he’s sick, and at that court you really don’t want them to know. So I thought, somebody who just lands, and hands it over, and doesn’t talk about it. And this week nobody’s looking at me. Would you? Please?”',
      objective:{type:'choice'},
      choices:[continueTo('take','approach','Take the medicine','Fly to Centauri Prime and land at the palace.',{effects:[cargo('medicine','Lacquered medicine case')]})]
    },
    approach:{
      title:'Down to the palace',instruction:'Fly to Centauri Prime and land at the palace court on the planet.',
      text:'Take the medicine to Centauri Prime. Pass the station and land on the planet, at the palace landing court.',
      // The column is there from the start, dark and still in the yards beside the palace, so a captain who looks can wonder about it.
      enter:[warship('column',0,[{hullId:'octurion',name:'Centauri battleship',role:'set-piece',faction:'centauri',count:3,invulnerable:true,unlit:true,silent:true}]),
        warship('escorts',.16,[{hullId:'vorchan',name:'Centauri warship',role:'set-piece',faction:'centauri',count:4,invulnerable:true,unlit:true,silent:true}])],
      hails:[present('table','epsilon','Vir Cotto','Oh, and Captain? If he says he doesn’t need it, just, put it on a table. Where he can see it. And then don’t look at it. He’ll take it if nobody’s looking.'),
        present('lamps',prime,'Palace landing control','Vessel from Babylon 5, you are expected. Follow the beacon down to the court. The naval yards beyond the palace are closed. Do not go and look.'),
        {id:'yards',speaker:'Palace landing control',text:'Your course is good. If you see work lights in the yards, you did not see them. That’s not a threat. It’s what they told us, too.',systemId:prime,trigger:{kind:'proximity',group:'column',distance:1700}}],
      objective:{type:'deliver',cargo:'medicine',systemId:prime,portId:'centauri_prime-surface'},
      onSuccess:'ramp'
    },
    ramp:{
      title:'Three steps behind',at:at(prime,'centauri_prime-surface'),
      text:'The palace is all gold and lamplight, and somebody is coming down its long stair, singing badly.\n\nIt is Londo Mollari. He smells of wine, and his eyes are perfectly sober. A tall lady in a heavy veil has his hand, and he is telling the whole stair what a lucky woman she is. Three steps behind them walks G’Kar, who was the Narn ambassador on Babylon 5 before the Centauri took his world. Here, of all things, he is Londo’s bodyguard. He looks at the lamps, the guards and the sky. He does not look at the lady.\n\nLondo: “Captain! At last, someone who understands discretion!” The medicine case goes up his sleeve before you have finished holding it out. “This lady and I met only tonight, and already she finds me magnificent. She does not speak, she does not eat with strangers, and she has never been in a cell beneath my palace.”',
      voices:[{speaker:'Londo Mollari',text:'You sold me a flight recorder once, the one with the Narn guns on it. I said to myself, there is a pilot who can be bought. Good. Tonight, Captain, I am buying.',when:is('ch1.raiderLog','londo')},
        {speaker:'Londo Mollari',text:'I once offered you good money for a flight recorder, and you gave it to Mr. Garibaldi instead. It was very irritating at the time. Tonight I need someone exactly that irritating.',when:is('ch1.raiderLog','garibaldi')}],
      objective:{type:'choice'},
      choices:[continueTo('why','stair','Ask why he is telling you that','Londo looks up at the guards on the stair before he answers.')]
    },
    stair:{
      title:'Before the chorus',at:at(prime,'centauri_prime-surface'),
      departLine:'Behind you Londo throws out both arms and starts the second verse. Every guard on the stair is watching him, and nobody is watching your ramp.',
      text:'Londo: “Because if anyone asks, you will say you never heard it. Two years, Captain. Our late emperor, Cartagia, had her chained up because she did not amuse him. Then he died, and nobody may cancel an emperor’s order, so they went on feeding her and forgot who she was. Cruelty, at least, keeps a list.” A guard comes down one step. Londo sings a verse at him until he goes back up.\n\nG’Kar speaks to the lamps. “Her name is Na’Toth. She was my aide when I had an embassy, and I believed that she died when they bombed our world. Tonight I followed a plate of food, to learn who else in this palace was being fed so badly. If I look at her now, every man on that stair will know. So I am admiring the architecture.”\n\nLondo: “G’Kar and I sail for Babylon 5 tonight, and the whole court will swear that she sailed with me. But the Guard counts heads on a cruiser, so she goes with you. G’Kar’s people have a transport waiting at Delta Pavonis, one jump from here. Everything that lifts tonight is scanned. Do not be scanned, Captain. My thanks will be at Babylon 5, in credits, if nobody comes asking for her. Go. Before I reach the chorus.”',
      objective:{type:'choice'},
      choices:[continueTo('aboard','column','Take the lady aboard','Lift off, and don’t let the Palace Guard finish a scan.',{effects:[cargo('lady','A lady in a veil (passenger)',{contraband:true})]})]
    },
    column:{
      title:'The gate lane',instruction:'Get under the battleship, within 120 m of her hull.',
      text:'Two Palace Guard cutters are scanning everything that leaves. A column of battleships is sailing out past the palace with its lights out. Fly in beneath the first one, within 120 m of her hull: down there the cutters can’t tell you from her.',
      alert:'Hide beneath a battleship. A full scan takes 8 seconds, and going back into cover ends it.',
      enter:[{type:'spawn',group:'cutters',systemId:prime,position:points.cutters,ships:[{hullId:'sentri',name:'Palace Guard cutter',role:'customs-checkpoint',faction:'centauri',count:2,invulnerable:true}],hostile:false,formation:'line'}],
      hails:[present('name',prime,natoth,'I am Na’Toth, aide to G’Kar of Narn. Fly, Captain.')],
      events:[{id:'sail',after:1,trigger:{kind:'elapsed',since:'flight'},effects:[{type:'release',groups:['column','escorts'],unlit:true}]},
        timed('below',3,natoth,'Warships, from the yards, and not one of them shows a light. Go beneath the first. A guard watches the door of a house, Captain. He does not watch the cellar.'),
        timed('scans',14.5,guard,'All departures, this is the Palace Guard. We’re scanning everything that lifts tonight. Hold a steady course and it takes eight seconds. Nobody has to be late for anything.'),
        {id:'hidden',after:0,trigger:{kind:'covered',group:'column'},effects:[]}],
      objective:{type:'smuggle',...cutterRun,systemId:prime,until:{eventFired:'hidden'},cover:under},
      // Three minutes to lift off, then three from the moment the column sails. The scan is what hurries the pilot.
      timeout:180,clockFrom:'sail',onSuccess:'beneath',onFailure:'caught'
    },
    // The step ends when the column turns, wherever the pilot is; a pilot who drifts out has the scan to beat, not the clock.
    beneath:{
      title:'In the cellar',instruction:'Stay under her: fly at her speed and slow when she slows.',
      text:'The cutters have lost you. Stay beneath the battleship and match her speed: 100 m/s, and less when she slows. They will search along her hull with their lights, twice. Anything outside her shadow, they will see.',
      alert:'Stay beneath her while the search lights pass. In their light a scan takes 4 seconds.',
      hails:[present('hidden',prime,natoth,'He has lost us. Stay exactly here. When she slows, you slow.'),
        // Once he has asked the battleship instead (`hailing`), he does not ask the pilot too. While he talks to the pilot, nobody talks over him: the panel says her speed.
        {id:'insist',when:{not:{eventFired:'hailing'}},speaker:guard,text:'Vessel from the palace court, I have a passenger on my scope and none on my list. What is the lady’s name, please? I have to put something in the box.',systemId:prime,trigger:{kind:'scanning',group:'cutters',share:.4}}],
      events:[timed('lights',3.5,guard,'Cutter Two, lights on. Search along her hull. Not too near. The order says to keep away from that column. It doesn’t say why.'),
        {id:'sails-slow',after:8.5,trigger:{kind:'elapsed',since:'flight'},effects:sail(SPEED*.4)},
        timed('slows',8.5,natoth,'She is slowing. So must you.',{when:{not:{hailed:'insist'}}}),
        timed('hailing',11.5,guard,'Battleship on the gate lane, this is the Palace Guard. Is there a small vessel near your hull? … Sir? Anyone?',{when:{not:{hailed:'insist'}}}),
        {id:'speeds',after:18,trigger:{kind:'elapsed',since:'flight'},effects:sail(SPEED)},
        timed('silence',18.5,natoth,'They do not answer him. They do not speak to each other either, and your receiver has been open all this time.',{when:{not:{hailed:'insist'}}}),
        {id:'turn',after:TURN,trigger:{kind:'elapsed',since:'flight'},effects:[],
          hail:{speaker:natoth,text:'They are turning. Seven ships in the same breath, and I heard no order given. Run for the gate, Captain!',systemId:prime}}],
      objective:{type:'smuggle',...cutterRun,systemId:prime,until:{eventFired:'turn'},cover:{...under,sweeps:{at:[4,12],seconds:5}}},
      // The step ends by itself, so the clock on screen says how long to stay. The limit is for a carrier who has gone.
      timeout:60,clock:{seconds:TURN,label:'Stay hidden'},onSuccess:'run',onFailure:'caught'
    },
    run:{
      title:'Run for the gate',instruction:'Run for the gate, jump to Delta Pavonis and reach the Narn transport.',
      text:'The column has turned away, and your cover went with it. Take the helm yourself and jump to Delta Pavonis before the cutters finish a scan. It takes them 20 seconds on a ship that is running. A Narn transport is waiting there.',
      enter:[{type:'spawn',group:'transport',systemId:crossing,position:points.rendezvous,ships:[{hullId:'cargo',name:'Narn transport Kha’Mak',role:'set-piece',faction:'narn',invulnerable:true}],hostile:false},
        {type:'spawn',group:'fighters',systemId:crossing,position:points.rendezvous.map((v,i)=>v+[220,60,-160][i]),ships:[{hullId:'frazi',name:'Narn fighter',role:'support',faction:'narn',count:2,invulnerable:true}],hostile:false,formation:'line'}],
      hails:[{id:'last-chance',speaker:guard,text:'Captain, please. Cut your engines and give me one name. Any name. I’ll write it down, and we can all go home.',systemId:prime,trigger:{kind:'scanning',group:'cutters',share:.3}},
        present('welcome',crossing,nakesh,'Unknown vessel. I am Na’Kesh, captain of the Kha’Mak. A Centauri told me to be here, and I came only because G’Kar swore to it. If you carry what he says you carry, come alongside.')],
      // The column turns as one: the whole of it from above and behind, a second before the turn, and all of it before the cutters start after the pilot.
      events:[{id:'as-one',after:0,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'column',with:['escorts'],from:[-.42,.82,.37],seconds:5,line:null}},
        {id:'turns',after:1,trigger:{kind:'elapsed'},effects:[turnAway('column',[0,0,0]),turnAway('escorts',[900,300,0])]},
        timed('seen',7,guard,'There! That’s the vessel from the palace court. It was under the column the whole time. Cutter Two, with me!',{when:{not:{any:[{hailed:'insist'},{hailed:'last-chance'}]}}}),
        timed('chase',12,natoth,'Two behind us. Do not look at them, look at the gate. They were bred to chase people who look back.')],
      // The cutters were searching far astern: they need eight seconds to make out which ship to chase. A ship that runs is not on a steady course, so
      // the scan takes 20 seconds instead of 8. Traffic at the gate can hold a pilot for 37 seconds, and must not decide the mission.
      objective:{type:'smuggle',...cutterRun,pursueOnActivation:8,scanSeconds:20,systemId:crossing,position:points.rendezvous,radius:900},
      timeout:180,onSuccess:'across',onFailure:'caught'
    },
    across:{...crossover('So. I am out. For two years I planned what I would do to the first Centauri who opened that door. It was Mollari. I told him that I would kill him, and he gave me his hand and sang. I will need a new plan.'),stays:['transport','fighters'],onSuccess:'veil'},
    // The rest is the way home, so the lines are hung on the systems along it.
    veil:{
      title:'The veil',instruction:'Fly home to Babylon 5 and dock.',enter:[{type:'unload',id:'lady'},flag('ch5.veil','safe')],
      text:'The Narn transport has taken Na’Toth aboard and is carrying her on to the doctors at Babylon 5. Follow it home. Your sensor log ran the whole time you were beneath the column.',
      hails:[{id:'aboard',speaker:nakesh,text:'She is across, Captain. She walked, and she would not take my hand. She has asked for our course, our speed and the name of whoever trained my helmsman. We leave now, and she will be with the doctors before you are home.',systemId:crossing,trigger:{kind:'presence'}},
        present('candle','vesari_gate','G’Kar, by message','For two years I lit a candle for her, Captain, and all that time she was four floors below a kitchen. Mollari was afraid tonight, and he did it. I have looked for something wrong with that, and I cannot find it. I had grown used to hating a simpler man.'),
        present('quiet','epsilon','Vir Cotto','Captain! He took it. He complained the whole time, that’s how I know. And, um, a lieutenant of the Palace Guard called me. He has a ship with no scan and no name, and did I know whose it was? I said no. I think he was glad. So. How was the trip? Quiet?')],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      onSuccess:'log'
    },
    log:{
      title:'What your sensors saw',at:at('epsilon','station'),
      text:'The Kha’Mak came in ahead of you, and Na’Kesh is waiting at your berth. Na’Toth is with him, though she ought to be in Medlab. Without the veil she is a Narn woman in a Centauri court gown, a good deal too thin for it. She stands very straight.\n\nYour sensor log has all of it: seven warships that left the yards at night, answered nobody, and turned as one. Na’Kesh reads it over your shoulder without asking.\n\nNa’Kesh: “I have commanded a wing. Seven captains do not turn in one breath. Who is flying these?” Nobody has an answer for him. “My world is the next one along from theirs. We have a right to know what is being built next door. Three hundred, and I never say where I got it.”\n\nNa’Toth: “He will shout it from every wall on Narn. That may be wise. If you want it looked into quietly, G’Kar says the Minbari, Delenn, is the one to ask. She leads the Rangers. She will say nothing to anybody, and that may be wise too. I have been underground for two years, Captain. Do not ask me which.”',
      objective:{type:'choice'},
      choices:[
        {id:'delenn',label:'Send the log to Delenn and tell nobody else',pull:'order',consequence:'It proves nothing yet, but the Rangers will start to watch. The Narn are told nothing.',
          next:'success',effects:[flag('ch5.columnLog','delenn'),remember('canon_delenn'),...favour('ranger'),...smallFavour('minbari')],
          epilogue:'Na’Toth sleeps in Medlab with the door open, and nobody at the palace will say that a lady is missing. Delenn’s answer came within the hour: “This is not proof, Captain. It is a reason to look. I will send someone who knows how to look quietly.”'},
        {id:'nakesh',label:'Sell the log to Na’Kesh',pull:'ambition',consequence:'300 cr. Every Narn captain will know where those yards are. The Centauri will hear who told them.',
          next:'success',effects:[flag('ch5.columnLog','nakesh'),{type:'credits',amount:300},...favour('narn','centauri','The court heard that a Narn captain bought a log of its yards from you.')],
          epilogue:'Na’Toth sleeps in Medlab with the door open, and nobody at the palace will say that a lady is missing. Na’Kesh paid in full and left at speed. By morning the yards of Centauri Prime were marked on every Narn chart.'}]
    },
    caught:{
      title:'A respectable woman',instruction:'Jump to Delta Pavonis and fly to the Narn transport.',
      text:'The Guard has your ship on its record, and then the prime minister comes on the channel. The cutters are letting you go. Take your passenger to the Narn transport at Delta Pavonis.',
      enter:[flag('ch5.veil','caught'),
        {type:'spawn',group:'late-transport',systemId:crossing,position:points.rendezvous,ships:[{hullId:'cargo',name:'Narn transport Kha’Mak',role:'set-piece',faction:'narn',invulnerable:true}],hostile:false}],
      hails:[present('roar',prime,'Londo Mollari, open channel','Who is that? Who is chasing my lady? She is a respectable woman! More or less! Do you know who I am? I know who I am! You will turn that little boat around, or, Great Maker, I will come out there and sing to you!')],
      events:[timed('backoff',15,guard,'Prime Minister! Yes, Prime Minister. No, sir, please don’t sing. Vessel from the court, you’re free to go. I’m wiping this from my record, and I’m wiping it from yours.')],
      objective:{type:'travel',systemId:crossing,position:points.rendezvous,radius:900},
      onSuccess:'caughtAcross'
    },
    caughtAcross:{...crossover('I am out. Mollari made a fool of himself before his whole Guard so that I could leave. You flew badly, Captain. You also came for me. I know which of the two I will remember.'),stays:['late-transport'],onSuccess:'caughtVeil'},
    caughtVeil:{
      title:'The veil',instruction:'Fly home to Babylon 5 and dock.',enter:[{type:'unload',id:'lady'}],
      text:'The Narn transport has taken Na’Toth aboard and is carrying her on to the doctors at Babylon 5. Follow it home. The Guard wiped your sensor log when they let you go.',
      hails:[present('call','epsilon','Vir Cotto','Captain, I just had a very long call about you from the Palace Guard. I said you deliver medicine. That’s all I said. That’s, um, that’s all I know. Isn’t it?')],
      // Said once she is across: the way there can be shorter than her silence.
      events:[follows('dignity',4,'Na’Toth, aboard the Kha’Mak','He was not drunk. I held his hand the whole way down those stairs, and it was shaking. Fly on, Captain. I do not wish to owe him any more tonight.'),
        // On the quiet way home, where nothing cuts it off: this is why there is no fee.
        follows('fee',15,'Londo Mollari, closed channel','So. She is out, and that is the only thing that matters tonight. But by morning the whole court will ask why my lady left me for a cargo pilot. The fee was for nobody asking, Captain. You understand.')],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      onSuccess:'gossip'
    },
    gossip:{
      title:'Everybody asks after her',at:at('epsilon','station'),
      text:'Vir is waiting at your berth. The link on his hand chimes, and he turns it off, and it chimes again.\n\nVir: “That’s the court. They all want to know about the lady. Which province, who her mother was, whether he’s, um, serious.” He pays you for the medicine. Then he looks down the corridor toward Medlab. “I went to see her. I told her my name, and I thought she’d throw something. She looked at me for a really long time. She said G’Kar had told her about me.”\n\nHe lowers his voice. “Those warships you saw going out. I asked the court who’s commanding them. I just, I ask things now. Nobody would say. It got really quiet, and then somebody told me what a lovely evening it was.”',
      objective:{type:'choice'},
      choices:[continueTo('home','failure','Take the money for the medicine','250 cr. Londo pays nothing for an evening that people noticed.',{effects:[...smallFavour('narn')],
        epilogue:'Na’Toth sleeps in Medlab with the door open. The whole court is talking about the prime minister’s lady and the ship she left him for.'})]
    }
  }
}];
