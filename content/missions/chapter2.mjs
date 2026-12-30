// Chapter 2 · 2259 · The Coming of Shadows (mission design plan section 4, scripts in docs/plans/chapters/ch2.md, side-stories.md S3-S5
// and compact-scenes.md). Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from
// content/consequences/canon-phrases.json, every story fork is ◇ order against ◆ ambition and names one person who remembers.
import {gateArrival,gatePoint,gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {wardGateSeconds} from '../../packages/sim/ward-gate.mjs';
import {favour,greatFavour,smallFavour,wronged} from './standing.mjs';
// 2.3 set piece geometry (owner 2026-12-03): the Narn cruiser hides on the far side of Epsilon III from the station and the gate, the Centauri
// scouts come round the limb, and the warship holds short of the gate. All points derive from the real planet and gate positions.
const planetFar=(()=>{const [gx,gy,gz]=gatePoint('epsilon'),mid=[(0+gx)/2,(0+gy)/2,(-1350+gz)/2],d=[planetBody.x-mid[0],planetBody.y-mid[1],planetBody.z-mid[2]],n=Math.hypot(...d);
  const out=gap=>[planetBody.x+d[0]/n*(planetBody.radius+gap),planetBody.y+d[1]/n*(planetBody.radius+gap),planetBody.z+d[2]/n*(planetBody.radius+gap)].map(Math.round);
  const h=Math.hypot(d[0],d[2]);
  return {out,dir:[d[0]/n,d[1]/n,d[2]/n],side:[-d[2]/h,0,d[0]/h]};})();
export const cruiserHide=planetFar.out(900);
// The scouts come round the limb about 3.7 km from the cruiser: 3.5 km along the planet's edge and 1.2 km further out, so the line to the cruiser stays
// clear of the surface (the cruiser sits 900 m up) and the spotting range (1.8 km) is not instant.
export const scoutsStart=cruiserHide.map((v,i)=>Math.round(v+planetFar.side[i]*3500+planetFar.dir[i]*1200));
const warshipEntry=gatePoint('epsilon');
export const warshipPost=landmarkPoint('epsilon','gate',{along:-1200});
export const cruiserHold=landmarkPoint('epsilon','gate',{along:-2600,across:-1600});
const stationPosition=landmarkPoint('epsilon','station');
const bearingFromPost=point=>Math.atan2(point[0]-warshipPost[0],point[2]-warshipPost[2]);
const stationBearing=bearingFromPost(stationPosition),wardBearing=bearingFromPost(cruiserHold);
const warshipPostYaw=Math.atan2(Math.sin(stationBearing)+Math.sin(wardBearing),Math.cos(stationBearing)+Math.cos(wardBearing))+Math.PI/2;
// A marker `metres` short of a ship on the straight way from `from`, `drop` metres lower: a pilot who comes from there and brakes at it has the ship
// ahead, a little above the nose.
const before=(from,ship,metres,drop)=>{const way=Math.hypot(...ship.map((value,axis)=>value-from[axis]));return ship.map((value,axis)=>Math.round(value-(value-from[axis])/way*metres-(axis===1?drop:0)));};
// Neroon's warship slides in from one side and stops across the lane, broadside on. Babylon 5 lets a pilot go high above it, at `stationRelease`.
const stationRelease=[0,519,133];
const neroonPost=landmarkPoint('epsilon','gate',{across:60,up:230,along:-2200}),neroonFrom=landmarkPoint('epsilon','gate',{across:-160,up:230,along:-2200}),neroonRing=before(stationRelease,neroonPost,400,28);
const neroonBow=neroonPost.map((value,axis)=>value-neroonFrom[axis]),neroonView=neroonRing.map((value,axis)=>value-neroonPost[axis]);
// Beside the gate's throat, which the traffic keeps clear: a ship that parks inside it is moved out.
const quietReturn=landmarkPoint('epsilon','gate',{across:520,up:60,along:-600}),besideQuiet=landmarkPoint('epsilon','gate',{across:415,up:60,along:-740}),neroonFrigate=landmarkPoint('epsilon','gate',{across:-500,up:100,along:-1432.7});
// A kindness without an audience: the dark ship, and the last delivery, which is the same whether or not the pilot fired.
const darkShip=landmarkPoint('farpoint_relay','gate',{across:420,up:140,along:-1500}),darkRing=before(gateArrival('farpoint_relay'),darkShip,280,34);
const loopDelivery={type:'deliver',cargo:'heating-loop',systemId:'farpoint_relay',portId:'farpoint_relay-port'};
const kindnessGift=first=>({
    title:'For the family, or for you',at:at('farpoint_relay','farpoint_relay-port'),speaker:{name:'The workshop technician',role:'Procyon workshop',channel:'local'},
    departLine:'The old technician shuffles after you to the hatch, the sealed case in both arms. “You’re forgetting this. Somebody has to decide what it’s for.”',
    text:first+'\n\nThe loop is fitted. The workshop family’s children are warm for the first time in weeks. On the bench is a sealed case holding a part for a ship’s drive and a note from Elric. The technician reads it twice. “The family could sell this for a place of their own. Or you could take it to the outfitter for your ship. It’s your decision, he says.”',
    // The captain who sold the mages’ road is told so once more, and is still given the choice.
    voices:[{speaker:'The last line of the note',text:'The pilot who brings this once sold the road we left by. I have not forgiven it. The children were cold all the same.',when:{flag:'ch2.navLog',equals:'kept'}}],
    objective:{type:'choice'},
    choices:[
      {id:'family',label:'Leave the drive part with the Procyon family',pull:'order',consequence:'The family sells the drive part to buy a home. You earn access to the technomage haven.',
        next:'success',effects:[flag('side.kindness','family'),permit('haven'),remember('edda_pell'),...favour('civilian')],epilogue:'The heating loop holds. Procyon is warm, and a family there has a home of its own.'},
      {id:'kept',label:'Claim the drive part for your ship',pull:'ambition',consequence:'You get one part from the workshop’s list, drawn by chance. It goes into storage when you have room.',
        next:'success',effects:[flag('side.kindness','kept'),remember('edda_pell')],epilogue:'The heating loop holds. The family stays warm in the technician’s workshop, and the drive part is yours.'}
    ]
});
const bodyHome=extra=>({
  title:'Gone home',at:at('epsilon','station'),
  departLine:'Shaal calls softly after you down the corridor. “You will not even say goodbye? He would have. He was polite to everyone.”',
  text:'Shaal stops in the Blue Sector corridor where you met her.\n\nShaal: “He has gone home. Thank you for carrying him.”',...extra,
  objective:{type:'choice'},
  choices:[continueTo('farewell','success','Say goodbye','The handoff is made.',{epilogue:'Shaal’s brother has gone home.'})]
});
export const wavePost=landmarkPoint('epsilon','gate',{across:-550,up:80,along:-2450});
const waveFlank=landmarkPoint('epsilon','gate',{across:-450,up:120,along:-2330});
export const reservePost=landmarkPoint('epsilon','gate',{across:-900,up:40,along:-2900});
// The authored points of the set piece, for tests that check every spawn sits at a real place (mission-pacing).
export const sanctuary={systemId:'epsilon',points:{cruiser:cruiserHide,scouts:scoutsStart,warship:warshipPost,wave:wavePost,reserve:reservePost,lead:[0,90,-40],wing:[60,60,-70]}};
const centauriScreen=['centauri-scouts','centauri-wave','centauri-wave-b','centauri-reserve'];
const waveSize=4,waveSizeB=4,wingSize=4,cruiserSpeed=85,bountyCredits=700,scoutGrace=8,scoutPress=35,scoutCount=3,scoutTrip=3000,gridOpens=3600;
// Seen from beside the approach with the gate behind her: the Narn ship is not in the way.
const warshipSide=(([x,y,z],[a,b,c])=>[x-a,y-b,z-c].map(n=>Math.round(n)/100))(landmarkPoint('epsilon','gate',{across:80,up:30,along:-50}),landmarkPoint('epsilon','gate',{}));
const ultimatumSeconds=7,protectionSeconds=7;
const spawnSanctuaryScouts={type:'spawn',group:'centauri-scouts',systemId:'epsilon',position:scoutsStart,ships:[{hullId:'sentri',name:'Centauri scout',role:'attacker',count:scoutCount,tier:'green',faction:'centauri'}],hostile:true,attackGroup:'narn-cruiser',attackPattern:'split',escortGraceSeconds:scoutGrace,awake:true,formation:'loose'};
const vettariUltimatum={speaker:'Captain Vettari, Centauri warship',text:'Babylon 5, stand clear. Narn cruiser, the Regime has surrendered. Cut your engines and prepare to be boarded. If you refuse, I have orders to destroy you.'};
const sheridanProtection={speaker:'Captain John Sheridan, Babylon 5',text:'Captain Vettari, this is Sheridan. That ship asked Babylon 5 for sanctuary. It has our protection. If you fire on that ship, you fire on us.'};
// 2.3 leg one (owner 2026-12-18): Na’Kal’s cruiser covers the relief lane at Narn, on the side away from the strike wing, clear of the clash’s missile blasts. It cannot be destroyed
// here and never needs the pilot: its own skirmish with a Centauri patrol (ordered fleets, mission-engagement.mjs) never turns on the pilot.
// It stands by the anchorage, ahead of the pilot, and arrives on the raid’s own tick, after it in the list, so the clash is admitted first (a live mission
// fight would decline it). It does not wait for the raid: a crowded system can hold that for 20 s, and a straight run to the dock takes 10.
const jadorCover=post=>({id:'jador-arrives',after:1,trigger:{kind:'proximity',group:post,distance:4000},effects:[
  {type:'spawn',group:'jador-cruiser',systemId:'narn',background:true,position:landmarkPoint('narn','narn-port',{across:-1100,up:220,along:-300}),ships:[{hullId:'gquan',name:'Narn cruiser',role:'support',tier:'elite',invulnerable:true,canDisable:false,faction:'narn'}],hostile:false,formation:'loose'},
  {type:'spawn',group:'occupation-patrol',systemId:'narn',background:true,position:landmarkPoint('narn','narn-port',{across:-1000,up:320,along:900}),ships:[{hullId:'sentri',name:'Centauri patrol fighter',role:'attacker',count:3,tier:'green',faction:'centauri'}],hostile:true,formation:'loose'}]});
// Orders need both groups in the world, so they follow the arrival. The cruiser takes the fire first: its guns clear the patrol in seconds.
const jadorEngage=[
  {id:'patrol-engage',after:0,following:'jador-arrives',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'occupation-patrol',attackGroup:'jador-cruiser',otherTargets:[]}]},
  {id:'jador-engage',after:45,following:'jador-arrives',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'jador-cruiser',attackGroup:'occupation-patrol',otherTargets:[]}]}];
const jadorHail={id:'jador-cover',after:4,trigger:{kind:'proximity',group:'jador-cruiser',distance:4500},effects:[],
  hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'Relief ship, this is Captain Na’Kal. Narn has surrendered; my ship has not. Bring your medicine in. This lane stays open until it is down.',systemId:'narn'}};
// Leg two: Ha’Rin sends the cruiser’s worst wounded home in the empty hold (ordinary mission cargo, delivered to Babylon 5). `ch2.narnWounded` is
// 'aboard' once loaded and 'medlab' once delivered; absent in runs that predate it.
const woundedLot={type:'cargo',id:'narn-wounded',name:'Wounded from Na’Kal’s cruiser',quantity:1},woundedHome={flag:'ch2.narnWounded',equals:'medlab'};
const harinRaid={speaker:'Ha’Rin, by relay',text:'Right of the lane, Captain Na’Kal’s cruiser is keeping a Centauri patrol off you. A Narn strike wing has the left. Keep the medicine coming.',systemId:'narn'};
// The road out of Narn, seen from Babylon 5: ships on the gate's own lane, which leads straight to the station, coming the other way past the pilot.
// `along`, `across` and `up` are metres from the gate. They dock at the station once the pilot has gone.
const inbound=(group,{along,across,up,speed=70},ship)=>({type:'spawn',group,systemId:'epsilon',returnPortId:'station',background:true,position:landmarkPoint('epsilon','gate',{along,across,up}),
  ships:[{role:'set-piece',invulnerable:true,...ship}],route:{destination:landmarkPoint('epsilon','gate',{along:-3250,across,up}),speed,independent:true},hostile:false,formation:'loose'});
const refugees=[inbound('refugee-transport',{along:-1950,across:-170,up:120},{hullId:'bulk-freighter',name:'Refugee transport Ni’Vash',faction:'narn'}),
  inbound('refugee-ship',{along:-1550,across:150,up:150},{hullId:'cargo',name:'Narn refugee ship',faction:'narn'}),
  inbound('refugee-ship-b',{along:-1150,across:-200,up:60},{hullId:'cargo',name:'Narn refugee ship',faction:'narn'}),
  inbound('relief-tug',{along:-1000,across:170,up:110,speed:20},{hullId:'cargo',name:'Relief tug Ka’Lar',faction:'civilian'})];
const soldCruiser={flag:'ch2.sanctuaryBounty',equals:'taken'};
// Nobody thanks the pilot who sold the cruiser: she got away, and her captain knows that somebody told the Centauri.
const whoTold={speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Captain Na’Kal left one question for the whole station: who told the Centauri where she was? Nobody has answered him.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},soldCruiser]}};
// The Fall of Night, the evening after: the pilot overhears it and says nothing.
const londoSawNothing={speaker:'In the Zócalo, later',text:'At the next table a Narn and a Drazi are arguing over whose legend it was. The Drazi turns to Londo Mollari, the Centauri ambassador, who is sitting alone, and asks what he saw. “Nothing,” he says. It takes him a moment. “I saw... nothing.” He gets up and leaves.'};
const vorlonRecap=[
  'A transport car exploded high above the garden, and Captain Sheridan fell. Kosh, the Vorlon ambassador, came out of his sealed suit and caught him. Humans saw an angel. The Narn and the Drazi each saw a holy figure of their own. Londo Mollari, the Centauri ambassador, says he saw nothing.',
  'How can one alien look like a figure from so many worlds’ oldest stories? Nobody on the station can say.',
  'The year turns to 2260.'
].join('\n\n');
// The ending without the crate still says what else the captain did: the wounded and the cruiser each have their own outcome.
const woundedSaved='The crew that Na’Kal could not treat are in Babylon 5’s Medlab, because you carried them there.',cruiserAlone='The Narn cruiser got away, but you could not protect it.';
const crateLost=rest=>'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5. The crate never reached Ha’Rin, and her clinic stays open with almost no medicine.\n\n'+rest+'\n\n'+vorlonRecap;
// All three endings show the same garden. Only the one in which the cruiser escaped can say why Sheridan was up there: in the others the warship may
// never have come.
const garden=arrival=>arrival+' A man is falling through the open air. It is Captain Sheridan.\n\nThen there is light, too bright to look at, and something with wings catches him.\n\nEverybody in the garden is looking at a holy figure, and each people sees one of its own. What you see is an angel. The Narn dockhand beside you whispers the name of G’Lan. The Drazi behind her says Droshalla.\n\nMara, by message: “Half my dock says an angel caught Captain Sheridan. The Narn say it was G’Lan. You were standing there. What did you see?”';
const gardenText=garden('You come up from the docks into the garden, the park inside the station’s turning drum, as a transport car explodes high above you.');
const gardenApology=garden('Earth has ordered Captain Sheridan to apologise to the Centauri for the warship. He is on his way to do it. You come up from the docks into the garden, the park inside the station’s turning drum, as his transport car explodes high above you.');
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const permit=value=>({type:'permit',permit:value});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});

export const chapterTwoMissions=[
  {
    id:'ch2-coming-of-shadows',version:35,kind:'campaign',chapter:2,
    canon:{event:'The Centauri strike on the Narn colony in Quadrant 14 during the Emperor’s visit; Narn declares war, and Sheridan talks G’Kar out of revenge',episode:'The Coming of Shadows',year:2259},
    title:'2.2 · The Coming of Shadows',
    contact:{name:'Ta’Ren',role:'Narn community elder',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Ta’Ren',approach:'person'},
    premise:'The Centauri burned a Narn colony while their Emperor was a guest on Babylon 5. Now there is a war. Ta’Ren has one relief transport, and four hundred survivors with nowhere to go.',
    brief:{job:'Protect Ta’Ren’s relief transport out of the Narn lane, then see it home to Babylon 5.',
      success:'The transport clears the lane and you dock at Babylon 5 after it.',failure:'The transport cannot clear the departure lane in time.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'A gate course to Narn, an escort out of a war lane and the run home. 420 cr for each eligible pilot on success. Who you carry decides whose regard you earn.',
    requirements:{resolved:['ch2-geometry'],access:{stationId:'epsilon',zone:'blue'},minYear:2259,maxYear:2259},
    start:'war',
    rewards:{credits:420,failureCredits:0,poolFrom:'a Narn arms store',
      pool:[{outfit:'regimePlating',grade:'Rare',odds:30},{outfit:'heavyLauncher',grade:'Rare',odds:25},{outfit:'railgun',grade:'Regular',odds:25},{outfit:'regimePlating',grade:'Unique',odds:10},{hull:'frazi',odds:10}]},
    nodes:{
      war:{
        title:'Four hundred names',at:at('epsilon','station'),
        departLine:'G’Kar’s hand settles on your shoulder at the hatch, heavy and courteous. “Three pilots have told Ta’Ren no today, Captain. I would like him to stop counting.”',
        // The declaration of war is told here, once: 1.3 ends with the two sides close to it (campaign-dispatches.mjs).
        enter:[flag('canon.narnWarDeclared',true)],
        text:'Every screen in the corridor is showing the same news. The Narn Regime has declared war on the Centauri Republic.\n\nTa’Ren is not watching. He is reading a list longer than he is, with his niece Ves’Tara at his shoulder.\n\nTa’Ren: “The Centauri burned our colony at Quadrant 14 while their Emperor was a guest on this station. A guest! Captain Sheridan made them let the survivors go. They are at the anchorage above Narn with no homes, and the fleet wants every berth for soldiers. I have one transport, Ka’Dar, and four hundred names. Ves’Tara goes ahead to board them. I stay here to find them beds.”\n\nG’Kar, the Narn ambassador, is passing with his guard, and stops. “Ta’Ren. Is this the pilot?” He looks you over. “Captain, my government, the Kha’Ri, will call this a military matter and send me forms. I shall read them with great care, later. Half of Ta’Ren’s family is on that list. Bring them out.”',
        // Londo’s bargain comes due (card 2.2 idea 1): the 2258 raider log, read in the year it bore fruit.
        voices:[{speaker:'G’Kar, Narn ambassador',text:'Last year you sold Mollari a flight recorder that showed raiders firing Narn guns. I do not know what he did with it, and that troubles me. Ta’Ren says you are the best pilot he can find. For both our sakes, prove it.',when:{flag:'ch1.raiderLog',equals:'londo'}},
          {speaker:'G’Kar, Narn ambassador',text:'Mr. Garibaldi tells me you brought him a flight recorder last year, with Narn guns on it, while Mollari stood there waving money. Garibaldi praises no one. I am inclined to trust you.',when:{flag:'ch1.raiderLog',equals:'garibaldi'}},
          {speaker:'Vir Cotto, by message',text:'Captain, it’s Vir. Vir Cotto. That flight recorder Londo got from you last year, with the Narn guns? I don’t know what Londo did with it. I don’t know if it had anything to do with Quadrant 14. I really hope not. Just… bring those people out.',when:{flag:'ch1.raiderLog',equals:'londo'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','platform','Bring them out','Fly to the Narn Relief Anchorage.')]
      },
      platform:{
        title:'Dock at the Relief Anchorage',
        instruction:'Jump to Narn and dock at the Narn Relief Anchorage.',
        text:'Take the gate course to Narn and dock at the Narn Relief Anchorage. Ka’Dar is waiting there.',
        hails:[{id:'isn',speaker:'ISN, station news',text:'On the first day of the Narn-Centauri war, the Centauri Emperor’s state visit to Babylon 5 has ended in Medlab. Narn refugees from Quadrant 14 are asking for passage in the station’s Blue Sector.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'sheridan',speaker:'Captain John Sheridan, Babylon 5',text:'This is Sheridan. Earth is neutral, and I’d like to keep it that way. Stay in the posted lane, civilian, and don’t start anything. If somebody else does, call me, and I’ll deal with them.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'vestara',speaker:'Ves’Tara, Relief Anchorage',text:'Captain, it’s Ves’Tara. I’m at the anchorage with the families, and Ka’Dar is almost ready to load. They’ve heard about the war, and they’re afraid the Centauri will come here next. Please don’t stop for anything.',systemId:'narn',trigger:{kind:'presence'}},
          {id:'anchorage',speaker:'Relief Anchorage control, Narn',text:'Civilian, Relief Anchorage. You are cleared to dock. The fleet has taken every lane but yours, so do not loiter on it.',systemId:'narn',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'narn',portId:'narn-port'},
        onSuccess:'berths'
      },
      berths:{
        title:'Four hundred people, two hundred bunks',at:at('narn','narn-port'),
        departLine:'Ves’Tara steps between you and the boarding ramp. “Not yet, Captain. Ka’Dar can’t leave until you tell me who goes aboard.”',
        text:'Ves’Tara is keeping the families together by the platform rail.\n\nVes’Tara: “Four hundred people, Captain, and Ka’Dar has bunks for two hundred. My uncle wrote the list. The children and the wounded are at the top. The ones at the bottom have already worked out that they are not leaving tonight. Give me the word and I’ll start boarding.”\n\nA Centauri in a burgundy coat steps out of the crowd and bows.\n\nVaro Senn: “Varo Senn, Captain. Forgive me for listening. Some of my clients are also stranded here, and they will pay very well for a bunk. Let me sell them a few of yours, and I will give you ninety credits for your fuel. Everyone gets home in the end, yes?”\n\nVes’Tara: “For every bunk he sells, someone on this list stays behind.”',
        voices:[{speaker:'Ves’Tara',text:'You helped my uncle get the offering home, Captain. I said I’d return the favor. My tug will fly with you.',when:{completed:'side-elder'}}],
        objective:{type:'choice'},
        choices:[
          {id:'list',label:'Board by Ta’Ren’s list',pull:'order',consequence:'The first two hundred people on the list get the bunks. The other two hundred stay at the anchorage for now.',
            next:'escort',effects:[flag('ch2.berths','list'),remember('canon_gkar'),...favour('narn')]},
          // Word of mouth: `ch2.berths` keeps the value later chapters read; `ch2.berthsShared` is what this answer adds.
          {id:'shared',label:'Two to a bunk, and leave the luggage',pull:'order',
            when:{word:'two-to-a-bunk'},requirement:'The tail escort at D’Grn Convoy Shelter, one jump past Tau Ceti, knows how to carry more people than you have bunks. You can leave and come back.',
            consequence:'The first three hundred people on the list board and sleep in turns. Everything they own stays on the platform, and a hundred people stay with it for now.',
            next:'escort',effects:[flag('ch2.berths','list'),flag('ch2.berthsShared',true),remember('canon_gkar'),...favour('narn')]},
          {id:'varo',label:'Sell bunks to Varo’s clients',pull:'ambition',consequence:'Varo pays you 90 cr for your fuel. His clients take bunks that were meant for families on the list, and those families stay behind at the anchorage.',
            next:'escort',effects:[flag('ch2.berths','varo'),credits(90),remember('varo_senn'),...favour('centauri','narn','Families on Ta’Ren’s list lost their bunks to Varo’s clients.')]}
        ]
      },
      escort:{
        title:'Get Ka’Dar out of the lane',
        instruction:'Protect the transport Ka’Dar until it reaches the departure lane by the Narn gate.',
        hails:[
          // Ves’Tara stays on the platform with those who could not board, and Ta’Ren is at Babylon 5: neither is aboard, so both live if she is lost. Ka’Dar’s own
          // crew calls the fight. Who flies with her, and who hunts her, follows from who was given the bunks.
          {id:'patrol-joins',slot:'boarding',speaker:'Na’Reth, Narn patrol pilot',text:'Ka’Dar, Patrol Two. My sister was next on the list, and you gave her the bunk. My orders say hold the anchorage. I am flying with you. The fleet can shout at me tomorrow.',systemId:'narn',trigger:{kind:'presence'},when:{flag:'ch2.berths',equals:'list'}},
          {id:'patrol-stays',slot:'boarding',speaker:'Ves’Tara, Relief Anchorage',text:'A patrol pilot wanted to fly with you. His sister was next on the list, but Varo’s client has her bunk. He’s staying here with her. He will not be flying with you, Captain.',systemId:'narn',trigger:{kind:'presence'},when:{flag:'ch2.berths',equals:'varo'}},
          {id:'vestara',when:{not:{flag:'ch2.berths',equals:'varo'}},speaker:'Relief transport Ka’Dar',text:'Raiders, Captain, three of them. One is coming for you, to keep you busy. The other two are coming for us.',systemId:'narn',trigger:{kind:'proximity',group:'raiders',distance:1800}}
        ],
        // Mercy for the deserter (card 2.2 idea 2, the chapter’s secret): only Ta’Ren asks for it.
        events:[
          // He asks on the way out, before anybody is in range. Only a pilot can hurt the deserter (`markGuard`), so the end he comes to is the pilot’s doing.
          {id:'taren',after:8,trigger:{kind:'elapsed',since:'flight'},when:{not:{groupDown:'deserter'}},effects:[],
            hail:{speaker:'Ta’Ren, by relay from Babylon 5',text:'Captain, Ta’Ren. Ka’Dar let me hear the raiders talk. One of them is a Narn, a deserter. He was a soldier last month. I know his mother. I ask you: bring him down alive.',systemId:'narn'}},
          // Varo’s clients are aboard, so Varo pays the pair off. The deserter and the gate-lane pair are not for sale.
          {id:'raiders-paid',after:0,when:{flag:'ch2.berths',equals:'varo'},trigger:{kind:'proximity',group:'raiders',distance:3500},effects:[{type:'ceaseFire',groups:['raiders']},{type:'release',groups:['raiders'],depart:true}],
            hail:{speaker:'Varo Senn, by relay',text:'Captain, a small courtesy. My clients are aboard, so I have settled with two of those gentlemen, and they are leaving. The third would not take my money, so you must deal with him yourself.',systemId:'narn'}},
          {id:'deserter-spared',after:0,trigger:{kind:'disabled',group:'deserter'},effects:[flag('secret.ch2.deserterSpared',true)],
            hail:{speaker:'Ta’Ren, by relay from Babylon 5',text:'Ka’Dar tells me that his engines are dead and he is alive. Leave him there. Our patrol will bring him in. …Thank you.',systemId:'narn'}},
          {id:'deserter-killed',after:0,trigger:{kind:'destroyed',group:'deserter'},effects:[flag('secret.ch2.deserterSpared',false)],
            hail:{speaker:'Ta’Ren, by relay from Babylon 5',text:'Ka’Dar has told me that he is dead. …Keep flying, Captain. I will be the one to tell his mother.',systemId:'narn'}},
          // A second wave comes in from beyond the buoy, four kilometres ahead of Ka’Dar, so that nobody sees it appear out of nothing. The patrols often stop the first pair by themselves, so these
          // two are veterans: the escort still needs the pilot (escort-needs-pilot.test.mjs).
          {id:'lane-raiders',after:20,trigger:{kind:'proximity',group:'relief',distance:1500,since:'flight'},effects:[{type:'spawn',group:'lane-raiders',systemId:'narn',position:landmarkPoint('narn','gate',{across:-7000,up:240,along:600}),ships:[{hullId:'salt-jackal',name:'Gate-lane raider',role:'attacker',count:2,tier:'veteran'}],hostile:true,attackGroup:'relief',formation:'loose'}],
            hail:{speaker:'Relief transport Ka’Dar',text:'Two more raiders, coming in from beyond the lane buoy, ahead of us. The patrol is busy behind. Captain, they are yours.',systemId:'narn'}},
          // Past the buoy the last leg is straight in to the gate, and one more raider comes down it at Ka’Dar, ahead of the pilot and in plain view.
          {id:'buoy-passed',after:0,trigger:{kind:'stopPassed',group:'relief'},effects:[]},
          // What each road gains is paid for there. Na’Reth left his post, and one raider came through the gap. Na’Reth would pick a lone green raider off
          // before anybody saw him, so this one is the pilot’s to stop.
          {id:'gap-raider',after:5,following:'buoy-passed',when:{flag:'ch2.berths',equals:'list'},trigger:{kind:'elapsed'},effects:[{type:'spawn',group:'gap-raider',systemId:'narn',position:landmarkPoint('narn','gate',{across:-2600,up:240,along:-700}),ships:[{hullId:'salt-jackal',name:'Raider from the gap',role:'attacker',tier:'green',markGuard:true}],hostile:true,attackGroup:'relief',formation:'loose'}],
            hail:{speaker:'Relief Anchorage control, Narn',text:'Patrol Two, you left a gap in the line, and a raider has come through it. Ka’Dar, he is between you and the gate, and he is coming straight for you. Captain, he is yours.',systemId:'narn'}},
          // Rich passengers bring one more ship to the gate.
          {id:'ransom-raider',after:5,following:'buoy-passed',when:{flag:'ch2.berths',equals:'varo'},trigger:{kind:'elapsed'},effects:[{type:'spawn',group:'ransom-raider',systemId:'narn',position:landmarkPoint('narn','gate',{across:-2600,up:240,along:-700}),ships:[{hullId:'salt-jackal',name:'Ransom raider',role:'attacker',tier:'standard'}],hostile:true,attackGroup:'relief',formation:'loose'}],
            hail:{speaker:'Ransom raider',text:'Ka’Dar, we hear you have paying passengers. Cut your engines. We want the ones who bought their bunks. The rest can walk home.',systemId:'narn'}},
          // She says when she is hit: the pilot may be two kilometres away and looking at somebody else.
          {id:'relief-hit',after:0,trigger:{kind:'hull',group:'relief',fraction:.98},effects:[],
            hail:{speaker:'Relief transport Ka’Dar',text:'They are shooting at us, Captain. Everybody in the hold heard that one. Please, get him off us.',systemId:'narn'}},
          {id:'relief-half',after:0,trigger:{kind:'hull',group:'relief',fraction:.5},effects:[],
            hail:{speaker:'Relief transport Ka’Dar',text:'Captain, Ka’Dar cannot take much more of this. The deck plates are hot, and we have children lying on them. Where are you?',systemId:'narn',urgent:true}}],
        text:'Fly with the relief transport Ka’Dar from the anchorage, out round the lane buoy, to the departure lane by the Narn gate. Keep it alive and stay with it until it arrives.',
        alert:'If Ka’Dar is destroyed, or does not reach the lane within seven minutes, the relief run fails.',
        enter:[
          {type:'spawn',group:'relief',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:150,up:28,along:260}),ships:[{hullId:'bulk-freighter',name:'Relief transport Ka’Dar',role:'freighter'}],route:{destination:landmarkPoint('narn','gate',{up:28,along:-758.2}),stop:{position:landmarkPoint('narn','gate',{across:-6370,up:205,along:275}),seconds:0,name:'the lane buoy',passed:'The buoy is behind us. I can hear the whole hold breathing out. Stay close, Captain.'}},formation:'loose',hostile:false},
          {type:'spawn',group:'raiders',systemId:'narn',position:landmarkPoint('narn','gate',{across:-6570,up:270,along:-705}),ships:[{hullId:'salt-jackal',name:'War-lane raider',role:'attacker',tier:'standard'},{hullId:'salt-jackal',name:'Blocking raider',role:'attacker',tier:'green'}],hostile:true,attackGroup:'relief',attackPattern:'split',escortGraceSeconds:8,formation:'loose'},
          {type:'spawn',group:'deserter',systemId:'narn',position:landmarkPoint('narn','gate',{across:-6365,up:280,along:-1040}),ships:[{hullId:'salt-jackal',name:'Narn deserter',role:'attacker',tier:'standard',markGuard:true,takeAlive:true}],hostile:true,attackGroup:'relief',escortGraceSeconds:30,formation:'loose'},// no friend can stop him, so he holds his fire while the pilot decides, unless the pilot hits him
          // The patrol pilot whose sister has a bunk (boarding by the list, or two to a bunk).
          {type:'spawn',group:'patrol-friend',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:320,up:60,along:120}),ships:[{hullId:'frazi',name:'Na’Reth’s patrol fighter',role:'support',tier:'green',faction:'narn'}],hostile:false,defendGroup:'relief',defendFightersOnly:true,returnPortId:'narn-port',formation:'loose',when:{flag:'ch2.berths',equals:'list'}},
          // Earned support: Ves’Tara's tug flies with you if What an elder owes was a success.
          {type:'spawn',group:'tug',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:-150,up:38,along:180}),ships:[{hullId:'frazi',name:'Ves’Tara’s tug escort',role:'support',faction:'narn'}],hostile:false,defendGroup:'relief',defendFightersOnly:true,returnPortId:'narn-port',formation:'loose',when:{completed:'side-elder'}},
          // The optional scan of the next step. She drifts here from the start, so that she does not appear out of nothing once Ka’Dar is safe.
          {type:'spawn',group:'wrecks',systemId:'narn',position:landmarkPoint('narn','gate',{across:1100,up:90,along:-1300}),ships:[{hullId:'cargo',name:'Burned freighter',role:'freighter',disabled:true}],hostile:false,formation:'loose'}
        ],
        objective:{type:'escort',group:'relief',systemId:'narn',destination:landmarkPoint('narn','gate',{up:28,along:-758.2}),radius:250,minSurvivors:1},
        timeout:420,clockLast:120,clockFrom:'launch',onSuccess:'reception',onFailure:'transportLost',
        // Ka’Dar can reach the lane while its escort is somewhere else. Then nobody is lost, and the fee is.
        failureBranches:[{cause:'timeout',when:{groupArrived:'relief'},next:'wentAhead'}]
      },
      // The road home is decided by flying: scan the burned freighter off the posted lane (`ch2.lane` 'warLane') or fly past her ('posted').
      reception:{
        title:'Home to Babylon 5',
        instruction:'Jump to Epsilon and dock at Babylon 5.',
        text:'Ka’Dar will follow you to Babylon 5. Take the gate course to Epsilon and dock at the station.\n\nA burned freighter is drifting near the gate. You can scan her on your way out, or fly past.',
        hails:[
          // What the scan found, as soon as it is done. The strike on the colony was not flown by Centauri ships alone, and nobody here knows more than this.
          {id:'wreck-log',speaker:'Relief Anchorage control, Narn',text:'We have your scan, Captain. Her log stops while she is running from the colony. One shot killed her. It went in at the engines and came out at the bow, straight through the whole ship. The Centauri have no gun that can do that. We do not know who does.',systemId:'narn',trigger:{kind:'presence'},when:{optionalComplete:true}},
          // The next system on the way home, so that the news does not talk over the freighter.
          {id:'isn',speaker:'ISN, station news',text:'Babylon 5 has opened its Blue Sector to Narn civilians. Captain Sheridan says Earth remains neutral. Ambassador G’Kar is asking the other worlds to take in refugees.',systemId:'gthar_approach',trigger:{kind:'presence'}},
          {id:'taren',speaker:'Ta’Ren, by relay',text:'Ka’Dar is close behind you. The families aboard are already asking about the ones still on the platform. I have no answer for them yet.',systemId:'epsilon',trigger:{kind:'presence'}}],
        events:[
          {id:'arrived',after:0,trigger:{kind:'elapsed'},effects:[flag('ch2.reliefSurvived',true)]},
          {id:'ward-clear',after:9,trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Ves’Tara, Relief Anchorage',text:'Ka’Dar is safe, Captain. She’s going on to Babylon 5, and my uncle will be on the dock. Go and see them land.',systemId:'narn'}},
          {id:'freighter',after:0,trigger:{kind:'proximity',group:'wrecks',distance:6000},effects:[],
            hail:{speaker:'Relief Anchorage control, Narn',text:'Captain, that burned freighter by the gate was running from Quadrant 14 the night the colony was attacked. We towed her here, and we have no ship free to read her log. Scan it and we pay 150 credits. The Centauri watch that side of the gate, and they will report you.',systemId:'narn'}},
          // The scan costs a fight (card 2.2 idea 3): scavengers want the same wreck.
          {id:'scavengers',after:0,trigger:{kind:'proximity',group:'wrecks',distance:900},effects:[{type:'spawn',group:'scavengers',systemId:'narn',position:landmarkPoint('narn','gate',{across:2600,up:190,along:-1900}),ships:[{hullId:'salt-jackal',name:'Scavenger',role:'attacker',count:2,tier:'green'}],hostile:true,formation:'loose'}],
            hail:{speaker:'Relief Anchorage control, Narn',text:'Two ships have just started their engines beyond that freighter, Captain. They are scavengers. They want her for scrap, and they will shoot at you to get her.',systemId:'narn'}}],
        // A wingman who waited at Babylon 5 does not end the step, and the scan with it, while the others are still at Narn.
        objective:{type:'dock',systemId:'epsilon',portId:'station',freshArrival:true},
        optional:{id:'burned-freighter',label:'Scan the burned freighter near the gate (150 cr)',objective:{type:'scan',group:'wrecks',systemId:'narn',radius:300,duration:8}},
        branches:[
          {when:{optionalComplete:true},next:'thanks',effects:[flag('ch2.lane','warLane'),credits(150),remember('taren'),...wronged('centauri','The Centauri saw you scan the burned freighter at Narn.')]},
          {when:{not:{optionalComplete:true}},next:'thanks',effects:[flag('ch2.lane','posted'),remember('canon_sheridan'),...smallFavour('earth')]}
        ],
        onSuccess:'thanks'
      },
      thanks:{
        title:'The survivors reach Babylon 5',at:at('epsilon','station'),
        departLine:'Ta’Ren looks up from his list. “You are leaving? They have been asking which one is the pilot. Let them see you.”',
        text:'Narn families are sitting along the whole length of the Blue Sector corridor. Ta’Ren is finding them beds.\n\nG’Kar sends his guard away before he speaks.\n\nG’Kar: “The day our colony burned, I went to kill Mollari. Captain Sheridan stood in my way. He asked me which mattered more, one dead Centauri or the Narns who were still alive down there.” He looks along the corridor. “I have thanked him since. I did not enjoy it. … You flew them out, Captain. I will say so to the Kha’Ri, and I will give them your name. Some of them wanted that ship for soldiers. They will hate it. I look forward to that.”',
        voices:[{speaker:'Ves’Tara, by relay from the anchorage',text:'The other two hundred are still here with me. They watched the ship go. My uncle is looking for another transport, and I told them that one is coming. I hope I wasn’t lying.',when:{all:[{flag:'ch2.berths',equals:'list'},{not:{flag:'ch2.berthsShared',equals:true}}]}},
          {speaker:'Ves’Tara, by relay from the anchorage',text:'Three hundred people got away, Captain, on a ship with two hundred bunks. The last hundred are still here with me, and so are everyone’s bags. I told them the next ship is theirs. My uncle is looking for it now.',when:{flag:'ch2.berthsShared',equals:true}},
          {speaker:'Ves’Tara, by relay from the anchorage',text:'Varo’s clients are safe on Babylon 5. The families who lost those bunks are still here with me. One woman was next on the list, with two small children. She asked me what you were paid for their places, and I told her. Ninety credits.',when:{flag:'ch2.berths',equals:'varo'}},
          {speaker:'The deserter’s mother',text:'You are the pilot. My son flew with the raiders who attacked that ship, and you stopped him without killing him. He is in a cell at Narn. I am going back to see him, and I do not know yet if I will embrace him or strike him.',when:{flag:'secret.ch2.deserterSpared',equals:true}},
          {speaker:'Ta’Ren',text:'The deserter’s mother is here. She asked me who shot down her son. I said that I did not know. That was a lie, Captain, and I would tell it again.',when:{flag:'secret.ch2.deserterSpared',equals:false}}],
        objective:{type:'choice',systemId:'epsilon'},
        choices:[continueTo('stay','success','Say goodbye to Ta’Ren','He pays your charter: 420 cr.',{epilogue:'Ka’Dar’s passengers are safe on Babylon 5. Ta’Ren is looking for another transport for the people still at the anchorage. The war between the Narn and the Centauri has begun.'})]
      },
      wentAhead:{
        title:'Ka’Dar went on without you',
        text:'Ka’Dar reached the departure lane and waited for you there. You never came close enough to see it through, so it has gone on to Babylon 5 alone.\n\nVes’Tara, by relay from the anchorage: “Ka’Dar is at Babylon 5, Captain. Everyone who boarded is alive. My uncle does not pay for an escort that was somewhere else.”',
        objective:{type:'choice'},
        choices:[continueTo('hear','failure','Hear her out','No charter fee.',{effects:[flag('ch2.reliefSurvived',true)],epilogue:'Ka’Dar came home to Babylon 5 without its escort. The families who boarded it are asleep in the Blue Sector. Ta’Ren is looking for another pilot for the next run.'})]
      },
      transportLost:{
        title:'Ka’Dar did not clear the lane',
        text:'Ka’Dar did not make it to the Narn departure lane.\n\nTa’Ren has the boarding list open. He does not look up from it.\n\nTa’Ren: “Na’Shel, who taught the small ones to read. Du’Roth and his three sons. Ko’Leth, who would not board without her seeds.” He turns the page. “There are more, Captain. Ves’Tara will read them all tonight, on the platform. These are the ones I knew.”',
        objective:{type:'choice'},
        choices:[continueTo('names','failure','Let him close the list','No charter fee.',{effects:[flag('ch2.reliefSurvived',false)],epilogue:'Ka’Dar did not clear the lane. Ves’Tara reads every name aloud on the anchorage platform, so that they are heard once more. Ta’Ren asks you not to come to the reading.'})]
      }
    }
  },
  {
    id:'ch2-twilight',version:69,kind:'campaign',chapter:2,resolutionYear:2260,
    canon:{event:'The Narn fleet is destroyed at Gorash 7 by Shadow ships; Narn is bombarded and surrenders; G’Kar is granted sanctuary; on the day of The Fall of Night, Kosh leaves his encounter suit',episode:'The Long, Twilight Struggle; The Fall of Night',year:2259},
    title:'2.3 · The Long, Twilight Struggle',
    contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
    premise:'Narn’s cities are under bombardment. Dr. Franklin has sent a crate of clinic supplies to Mara Venn’s dock office, and someone has to get them to the relief anchorage before the Centauri decide who gets in.',
    brief:{job:'Carry a crate of clinic supplies from Babylon 5 to the relief anchorage on Narn, then come home to Babylon 5.',
      success:'The supplies reach the relief anchorage.',failure:'The supplies are lost or confiscated, or the escort you fly is lost.',
      risks:['armed-opposition','cargo-inspection','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'One hold unit, five jumps each way, and an inspection at Narn. 450 cr for each eligible pilot on success. When the mission ends, the year becomes 2260.',
    requirements:{resolved:['ch2-coming-of-shadows'],minYear:2259,maxYear:2259},
    start:'crates',
    rewards:{credits:450,failureCredits:0,poolFrom:'Dr. Franklin’s medical stores',
      pool:[{outfit:'defenseLaser',grade:'Rare',odds:35},{outfit:'mediumLauncher',grade:'Rare',odds:30},{outfit:'latticeShield',grade:'Rare',odds:35}]},
    nodes:{
      crates:{
        title:'Under rocks',at:at('epsilon','station'),
        departLine:'Mara Venn plants a boot on the crate as you head for the hatch. “It’s taking up half my office, Captain. Yes or no?”',
        // Kosh is seen here once, on the road every pilot takes, so that the garden at the end has somebody in it the player has met.
        text:'On the way to the dock office you stand aside for Kosh, the Vorlon ambassador. He is taller than anybody in the corridor, and all you can see of him is a sealed suit of armour and cloth. Nobody here can tell you what is inside it. He goes by without a word.\n\nMara Venn has a sealed crate at her feet and a list in her hand.\n\nMara: “Narn’s cities are under rocks. Real rocks, dropped from orbit. Franklin sent me one crate and a list of what a clinic needs to stay open. Can you be there before the Centauri decide who gets in?”\n\nDr. Franklin, on a message chip: “Anaesthetic, sutures, antibiotics. Nothing anyone can call a weapon. That won’t stop someone calling it one.”',
        voices:[{speaker:'Mara Venn',text:'You told the truth for Gwen last year and put your own name on the report. That’s why I’m asking you and not the next pilot in the queue.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Mara Venn',text:'Last year you signed what the company put in front of you. This time, sign nothing. Just fly.',when:{flag:'ch1.report',equals:'company'}}],
        objective:{type:'choice'},
        choices:[continueTo('load','narnApproach','Load the crate','The crate of clinic supplies goes into your hold.',{effects:[cargo('clinic-supplies','Clinic supplies',{contraband:true,inspection:'patrol'})]})]
      },
      narnApproach:{
        title:'Approach to Narn',instruction:'Jump to Narn and fly to the marker.',text:'Plot a course to Narn. The council feed will reach you on the way.\n\nThe Narn fleet was destroyed at Gorash 7. For four days since then the Centauri have bombed Narn’s cities with mass drivers, banned weapons that throw asteroids. Between bulletins ISN is still running last month’s documentary on Babylon 5. Captain Sheridan, to the camera: “The job of Babylon 5 is not to enforce the peace. It\'s to create the peace.” Then the picture cuts back to Narn, and the cities burning on the night side.',
        // The news in canon order (The Long, Twilight Struggle). The radio shows one line at a time, the newest, so each place the ship passes carries one:
        // about 9 s apart on the lane in a stock ship, 5 to 7 s in a fast one. The last is on the air before the gate at Narn opens the next scene.
        events:[{id:'isn',after:0,trigger:{kind:'elapsed',since:'flight'},effects:refugees,
          hail:{speaker:'ISN, station news',text:'The Narn fleet was destroyed at Gorash 7. After four days of bombardment, Narn has surrendered. The Babylon 5 council is meeting now to hear the Centauri terms.',systemId:'epsilon'}}],
        hails:[{id:'refugees',speaker:'Refugee transport Ni’Vash',text:'We are six hundred, out of Narn. One night the Centauri warships pulled back, and we ran. They were only clearing the sky for the rocks.',systemId:'epsilon',trigger:{kind:'proximity',group:'refugee-transport',distance:600}},
          {id:'turned-back',speaker:'Relief tug Ka’Lar',text:'You’re flying for Narn? Centauri warships hold the gate. They turned me around and kept half my cargo for my trouble. Fly carefully.',systemId:'epsilon',trigger:{kind:'proximity',group:'relief-tug',distance:300}},
          {id:'terms',speaker:'Ambassador Londo Mollari, council feed',text:'The Narn government is dissolved. For each Centauri murdered, five hundred Narn will die. Narn belongs to the Republic again.',systemId:'new_harbor',trigger:{kind:'presence'}},
          {id:'ordered-out',speaker:'Ambassador Londo Mollari, council feed',text:'You may give G’Kar sanctuary, Captain Sheridan. You may not give him a seat on this council. He will leave this chamber. Now.',systemId:'wayfarer',trigger:{kind:'presence'}},
          {id:'gkar',speaker:'ISN, from the council chamber',text:'“No dictator, no invader can hold an imprisoned population by force of arms forever.” That is G’Kar, as the guards come for him. The whole chamber has gone quiet. He is not looking at Ambassador Mollari. He is speaking past him, to every Narn who can hear this.',systemId:'kar_desh_belt',trigger:{kind:'presence'}},
          {id:'gkar-free',speaker:'ISN, from the council chamber',text:'“Though it take a thousand years, we will be free.” And they have taken G’Kar out. Nobody in the chamber has moved. Ambassador Mollari is still on his feet.',systemId:'gthar_approach',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'narn',position:gateArrival('narn'),radius:900},onSuccess:'surrender'
      },
      surrender:{
        title:'The occupation of Narn',
        text:'The council feed ends. In its place a Centauri notice repeats on every channel at Narn: all cargo will be inspected by the occupation authority.\n\nCaptain Sheridan, by message: “Earth recognises the surrender. I don’t have to like it. If you’re flying relief to Narn, be careful. Babylon 5 is neutral, so if the Centauri stop you out there, all I can do is protest.”',
        enter:[flag('canon.gorashShadowStrike',true),flag('canon.narnSurrender',true)],
        voices:[{speaker:'Quadrant 14 Relief Platform',text:'The Centauri saw you scan a burned freighter at Narn last month. The occupation will have your ship on file. Declare, or fly very carefully.',when:{flag:'ch2.lane',equals:'warLane'}},
          // Same shape (card 2.3 idea 1): the black ship from 2258 was real, and it killed a fleet.
          {speaker:'Narn relay, Gorash 7 survivors',text:'The survivors say nothing could lock on to the ships that killed the fleet. Black, and the wrong shape. Your sensor log flags one contact from last year with the same blank return.',when:{flag:'ch1.shadowGlimpse',equals:true}}],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (audit 2026-11-28, option A): declaring pays Refa’s occupation (◆); running serves G’Kar (◇).
          {id:'declare',label:'Declare the cargo at the occupation post',pull:'ambition',consequence:'The occupation takes a third as “duty”. The rest arrives, and your papers stay clean.',
            next:'declared',effects:[{type:'cargo',id:'clinic-supplies',register:true},flag('ch2.clinicCargo','declared'),...smallFavour('centauri')]},
          {id:'run',label:'Run the blockade for G’Kar’s people',pull:'order',consequence:'Customs will pursue as soon as you run. Stay outside its scan ring until you reach the Relief Anchorage. A completed scan costs the shipment and brings the occupation down on you.',
            next:'run',effects:[flag('ch2.clinicCargo','smuggled'),remember('canon_gkar'),...favour('narn','centauri','Occupation customs chased your ship.')]}
        ]
      },
      declared:{
        title:'Declared at the occupation post',
        instruction:'Dock at the Narn Relief Anchorage with the clinic supplies.',nameTags:['jador-cruiser'],
        text:'Dock at the Narn Relief Anchorage. The occupation customs ship has your declaration and waves you through, a third lighter.',
        enter:[{type:'spawn',group:'duty-post',systemId:'narn',position:landmarkPoint('narn','gate',{up:8,along:-1358.2}),ships:[{hullId:'vorchan',name:'Occupation customs',role:'customs-checkpoint',faction:'centauri',stock:0,credits:0}],hostile:false,formation:'loose'}],
        events:[{id:'resistance-raid',after:1,trigger:{kind:'proximity',group:'duty-post',distance:4000},effects:[],fleetEncounter:{row:'centauri-narn-occupation',position:landmarkPoint('narn','narn-port',{across:1200,up:168,along:1160}),axis:Math.PI/2},hail:harinRaid},jadorCover('duty-post'),...jadorEngage,jadorHail],
        objective:{type:'deliver',cargo:'clinic-supplies',systemId:'narn',portId:'narn-port'},
        onSuccess:'clinic',onFailure:'seized'
      },
      run:{
        title:'Past the occupation customs',
        instruction:'Keep outside the customs ship’s scan ring and dock at the Narn Relief Anchorage.',nameTags:['jador-cruiser'],
        hails:[{id:'closing',speaker:'Occupation customs',text:'Vessel on approach to Narn, you are closing on our inspection range. Stand by to be scanned.',systemId:'narn',trigger:{kind:'scanWarning',group:'customs'}}],
        text:'The occupation customs ship has turned to intercept. Keep moving beyond its scan ring and dock at the Narn Relief Anchorage. The charted left flank gives you room to get around it.',
        alert:'A completed scan costs the crate. If customs identifies it or you open fire, expect a Centauri response.',
        enter:[{type:'spawn',group:'customs',systemId:'narn',position:landmarkPoint('narn','gate',{up:8,along:-1958.2}),ships:[{hullId:'vorchan',name:'Occupation customs',role:'customs-checkpoint',faction:'centauri',stock:0,credits:0}],hostile:false,formation:'loose'}],
        events:[{id:'resistance-raid',after:1,trigger:{kind:'proximity',group:'customs',distance:4000},effects:[],fleetEncounter:{row:'centauri-narn-occupation',position:landmarkPoint('narn','narn-port',{across:1200,up:168,along:1160}),axis:Math.PI/2},hail:harinRaid},jadorCover('customs'),...jadorEngage,jadorHail],
        objective:{type:'smuggle',cargo:'clinic-supplies',systemId:'narn',portId:'narn-port',mustAvoidDetection:true,detectorGroup:'customs',detectionRadius:420,pursueOnActivation:true,scannerLabel:'occupation customs',
          inspectionResponse:{speaker:'Occupation customs, open channel',text:'All Centauri vessels in this system, I regret that this captain has mistaken our courtesy for permission. You have the transponder. Stop that ship.'}},
        // Only a waypoint: the straight way from the gate to the berth goes through the scan ring.
        optional:{id:'round-customs',label:'Go wide of the customs ship',navigateFirst:true,quiet:true,objective:{type:'travel',systemId:'narn',position:landmarkPoint('narn','gate',{across:1300,along:-1358.2}),radius:250}},
        onSuccess:'clinic',onFailure:'seized'
      },
      clinic:{
        title:'After they won',at:at('narn','narn-port'),
        departLine:'Ha’Rin catches your sleeve at the anchorage hatch. “A moment, Captain. You are leaving with an empty hold, and I have wounded here who will die without a hospital.”',
        text:'Ha’Rin checks the crate twice. A nurse takes the anaesthetic straight to the treatment table, where a patient with a crushed leg is waiting.\n\nHa’Rin: “The last relief ship came a week ago. Since the surrender, nobody. They think it is over.” Ha’Rin starts the count again.\n\nThen Ha’Rin nods at the stretchers by the hatch. “Na’Kal’s cruiser kept your lane open. These are its worst wounded. Our government has surrendered, so that ship has no port to take them to, and I have no beds. Babylon 5 has a Medlab. Your hold is empty now, Captain. Will you take them there?”',
        voices:[{speaker:'Ha’Rin',text:'A third short. The occupation will sell it back to us, I expect. The rest is enough for a month.',when:{flag:'ch2.clinicCargo',equals:'declared'}},
          {speaker:'Ha’Rin',text:'All of it. Every box. I will not ask how.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[continueTo('open','homeward','Take the wounded home','The clinic on Narn is open. Na’Kal’s wounded ride in your hold to Babylon 5’s Medlab, five jumps away.',{effects:[flag('ch2.clinicOpen',true),remember('ha_rin'),woundedLot,flag('ch2.narnWounded','aboard')]})]
      },
      seized:{
        title:'The occupation took the crate',
        instruction:'Dock at the Narn Relief Anchorage. The wounded are still waiting.',
        text:'The occupation customs took the crate, or it was lost before the anchorage. Ha’Rin’s clinic stays open, with almost no medicine.\n\nHa’Rin, by relay: “Dock anyway, Captain. The crate is gone. The wounded are not.”',
        // A crate can be lost near the customs ship, before `jador-cover` plays: whoever comes home this way has still met Na’Kal.
        hails:[{id:'harin-dock',speaker:'Ha’Rin, by relay',text:'Dock anyway, Captain. The crate is gone. The wounded are not.',systemId:'narn',trigger:{kind:'presence'}},
          {id:'nakal',speaker:'Captain Na’Kal, Narn cruiser',text:'Relief ship, this is Captain Na’Kal. I know about the crate. Dock. My worst wounded are at that hatch, and this lane stays open until you have them.',systemId:'narn',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'narn',portId:'narn-port'},onSuccess:'seizedWounded'
      },
      seizedWounded:{
        title:'Nothing to unload',at:at('narn','narn-port'),
        text:'Ha’Rin meets you at the hatch with an empty list and a row of stretchers.\n\nHa’Rin: “No crate, so your hold is empty. Good. Na’Kal’s cruiser kept the lane open for you, and it has nowhere left to go. These are its worst wounded. Babylon 5 has a Medlab. Take them there.”',
        objective:{type:'choice'},
        choices:[continueTo('turnHome','homeward','Take the wounded home','Na’Kal’s wounded ride in your hold to Babylon 5’s Medlab, five jumps away.',{effects:[flag('ch2.clinicOpen',false),woundedLot,flag('ch2.narnWounded','aboard')]})]
      },
      homeward:{title:'Return to Babylon 5',instruction:'Jump to Epsilon and dock at Babylon 5 with the wounded Narn.',text:'Plot a course home and bring Na’Kal’s wounded to Babylon 5’s Medlab.',
        // One call at each place the ship passes, since the radio shows only the newest. The wounded speak while they are aboard: one as the ship leaves Narn, one on the lane.
        events:[{id:'gunner',after:3,when:{flag:'ch2.narnWounded',equals:'aboard'},trigger:{kind:'elapsed',since:'flight'},effects:[],
          hail:{speaker:'Ko’Mar, Narn gunner, in your hold',text:'Captain? I am Ko’Mar. I served the forward guns. They have put us down facing the wall. Are we still over Narn? I would like someone to tell me when it is gone.',systemId:'narn'}}],
        hails:[{id:'sheridan',speaker:'Captain John Sheridan, Babylon 5',text:'This is Sheridan, to anybody flying Narn relief. You heard the council. G’Kar stays on Babylon 5 for as long as he needs to. If you see his people, tell them that.',systemId:'kar_desh_belt',trigger:{kind:'presence'}},
        {id:'engine-hand',speaker:'Sha’Tel, Narn engine hand, in your hold',text:'Ko’Mar is asleep. He is nineteen. He asked me whether we still have a ship to go back to, and I told him yes. I do not know if that was true.',systemId:'gthar_approach',when:{flag:'ch2.narnWounded',equals:'aboard'},trigger:{kind:'presence'}},
        {id:'vestara',speaker:'Ves’Tara, by relay',text:'Captain, it is Ves’Tara. Ha’Rin’s relay says that you reached the relief anchorage. We did not know whether the bombs had left anything standing. I have told the other Narn here that it is still open. They made me say it twice.',systemId:'wayfarer',trigger:{kind:'presence'}},
        {id:'cc-cleared',when:{not:{flag:'ch2.narnWounded',equals:'aboard'}},speaker:'Babylon 5 C&C',text:'Civilian, you’re cleared straight in, bay four. Commander Ivanova wants you on the deck before your engines cool. Her words: don’t keep her waiting.',systemId:'epsilon',trigger:{kind:'presence'}},
        {id:'clinic-open',slot:'clinic',speaker:'Ha’Rin, by relay',text:'The patient with the crushed leg is awake. The nurse thinks we saved it.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch2.clinicOpen',equals:true}},
        {id:'clinic-short',slot:'clinic',speaker:'Ha’Rin, by relay',text:'We have sent two patients to a clinic across town. I hope they have what we ran out of.',systemId:'new_harbor',trigger:{kind:'presence'},when:{flag:'ch2.clinicOpen',equals:false}},
        {id:'medlab',speaker:'Dr. Franklin, Medlab',text:'Captain, Franklin. Ha’Rin’s list came through: burns, blast injuries, two I don’t like the sound of. My team is at bay four, and so is Commander Ivanova. Fly smooth. I’d like them delivered in the condition you found them.',systemId:'epsilon',trigger:{kind:'presence'},when:{flag:'ch2.narnWounded',equals:'aboard'}}],
        // The wounded go to Medlab on docking. A hold lost on the way (ship destroyed) still comes home to the sanctuary briefing, without them.
        objective:{type:'deliver',cargo:'narn-wounded',systemId:'epsilon',portId:'station'},branches:[{when:{flag:'ch2.narnWounded',equals:'aboard'},next:'sanctuaryDock',effects:[flag('ch2.narnWounded','medlab')]}],onSuccess:'sanctuaryDock',onFailure:'sanctuaryDock'},
      sanctuaryDock:{
        title:'Sanctuary',at:at('epsilon','station'),
        // She is gone before the attaché speaks: later she hunts the seller and does not know who it was.
        departLine:'Ivanova’s voice comes over the bay speaker. “Civilian, I can see your ship from here, and I can’t see you in it. The clock is running.”',
        text:'The bay crew waves you in and clears the deck behind you. Commander Ivanova is at the hatch panel, already in a flight suit, helmet under her arm.\n\nIvanova: “A Narn cruiser asked us for sanctuary an hour ago. Captain Na’Kal. He says you’ve met: you were the relief ship on his lane at Narn. It’s crippled and hiding behind Epsilon III, and every Centauri with a sensor is sniffing for it. Alpha Wing launches in ten minutes. You fly with us. Fuel, arm, and don’t make me come looking for you.” She is out of the bay before you can answer, and the lift doors close behind her.\n\nOnly then does a Centauri in house colours step out from behind the cargo stacks. He bows a little lower than he needs to.\n\nLord Refa’s attaché: “Captain, a moment, I beg you. I have the honour to speak for Lord Refa, one of the great lords of the Centauri court, who has done more than any man there to win this war. Our scouts will find that unfortunate ship within the hour. You could spare them the trouble, and be thanked most generously. The Narn have surrendered, Captain. History has chosen its side. It is so much more comfortable to be on the right page of its ledger.”',
        voices:[{speaker:'Commander Susan Ivanova, on the bay speaker',text:'Franklin has your passengers, and he’s already yelling at them to lie still. Their ship is still out there. Let’s go get the rest of them.',when:woundedHome}],
        objective:{type:'choice'},
        choices:[
          {id:'bounty',label:'Sell Refa the cruiser’s hiding place',pull:'ambition',consequence:'Refa’s office pays you, and the Centauri scouts go straight to the cruiser. If it falls, the two hundred Narn aboard are killed or taken prisoner. The fight is harder. The Narn will learn who sold them.',next:'sanctuaryBattle',
            effects:[{type:'credits',amount:bountyCredits,scope:'actor',timing:'immediate'},flag('ch2.sanctuaryBounty','taken'),...greatFavour('centauri','narn','The Narn know who sold the cruiser’s hiding place.')]},
          {id:'refuse',label:'Refuse, and fly with Ivanova',pull:'order',consequence:'The attaché lets you pass, and you launch in Alpha Wing’s formation. He reports to Lord Refa that you said no.',next:'sanctuaryBattle',
            effects:[flag('ch2.sanctuaryBounty','refused'),remember('canon_ivanova'),...favour('narn','centauri','Refa’s attaché reported your refusal.')]},
          // Word of mouth: `ch2.sanctuaryBounty` stays 'refused' (the cruiser was never sold); `ch2.sanctuaryDecoy` is what this answer adds.
          {id:'decoy',label:'Sell him a wreck instead',pull:'order',
            when:{word:'warm-wreck'},requirement:'The salvage witness at Gorash VII Civilian Anchorage once lost something near Babylon 5 that looks like a ship in hiding. You can leave and come back.',
            consequence:'You give him the position of a dead cruiser with a warm reactor. Refa’s office pays half in advance. The scouts still search behind Epsilon III, and the Centauri will remember who lied to them.',next:'sanctuaryBattle',
            effects:[{type:'credits',amount:bountyCredits/2,scope:'actor',timing:'immediate'},flag('ch2.sanctuaryBounty','refused'),flag('ch2.sanctuaryDecoy',true),remember('canon_ivanova'),...favour('narn','centauri','Refa’s office paid you for a dead wreck.')]}]
      },
      sanctuaryBattle:{
        title:'Behind Epsilon III',
        instruction:'Keep the Centauri fighters off the Narn cruiser until it reaches the gate and jumps.',
        text:'Launch with Alpha Wing and form on Commander Ivanova. Fly to the Narn cruiser behind Epsilon III. Keep the Centauri fighters off it until it reaches the gate and jumps.',
        alert:'Keep the Narn cruiser alive. It must hold short of the gate until the Centauri warship is destroyed.',
        hails:[
          {id:'bounty-reply',speaker:'Lord Refa’s attaché',text:'A wise answer, Captain. Lord Refa remembers his friends, and remembers them generously. The credits will be waiting. Do fly carefully. It would be a shame to lose an investment.',systemId:'epsilon',when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'presence'}},
          {id:'refuse-reply',speaker:'Lord Refa’s attaché',text:'As you wish, Captain. I shall tell Lord Refa that you declined. He is a patient man, and he keeps such careful lists. Do give the Narn my regards, while there is still somebody to receive them.',systemId:'epsilon',when:{all:[{flag:'ch2.sanctuaryBounty',equals:'refused'},{not:{flag:'ch2.sanctuaryDecoy',equals:true}}]},trigger:{kind:'presence'}},
          {id:'decoy-reply',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Civilian, two Centauri fighters just opened fire on a piece of scrap. They are demanding its surrender. I don’t know who gave them that heading, but I’d like to buy him a drink. The rest are still coming.',systemId:'epsilon',when:{flag:'ch2.sanctuaryDecoy',equals:true},trigger:{kind:'presence'}},
          {id:'launch',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Alpha Wing, form on me. Civilian, you’re Alpha Six. Stay on my wing, keep the chatter short, and if you see anything Centauri, say so before it shoots you.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'there-she-is',slot:'there-she-is',speaker:'Commander Susan Ivanova, Alpha Leader',text:'There she is: two engines and a prayer. Narn cruiser, Babylon 5 Alpha Leader. You asked for sanctuary. Congratulations, you got us.',systemId:'epsilon',when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'proximity',group:'narn-cruiser',distance:3000}},
          {id:'there-she-runs',slot:'there-she-is',speaker:'Commander Susan Ivanova, Alpha Leader',text:'There she is, already burning for the gate. Somebody gave the Centauri directions. When this is over, I’m going to give them some too. Alpha Wing, close on her.',systemId:'epsilon',when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'proximity',group:'narn-cruiser',distance:3000}},
        ],
        events:[
          {id:'alpha-launch',after:0,trigger:{kind:'elapsed',since:'flight'},effects:[
            {type:'spawn',group:'alpha-lead',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{up:90,along:70}),ships:[{hullId:'starfury',name:'Commander Ivanova, Alpha Leader',role:'support',invulnerable:true,faction:'earth'},{hullId:'starfury',name:'Alpha Wing Starfury',role:'support',tier:'veteran',toughness:2,faction:'earth'}],hostile:false,defendGroup:'narn-cruiser',defendFightersOnly:true,defendRadius:1500,formation:'loose'},
            {type:'spawn',group:'alpha-wing',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{across:60,up:60,along:40}),ships:[{hullId:'starfury',name:'Alpha Wing Starfury',role:'support',tier:'veteran',toughness:2,count:wingSize,faction:'earth'}],hostile:false,defendGroup:'narn-cruiser',defendFightersOnly:true,formation:'loose'}]},
          // The banter fills the run out to the cruiser, which the wing makes at its own pace.
          {id:'terminator',after:22,unless:'spotted',trigger:{kind:'elapsed',since:'flight'},effects:[],
            hail:{speaker:'Alpha 2',text:'Alpha Two. Crossing the terminator. Sensors are mush this close to the planet: rocks, ice, and my own reflection.',systemId:'epsilon'}},
          {id:'discipline',after:24,following:'terminator',unless:'spotted',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Then stop admiring your reflection, Alpha Two. If we can’t see her, neither can the Centauri. Radio discipline. That means you too, Civilian.',systemId:'epsilon'}},
          // Approaching the ward brings the scouts immediately. Without an escort they find her themselves after a head start.
          // Bounty: they come early on a timer, the cruiser runs before Alpha Wing is there, and the paid scout gloats on the open channel. Either way
          // the scouts mark it and stay on it holding fire (escortGraceSeconds) until an Alpha pilot is with the cruiser, then engage: one takes that
          // pilot (split), two strafe the cruiser. If the scouts all go down before one spots the cruiser, `scouts-down` releases it anyway.
          // An idle pilot cannot stall them: `scouts-engage` turns them loose scoutPress seconds after the spotting (owner playtest 2026-12-04).
          {id:'hunt-late',after:0,when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'elapsed',since:'flight'},stage:{group:'narn-cruiser',distance:scoutTrip,patience:90},effects:[spawnSanctuaryScouts],
            hail:{speaker:'Alpha 3',text:'Alpha Leader, Alpha Three. Contacts rounding the limb of the planet, small and quick. Centauri scouts, and they’re looking hard.',systemId:'epsilon'}},
          // Ivanova is heard out first, so the cruiser may already be turning when the scout speaks.
          {id:'scouts-close',after:0,when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'range',group:'centauri-scouts',of:'narn-cruiser',distance:2400},effects:[]},
          {id:'scout-mark',after:7,following:'scouts-close',unless:'scouts-down',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Centauri scout',text:'Scout Two to the hunt. The Narn is cowering behind the third planet, like a rat behind a wall. Marking it for you now.',systemId:'epsilon'}},
          {id:'hunt-early',after:70,when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'elapsed',since:'flight'},effects:[spawnSanctuaryScouts],
            hail:{speaker:'Centauri scout',text:'Scout Two to the hunt. The Narn is exactly where our human friend said. How reliable they are, when paid. Marking it.',systemId:'epsilon'}},
          {id:'spotted',after:0,trigger:{kind:'range',group:'centauri-scouts',of:'narn-cruiser',distance:1800},effects:[{type:'release',groups:['narn-cruiser']}]},
          // She turns for the gate at once. Her captain says so when the scout has been heard, and who he is after that.
          {id:'spotted-call',after:13,following:'spotted',unless:'warship-entry',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'They have us. Babylon 5, we go to full burn for the gate. If we die, we die moving. G’Quan never taught us to die sitting still.',systemId:'epsilon'}},
          // Scouts shot down (or disabled) before any of them got near enough to spot the cruiser: it goes anyway, so the warship still comes.
          {id:'scouts-down',after:0,unless:'spotted',trigger:{kind:'down',group:'centauri-scouts'},effects:[{type:'release',groups:['narn-cruiser']}],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'The scouts are gone, but they will have called us in. Babylon 5, we go to full burn for the gate now. Stay with us.',systemId:'epsilon'}},
          {id:'called',after:0,trigger:{kind:'elapsed'},when:{any:[{eventFired:'spotted-call'},{eventFired:'scouts-down'}]},effects:[]},
          {id:'jador',after:10,following:'called',unless:'warship-entry',when:{all:[{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},{not:woundedHome}]},trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'Alpha Leader, this is Captain Na’Kal. Two engines, half a crew, wounded in every corridor. We waited a century for the Centauri to leave Narn. We will not die waiting for them here.',systemId:'epsilon'}},
          {id:'jador-carried',after:10,following:'called',unless:'warship-entry',when:{all:[{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},woundedHome]},trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'Alpha Leader, this is Captain Na’Kal. Two engines, half a crew, and my worst wounded already in your Medlab. Relief ship, I see you. You carried my crew once today. Carry the rest of us to that gate.',systemId:'epsilon'}},
          {id:'scouts-engage',after:scoutPress,following:'spotted',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'centauri-scouts',attackGroup:'narn-cruiser'}],
            hail:{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Alpha Wing, stay with the cruiser. Civilian, if you’re looking for a medal, it’s on the other side of that gate.',systemId:'epsilon'}},
          {id:'signature',after:65,following:'spotted',unless:'warship-entry',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. The gate lane is clear of traffic. We have a jump signature building on the far side, and it is not small.',systemId:'epsilon'}},
          // The capital and the gate fighters hold fire through the open-channel exchange.
          {id:'warship-entry',after:0,trigger:{kind:'range',group:'narn-cruiser',of:'gate',distance:6000},effects:[
            {type:'spawn',group:'centauri-warship',systemId:'epsilon',position:warshipEntry,post:warshipPost,postYaw:warshipPostYaw,ships:[{hullId:'octurion',name:'Centauri warship',role:'attacker',faction:'centauri',tier:'champion'}],hostile:true,hostileOnRelease:true,attackGroup:'narn-cruiser',hold:true,arrival:'gate',formation:'loose'}]},
          {id:'warship',after:0,trigger:{kind:'gateArrival',group:'centauri-warship'},effects:[
            {type:'spawn',group:'centauri-wave',systemId:'epsilon',position:wavePost,ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:waveSize,tier:'green',faction:'centauri'}],hostile:true,hostileOnRelease:true,attackGroup:'alpha-wing',hold:true,formation:'loose'},
            {type:'spawn',group:'centauri-wave-b',systemId:'epsilon',position:waveFlank,ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:waveSizeB,tier:'veteran',faction:'centauri'}],hostile:true,hostileOnRelease:true,attackGroup:'narn-cruiser',hold:true,formation:'loose'}],
            // One scene: the warship and its demand, then the Narn ship while Sheridan answers.
            beat:{focus:'centauri-warship',seconds:wardGateSeconds+ultimatumSeconds,cue:'critical',camera:'frame',from:warshipSide,label:true},
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Jumpgate active. One Centauri battlecruiser coming through. Clear the lane.',systemId:'epsilon'}},
          {id:'vettari',after:0,trigger:{kind:'gateArrival',group:'centauri-warship',phase:'emerged'},effects:[],
            hail:{...vettariUltimatum,systemId:'epsilon',urgent:true}},
          {id:'sheridan',after:ultimatumSeconds,following:'vettari',trigger:{kind:'elapsed'},effects:[],
            beat:{focus:'narn-cruiser',seconds:protectionSeconds,cue:'critical',camera:'frame',from:'side',label:true,line:null},
            hail:{...sheridanProtection,systemId:'epsilon',urgent:true}},
          {id:'wave',after:protectionSeconds,following:'sheridan',trigger:{kind:'elapsed'},effects:[{type:'release',groups:['centauri-wave','centauri-wave-b']}],
            hail:{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Here come the fighters, and they’re not here for the view. Alpha Wing, break and engage. Nobody touches that cruiser.',systemId:'epsilon'}},
          {id:'reserve',after:5,following:'wave',unless:'warship-down',when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'elapsed'},effects:[
            {type:'spawn',group:'centauri-reserve',systemId:'epsilon',position:reservePost,ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:5,tier:'green',faction:'centauri'}],hostile:true,attackGroup:'alpha-wing',formation:'loose'}]},
          // The capital opens fire on the same order as the fighters, wherever the pilot is.
          {id:'grid-opens',after:0,following:'wave',trigger:{kind:'elapsed'},effects:[{type:'release',groups:['centauri-warship']},{type:'bombard',systemId:'epsilon',portId:'station',group:'centauri-warship',aim:[0,0,100]}],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Wing, keep clear of the grid’s firing line. Defence batteries have the Centauri battlecruiser. The Narn cruiser will hold short until that ship is destroyed.',systemId:'epsilon'}},
          {id:'station-fires',after:3,following:'grid-opens',trigger:{kind:'range',group:'centauri-warship',of:'gate',distance:gridOpens},effects:[{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
            hail:{speaker:'Captain John Sheridan, Babylon 5',text:'That’s enough. They had their warning, and they made their choice. Defence grid, target the Centauri warship. Only the warship. Fire.',systemId:'epsilon'}},
          {id:'hull-half',after:0,trigger:{kind:'hull',group:'narn-cruiser',fraction:.5},effects:[],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'We are hit hard. Fires on three decks. We are still moving. Tell the Centauri it will take more than this.',systemId:'epsilon'}},
          {id:'hull-quarter',after:0,trigger:{kind:'hull',group:'narn-cruiser',fraction:.25},effects:[],
            hail:{speaker:'Captain Na’Kal, Narn cruiser',text:'We are losing the engines. One more pass and we will not reach the gate. Alpha Leader, if you have a miracle, spend it now.',systemId:'epsilon'}},
          {id:'warship-disabled',after:0,trigger:{kind:'disabled',group:'centauri-warship'},effects:[],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Centauri battlecruiser is dead in space. The grid is still firing. Narn cruiser, hold short of the gate.',systemId:'epsilon',urgent:true}},
          {id:'warship-down',after:0,trigger:{kind:'destroyed',group:'centauri-warship'},effects:[
            {type:'ceaseFire',groups:centauriScreen},{type:'release',groups:centauriScreen,depart:true}],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Centauri battlecruiser destroyed. Keep the gate approach clear for the Narn.',systemId:'epsilon',urgent:true}},
          // The reserves initially pin Alpha Wing. They join the strike only if it stays intact after the escort has time to intercept.
          {id:'reserve-attack',after:20,following:'reserve',unless:'warship-down',
            trigger:{kind:'pressure',group:'narn-cruiser',attackers:['centauri-wave-b'],distance:3000,atLeast:waveSizeB},
            effects:[{type:'retarget',group:'centauri-reserve',attackGroup:'narn-cruiser'}]},
          // The same without the bounty: Alpha Wing's own four turn on the cruiser if nobody has thinned the strike by then, so the wing cannot win it alone.
          {id:'strike-pressed',after:35,following:'wave',unless:'warship-down',when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},
            trigger:{kind:'pressure',group:'narn-cruiser',attackers:['centauri-wave-b'],distance:3000,atLeast:waveSizeB-1},
            effects:[{type:'retarget',group:'centauri-wave',attackGroup:'narn-cruiser'}]},
          // The crossing that the pilot fought for is seen: she runs into the gate, and it closes behind her.
          {id:'jump-out-sold',after:0,when:soldCruiser,trigger:{kind:'gateDeparture',group:'narn-cruiser'},effects:[],beat:{camera:'frame',focus:'narn-cruiser',from:'behind',seconds:11,
            line:{speaker:'Captain Na’Kal, Narn cruiser',text:'Babylon 5, Alpha Wing. The Centauri came straight to us. Someone told them where we were, and I will learn who. G’Quan keep those who stood with us. Jumping now.'}}},
          {id:'jump-out',after:0,when:{all:[{not:soldCruiser},{not:woundedHome}]},trigger:{kind:'gateDeparture',group:'narn-cruiser'},effects:[],beat:{camera:'frame',focus:'narn-cruiser',from:'behind',seconds:11,
            line:{speaker:'Captain Na’Kal, Narn cruiser',text:'Babylon 5, Alpha Wing. On Narn they will hear who stood with us when no one else would. G’Quan keep you. Jumping now.'}}},
          {id:'jump-out-carried',after:0,when:{all:[{not:soldCruiser},woundedHome]},trigger:{kind:'gateDeparture',group:'narn-cruiser'},effects:[],beat:{camera:'frame',focus:'narn-cruiser',from:'behind',seconds:11,
            line:{speaker:'Captain Na’Kal, Narn cruiser',text:'Babylon 5, Alpha Wing, relief ship. Keep my wounded until we can come for them. On Narn they will hear who stood with us. G’Quan keep you. Jumping now.'}}}
        ],
        enter:[
          {type:'spawn',group:'narn-cruiser',systemId:'epsilon',position:cruiserHide,ships:[{hullId:'gquan',name:'Damaged Narn cruiser',role:'passenger-ferry',tier:'elite',canDisable:false,friendGuard:true,scriptedHullFloor:.05,battleDamage:.6,faction:'narn'}],route:{destination:gateStop('epsilon'),speed:cruiserSpeed,independent:true,gateDeparture:true,gateWaitForDestroyed:'centauri-warship',gateHoldPosition:cruiserHold,holdWeapons:'guns',pace:true},hold:true,hostile:false,formation:'loose'}
        ],
        objective:{type:'escort',group:'narn-cruiser',systemId:'epsilon',destination:gateStop('epsilon'),radius:250,minSurvivors:1},
        failureBranches:[{when:{not:{groupDown:'narn-cruiser'}},next:'cruiserStranded'}],timeout:900,onSuccess:'cruiserEscaped',onFailure:'cruiserLost'},
      cruiserEscaped:{title:'Through the gate',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        text:'The Narn cruiser slips through the gate and vanishes into hyperspace. Babylon 5 recalls Alpha Wing. Command has a great deal to explain to Earth.\n\nIvanova: “Earth is going to scream. The Centauri are going to scream. There\'s always a boom tomorrow. Today, the Narn got away. Good flying, Alpha Wing.”',
        voices:[{slot:'ivanova',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Civilian, that scout knew where to look, and he thanked a human for it. I’m making a list of every human who knew. It’s a short list. You’re on it. So am I.',when:soldCruiser},
          {slot:'ivanova',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Civilian, first round’s on Babylon 5. Second’s on you.'},
          {speaker:'Your account',text:'Lord Refa’s money is in your account before you have landed. It came through a Centauri trading house, and it does not say what it was for.',when:{flag:'ch2.sanctuaryBounty',equals:'taken'}},
          {speaker:'Dr. Franklin, Medlab',text:'I just told a ward full of Narn their ship made the jump. Half of them tried to get out of bed. Captain, next time warn me before you bring me good news.',when:woundedHome}],
        objective:{type:'choice'},choices:[continueTo('homeSafe','night','The cruiser got away','Stay on Babylon 5 for the evening.',{effects:[flag('ch2.sanctuaryCruiser','escaped')]})]},
      cruiserStranded:{title:'The crossing closes',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        // The warship comes only when the cruiser nears the gate, so neither of these two pages may count on it.
        text:'The cruiser is still short of the gate when Babylon 5 recalls Alpha Wing. The station’s batteries deal with whatever the Centauri have left out there. Hours later the Narn go through alone, with nobody flying beside them.',
        objective:{type:'choice'},choices:[continueTo('homeStranded','night','Report the missed crossing','Stay on Babylon 5 for the evening.',{effects:[flag('ch2.sanctuaryCruiser','stranded')]})]},
      cruiserLost:{title:'Short of the gate',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        text:'The Narn cruiser goes dark short of the gate, burning on three decks. Babylon 5’s batteries deal with whatever the Centauri have left out there. Rescue shuttles bring back eleven Narn too badly hurt to travel. The others get one engine lit and take their ship through the gate, with a hundred dead aboard.\n\nIvanova: “They got out. That was the station, and them. A hundred of their people are dead, and we were the escort. Land, Civilian. Write it up, and don’t make it sound better than it was.”',
        voices:[{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Somebody sold them that ship. A hundred dead Narn for a handful of Centauri ducats. Land, Civilian. When I find the seller, I’ll be very Russian about it.',when:{flag:'ch2.sanctuaryBounty',equals:'taken'}},
          {speaker:'Dr. Franklin, Medlab',text:'The Narn you brought me are asking who else is alive. I’m giving them the eleven names I have. It isn’t enough, and they know it.',when:woundedHome}],
        objective:{type:'choice'},choices:[continueTo('homeLost','night','The cruiser was crippled','Stay on Babylon 5 for the evening.',{effects:[flag('ch2.sanctuaryCruiser','lost')]})]},
      night:{
        title:'Home to Babylon 5',
        instruction:'Dock at Babylon 5.',
        text:'Dock at Babylon 5.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        // The fall of night always plays (the year turns either way). The mission is a success only when the clinic is open and the cruiser
        // got away: losing the cruiser you were flying cover for is a failure (owner 2026-12-11), as losing the crate is.
        branches:[{when:{all:[{flag:'ch2.clinicOpen',equals:true},{flag:'ch2.sanctuaryCruiser',equals:'escaped'}]},next:'fall'},
          {when:{flag:'ch2.clinicOpen',equals:true},next:'fallLost'}],
        onSuccess:'fallAfter'
      },
      fall:{
        title:'The fall of night',at:at('epsilon','station'),
        departLine:'Half the garden is still looking up at the empty drum. Nobody is in a hurry to go back to work, and for a moment neither are you.',
        text:gardenApology,
        // `fall` always follows an escape (night's branch), so it carries no debris-field voice.
        voices:[{speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Captain Na’Kal sent a message for you: the Narn remember. He said you would understand.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},{not:soldCruiser},{not:woundedHome}]}},
          {speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Captain Na’Kal sent a message for you: the Narn remember. In Medlab, the wounded you carried home asked a nurse to tell you too, in case nobody else had.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},{not:soldCruiser},woundedHome]}},
          whoTold,
          londoSawNothing],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keep','success','Keep it to yourself','End Chapter 2 · the year turns to 2260',{epilogue:'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5 under Sheridan’s protection, and the clinic on Narn is open.\n\n'+vorlonRecap})]
      },
      fallAfter:{
        title:'The fall of night',at:at('epsilon','station'),
        departLine:'Half the garden is still looking up at the empty drum. Nobody is in a hurry to go back to work, and for a moment neither are you.',
        text:gardenText,
        voices:[{speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Its captain asked us to pass on his thanks.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},{not:soldCruiser}]}},whoTold,{speaker:'Babylon 5 control',text:'The Narn cruiser made the jump on one engine. Eleven of her wounded are in Medlab. She took her dead with her.',when:{flag:'ch2.sanctuaryCruiser',equals:'lost'}},
          {speaker:'Babylon 5 control',text:'The Narn cruiser went through the gate an hour ago. Nobody flew her out. Her captain sent no message.',when:{flag:'ch2.sanctuaryCruiser',equals:'stranded'}},
          londoSawNothing],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keepAfter','failure','Keep it to yourself','No fee · End Chapter 2 · the year turns to 2260',{
          epilogue:crateLost(cruiserAlone),
          epilogues:[{when:{all:[woundedHome,{flag:'ch2.sanctuaryCruiser',equals:'escaped'}]},text:crateLost(woundedSaved+' His cruiser reached the gate with you beside it.')},
            {when:woundedHome,text:crateLost(woundedSaved+' '+cruiserAlone)},
            {when:{flag:'ch2.sanctuaryCruiser',equals:'escaped'},text:crateLost('Na’Kal’s cruiser reached the gate with you beside it.')}]})]
      },
      fallLost:{
        title:'The fall of night',at:at('epsilon','station'),
        departLine:'Half the garden is still looking up at the empty drum. Nobody is in a hurry to go back to work, and for a moment neither are you.',
        text:gardenText,
        voices:[{speaker:'Babylon 5 control',text:'The Narn cruiser made the jump on one engine. Eleven of her wounded are in Medlab. She took her dead with her.',when:{flag:'ch2.sanctuaryCruiser',equals:'lost'}},
          {speaker:'Babylon 5 control',text:'The Narn cruiser went through the gate an hour ago. Nobody flew her out. Her captain sent no message.',when:{flag:'ch2.sanctuaryCruiser',equals:'stranded'}},
          londoSawNothing],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keepLost','failure','Keep it to yourself','No fee · End Chapter 2 · the year turns to 2260',{epilogue:'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5, and the clinic on Narn is open. The Narn cruiser got away, but you could not protect it.\n\n'+vorlonRecap})]
      }
    }
  },
  {
    id:'side-missing',version:29,kind:'arc',chapter:2,
    canon:{event:'A chain of people hides unregistered telepaths, and the Psi Corps hunts them',episode:'A Race Through Dark Places',year:2259},
    title:'One missing person',
    contact:{name:'Nella Orr',role:'Freeport shift worker',systemId:'copper_exchange',portId:'copper_exchange-port'},
    offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Nella Orr',approach:'bar'},
    premise:'Nella Orr’s friend Sera has missed two shifts. Sera is a telepath who never registered, and since the President died the Corps has been twitchy.',
    brief:{job:'Find out where Nella’s friend Sera has gone, and help if she asks.',success:'Sera’s own answer reaches Nella.',failure:'No answer comes back from Sera.',
      risks:['psi-attention','lasting-choices']},
    stakes:'Two to four jumps to find her, depending on who you ask, and perhaps three more. 200 cr on success.',
    requirements:{resolved:['ch1-chrysalis'],minYear:2259},
    start:'missing',
    rewards:{credits:200,failureCredits:0,poolFrom:'a Mokafa patrol’s kit',
      pool:[{outfit:'defenseLaser',grade:'Rare',odds:40},{outfit:'gimbalJets',grade:'Rare',odds:25},{outfit:'listeningArray',grade:'Rare',odds:35}]},
    nodes:{
      missing:{
        title:'Two missed shifts',at:at('copper_exchange','copper_exchange-port'),
        departLine:'Nella Orr slaps the folded file flat on the bar as you rise. “Two shifts, Captain. Three tomorrow. Help me decide where this goes before I lose my nerve.”',
        text:'Nella Orr has a folded file under her palm.\n\nNella: “Sera’s missed two shifts. Sera doesn’t miss shifts.” She taps the file. “Work record, family, all of it. The Corps has been twitchy since the President died, and Sera’s a telepath who never registered. When they find one, they take her. You leave your family, and you work for the Corps till you die. Tamsin Roke at Proxima could find her through the Corps, but Roke keeps copies. Ketra Voss in Down Below will trade her address for the file. The whole file.”',
        voices:[{speaker:'Nella Orr',text:'You remember Iona Vale, from the ferry? She’s in the Corps now. She says the liaison was decent to her.',when:{any:[{flag:'ch1.ionaFate',equals:'registered'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:true}]}]}},
          {speaker:'Nella Orr',text:'You remember Iona Vale, from the ferry? She says never give the Corps a file you can’t take back.',when:{any:[{flag:'ch1.ionaFate',equals:'free'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:false}]}]}},
          {speaker:'Nella Orr',text:'I was expecting to hear from Iona Vale at Cutter Anchorage. Quiet Ash never made it in.',when:{flag:'ch1.ionaFate',equals:'ferry-failed'}}],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (audit 2026-11-28): serving the Psi Corps is ◆; keeping the Corps out is ◇.
          {id:'liaison',label:'Report her through the Corps liaison',pull:'ambition',consequence:'Tamsin Roke gives you the address and keeps a copy of Sera’s private information on Corps records.',
            next:'liaison',effects:[flag('side.missing','liaison'),remember('psi_liaison_tamsin_roke'),{type:'psiHeat',amount:-2,reason:'You reported a telepath through the Corps liaison'}]},
          {id:'fixer',label:'Keep the Corps out of it: trade her file for her address',pull:'order',consequence:'Ketra Voss keeps the file and can use or sell it. The Corps gets no report from you.',
            next:'fixer',effects:[flag('side.missing','fixer'),remember('nella_orr')]},
          // Word of mouth: `side.missing` keeps the value later chapters read (Nella's side, not the Corps'); `side.missingBoard` is what this adds.
          {id:'board',label:'Pin a card where Sera will look for work',pull:'order',
            when:{word:'hiring-board'},requirement:'The pier warden at New Harbor Exchange finds people who have gone off without ever asking for them by name. You can leave and come back.',
            consequence:'No name, only a kettle that Nella draws because Sera would know it. The answer comes on the back: Tau Ceti, the bunk room past Cutter Anchorage. The file never leaves Nella’s hands.',
            next:'wayfarer',effects:[flag('side.missing','fixer'),flag('side.missingBoard',true),remember('nella_orr')]}
        ]
      },
      liaison:{
        title:'See the Corps liaison at Proxima',
        instruction:'Jump to Proxima and dock at the Proxima III Freight Ring to see Tamsin Roke.',
        text:'Take the gate course to Proxima and dock at the Proxima III Freight Ring, where Tamsin Roke keeps the Corps liaison office.',
        objective:{type:'dock',systemId:'proxima',portId:'proxima-port'},
        onSuccess:'roke'
      },
      roke:{
        title:'The liaison keeps a copy',at:at('proxima','proxima-port'),
        departLine:'Tamsin Roke speaks without looking up from her desk. “You came a long way to leave without the address, Captain. The Corps finds that interesting.”',
        text:'Tamsin Roke reads the file once, makes a copy for the Corps, and hands back the original.\n\nRoke: “Tau Ceti. A bunk room by Cutter Anchorage. She is not in trouble yet. Tell her to come to us soon, Captain. It goes better for people when we don’t have to fetch them.”',
        objective:{type:'choice'},
        choices:[continueTo('toTau Ceti','wayfarer','Go to Tau Ceti','Sera is at Tau Ceti.')]
      },
      fixer:{
        title:'Down Below trades',
        instruction:'Jump to Epsilon and dock at Babylon 5 to see Ketra Voss in Down Below.',
        text:'Jump to Epsilon and dock at Babylon 5. Ketra Voss keeps the quiet trade in Down Below.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'voss'
      },
      voss:{
        title:'An address for a file',at:at('epsilon','station'),
        departLine:'Ketra Voss whistles once, low, and two large friends drift into the corridor ahead of you. “We traded, pilot. You don’t walk off before you hear what you paid for.”',
        text:'Ketra Voss takes the file without looking at it.\n\nVoss: “Tau Ceti. Bunk room past Cutter Anchorage. The Corps won’t hear about it from me. But the file’s mine now, so tell your friend not to come asking for it back.”',
        objective:{type:'choice'},
        choices:[continueTo('toTau CetiB','wayfarer','Go to Tau Ceti','Sera is at Tau Ceti.')]
      },
      wayfarer:{
        title:'Find Sera at Tau Ceti',
        instruction:'Fly to Tau Ceti and dock at Cutter Anchorage to find Sera.',
        text:'Fly to Tau Ceti and dock at Cutter Anchorage.',
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'sera'
      },
      sera:{
        title:'A packed bag',at:at('wayfarer','wayfarer-port'),
        departLine:'Sera sets her packed bag down across the bunk-room door. “That ship leaves tonight whatever happens. I’d like to know what you’re telling Nella first.”',
        text:'Sera is alive, in a Tau Ceti bunk room, with a packed bag.\n\nSera: “It’s the freight boss at Mokafa, the man Nella and I work for. He’s found out what I am. He wants me back with a Corps badge on my collar, reading his buyers for him. There’s a ship waiting for me at Procyon. If you’ll take me, I’m on it. If not, I stay, and I walk into the liaison’s office myself before anyone drags me there.”',
        voices:[{speaker:'Sera',text:'Nella sold my file to find me? Of course she did. She always did think a door was for kicking.',when:{all:[{flag:'side.missing',equals:'fixer'},{not:{flag:'side.missingBoard',equals:true}}]}},
          {speaker:'Sera',text:'That’s our kettle on the card. It only pours if you hold the lid. I stood at that hiring board for ten minutes, telling myself not to write on the back.',when:{flag:'side.missingBoard',equals:true}}],
        objective:{type:'choice'},
        choices:[
          {id:'lawful',label:'Let the Corps process her',pull:'ambition',consequence:'Sera stays at Tau Ceti and goes to the Corps liaison herself. The Corps will keep her, and it keeps people for life.',
            next:'success',effects:[flag('side.sera','lawful'),credits(40),remember('psi_liaison_tamsin_roke'),{type:'psiHeat',amount:-2,reason:'You left Sera Tal to the Corps'}],epilogue:'Sera gives you a message for Nella. “Tell Nella where I am. I’ll see the liaison myself.”'},
          {id:'fled',label:'Fly her out tonight, as she asks',pull:'order',consequence:'Take Sera aboard and slip her past a Corps cutter to Procyon.',
            next:'ferry',effects:[cargo('sera-tal','Sera Tal, passenger',{quantity:0}),flag('side.sera','fled'),remember('sera_tal'),{type:'psiHeat',amount:13,flat:true,reason:'You agreed to fly an unregistered telepath out of Tau Ceti'}]}
        ]
      },
      ferry:{
        title:'The last leg',
        instruction:'Stay outside the Corps cutter’s scan rings and dock at Procyon Packet Station.',
        text:'Sera is aboard. The people who hide telepaths have a ship, the Open Choice, waiting for her at Procyon Packet Station. A Psi Corps cutter is searching ships between the Procyon gate and the station. Stay outside its scan rings and dock.',
        alert:'If the cutter finishes a scan, it takes Sera.',
        // Iona on the comm (card idea 1): the telepath from 1.2 came this way, or the Corps watches it.
        hails:[{id:'iona',speaker:'Iona Vale, by relay',text:'I came this way last year, Captain. The Psi Corps cutter scans every ship that comes close. Go wide around it, and don’t give it time to finish.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'ch1.ionaFate',equals:'free'}},
          {id:'roke',speaker:'Tamsin Roke, Corps liaison',text:'Captain, the Corps notes an unscheduled departure from Tau Ceti. I am sure it is nothing to do with Sera Tal. I am noting it anyway.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'ch1.ionaFate',equals:'registered'}},
          // The cutter calls every ship as it comes out of the gate, so the call is read before the ring is near; her own call on turning is then left unsaid.
          {id:'heave-to',speaker:'Psi Corps cutter',speakerGroup:'corps-cutter',text:'Vessel on that heading, heave to and stand by for inspection.',systemId:'farpoint_relay',trigger:{kind:'presence'}},
          {id:'sera-bored',speaker:'Sera, aboard',text:'That’s them. I can feel two of them from here. They’re bored. Let’s keep them bored.',systemId:'farpoint_relay',trigger:{kind:'presence'}},
          {id:'sera-looked-up',urgent:true,speaker:'Sera, aboard',text:'They’re scanning us. I can feel one of them concentrating. Please, Captain, get us away from here.',systemId:'farpoint_relay',trigger:{kind:'scanWarning',group:'corps-cutter'}},
          {id:'sera-past',speaker:'Sera, aboard',text:'They’ve stopped scanning. They think we’re nobody. …I’ve been holding my breath since Tau Ceti.',systemId:'farpoint_relay',trigger:{kind:'port',portId:'farpoint_relay-port',distance:1050,clearOf:'corps-cutter'}}],
        // On the straight line from where a ship comes out of the gate to the dock, a little past half way: straight on is scanned, and there is time to see her and go round.
        enter:[{type:'spawn',group:'corps-cutter',systemId:'farpoint_relay',position:landmarkPoint('farpoint_relay','gate',{across:-270,up:40,along:-1960}),ships:[{hullId:'psi-starfury',name:'Psi Corps cutter',role:'customs-checkpoint',faction:'psi',stock:0,credits:0}],hostile:false,formation:'loose'},
          {type:'spawn',group:'open-choice',systemId:'farpoint_relay',position:landmarkPoint('farpoint_relay','farpoint_relay-port',{across:260,up:70,along:260}),ships:[{hullId:'cargo',name:'Open Choice',role:'set-piece',invulnerable:true}],hostile:false,formation:'loose'}],
        enterOnArrival:'farpoint_relay',
        objective:{type:'smuggle',cargo:'sera-tal',systemId:'farpoint_relay',portId:'farpoint_relay-port',mustAvoidDetection:true,detectorGroup:'corps-cutter',detectionRadius:420,pursuitStartFactor:1.5,scanSeconds:2,scannerLabel:'Corps cutter'},
        onSuccess:'away',onFailure:'ferryLost'
      },
      away:{
        title:'The Open Choice',at:at('farpoint_relay','farpoint_relay-port'),
        speaker:{name:'Sera',role:'Leaving on the Open Choice',channel:'local'},
        text:'The captain of the Open Choice doesn’t give a name, and doesn’t ask for yours. Sera looks back once from the hatch: “Tell Nella that I’m safe, and that nobody made me go. Not the Corps, and not the boss at Mokafa.”',
        objective:{type:'choice'},
        choices:[continueTo('tellNella','answer','Call Nella','You call Mokafa from the Procyon dock.')]
      },
      // She answers by radio, so nobody flies back for one sentence.
      answer:{
        title:'Nella answers',at:at('farpoint_relay','farpoint_relay-port'),
        speaker:{name:'Nella Orr',role:'Freeport shift worker',channel:'message'},
        text:'The relay to Mokafa crackles. Behind Nella, somebody is shouting for a loader.\n\nNella: “She’s on the ship? And nobody made her go. Say that part again.” She listens to it twice. “All right. I’ll take Sera’s name off the shift board myself, before the boss does it. If he asks me where she is, I’ll tell him she quit.”',
        objective:{type:'choice'},
        choices:[continueTo('signOff','success','Leave her to her shift','Nella has Sera’s answer.',{epilogue:'Nella knows that Sera is safe, and that she left because she wanted to. The freight boss at Mokafa will have to manage without a telepath.'})]
      },
      ferryLost:{
        title:'They took Sera',
        text:'The Corps cutter finished its scan. They took Sera off your ship at the gate, very politely.',
        objective:{type:'choice'},
        choices:[continueTo('emptySpace','failure','Tell Nella','No fee.',{epilogue:'The Corps has Sera. Nella keeps the empty space on her shift board.'})]
      }
    }
  },
  {
    id:'side-body',version:24,kind:'arc',chapter:2,
    canon:{event:'Delenn emerges from her chrysalis changed, and Minbari caste tension runs through the station',episode:'Revelations',year:2259},
    title:'Shaal’s brother',
    contact:{name:'Shaal',role:'Minbari maintenance worker',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Shaal',approach:'person'},
    premise:'A Minbari worker died in an inspection that should not have happened. His sister Shaal wants him mourned for the life he lived, not used for either caste’s cause.',
    brief:{job:'Take a Minbari worker’s body from Babylon 5 to the ship that will carry it home.',success:'The handoff is made.',failure:'The handoff is lost.',
      risks:['lasting-choices','faction-standing']},
    stakes:'A short flight in Epsilon space. 220 cr on success, a basic Minbari purchase licence and Minbari regard.',
    requirements:{resolved:['ch1-chrysalis'],access:{stationId:'epsilon',zone:'blue'},minYear:2259},
    start:'custody',
    rewards:{credits:220,failureCredits:0,licenses:[{vendor:'minbar',level:2}],poolFrom:'Shaal’s caste elders',
      pool:[{hull:'flyer',odds:60},{outfit:'latticeShield',grade:'Rare',odds:40}]},
    nodes:{
      custody:{
        title:'Who will take him home',at:at('epsilon','station'),
        departLine:'Shaal steps into your path at the corridor’s end, very still. “He has waited long enough in a cold room, Captain. Please do not make him wait for you.”',
        text:'Shaal is still in her work gloves.\n\nShaal: “My brother died in an inspection that should never have been ordered. The religious caste will take him home in silence. The warrior caste will take him home with speeches, and the speeches will blame the humans for his death.” She pulls one glove off, then the other. “He was worker caste, as I am. He tended the water lines on this station, and he did it well. Since Ambassador Delenn emerged from her chrysalis, my people look for signs in everything. They would make one of him. I ask only that he be mourned for the life he lived.”\n\nNeroon of the Star Riders clan waits at the end of the corridor. He is warrior caste, and he has a fee ready for whoever carries the bier to his warship.',
        voices:[{speaker:'Shaal',text:'You carried the customs record openly, the night their President died. People noticed.',when:{flag:'ch1.ruskRecord',equals:'whole'}},
          {speaker:'Shaal',text:'You carried the customs record the night their President died. People noticed you kept a copy.',when:{flag:'ch1.ruskRecord',equals:'copy'}}],
        objective:{type:'choice'},
        choices:[
          {id:'rite',label:'Take him home yourself',pull:'order',consequence:'Take him home yourself, to the religious caste’s ship at the gate lane. Neroon’s warship will be in the way, and you must not fire on it.',
            next:'tender',effects:[flag('side.body','rite'),remember('shaal'),...favour('minbari')]},
          {id:'claim',label:'Hand him to Neroon',pull:'ambition',consequence:'The warrior caste pays for the handoff to Neroon’s ship and holds a public ceremony. They will speak about his death.',
            next:'warrior',effects:[flag('side.body','claim'),credits(110),remember('shaal'),...smallFavour('minbari')]}
        ]
      },
      tender:{
        title:'Across the lane',
        instruction:'Fly to the marker in front of Neroon’s warship.',
        text:'The bier is aboard, and Shaal rides with you. Neroon’s warship lies across the lane between the station and the gate. Fly to the marker in front of it.',
        alert:'Do not fire on the warship. He will take the bier if you do.',
        // Neroon wants a hero (canon: Legacies, 2258, where a war leader’s body is fought over in the same way). His ship comes with its gun ports open.
        enter:[
          {type:'spawn',group:'neroon',systemId:'epsilon',position:neroonFrom,ships:[{hullId:'tinashi',name:'Neroon’s warship',role:'support',faction:'minbari',canDisable:false,scriptedHullFloor:.6}],hostile:false,formation:'loose'},
          {type:'spawn',group:'quiet-return',systemId:'epsilon',position:quietReturn,ships:[{hullId:'cargo',name:'Funeral tender Quiet Return',role:'set-piece',invulnerable:true,faction:'minbari'}],hostile:false,formation:'loose'},
          {type:'maneuver',group:'neroon',destination:neroonPost,speed:20,within:10,facing:neroonBow}
        ],
        nameTags:['neroon'],
        hails:[{id:'neroon-claim',speaker:'Neroon, Star Riders warship',text:'Human freighter. You carry one of our dead. I am Neroon. You will bring him to my ship, and he will be honoured before warriors.',systemId:'epsilon',trigger:{kind:'proximity',group:'neroon',distance:2500}}],
        failWhen:{groupDamaged:'neroon'},
        objective:{type:'travel',systemId:'epsilon',position:neroonRing,radius:250,place:'In front of Neroon’s warship'},
        onSuccess:'bow',onFailure:'tenderLost'
      },
      bow:{
        title:'Hold your place',
        instruction:'Stay within 300 m of the marker for 50 seconds, until Neroon answers.',
        text:'Neroon’s guns follow you. Hold your place at the marker until he answers.',
        alert:'His guns are on you. Do not fire, and do not leave the marker.',
        nameTags:['neroon'],
        // The talk runs on the hold: it stops while the pilot is away from the marker. Between 31 and 50 seconds nobody speaks.
        events:[
          // Both of Neroon's lines are said over a picture of his ship.
          {id:'shaal-pipes',after:0,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Shaal, aboard',text:'My brother was not a warrior, Neroon. He mended water pipes, and he was afraid of loud noises.',systemId:'epsilon'}},
          {id:'neroon-need',after:11,trigger:{kind:'elapsed',since:'hold'},effects:[],beat:{camera:'frame',focus:'neroon',from:neroonView,seconds:8,label:true,
            line:{speaker:'Neroon, Star Riders warship',text:'He died because humans searched where they had no right to search. My warriors must hear of it, and I need him there when they do.'}}},
          {id:'shaal-sisters',after:20,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Shaal, aboard',text:'You need a reason to be angry. I am his sister, and I ask only to take him home.',systemId:'epsilon'}},
          {id:'neroon-why',after:31,trigger:{kind:'elapsed',since:'hold'},effects:[],beat:{camera:'frame',focus:'neroon',from:neroonView,seconds:10,label:true,
            line:{speaker:'Neroon, Star Riders warship',text:'Human. My gun ports are open. For the dead, that is an honour. For you, it is a warning. You have not fired, and you have not moved. Why?'}}}
        ],
        failWhen:{groupDamaged:'neroon'},
        objective:{type:'wait',seconds:50,systemId:'epsilon',position:neroonRing,radius:300,place:'In front of Neroon’s warship'},
        onSuccess:'pass',onFailure:'tenderLost'
      },
      pass:{
        title:'To the gate lane',stays:['quiet-return'],
        instruction:'Carry the bier to the marker at the gate lane, where Quiet Return is waiting.',
        text:'Neroon’s warship turns out of your way. Quiet Return, the religious caste’s ship, is waiting at the gate lane. Bring him to it.',
        enter:[{type:'maneuver',group:'neroon',destination:landmarkPoint('epsilon','gate',{across:-1300,up:260,along:-1900}),speed:70}],
        hails:[{id:'neroon-pass',speaker:'Neroon, Star Riders warship',text:'…He mended pipes. So. I came here to honour a warrior, and the man’s own sister tells me that he was not one. Pass. I will tell my clan exactly that.',systemId:'epsilon',trigger:{kind:'presence'}}],
        nameTags:['quiet-return'],
        objective:{type:'travel',systemId:'epsilon',position:besideQuiet,radius:300,place:'Beside Quiet Return'},
        onSuccess:'handover'
      },
      // The pilot stops beside her: nobody hands over the dead in passing.
      handover:{
        title:'Beside Quiet Return',stays:['quiet-return'],
        instruction:'Stop at the marker beside Quiet Return and wait while her crew take him aboard.',
        text:'Quiet Return has opened her hatch. Stop beside her, and wait while her crew take the bier across.',
        events:[{id:'quiet-return-has-him',after:8,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Funeral tender Quiet Return',text:'We have him. We will say his name, and what he did. Nothing more.',systemId:'epsilon'}}],
        nameTags:['quiet-return'],
        objective:{type:'wait',seconds:9,systemId:'epsilon',position:besideQuiet,radius:300,maxSpeed:40,place:'Beside Quiet Return'},
        onSuccess:'settle'
      },
      warrior:{
        title:'Neroon’s warship',
        instruction:'Carry the bier to Neroon’s warship: fly to within 400 m of the marker.',
        text:'Neroon’s warship holds station off Babylon 5. Fly out to it with the bier and meet it within 400 m of the marked point.',
        enter:[{type:'spawn',group:'frigate',systemId:'epsilon',position:neroonFrigate,ships:[{hullId:'tinashi',name:'Neroon’s warship',role:'support',faction:'minbari',invulnerable:true}],hostile:false,formation:'loose'}],
        hails:[{id:'neroon-sense',speaker:'Neroon, Star Riders warship',text:'You have sense, human. I had not planned for that. Six hundred warriors are waiting to hear his name, and they will stand while they hear it.',systemId:'epsilon',trigger:{kind:'proximity',group:'frigate',distance:1500}}],
        objective:{type:'travel',systemId:'epsilon',position:neroonFrigate,radius:400},
        onSuccess:'claimed'
      },
      // She rode with the pilot to Quiet Return and rides back with them. To Neroon's ship she went without them.
      settle:bodyHome({speaker:{name:'Shaal',role:'Minbari maintenance worker',channel:'aboard'}}),
      claimed:bodyHome({voices:[{speaker:'Shaal',text:'They are reading his name now, before the whole frigate. They showed me the words first, and I did not stay to hear them. I thought I was ready for strangers to tell his story. There is nothing in it about the man I knew.'}]}),
      tenderLost:{
        title:'Neroon took him',
        text:'Neroon’s marines took the bier aboard without a word to you. Shaal went with it.',
        hails:[{id:'neroon-fired-on',speaker:'Neroon, Star Riders warship',text:'You fire on me with our dead aboard your ship. I will take him now. You are not fit to carry him.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'choice'},
        choices:[continueTo('silence','failure','Let him go','No fee.',{epilogue:'You fired on Neroon’s ship with the bier aboard, and he took it. Shaal does not blame you. She does not speak to you either.'})]
      }
    }
  },
  {
    id:'side-kindness',version:19,kind:'arc',chapter:2,
    canon:{event:'The technomages have withdrawn from known space, leaving promises behind them',episode:'The Geometry of Shadows',year:2259},
    title:'A heater for Procyon',
    contact:{name:'Edda Pell',role:'Pump mechanic',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Edda Pell',approach:'bar'},
    premise:'A small box on Edda Pell’s counter plays a technomage’s voice, or a good forgery. It says a family at Procyon will freeze this winter without a new heating loop.',
    brief:{job:'Carry a heating loop to Procyon, where a recorded message says someone needs it.',success:'The loop is fitted.',failure:'The loop is lost.',
      risks:['lasting-choices']},
    stakes:'One hold unit, two jumps by Vega. 210 cr on success.',
    requirements:{resolved:['ch2-geometry'],minYear:2259},
    start:'letter',
    rewards:{credits:210,failureCredits:0,gearWhen:{flag:'side.kindness',equals:'kept'},poolFrom:'the workshop at Procyon',
      pool:[{outfit:'courierDrive',grade:'Rare',odds:50},{outfit:'houseDrive',grade:'Rare',odds:30},{outfit:'drive-speed',grade:'Rare',odds:20}]},
    nodes:{
      letter:{
        title:'A box on the counter',at:at('new_harbor','harbor'),
        departLine:'Edda Pell slides the box after you along the counter. “Their heater’s been dead a week, Captain. I can have the loop crated in an hour. All it’s missing is a pilot.”',
        text:'Edda Pell mends pumps for half of New Harbor. There is a small box on her counter, and it wasn’t there when she opened up this morning.\n\nEdda: “It’s Elric. Or somebody who sounds like him.” She closes the lid, and the voice stops. “He says the mages left a family at Procyon with a broken heater. They’re living in an old technician’s workshop. I can get them a new heating loop. I can’t get it there.”',
        voices:[{speaker:'Edda Pell',text:'He says to ask you. “The pilot who sold our course to Morden. I would like to know what that pilot does for people who have nothing to pay with.” That’s what it says, Captain. I’m only reading it out.',when:{flag:'ch2.navLog',equals:'kept'}},
          {speaker:'Edda Pell',text:'He asked for you. He said that you could have sold the mages’ course, and you wiped it instead.',when:{flag:'ch2.elricGift',equals:'answer'}}],
        objective:{type:'choice'},
        choices:[continueTo('carry','farpoint','Carry the loop','One hold unit: a heating-loop replacement for Procyon.',{effects:[cargo('heating-loop','Heating-loop replacement'),flag('side.kindnessLoop',true)]})]
      },
      farpoint:{
        title:'Carry the loop to Procyon',
        instruction:'Fly to Procyon by way of Vega and go to the marker on the gate approach.',
        text:'Fly to Procyon by way of Vega, two jumps, with the heating loop aboard. Come in to the marked point on the gate approach.',
        hails:[{id:'stalker',speaker:'Procyon Packet Station',text:'Inbound, Procyon. There’s a ship inside our gate, four days now, no lights and no name. It aims at everybody. It hasn’t fired yet.',systemId:'farpoint_relay',trigger:{kind:'presence'}}],
        // Idris, an original technomage apprentice: the mages left (canon: The Geometry of Shadows) and he came back for the family.
        enter:[{type:'spawn',group:'dark-ship',systemId:'farpoint_relay',position:darkShip,ships:[{hullId:'technomage',name:'Unknown ship',role:'support',canDisable:false,scriptedHullFloor:.6,unlit:true,watches:true}],hostile:false,hold:true,formation:'loose'}],
        objective:{type:'travel',systemId:'farpoint_relay',position:darkRing,radius:250,place:'In front of the dark ship'},
        failWhen:{groupDamaged:'dark-ship'},
        onSuccess:'dark',onFailure:'lost',failureBranches:[{when:{groupDamaged:'dark-ship'},next:'berthShot',turn:true}]
      },
      dark:{
        title:'No lights',
        instruction:'Stay within 500 m of the marker for 45 seconds while the dark ship watches you.',
        text:'The dark ship turns to keep you in front of it. It has not fired.',
        alert:'Its weapon is on you. You can fire, or hold your fire and stay close.',
        nameTags:['dark-ship'],
        events:[
          {id:'go-away',after:4,trigger:{kind:'elapsed',since:'hold'},effects:[],beat:{camera:'frame',focus:'dark-ship',from:'front',seconds:6,label:true,
            line:{speaker:'Unknown ship',text:'Go away. I have a great many weapons.'}}},
          {id:'one-weapon',after:12,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Unknown ship',text:'I have one weapon. I am pointing it at you. I’m nearly sure it works.',systemId:'farpoint_relay'}},
          {id:'brokers-men',after:19,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Unknown ship',text:'Men come here every day and ask me where the mages went. Are you with them? You’d say no. Everybody says no.',systemId:'farpoint_relay'}},
          {id:'from-edda',after:27,trigger:{kind:'elapsed',since:'hold'},effects:[],hail:{speaker:'Unknown ship',text:'You’ve got a heating loop aboard. I can see it. …You’re from Edda. Elric said he’d ask somebody. I didn’t think anybody would come.',systemId:'farpoint_relay'}},
          // His lights come on while the picture is on him.
          {id:'idris',after:36,trigger:{kind:'elapsed',since:'hold'},effects:[],beat:{camera:'frame',focus:'dark-ship',from:'front',seconds:8.5,
            line:{speaker:'Idris, apprentice',text:'I’m Idris. They all left, and I came back for the family, and then I was too frightened to land. Would you go in first? I’ll be right behind you.'}}},
          {id:'lights',after:38,trigger:{kind:'elapsed',since:'hold'},effects:[{type:'release',groups:['dark-ship']}]}
        ],
        failWhen:{groupDamaged:'dark-ship'},
        objective:{type:'wait',seconds:45,systemId:'farpoint_relay',position:darkRing,radius:500,place:'In front of the dark ship'},
        onSuccess:'berth',onFailure:'lost',failureBranches:[{when:{groupDamaged:'dark-ship'},next:'berthShot',turn:true}]
      },
      // Both ways the job can be finished. Firing changes who is waiting.
      berth:{
        title:'Take the loop in',
        instruction:'Dock at Procyon Packet Station with the heating loop.',
        text:'Dock at the Procyon Packet Station with the heating loop. Idris, the boy in the dark ship, follows you in.',
        alert:'If the loop is lost, the family goes without.',
        nameTags:['dark-ship'],
        enter:[{type:'maneuver',group:'dark-ship',destination:landmarkPoint('farpoint_relay','farpoint_relay-port',{across:-240,up:60,along:320}),speed:120}],
        hails:[{id:'idris-behind',speaker:'Idris, apprentice',text:'I’m right behind you, Captain. I can see the dock. Do you think they’re angry with me?',systemId:'farpoint_relay',trigger:{kind:'port',portId:'farpoint_relay-port',distance:1300}}],
        objective:loopDelivery,
        onSuccess:'gift',onFailure:'lost'
      },
      berthShot:{
        title:'Take the loop in',
        instruction:'Dock at Procyon Packet Station with the heating loop.',
        text:'The dark ship is gone. Dock at the Procyon Packet Station with the heating loop.',
        alert:'If the loop is lost, the family goes without.',
        enter:[flag('side.kindnessShot',true),{type:'release',groups:['dark-ship'],depart:true}],
        hails:[{id:'idris-leaves',speaker:'Unknown ship',text:'Please don’t. Please, I’ll go. I’m going.',systemId:'farpoint_relay',trigger:{kind:'presence'},urgent:true}],
        objective:loopDelivery,
        onSuccess:'giftShot',onFailure:'lost'
      },
      gift:kindnessGift('Idris is nineteen, and he is holding the family’s youngest as if she might go off.'),
      giftShot:kindnessGift('The technician looks past you at the empty berth. “There was a boy outside, in a dark ship. He came back for this family when nobody asked him to. Did you see him?”'),
      lost:{
        title:'The loop never arrived',
        text:'The heating loop was lost before Procyon.',
        objective:{type:'choice'},
        choices:[continueTo('tellEdda','failure','Tell Edda','No fee.',{epilogue:'The loop never arrived. Edda keeps the box and doesn’t open it again.'})]
      }
    }
  }
];

// Compact scenes (compact-scenes.md, plan 3.2): the patron's broker approaches once the pull is there. Kind `compact`: repeatable per
// pilot, "Sign / Not yet" carries no pull (decision 7), one compact at a time, and each signature is the pilot's own (`permit` is
// staged for the chooser only). A holder may break it once, at the broker (owner answer 3, the `breakCompact` effect).
// Brokers here are Kosh and Morden, while the registry has them on the station (to 2260). Kosh brokers until his death
// (`canon.koshDead`, set by every ending of 3.2); then Neris Quill brokers the Vorlon compact at Valen’s Passage (to 2262). A world in 2261 from a
// save made before the flag existed counts as after his death. (todo: ch4 adds Hadrik Sorel at Gorash.)
const koshAlive={not:{flag:'canon.koshDead',equals:true}};
const koshGone={any:[{flag:'canon.koshDead',equals:true},{yearAtLeast:2261}]};
const brokerGate=side=>({any:[{pull:{side,min:12}},{all:[{yearAtLeast:2260},{pullLeads:side}]}]});
const signGate=(side,compact,{minYear=2259,maxYear=2260,also=[]}={})=>({resolved:['ch2-twilight'],minYear,maxYear,compact:'none',
  when:{all:[...also,{not:{compactBroken:compact}},{not:{flag:'canon.ancientsDeparted',equals:true}},brokerGate(side)]}});
const breakGate=(compact,{minYear=2259,maxYear=2260,also=[]}={})=>({minYear,maxYear,compact,when:also.length?{all:[...also,{not:{compactBroken:'any'}}]}:{not:{compactBroken:'any'}}});
const quillContact={name:'Neris Quill',role:'Relief worker, Valen’s Passage',systemId:'valens_passage',portId:'valens_passage-port'};
const quillCanon={event:'Kosh is killed by the Shadows; the Vorlons’ camp still keeps its compacts',episode:'Interludes and Examinations',year:2260};
export const compactScenes=[
  {
    id:'compact-vorlon',version:10,kind:'compact',chapter:2,
    canon:{event:'The Vorlon ambassador on Babylon 5, after the station has seen him outside his encounter suit',episode:'The Fall of Night',year:2259},
    title:'Who are you?',
    contact:{name:'Kosh',role:'Vorlon ambassador',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Kosh',approach:'broker'},
    premise:'Kosh, the Vorlon ambassador, has watched you keep your word when it cost you. He would like to make you an offer.',
    brief:{job:'Hear the Vorlon ambassador’s offer.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
    stakes:'A compact: a road to their world, permit equipment and service fits no one else will sell you. One compact at a time.',
    requirements:signGate('order','vorlon',{also:[koshAlive]}),
    start:'offer',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      offer:{
        title:'Who are you?',at:at('epsilon','station'),
        departLine:'Kosh does not move, but the corridor lights dim ahead of you, one by one, until only his remain. He says nothing. He is waiting.',
        text:'The Blue Sector corridor empties as you walk it. At the far end the Vorlon ambassador stands where nobody saw him arrive.\n\nKosh: “Who are you?”\n\nYou give your name. The light in his encounter suit dims. That was not the answer.\n\nKosh: “You gave your word. You kept it. It was costly.” A long silence. “You will be asked again.”',
        // Re-keyed with 2.3 option A: the Vorlon side praises the crates carried past the occupation.
        voices:[{speaker:'Kosh',text:'It was forbidden. You carried it. Good.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[
          {id:'sign',label:'Sign the Vorlon compact',consequence:'The Vorlon road opens. Check “Your compact” on the Pilot screen for the route and equipment. Later they will send you orders. You may refuse an order, and lose any reward it carried. You can hold only one compact at a time, so while you hold this one nobody else will offer you theirs.',
            next:'success',effects:[permit('vorlon'),remember('canon_kosh')],epilogue:'The light in Kosh’s suit shifts. “The gate will answer.”'},
          {id:'notYet',label:'Not yet',consequence:'“We are patient.” The offer stays open.',next:'success',epilogue:'Kosh does not move. “We are patient.” The offer stays open.'}
        ]
      }
    }
  },
  {
    id:'compact-vorlon-break',version:8,kind:'compact',chapter:2,
    canon:{event:'The Vorlon ambassador on Babylon 5, after the station has seen him outside his encounter suit',episode:'The Fall of Night',year:2259},
    title:'Breaking the Vorlon compact',
    contact:{name:'Kosh',role:'Vorlon ambassador',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Kosh',approach:'person'},
    premise:'You hold the Vorlon compact. The ambassador will hear you if you mean to break it.',
    brief:{job:'Keep faith with the Vorlon compact, or break it.',success:'You have answered.',failure:'None.',risks:['lasting-choices']},
    stakes:'Breaking the compact withdraws its permit equipment and its road, once and for good.',
    requirements:breakGate('vorlon',{also:[koshAlive]}),
    start:'reckoning',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      reckoning:{
        title:'Kosh waits',at:at('epsilon','station'),
        departLine:'As you turn away, the light in Kosh’s encounter suit flares once and goes still. He does not follow. He does not need to.',
        text:'Kosh is where he always is, at the end of the corridor, as if he had been waiting since before you docked.\n\nKosh: “Speak.”',
        objective:{type:'choice'},
        choices:[
          {id:'break',label:'Break the compact',consequence:'Fitted and stored Vorlon permit equipment is withdrawn. The road to their world closes. You can break a compact only once, and this offer is gone for good.',
            next:'success',effects:[{type:'breakCompact'},remember('canon_kosh','-')],epilogue:'The light in Kosh’s suit goes still. “Then you have answered.”'},
          {id:'keepFaith',label:'Never mind · the compact stands',consequence:'Nothing changes.',next:'success',epilogue:'Kosh says nothing. The compact stands.'}
        ]
      }
    }
  },
  // After Kosh's death the Vorlons' camp speaks through Neris Quill (contacts.json valens_relief_intermediary), the messenger of 3.3 Route V.
  {
    id:'compact-vorlon-quill',version:7,kind:'compact',chapter:3,
    canon:quillCanon,
    title:'A message for you',
    contact:quillContact,
    offer:{systemId:'valens_passage',portId:'valens_passage-port',by:'Neris Quill',approach:'broker'},
    premise:'A relief worker at Valen’s Passage carries messages for the Vorlons. They have watched you keep your word when it cost you.',
    brief:{job:'Hear the Vorlons’ offer.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
    stakes:'A compact: a road to their world, permit equipment and service fits no one else will sell you. One compact at a time.',
    requirements:signGate('order','vorlon',{minYear:2260,maxYear:2262,also:[koshGone]}),
    start:'offer',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      offer:{
        title:'The one who spoke for them',at:at('valens_passage','valens_passage-port'),
        departLine:'Neris Quill leaves the sealed slip on the table and doesn’t get up. “Take your time. Finish the tea, at least. It’s the only thing here that isn’t rationed.”',
        text:'A woman in a Valen’s Passage relief worker’s jacket sits down across from you with two cups of shelter tea and pushes one over.\n\nNeris Quill: “I carry messages for the Vorlons. Kosh, their ambassador on Babylon 5, is dead, so they’ve sent me.”\n\nShe sets a sealed slip between the cups.\n\nNeris Quill: “You’ve kept your word when it cost you, and they noticed. So they’re offering you a compact. They open the road to their world and sell you equipment nobody else can. In return, they’ll send you orders now and then. Nobody’s making you sign it today.”',
        voices:[{speaker:'Neris Quill',text:'You got a crate of medicine to a clinic on Narn, right past the Centauri customs ships. They noticed that too.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[
          {id:'sign',label:'Sign the Vorlon compact',consequence:'The Vorlon road opens. Check “Your compact” on the Pilot screen for the route and equipment. Later they will send you orders. You may refuse an order, and lose any reward it carried. You can hold only one compact at a time, so while you hold this one nobody else will offer you theirs.',
            next:'success',effects:[permit('vorlon'),remember('valens_relief_intermediary')],epilogue:'Neris tucks the signed slip into her jacket without reading it. “The gate to their world will open for you now.”'},
          {id:'notYet',label:'Not yet',consequence:'“I’m here most days.” The offer stays open.',next:'success',epilogue:'Neris finishes her tea. “I’m here most days. Usually at this table.” The offer stays open.'}
        ]
      }
    }
  },
  {
    id:'compact-vorlon-quill-break',version:4,kind:'compact',chapter:3,
    canon:quillCanon,
    title:'An answer to carry',
    contact:quillContact,
    offer:{systemId:'valens_passage',portId:'valens_passage-port',by:'Neris Quill',approach:'person'},
    premise:'You hold the Vorlon compact. Neris Quill will carry your answer if you mean to break it.',
    brief:{job:'Keep faith with the Vorlon compact, or break it.',success:'You have answered.',failure:'None.',risks:['lasting-choices']},
    stakes:'Breaking the compact withdraws its permit equipment and its road, once and for good.',
    requirements:breakGate('vorlon',{minYear:2260,maxYear:2262,also:[koshGone]}),
    start:'reckoning',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      reckoning:{
        title:'Neris Quill listens',at:at('valens_passage','valens_passage-port'),
        departLine:'Neris watches you get as far as the hatch. “Whenever you’re ready, Captain. I’m not going anywhere.”',
        text:'Neris Quill is at the same table, her jacket over the chair, sorting relief manifests. She puts them aside when she sees your face.\n\nNeris Quill: “You came a long way to say something. I’ll carry it, whatever it is. Word for word.”',
        objective:{type:'choice'},
        choices:[
          {id:'break',label:'Break the compact',consequence:'Fitted and stored Vorlon permit equipment is withdrawn. The road to their world closes. You can break a compact only once, and this offer is gone for good.',
            next:'success',effects:[{type:'breakCompact'},remember('valens_relief_intermediary','-')],epilogue:'Neris writes one line on a message slip and seals it. “They’ll have it before you reach the gate. I’m sorry, Captain.”'},
          {id:'keepFaith',label:'Never mind · the compact stands',consequence:'Nothing changes.',next:'success',epilogue:'Neris picks up her manifests again. “Then I have nothing to carry today.” The compact stands.'}
        ]
      }
    }
  },
  {
    id:'compact-shadow',version:11,kind:'compact',chapter:2,
    canon:{event:'Morden on Babylon 5, recruiting for his associates',episode:'Signs and Portents; The Coming of Shadows',year:2259},
    title:'What do you want?',
    contact:{name:'Morden',role:'Visitor at the bar',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Morden',approach:'broker'},
    premise:'Morden, the man who asked what you wanted, has been watching you take it. The people he works for would like to help.',
    brief:{job:'Hear Morden’s offer in the Zócalo bar.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
    stakes:'A compact: roads nobody else can fly, permit equipment and service fits no one else will sell you. One compact at a time.',
    requirements:signGate('ambition','shadow'),
    start:'offer',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      offer:{
        title:'What do you want?',at:at('epsilon','station'),
        departLine:'Morden slides the untouched drink an inch toward your empty stool. “It’s a good offer, Captain. It doesn’t get any clearer from the doorway. Sit.”',
        text:'The same stool, the same pleasant man, the same unhurried smile. He has already ordered you a drink.\n\nMorden: “My associates help people who know what they want. They’ll ask you for a favour from time to time. And when you need something, you’ll know where to find me.”',
        voices:[{speaker:'Morden',text:'Last time I asked you what you wanted. You told me. I’ve been watching you take it. I admire that.',when:{flag:'ch1.mordenAnswer',equals:'want'}},
          {speaker:'Morden',text:'Last time I asked you what you wanted. You told me you wanted to do your job. You’ve done a lot more than that since. I admire that.',when:{flag:'ch1.mordenAnswer',equals:'duty'}},
          {slot:'lately',speaker:'Morden',text:'The course you sold us ended at an empty rock. Nobody was offended, Captain. You were honest with us. The technomage wasn’t honest with you. Does that bother you?',when:{flag:'ch2.navLog',equals:'kept'}},
          {slot:'lately',speaker:'Morden',text:'I hear you paid the occupation its duty on Narn. Sensible. My associates appreciate people who understand how things work now.',when:{flag:'ch2.clinicCargo',equals:'declared'}}],
        objective:{type:'choice'},
        choices:[
          {id:'sign',label:'Sign with Mr Morden’s associates',consequence:'Their restricted route opens. The Rangers will never trust you with a White Star, and will take back one you already fly. Check “Your compact” on the Pilot screen for the route and equipment. Later they will ask you for favours. You may refuse one, and lose whatever it would have paid. You can hold only one compact at a time, so while you hold this one nobody else will offer you theirs.',
            next:'success',effects:[permit('shadow'),remember('canon_morden')],epilogue:'Morden slides the drink toward you. “Sigma 957. You’ll find the last gate answers you now. Curious, isn’t it, how doors open once you know what you want?”'},
          {id:'notYet',label:'Not yet',consequence:'“Take your time. We have plenty.” The offer stays open.',next:'success',epilogue:'Morden smiles. “Take your time. We have plenty.” The offer stays open.'}
        ]
      }
    }
  },
  {
    id:'compact-shadow-break',version:6,kind:'compact',chapter:2,
    canon:{event:'Morden on Babylon 5, recruiting for his associates',episode:'Signs and Portents; The Coming of Shadows',year:2259},
    title:'Breaking the compact with Morden',
    contact:{name:'Morden',role:'Visitor at the bar',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Morden',approach:'person'},
    premise:'You hold a compact with Mr Morden’s associates. He will hear you if you mean to break it.',
    brief:{job:'Keep the compact with Mr Morden’s associates, or break it.',success:'You have answered.',failure:'None.',risks:['lasting-choices']},
    stakes:'Breaking the compact withdraws its permit equipment and its road, once and for good.',
    requirements:breakGate('shadow'),
    start:'reckoning',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      reckoning:{
        title:'Morden at the bar',at:at('epsilon','station'),
        departLine:'Morden lifts a hand as you stand, without looking round. “You came all this way with something to say. I’d hate for you to waste the trip.”',
        text:'Morden is on his stool. He does not seem surprised to see you, and he does not order you a drink.\n\nMorden: “You look like someone with something to say.”',
        objective:{type:'choice'},
        choices:[
          {id:'break',label:'Break the compact',consequence:'Fitted and stored permit equipment is withdrawn. Their road closes. You can break a compact only once, and this offer is gone for good.',
            next:'success',effects:[{type:'breakCompact'},remember('canon_morden','-')],epilogue:'Morden sets down his glass. “That’s disappointing. I thought you’d stay longer.”'},
          {id:'keepFaith',label:'Never mind · the compact stands',consequence:'Nothing changes.',next:'success',epilogue:'Morden smiles and raises his glass to you. The compact stands.'}
        ]
      }
    }
  }
];
