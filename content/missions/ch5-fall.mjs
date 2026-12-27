import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {surfaceFrame} from '../../packages/sim/surface-points.mjs';
import {familiesSaved,palacePort} from './ch5-burning-sky.mjs';
import {favour,reputation} from './standing.mjs';
import {coda} from './ch5-farewell.mjs';
import {standoffNodes} from './ch5-standoff.mjs';
import {flag,remember,credits,at,continueTo,is,timed,raiderShip,droneWing,darkShip,crippleAll} from './ch5-shared.mjs';

export const fallOrbit={systemId:'centauri_prime',points:{
  marker:landmarkPoint('centauri_prime','gate',{up:350,along:3000}),flagship:landmarkPoint('centauri_prime','gate',{across:200,up:350,along:2600}),
  fleet:landmarkPoint('centauri_prime','gate',{across:-300,up:400,along:3300}),bombardment:landmarkPoint('centauri_prime','gate',{across:-900,up:200,along:4400}),drazi:landmarkPoint('centauri_prime','gate',{across:-1500,up:150,along:4200}),
  // The enemy line rises 4 km or more beyond the marker, so the pilot sees it come (storyboard 2026-12-05: at 2.2 km they were in range, first contact at 1 s).
  crewless:landmarkPoint('centauri_prime','gate',{across:-500,up:500,along:6300}),raiders:landmarkPoint('centauri_prime','gate',{across:600,up:400,along:7900}),
  drones:landmarkPoint('centauri_prime','gate',{across:900,up:700,along:7300}),'drone-lead':landmarkPoint('centauri_prime','gate',{across:980,up:760,along:7300}),
  // The moon's shadow, 900 m off its surface; the later drone wings come out of the dark beside it ("wings from nothing").
  dark:[2980,3225,5850],wings:[3400,2700,5600],
  descent:landmarkPoint('centauri_prime','planet',{along:700})},
  // Where the capital burns: an island at the evening line, in plain sight of the fleet's marker.
  city:[.892,.452,.014]};

// ---------------- 5.6 The Fall of Centauri Prime (chapter and campaign finale) ----------------
// Why canon holds: the bombardment, the President's visit and arrest, the Regent's death, Londo's crowning and the withdrawal from the
// Alliance happen whatever the pilot does, and nobody knows where Delenn is until the Centauri say so in `descent`; a lost line lets canon happen without the pilot and still flies the coda. The dark ship
// always survives (it withdraws), so what steers Centauri Prime stays hidden. Exception to spec 3.1, canon ships, as in 4.2: the fleet, the
// bombardment ships and the crewless line are mortal and evenly matched; the President's flagship is invulnerable and covered by strain.
const canonFall=[flag('canon.centauriWithdrawn',true),flag('canon.londoEmperor',true)];
const darkArrives={type:'spawn',group:'dark',systemId:'centauri_prime',position:fallOrbit.points.dark,ships:darkShip(.45),hostile:true,attackGroup:'fleet',anchored:true,formation:'loose'};
const theSender={hail:{speaker:'Sheridan, fleet channel',text:'That’s no Centauri ship. When the Shadows left, they left servants behind. Delenn ran into a ship like that after the war. They’re the ones who sent these empty ships. All ships, fire on it. Everything you’ve got.',systemId:'centauri_prime'},beat:{camera:'frame',focus:'dark',from:'side',seconds:5,cue:'critical',line:null}};
const holdFire={speaker:'Sheridan, fleet channel',text:'Hold your fire. Hold your fire. Let ’em drift.',systemId:'centauri_prime'};
const crewlessGroups=['crewless','raiders','drones','drone-lead','drones2','drones3'];
// The city burns from the first step to the last. The Narn cruisers and the Drazi fire on it with their own guns (`bombard` with `aims`) until the
// crewless line comes up at them; from then on nobody fires at the ground again.
const cityBurns={type:'bodyStrike',systemId:'centauri_prime',kind:'burning',chargeSeconds:0,city:fallOrbit.city};
const court=[-1844,1336,4487],planet=[-2312,-1709,6868],{ground}=surfaceFrame('centauri_prime',planet.map((value,i)=>value+fallOrbit.city[i]*3800));
const aims=(...points)=>points.map(([east,north])=>ground(east,north).map((value,i)=>value-court[i]));// from the palace berth, as `aims` count
const fireOnTheCity=[['bombardment',aims([0,0],[90,-60],[-110,50],[40,130],[-60,-120]),{burn:1.8}],['drazi',aims([150,40],[-30,-150],[-140,-40]),{delay:1}]]
  .map(([group,points,extra])=>({type:'bombard',systemId:'centauri_prime',portId:'centauri_prime-surface',group,aims:points,nose:true,...extra}));
const yours=ship=>({...ship,sectorGuard:true});
const allies=['fleet','bombardment','drazi','wingmate','ninth','senn','watcher'];
// The Lady in the Veil (veil.mjs), whichever way it ended: the pilot has met Na’Kesh, and carried Londo’s medicine.
const metNaKesh=[is('ch5.veil','safe'),is('ch5.veil','caught')];
const calm=[reputation('narn',2),reputation('drazi',2),reputation('minbari',2)];
const fallHail=(id,after,speaker,text,extra={})=>({...timed(id,after,'centauri_prime',speaker,text),...extra});
export const fall={
  id:'ch5-fall',version:33,kind:'campaign',chapter:5,side:'minbari',
  canon:{event:'The Narn and Drazi bombard Centauri Prime after the raids; Sheridan goes to stop them while Delenn and Lennier are missing near the border; the Centauri fleet comes home, and Londo Mollari surrenders; Centauri ships have found Delenn; the Regent dies; Londo becomes Emperor and shuts Centauri Prime’s door on the Alliance; what steers the crewless ships stays hidden. Then G’Kar and Lyta leave, Garibaldi marries Lise and leaves for Mars, and Sheridan and Delenn leave for Minbar',
    episode:'The Fall of Centauri Prime; Objects in Motion; Objects at Rest',year:2262},
  title:'5.6 · The Fall of Centauri Prime',
  contact:{name:'John Sheridan',role:'Interstellar Alliance President',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'John Sheridan',approach:'person'},
  premise:'The Narn and the Drazi are bombing Centauri Prime. The President’s wife, Delenn, is missing somewhere near the border, and he has to go and stop a war instead of looking for her. He wants you with the fleet.',
  brief:{job:'Fly with the President’s fleet to Centauri Prime, stop whatever is attacking the fleet, and see the President’s ship down safely.',
    success:'Get the President’s ship to the descent corridor.',failure:'If the line breaks, return to Babylon 5 for reduced pay. The campaign continues.',
    risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'Three jumps to Centauri Prime, then home. Hold the line for 1,500 cr per eligible pilot and Narn, Drazi and Minbari regard. A broken line pays 500 cr. Both roads lead to a Minbari hull licence and one last choice.',
  requirements:{resolved:['ch5-movements'],minYear:2262,maxYear:2262},
  start:'muster',
  rewards:{credits:1500,failureCredits:0,licenses:[{vendor:'minbar',level:4}]},
  nodes:{
    muster:{
      title:'Six hours',at:at('epsilon','station'),
      departLine:'Sheridan is already folding the chart. “Docking bay in an hour, Captain. I’m not making it an order. I’m asking. Be there.”',
      text:'Sheridan has a star chart on the desk, held flat by a cold cup of coffee and a Minbari paperweight.\n\nSheridan: “Six hours. If I’d had something to show the Narn and the Drazi six hours ago, I could have stopped this with a phone call. I gave the Narn and the Drazi a direct order to stay put, and they’re down there flattening a city.” He puts a finger on the border and leaves it there. “Delenn was out here with Lennier. Their ship’s been missing for twelve hours. Every White Star I can spare is looking for my wife, and I’m not on any of them. I have to go and stop a war.” He takes the finger away. “You’ve seen those empty ships up close. I want you with me.”',
      voices:[{slot:'michael',speaker:'Sheridan',text:'Zack brought me your call the minute it came in, and I told the Narn and the Drazi there was nobody on those ships. They wanted proof they could see, and by then their fleets had left. … Michael’s staying here. You were right about his drinking, and Zack’s looking after him.',
          when:{all:[is('ch5.flask','told'),{any:[is('ch5.pod','inquiry'),is('ch5.pod','varo')]}]}},// the pilot got as far as the call in 5.5
        {slot:'michael',speaker:'Sheridan',text:'Michael’s staying here. You told us he was drinking again, and you were right to. Zack’s looking after him while I’m gone.',when:is('ch5.flask','told')},
        {slot:'michael',speaker:'Garibaldi',text:'I’ll be on the comm. Somebody’s got to mind the store.',when:is('ch5.flask','kept')},
        {slot:'pod',speaker:'Sheridan',text:'The inquiry looked at that thing you brought back. It’s alive, and it was flying the ship by itself. So if you meet more of those raiders out there, don’t wait for a crew to surrender. There isn’t one.',when:is('ch5.pod','inquiry')},
        {slot:'pod',speaker:'Sheridan',text:'Stephen told me what was flying that ship. Then he told me you’d sold it to Varo Senn. That was my proof, Captain. I could have shown it to the Narn. We’re going to talk about that when this is over. Right now I need every pilot I can get.',when:is('ch5.pod','varo')},
        {speaker:'Sheridan',text:'Delenn read the log you sent her, the one from the Centauri yards. She thought you were right to worry, so she sent a White Star to watch them. It’s still out there, and it’ll meet us at Centauri Prime.',when:is('ch5.columnLog','delenn')},
        {speaker:'Vir Cotto, by message',text:'People at court still ask Londo about the veiled lady you flew away with. He tells them she couldn’t stand his singing. He, uh, he said you’d know why that’s funny.',when:is('ch5.veil','caught')}],
      objective:{type:'choice'},
      choices:[continueTo('go','conduct','Go down to the docking bay','Your ship is fuelled. Someone is waiting beside it.')]
    },
    conduct:{
      title:'Whose colours',at:at('epsilon','station'),
      departLine:'The attaché bows exactly as far as courtesy requires. “The court will know your answer, Captain, whichever it is.”',
      text:'A Centauri in court colours is waiting at your ship, with a sealed packet and a courtier’s smile that doesn’t move.\n\nCourt attaché Teodor Mavelli: “Captain. The Regent, who rules until we have an emperor, guarantees safe passage over Centauri Prime to neutral captains. Fly under our conduct and our ships will know your hull as a friend’s. The court asks only that you tell the palace what you see up there. It pays its friends.” He names a small sum, and looks sorry about it.\n\nA Ranger, by message from the flagship: “Captain. Delenn leads the Rangers, and she is missing. Will you fly under our colours? We would be glad of one more.”',
      objective:{type:'choice'},
      choices:[
        {id:'rangers',label:'Fly with Delenn’s Rangers',pull:'order',consequence:'A Ranger White Star flies as your wingmate, and will stand where you can’t.',
          next:'approach',effects:[flag('ch5.conduct','rangers'),remember('canon_delenn'),...favour('ranger')]},
        {id:'court',label:'Take the court’s conduct and its fee',pull:'ambition',consequence:'You fly alone. If the Centauri fleet comes home, it will take your ship for a friend’s.',
          next:'approach',effects:[flag('ch5.conduct','court'),credits(150),...favour('centauri','ranger','Delenn’s Rangers saw whose papers you carried.')]}
      ]
    },
    approach:{
      title:'Centauri Prime',instruction:'Fly to Centauri Prime and join the President’s fleet at its marker.',
      text:'Three jumps to Centauri Prime, by Beta Hydri and Delta Pavonis. Fly to the fleet’s marker above the planet’s limb. The night side is full of small lights that should not be there.',
      enter:[
        // The President's White Star holds behind the line until the descent (released there; it waits at the corridor for the pilot and goes down to the palace court, its `returnPortId`, in `landing`)
        // at 150 m/s (120 before the ship speed scale): the speed of the fleet's slowest ships, the Narn heavy cruisers.
        {type:'spawn',group:'flagship',systemId:'centauri_prime',returnPortId:'centauri_prime-surface',position:fallOrbit.points.flagship,ships:[{hullId:'white-star',name:'White Star (the President)',role:'support',faction:'minbari',invulnerable:true}],
          route:{destination:fallOrbit.points.descent,speed:120,independent:true},hold:true,hostile:false,formation:'loose'},
        {type:'spawn',group:'fleet',systemId:'centauri_prime',position:fallOrbit.points.fleet,ships:[{hullId:'white-star',name:'White Star',role:'support',count:4,faction:'minbari',tier:'veteran'}],hostile:false,formation:'line'},
        // The Narn cruisers and the Drazi Sun-Hawks are mortal and in the battle (spec rule-5 exception; owner 2026-12-05).
        {type:'spawn',group:'bombardment',systemId:'centauri_prime',position:fallOrbit.points.bombardment,ships:[{hullId:'gquan',name:'Narn heavy cruiser',role:'support',count:2,faction:'narn',silent:true}],hostile:false,formation:'line'},
        {type:'spawn',group:'drazi',systemId:'centauri_prime',position:fallOrbit.points.drazi,ships:[{hullId:'sun-hawk',name:'Drazi Sun-Hawk',role:'support',count:2,faction:'drazi',silent:true}],hostile:false,formation:'line'},
        cityBurns,...fireOnTheCity,
        // Earned support: a Ranger wingmate (conduct), and Green Ninth's Drazi escort if the freighter came through Zagros whole.
        {type:'spawn',group:'wingmate',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:300,up:300,along:2900}),ships:[{hullId:'white-star',name:'Ranger escort',role:'support',faction:'minbari',tier:'veteran'}],hostile:false,defendGroup:'flagship',formation:'loose',when:is('ch5.conduct','rangers')},
        {type:'spawn',group:'ninth',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:-600,up:300,along:3100}),ships:[{hullId:'sun-hawk',name:'Green Ninth’s escort',role:'support',faction:'drazi',tier:'veteran'}],hostile:false,defendGroup:'bombardment',formation:'loose',when:is('ch5.convoy','clean')},
        // 5.5's pod fork. Sold to Varo: the crew his house hired with the money comes too. Given to the inquiry: see `one-channel` in `line`.
        {type:'spawn',group:'senn',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:650,up:320,along:3000}),ships:[{hullId:'vorchan',name:'House Senn warship Settled Account',role:'support',faction:'centauri',tier:'veteran'}],hostile:false,defendGroup:'flagship',formation:'loose',when:is('ch5.pod','varo')},
        // The White Star Delenn sent ahead to watch the shipyards, on the word of the pilot's log (The Lady in the Veil).
        {type:'spawn',group:'watcher',systemId:'centauri_prime',position:landmarkPoint('centauri_prime','gate',{across:950,up:340,along:2950}),ships:[{hullId:'white-star',name:'White Star Nine',role:'support',faction:'minbari',tier:'veteran'}],hostile:false,defendGroup:'fleet',formation:'loose',when:is('ch5.columnLog','delenn')}],
      hails:[{id:'delenn',speaker:'Sheridan, fleet channel',text:'Captain, I’ve asked the Narn and the Drazi to stop firing. I’ve asked nicely, and I’ve asked not so nicely. So we’re going to go and park in the middle, and I’ll ask again.',systemId:'centauri_prime',trigger:{kind:'presence'},inTurn:true},
        {id:'wingmate',speaker:'Ranger escort',text:'Captain, I am on your wing. Delenn would have ordered it. I did not wait to be asked.',systemId:'centauri_prime',when:is('ch5.conduct','rangers'),trigger:{kind:'presence'},inTurn:true},
        {id:'senn',speaker:'Settled Account, House Senn',text:'Hold your fire, Captain. This ship has a crew of sixty, all of them Centauri. Varo Senn hired us with the money from that thing you sold him. Our families are down there under the smoke. We fly with you.',systemId:'centauri_prime',when:is('ch5.pod','varo'),trigger:{kind:'presence'},inTurn:true},
        {id:'nakesh',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'Alliance fleet. We have waited a hundred years to fire on this world. We can wait for a President. Not for long.',systemId:'centauri_prime',when:{not:{any:[is('ch5.columnLog','nakesh'),...metNaKesh]}},trigger:{kind:'proximity',group:'bombardment',distance:4000},inTurn:true},
        {id:'nakesh-met',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'I know your ship. You brought Na’Toth out of that palace to my transport, when I was only a captain. Stand aside now. I say it as a friend.',systemId:'centauri_prime',when:{all:[{any:metNaKesh},{not:is('ch5.columnLog','nakesh')}]},trigger:{kind:'proximity',group:'bombardment',distance:4000},inTurn:true},
        {id:'nakesh-log',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'Captain. I know your voice, and I have the log you sold me on my table. We know where the shipyards are. We burned them first, before anything else. I thank you for that. Now stand aside.',systemId:'centauri_prime',when:is('ch5.columnLog','nakesh'),trigger:{kind:'proximity',group:'bombardment',distance:4000},inTurn:true},
        {id:'watcher',speaker:'White Star Nine',text:'White Star Nine, Captain. You sent Delenn a log of dark warships leaving the shipyards here. We have watched those yards for her ever since. I am glad to meet you.',systemId:'centauri_prime',when:is('ch5.columnLog','delenn'),trigger:{kind:'presence'},inTurn:true},
        {id:'vir',speaker:'Vir Cotto, by message from Babylon 5',text:'Captain, it’s Vir. I’m still on the station. I should be there. Please, tell the President that the people in the city didn’t do this. Most of them don’t even know what ‘this’ is.',systemId:'vesari_gate',trigger:{kind:'presence'}},
        // What the pilot did over the palace (5.5), and what is remembered of it.
        ...[[familiesSaved(6),'The six family ships that got out are here at Delta Pavonis, Captain. All six. People keep asking me which captain it was. I, um, I tell them.'],
          [{any:[familiesSaved(4),familiesSaved(5)]},'The family ships that got out are here at Delta Pavonis, Captain. They want to know when they can go home. I said soon. I don’t know why I said soon.'],
          [familiesSaved(3),'Three of the family ships got out, and they’re here at Delta Pavonis. They keep the other three berths empty, in case. Nobody has the heart to tell them. I, I’m going to have to.']]
          .map(([when,text],index)=>({id:'families-'+(index+1),speaker:'Vir Cotto, by message from Babylon 5',text,systemId:'selari_crossing',when,trigger:{kind:'presence'}})),
        {id:'vir-taste',speaker:'Vir Cotto, by message from Babylon 5',text:'Londo got the medicine, before they cut off the messages. He sent back a complaint about the taste. It was two pages long! That’s how I knew it was really him.',systemId:'selari_crossing',when:{any:metNaKesh},trigger:{kind:'presence'}}],
      // The battle waits until those who greet the pilot have had their say.
      objective:{type:'all',objectives:[{type:'travel',systemId:'centauri_prime',position:fallOrbit.points.marker,radius:1500},{type:'wait',seconds:1,until:{heardOut:true}}]},
      onSuccess:'line'
    },
    line:{
      title:'Nobody aboard',music:'battle',instruction:'Select a warship within 2.5 km, keep it ahead 6 seconds to mark it. Shoot the fighters.',
      text:'Centauri warships rise into the light. Their running lights are on and their channels are dead. Select a warship within 2.5 km and keep it ahead for six seconds to mark it for the fleet. Three fighters are going for the President’s ship. They slip every shot the fleet takes at them, so they are yours. Watch the moon.',
      alert:'Keep allied strength at 30% or higher. Keep fighters off the President’s White Star. If its strain meter fills, the line breaks.',
      enter:[flag('ch5.presidentCovered','clean'),flag('ch5.sender','hidden'),cityBurns,
        {type:'spawn',group:'crewless',systemId:'centauri_prime',position:fallOrbit.points.crewless,ships:[{hullId:'octurion',name:'Centauri warship',role:'attacker',count:2,faction:'centauri',tier:'standard'},raiderShip('Centauri warship',1)],hostile:true,attackGroup:'fleet',awake:true,anchored:true,formation:'line'},
        {type:'spawn',group:'raiders',systemId:'centauri_prime',position:fallOrbit.points.raiders,ships:[raiderShip('Centauri warship',2)],hostile:true,attackGroup:'bombardment',awake:true,formation:'line'},
        {type:'spawn',group:'drones',systemId:'centauri_prime',position:fallOrbit.points.drones,ships:droneWing('Crewless wing',2).map(yours),hostile:true,attackGroup:'flagship',awake:true,formation:'loose'},
        // The first wing goes for the President, and only the pilots can hurt it (sectorGuard): the fleet can't win this part for them.
        {type:'spawn',group:'drone-lead',systemId:'centauri_prime',position:fallOrbit.points['drone-lead'],ships:droneWing('Crewless wing leader',1).map(yours),hostile:true,attackGroup:'flagship',awake:true,formation:'loose'},
        {type:'retarget',group:'fleet',attackGroup:'crewless'},{type:'retarget',group:'bombardment',attackGroup:'raiders'}],
      battle:{allies,enemies:['crewless','raiders','drones','drone-lead','drones2','drones3','dark']},
      designation:{groups:['crewless','raiders','dark'],lockSeconds:6,holdSeconds:25,multiplier:1.6,shroudLock:1.5},
      ward:{group:'flagship',strain:5000},
      events:[fallHail('order',2,'Sheridan, fleet channel','All ships, this is Sheridan. Those aren’t Centauri crews. There’s nobody aboard. Fire at will, and protect the Narn and Drazi ships.'),
        {id:'unmasked',after:0,trigger:{kind:'designated',group:'dark'},effects:[flag('ch5.sender','seen')],...theSender},
        fallHail('mark',12,'White Star bridge, fleet channel','Captain, the President asks that you mark targets for the fleet. Watch the moon as well. Something is there, and our sensors cannot hold it.',{unless:'unmasked'}),
        // The inquiry took the courier's pod apart (5.5), so the first wing can be shut off once.
        fallHail('one-channel',32,'Lyta Alexander, by relay from Babylon 5','Captain, that thing you gave the inquiry takes its orders on one channel. I’m on that channel now, and I’m yelling. Watch their fighters.',{when:is('ch5.pod','inquiry'),effects:[{type:'cripple',group:'drones',hullShown:.25}]}),
        fallHail('channel-closed',7,'Lyta Alexander, by relay','It felt me. It has moved to another channel. I can’t do that twice.',{following:'one-channel'}),
        // The pilot's two jobs come one after the other. The next wing comes when the first is stopped, or after 70 s, and gives away the ship that sends them.
        {id:'long-wait',after:70,trigger:{kind:'elapsed'},effects:[]},
        fallHail('wave2',1,'Warleader Ghorvat, Drazi Sun-Hawk','More wings! From nothing! Who builds wings from nothing?',{when:{any:[{all:[{groupDown:'drones'},{groupDown:'drone-lead'}]},{eventFired:'long-wait'}]},
          effects:[{type:'spawn',group:'drones2',systemId:'centauri_prime',position:fallOrbit.points.wings,ships:droneWing('Crewless wing'),hostile:true,attackGroup:'flagship',awake:true,formation:'loose'}]}),
        fallHail('smear',7,'Your scanner','Unresolved contact in the moon’s shadow. Select it within 2.5 km and keep it ahead for nine seconds to unmask it.',{following:'wave2',
          effects:[darkArrives]}),
        // Another wing while the dark ship stays; never after it leaves.
        fallHail('wave3',70,'White Star bridge, fleet channel','Another wing, out of the moon’s shadow. Whatever is there is not tiring.',{following:'wave2',when:{not:{groupDeparted:'dark'}},
          effects:[{type:'spawn',group:'drones3',systemId:'centauri_prime',position:fallOrbit.points.wings,ships:droneWing('Crewless wing'),hostile:true,attackGroup:'fleet',awake:true,formation:'loose'}]}),
        // Gated on the White Star group itself (the weakest living hull), not on the whole allied side.
        fallHail('lost',0,'White Star bridge, fleet channel','White Star Seven is hit hard. Her Anla’shok are still firing.',{trigger:{kind:'hull',group:'fleet',fraction:.4}}),
        fallHail('bleeding',0,'Sheridan, fleet channel','Captain, we’re losing too many ships. Something behind that moon is running those raiders. Find it and hit it, now!',{when:{battleBelow:{side:'allies',fraction:.5}}}),
        fallHail('close',0,'White Star bridge, fleet channel','Captain, they are inside our guns. The President says to hold this course. Please get them off us.',{when:{wardStrained:{group:'flagship',fraction:.5}},effects:[flag('ch5.presidentCovered','close')]}),
        // Drive off the controller and the whole line dies at once (engine item C5), then the bombardment captains' cheers.
        {id:'fled',after:0,trigger:{kind:'departed',group:'dark'},effects:[flag('ch5.sender','gone'),...crippleAll(crewlessGroups),
          {type:'hailBurst',systemId:'centauri_prime',spacing:1.5,lines:[{speaker:'Narn heavy cruiser',text:'They’ve stopped!'},{speaker:'Drazi Sun-Hawk',text:'Dead! All dead! Nobody shot them!'},
            {speaker:'White Star Three',text:'Confirm, no power on any hull.'},{speaker:'Narn heavy cruiser',text:'What did that?'}]}],
          hail:holdFire,
          beat:{camera:'frame',focus:'crewless',seconds:6,cue:'triumph',line:null}}],
      objective:{type:'all',objectives:[{type:'down',group:'crewless'},{type:'down',group:'raiders'},{type:'down',group:'drones'},{type:'down',group:'drone-lead'}]},
      failWhen:{any:[{battleBelow:{side:'allies',fraction:.3}},{wardStrained:'flagship'}]},
      timeout:720,branches:[{when:is('ch5.sender','gone'),next:'standoff'}],onSuccess:'sender',onFailure:'broken'
    },
    // The line can fall before anybody has driven off the ship that runs it, or even seen it. Then it shows itself here, so everybody learns who sent them.
    sender:{
      title:'Nobody aboard',music:'battle',instruction:'Look toward the moon. The ship that sent the raiders is running.',
      text:'The raiders are finished. The ship that sent them has come out of the moon’s shadow, and it is running.',
      enter:[cityBurns,darkArrives,{type:'unmask',group:'dark'},{type:'retarget',group:'fleet',attackGroup:'dark'}],
      events:[{id:'shown',after:1,trigger:{kind:'elapsed'},when:{not:is('ch5.sender','seen')},effects:[],...theSender},
        {id:'runs',after:9,trigger:{kind:'elapsed'},effects:[{type:'jumpOut',group:'dark'}]},
        {id:'gone',after:0,trigger:{kind:'departed',group:'dark'},effects:crippleAll(['drones2','drones3']),hail:holdFire},
        {id:'quiet',after:4,following:'gone',trigger:{kind:'elapsed'},effects:[]},{id:'late',after:40,trigger:{kind:'elapsed'},effects:[]}],
      objective:{type:'wait',seconds:0,until:{any:[{eventFired:'quiet'},{eventFired:'late'}]}},
      onSuccess:'standoff'
    },
    // The enemy hulls are dead or gone before the fleets face each other.
    ...standoffNodes(allies,'descent',[cityBurns,{type:'ceaseFire',groups:crewlessGroups},{type:'jumpOut',group:'dark'}]),
    descent:{
      title:'The corridor',instruction:'Fly beside the President’s White Star to the descent corridor.',
      text:'It is over. The President’s White Star is moving toward the planet. Fly beside it to the descent corridor at the limb.',
      enter:[cityBurns,{type:'release',groups:['flagship']}],
      hails:[{id:'covered',speaker:'Your log',text:'The fighters came within a hundred metres of the President’s ship. Sheridan never mentioned it.',systemId:'centauri_prime',when:is('ch5.presidentCovered','close'),trigger:{kind:'presence'}}],
      events:[fallHail('nervous',3,'Sheridan, fleet channel','Londo’s people found her, Captain. Drifting out by the border, both of them alive. They towed her in, and she’s down there under all that smoke. Stay close. Let’s go get my wife.'),
        fallHail('nothing',12,'Warleader Na’Kesh, Narn heavy cruiser G’Sorra','Go down, President. We will still be here. We will be here doing nothing. It is harder than it looks.'),
        fallHail('corridor',20,'White Star bridge, fleet channel','Corridor in sight. Marked. The fleet will attend to the rest.')],
      objective:{type:'escort',group:'flagship',systemId:'centauri_prime',destination:fallOrbit.points.descent,radius:1200,minSurvivors:1},
      onSuccess:'landing'
    },
    // The pilot follows her down, so the crowning is a docked scene with room for its picture and its text, and a night can pass before it.
    landing:{
      title:'Down through the smoke',instruction:'Follow the President’s White Star down and land at the palace court.',
      text:'The President’s White Star is going down to the palace. Follow it through the smoke and land at the palace landing court.',
      enter:[cityBurns,{type:'release',groups:['flagship'],depart:true}],
      objective:{type:'dock',systemId:'centauri_prime',portId:palacePort},
      onSuccess:'crowning'
    },
    crowning:{
      title:'In white',at:at('centauri_prime',palacePort),speaker:{name:'Londo Mollari',role:'Emperor of the Centauri Republic',channel:'message'},
      text:'The next day, Sheridan comes back across the landing court with Delenn and Lennier beside him. The Regent is dead. The Alliance has already told Centauri Prime what it will have to pay for the war.\n\nEvery screen in the city shows the same thing: Londo Mollari, in the white that only an emperor wears. Babylon 5 let Vir Cotto go last night. He landed this morning, and Londo has made him ambassador. Over your comm he says that he, um, he hasn’t seen this speech. Nobody has.\n\nLondo: “People of the Republic! They came while you were sleeping, and they burned what your grandfathers built. They have since explained to me that it was a misunderstanding. They have also sent us the bill. Good! We will pay it, to the last coin, and then we will owe them nothing: not a word, not a favour, not an open door. We left their Alliance once. We will not trouble them again.” The pause is too long. He seems to be listening to something. “I had written something hopeful to say here,” he says. “That is all.”\n\nSheridan turns the sound off. “That’s not him,” he says. Delenn keeps looking at the screen. “It is him, John. That is what frightens me.”',
      enter:[...canonFall,{type:'jumpOut',group:'fleet',withGroups:['bombardment','drazi']}],
      voices:[{speaker:'Teodor Mavelli, court attaché',text:'Your fee, Captain, as agreed. The palace remembers its friends. It has asked me to say so twice.',when:is('ch5.conduct','court')}],
      objective:{type:'choice'},
      choices:[continueTo('home','months','Fly home','Back to Babylon 5.',{effects:[reputation('minbari',1)]})],
      // What the fleets think of the pilot follows the standoff.
      branches:[{when:is('ch5.standoff','held'),next:'months',effects:[...calm,reputation('centauri',4)]},{when:{not:is('ch5.standoff','fired')},next:'months',effects:calm}]
    },
    months:{
      title:'The way home',instruction:'Fly home and dock at Babylon 5.',
      text:'Centauri Prime is behind you. Fly home to Babylon 5 and dock.',
      voices:[{speaker:'Your log',text:'The line broke over Centauri Prime, and history went on without it. Nobody on the station says so to your face.',when:is('ch5.lineBroken',true)}],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},
      // A save that finished the campaign before this mission existed has already flown the coda (as 'Objects at Rest'): it ends here.
      branches:[{when:{any:[is('ch5.forward','who'),is('ch5.forward','want')]},next:'replayEnd'}],
      hails:[{id:'narn-home',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'My ships are going home, Captain. A hundred years we waited to see that world burn. I have seen it. I will not tell my sons it was a victory.',systemId:'selari_crossing',when:{not:is('ch5.standoff','held')},trigger:{kind:'presence'}},
        {id:'narn-home-held',speaker:'Warleader Na’Kesh, Narn heavy cruiser G’Sorra',text:'My ships are going home, Captain. A hundred years we waited to see that world burn. I have seen it. And I saw a small ship in front of my guns. I will tell my sons about that.',systemId:'selari_crossing',when:is('ch5.standoff','held'),trigger:{kind:'presence'}}],
      onSuccess:'departures'
    },
    replayEnd:{
      title:'You were there for that',at:at('epsilon','station'),
      text:'Months later, the station empties and the President leaves for Minbar. You were there for that already.',
      objective:{type:'choice'},
      // The pilot's own allies hold station over Centauri Prime while he flies home (a group a later step still names is not sent home), so they
      // don't queue at the gate ahead of him.
      choices:[continueTo('done','success','Stand down','The log was already written.',{effects:[{type:'ceaseFire',groups:['wingmate','ninth','senn','watcher']}],epilogue:'The President brought Delenn home from Centauri Prime. Londo Mollari is Emperor, and Centauri Prime wants nothing more from the Alliance.'})]
    },
    broken:{
      title:'The line broke',
      text:'The Alliance line breaks over Centauri Prime. The President’s White Star turns away from the corridor.\n\nThe Narn and the Drazi stop without you, when the Centauri surrender. Centauri ships had found Delenn and Lennier drifting by the border, alive, and Sheridan brings them home. The Regent is dead. Londo Mollari is Emperor, and Centauri Prime wants nothing more from the Alliance.',
      objective:{type:'choice'},
      // Failure never decides canon (chapter 4's lesson): the President still goes down by another road, and Londo is still crowned.
      // A broken line still flies the coda (last fork, Ranger commission, campaign end) for 500 cr instead of 1,500. One choice, not a
      // fork (a second option would need a pull). The failure-endings test still finds the escort legs (descent, coda) as failure paths.
      choices:[continueTo('home','months','Fly home','The Alliance pays 500 cr for your service on the line.',{effects:[...canonFall,flag('ch5.lineBroken',true),credits(-1000)]})]
    },
    ...coda
  }
};
