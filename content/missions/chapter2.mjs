// Chapter 2 · 2259 · The Coming of Shadows (mission design plan section 4, scripts in docs/plans/chapters/ch2.md, side-stories.md S3-S5
// and compact-scenes.md). Canon policy as in chapter1.mjs: canon characters direct the captain, verbatim lines only from
// content/consequences/canon-phrases.json, every story fork is ◇ order against ◆ ambition and names one person who remembers.
import {gateArrival,gatePoint,gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {wardGateSeconds} from '../../packages/sim/ward-gate.mjs';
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
export const wavePost=landmarkPoint('epsilon','gate',{across:-550,up:80,along:-2450});
const waveFlank=landmarkPoint('epsilon','gate',{across:-450,up:120,along:-2330});
export const reservePost=landmarkPoint('epsilon','gate',{across:-900,up:40,along:-2900});
// The authored points of the set piece, for tests that check every spawn sits at a real place (mission-pacing).
export const sanctuary={systemId:'epsilon',points:{cruiser:cruiserHide,scouts:scoutsStart,warship:warshipPost,wave:wavePost,reserve:reservePost,lead:[0,90,-40],wing:[60,60,-70]}};
const centauriScreen=['centauri-scouts','centauri-wave','centauri-wave-b','centauri-reserve'];
const waveSize=4,waveSizeB=4,wingSize=4,cruiserSpeed=85,bountyCredits=700,scoutGrace=8,scoutPress=35,scoutCount=3,scoutTrip=3000,gridOpens=3600;
const ultimatumSeconds=7,protectionSeconds=7;
const spawnSanctuaryScouts={type:'spawn',group:'centauri-scouts',systemId:'epsilon',position:scoutsStart,ships:[{hullId:'sentri',name:'Centauri scout',role:'attacker',count:scoutCount,tier:'green',faction:'centauri'}],hostile:true,attackGroup:'narn-cruiser',attackPattern:'split',escortGraceSeconds:scoutGrace,awake:true,formation:'loose'};
const vettariUltimatum={speaker:'Captain Vettari, Centauri warship',text:'Babylon 5, stand clear. Narn cruiser, the Regime has surrendered. Cut your engines and prepare to be boarded. If you refuse, I have orders to destroy you.'};
const sheridanProtection={speaker:'Captain John Sheridan, Babylon 5',text:'Captain Vettari, this is Sheridan. That ship asked Babylon 5 for sanctuary. It has our protection. If you fire on that ship, you fire on us.'};
// 2.3 leg one (owner 2026-12-18): Ja’Dor’s cruiser covers the relief lane at Narn, on the side away from the strike wing, clear of the clash’s missile blasts. It cannot be destroyed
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
  hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'Relief ship, this is Captain Ja’Dor. Narn has surrendered; my ship has not. Bring your medicine in. This lane stays open until it is down.',systemId:'narn'}};
// Leg two: Ha’Rin sends the cruiser’s worst wounded home in the empty hold (ordinary mission cargo, delivered to Babylon 5). `ch2.narnWounded` is
// 'aboard' once loaded and 'medlab' once delivered; absent in runs that predate it.
const woundedLot={type:'cargo',id:'narn-wounded',name:'Wounded from Ja’Dor’s cruiser',quantity:1},woundedHome={flag:'ch2.narnWounded',equals:'medlab'};
const harinRaid={speaker:'Ha’Rin, by relay',text:'Right of the lane, Captain Ja’Dor’s cruiser is keeping a Centauri patrol off you. A Narn strike wing has the left. Keep the medicine coming.',systemId:'narn'};
const vorlonRecap=[
  'When a transport car exploded above the station’s garden, Captain Sheridan fell into the open air. Kosh, the Vorlon ambassador, emerged from his encounter suit and caught him. Humans saw a winged figure of light. The Narn and Drazi recognized figures from their own legends. One Centauri pilot saw nothing at all.',
  'How did an alien ambassador come to look like someone from so many worlds’ oldest stories? And now that Kosh has revealed himself in public, what will the Shadows make of it?',
  'The year turns to 2260.'
].join('\n\n');
const cargo=(id,name,extra={})=>({type:'cargo',id,name,quantity:1,...extra});
const flag=(key,value)=>({type:'flag',key,value});
const remember=(contactId,mark='+')=>({type:'contact',contactId,remember:mark});
const credits=amount=>({type:'credits',amount});
const reputation=(faction,amount)=>({type:'reputation',faction,amount});
const permit=value=>({type:'permit',permit:value});
const at=(systemId,portId)=>({systemId,portId});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});

export const chapterTwoMissions=[
  {
    id:'ch2-geometry',version:21,kind:'campaign',chapter:2,
    canon:{event:'Elric and the technomages leave Babylon 5 through the jumpgate to hide from the coming storm, the week Ivanova is promoted to Commander',episode:'The Geometry of Shadows',year:2259},
    title:'2.1 · The Geometry of Shadows',
    contact:{name:'Elric',role:'Technomage',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Elric',approach:'person'},
    premise:'The technomages are leaving known space, and their last transport needs a pilot with no friends among the brokers. Before it goes, a woman at New Harbor has a letter for Elric.',
    brief:{job:'Collect a letter at New Harbor, then see the technomages’ last transport from Babylon 5 to the Epsilon jumpgate.',
      success:'The transport reaches the jumpgate, unfollowed.',failure:'The transport is destroyed, or someone tracks where it goes.',
      risks:['armed-opposition','escort-at-risk','lasting-choices'],recommend:'Combat-capable ship recommended'},
    stakes:'One jump to New Harbor and back, then an escort to the Epsilon gate. 320 cr for each eligible pilot on success, and a gift from Elric.',
    requirements:{resolved:['ch1-chrysalis'],minYear:2259,maxYear:2259},
    start:'request',
    rewards:{credits:320,failureCredits:0,rewardFamily:'reactor',gearWhen:{flag:'ch2.elricGift',equals:'tool'}},
    nodes:{
      request:{
        title:'A man nobody stands next to',at:at('epsilon','station'),
        departLine:'Elric is at the hatch before you are, though you never saw him move. “The gate will not hold its door open for us all season, Captain. Decide.”',
        text:'A tall man in a dark robe is waiting at a noodle stall where nobody else will stand. He is a technomage, one of a secretive order who use science to do what looks like magic.\n\nElric: “We are leaving, Captain. Not this station. Everything you would call known space.” The noodle vendor finds something to do at the far end of his counter. “Our last transport needs a pilot who has no friends among the brokers. You have a few among the dockworkers. That will do.”\n\nElric: “Before you go: a woman at New Harbor has a letter for me. She thinks I promised her something. I did.”',
        objective:{type:'choice'},
        choices:[continueTo('accept','edda','I’ll fly it.','Fly to New Harbor and find Edda Pell at the Exchange.')]
      },
      edda:{
        title:'Find Edda Pell at New Harbor',
        text:'Jump to New Harbor and dock at New Harbor Exchange. Edda Pell is waiting with a letter for Elric.',
        // ISN at undock: the first sound of 2259 is the station's own news (card 2.1 idea 4).
        hails:[{id:'isn',speaker:'ISN, station news',text:'Babylon 5 has a new commander on its roster: Susan Ivanova, promoted this week. In the Zócalo, traders swear they saw technomages packing. C&C declines to comment on either.',systemId:'epsilon',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'new_harbor',portId:'harbor'},
        onSuccess:'letter'
      },
      letter:{
        title:'A little angry',at:at('new_harbor','harbor'),
        departLine:'Edda Pell catches you at the hatch, the letter held out at arm’s length. “Forgetting something? He reads this, or I come up there and read it to him.”',
        text:'Edda Pell, wiping her hands on her overalls, holds out a sealed letter.\n\nEdda: “He told my kids the pump would last. It hasn’t. Give him this. Tell him I’m not angry.” She thinks about it. “Tell him I’m a little angry.”',
        objective:{type:'choice'},
        choices:[continueTo('takeLetter','convoy','Take the letter','Edda’s letter goes in your jacket. Elric’s transport is waiting at Babylon 5.',{effects:[remember('edda_pell')]})]
      },
      convoy:{
        title:'See the mages to the gate',
        hails:[
          {id:'ivanova',speaker:'Commander Susan Ivanova, Babylon 5 C&C',text:'Civilian, I have a Drazi delegation trying to kill each other over a scarf and a technomage asking for a clear lane. Guess which one I’m giving priority.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'edda-letter',speaker:'Elric, technomage',text:'Edda’s letter. Thank you. I told her children the pump would hold through the cold. I was wrong, which I do not enjoy. She will have her answer.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'elric',speaker:'Elric, technomage',text:'Disable the small dark one. Do not destroy it: it is the broker’s eyes, and its recorder sends our road home to him when it dies. The other two are hired guns. As you like.',systemId:'epsilon',trigger:{kind:'proximity',group:'mages',distance:1500}},
          {id:'wake',speaker:'Commander Susan Ivanova, Babylon 5 C&C',text:'Civilian, there’s a small ship sitting on your lane with its transponder off. It’s not one of mine, and I don’t like things in my space that aren’t mine.',systemId:'epsilon',trigger:{kind:'proximity',group:'scout',distance:1200}}
        ],
        // The rule is a target (card 2.1 idea 1): the hired guns go for the transport and may be destroyed; the one scout
        // shadows and harries the escort, and destroying it fails the charter. The guns hold fire until the escort reaches the
        // transport (escort grace), so the fight starts with the player, not before.
        events:[{id:'convoy-away',after:0,trigger:{kind:'proximity',group:'mages',distance:2500},effects:[{type:'release',groups:['mages','elric-ship','broker-guns','scout']}]},
          // The scout yields while there is still hull to absorb a shot already in flight.
          {id:'scout-yields',after:0,trigger:{kind:'hull',group:'scout',fraction:.7},effects:[{type:'cripple',group:'scout',hullShown:.7}]},
          {id:'scout-talks',after:0,trigger:{kind:'disabled',group:'scout'},effects:[],
          hail:{speaker:'Broker’s scout, open band',text:'All right, all right, I’m dead in the water. Tell the mage my employer pays by the vector. I never got one.',systemId:'epsilon'}}],
        text:'Escort the mages’ transport to the Epsilon jumpgate. Jump back to Epsilon. The transport and Elric’s ship are holding twelve kilometres from the gate, beyond the station. Drive off whoever comes for it, and disable the broker’s scout that tracks it: do not destroy it.',
        alert:'Stay with the transport until it and Elric’s ship jump through the gate. Disable the broker’s scout without destroying it. You have seven minutes from reaching Epsilon; the time left shows on your Operations card.',
        enter:[
          {type:'spawn',group:'mages',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-4560,up:150,along:-11665}),ships:[{hullId:'cargo',name:'Mage transport',role:'passenger-ferry',toughness:1.5}],hold:true,route:{destination:gateStop('epsilon'),independent:true,gateDeparture:true,pace:true},formation:'loose',hostile:false},
          // Elric stays with the transport: its 200 m/s (160 before the ship speed scale), half what his own ship can do.
          {type:'spawn',group:'elric-ship',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-5050,up:165,along:-11950}),ships:[{hullId:'technomage',name:'Elric’s ship',role:'support',invulnerable:true,faction:'civilian'}],hold:true,route:{destination:gateStop('epsilon'),speed:160,independent:true,gateDeparture:true,pace:true},formation:'loose',hostile:false},
          {type:'spawn',group:'broker-guns',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-240,up:225,along:-5840}),ships:[{hullId:'salt-jackal',name:'Broker’s hired gun',role:'attacker',count:2,tier:'standard'}],hostile:true,hold:true,hostileOnRelease:true,attackGroup:'mages',escortGraceSeconds:8,formation:'loose'},
          // Ahead on the way, near the guns: a pilot who turned on a scout behind the transport was drawn away and could not catch up again.
          {type:'spawn',group:'scout',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-2900,up:245,along:-5200}),ships:[{hullId:'salt-jackal',name:'Broker’s scout',role:'attacker',tier:'green',toughness:2}],hostile:true,hold:true,hostileOnRelease:true,formation:'loose'}
        ],
        objective:{type:'all',objectives:[{type:'escort',group:'mages',systemId:'epsilon',destination:gateStop('epsilon'),radius:250,minSurvivors:1},
          {type:'disable',group:'scout'},
          {type:'escort',group:'elric-ship',systemId:'epsilon',destination:gateStop('epsilon'),radius:250,minSurvivors:1}]},
        timeout:420,clockFrom:'arrival',onSuccess:'navlog',onFailure:'lost'
      },
      navlog:{
        title:'A road known to one honest pilot',
        text:'The transport slips into the gate’s light and is gone. Your nav log still holds every vector they flew. The broker who sent those ships buys and sells secrets, and he would pay well for this one: it leads to every technomage there is.\n\nElric, on the open channel: “Burn that log, Captain. A road known to one honest pilot is known, eventually, to everyone.”',
        objective:{type:'choice'},
        choices:[
          {id:'burn',label:'Erase the route as Elric asks',pull:'order',consequence:'A broker who gets your nav log will have no route to follow. Elric will remember.',
            next:'gift',effects:[flag('ch2.navLog','burned'),remember('canon_elric')]},
          {id:'keep',label:'Keep the route in your log',pull:'ambition',consequence:'You keep the only record of where they went. A broker who gets your log can follow it to the haven, the place where they are hiding.',
            next:'gift',effects:[flag('ch2.navLog','kept'),remember('canon_elric')]}
        ]
      },
      gift:{
        title:'A box no one could have left',at:at('epsilon','station'),
        departLine:'The small box on your console chimes once as you reach for the controls. Elric’s recorded voice: “Choose first, Captain. Then fly.”',
        text:'A small box sits on your console where no one could have put it. A card in it, in a careful hand.\n\nElric, recorded: “You may have one thing. An answer, or a tool. Choose the one you will still want in a year.”',
        objective:{type:'choice'},
        choices:[
          {id:'answer',label:'Take the haven authorization',pull:'order',consequence:'The haven, the technomages’ hiding place, will let your ship in and sell you one of theirs. Collect the token here at Babylon 5. The route is on the Pilot screen.',
            next:'success',effects:[flag('ch2.elricGift','answer'),permit('haven'),remember('canon_elric')],
            epilogue:'The technomages are gone. A few pilots will say they saw them leave; you are one of the few who can say how. Edda’s letter went with them, and the haven knows your name.'},
          {id:'tool',label:'Take the reactor',pull:'ambition',consequence:'Claim a reactor, the part that powers everything on your ship, here at Babylon 5. It goes into storage when you have room.',
            next:'success',effects:[flag('ch2.elricGift','tool'),remember('canon_elric')],
            epilogue:'The technomages are gone. Edda’s letter went with them, and Elric left you a reactor at Babylon 5.'}
        ]
      },
      lost:{
        title:'The escort is over',
        text:'The escort ended before the transport could clear the gate under Elric’s terms.',
        objective:{type:'choice'},
        choices:[continueTo('pity','failure','Read the message queue','No fee. The haven stays closed to you for now.',{epilogue:'Elric sends one word through the station’s message queue: “Pity.” The haven stays closed to you for now.'})]
      }
    }
  },
  {
    id:'ch2-coming-of-shadows',version:21,kind:'campaign',chapter:2,
    canon:{event:'The Centauri strike on the Narn colony in Quadrant 14 during the Emperor’s visit; Narn declares war, and Sheridan talks G’Kar out of revenge',episode:'The Coming of Shadows',year:2259},
    title:'2.2 · The Coming of Shadows',
    contact:{name:'Ta’Ren',role:'Narn community elder',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Ta’Ren',approach:'person'},
    premise:'The Centauri burned a Narn colony while their Emperor dined on Babylon 5. Now there is a war, and Ta’Ren has one relief transport and four hundred names.',
    brief:{job:'Protect Ta’Ren’s relief transport out of the Narn lane, then close its charter at Tau Ceti after its Babylon 5 arrival is confirmed.',
      success:'The transport clears the lane and reaches Babylon 5, and Tau Ceti confirms its reception.',failure:'The transport cannot clear the departure lane in time.',
      risks:['armed-opposition','escort-at-risk','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'A gate course to Narn, an escort out of a war lane and a return to Tau Ceti. 420 cr for each eligible pilot on success, and Narn regard.',
    requirements:{resolved:['ch2-geometry'],access:{stationId:'epsilon',zone:'blue'},minYear:2259,maxYear:2259},
    start:'war',
    rewards:{credits:420,failureCredits:0},
    nodes:{
      war:{
        title:'Four hundred names',at:at('epsilon','station'),
        departLine:'G’Kar’s hand settles on your shoulder at the hatch, heavy and courteous. “Three pilots have told Ta’Ren no today, Captain. I would like him to stop counting.”',
        text:'Ta’Ren is reading a list longer than he is. His niece Ves’Tara is reading it over his shoulder.\n\nTa’Ren: “The Centauri burned our colony at Quadrant 14 while their Emperor was eating dinner on this station. Dinner. Now we are at war, and I have one transport and four hundred names.”\n\nG’Kar, the Narn ambassador, is passing with his guard, and stops. “Ta’Ren. Is this the pilot?” He looks you over. “Captain, my government, the Kha’Ri, will call this a military matter and send me forms. I shall read them with great care, later. Half of Ta’Ren’s family is on that list. Bring them out.”',
        // Londo’s bargain comes due (card 2.2 idea 1): the 2258 raider log, read in the year it bore fruit.
        voices:[{speaker:'G’Kar, Narn ambassador',text:'Last year you sold Mollari’s aide a flight recorder. Raiders, firing Narn guns. I have wondered since what it bought him. Ta’Ren says you are the best pilot he can find. For both our sakes, prove it.',when:{flag:'ch1.raiderLog',equals:'londo'}},
          {speaker:'G’Kar, Narn ambassador',text:'Mr. Garibaldi tells me you brought him a flight recorder last year, with Narn guns on it, while Mollari’s aide stood there waving money. Garibaldi praises no one. I am inclined to trust you.',when:{flag:'ch1.raiderLog',equals:'garibaldi'}},
          {speaker:'Vir Cotto, by message',text:'Captain, it’s Vir. Vir Cotto. That flight recorder I bought from you last year, with the Narn guns? I don’t know what Londo did with it. I don’t know if it had anything to do with Quadrant 14. I really hope not. Just… bring those people out.',when:{flag:'ch1.raiderLog',equals:'londo'}}],
        objective:{type:'choice'},
        choices:[continueTo('go','platform','Bring them out','Fly to the Narn Relief Anchorage.')]
      },
      platform:{
        title:'Dock at the Relief Anchorage',
        text:'Take the gate course to Narn and dock at the Narn Relief Anchorage. Ka’Dar is loading there.\n\nThe lane relays are replaying ISN’s documentary on Babylon 5. Captain Sheridan, to the camera: “The job of Babylon 5 is not to enforce the peace. It\'s to create the peace.” Somewhere in the Blue Sector, Ta’Ren is still reading names.',
        hails:[{id:'isn',speaker:'ISN, station news',text:'The Narn Regime has declared war on the Centauri Republic after an attack on its colony in Quadrant 14. On Babylon 5, the Centauri Emperor’s state visit has ended in Medlab. Narn refugees are asking for passage in the Blue Sector.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'sheridan',speaker:'Captain John Sheridan, Babylon 5',text:'This is Sheridan. Earth is neutral, and I’d like to keep it that way. Posted lane, civilian, and you don’t start anything. Somebody else starts it, I’ll hear about it. So will they.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'vestara',speaker:'Ves’Tara, transport Ka’Dar',text:'Captain, Ves’Tara on Ka’Dar. We are loading at the anchorage. The list is longer than it was this morning. Do not stop for anything.',systemId:'narn',trigger:{kind:'presence'}},
          {id:'anchorage',speaker:'Relief Anchorage control, Narn',text:'Civilian, Relief Anchorage. You are cleared to dock. The fleet has taken every lane but yours, so do not loiter on it.',systemId:'narn',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'narn',portId:'narn-port'},
        onSuccess:'berths'
      },
      berths:{
        title:'Who boards',at:at('narn','narn-port'),
        departLine:'Ves’Tara steps between you and the boarding ramp. “Ka’Dar does not leave until someone decides who is on it. I asked my uncle. He will not. So.”',
        text:'Ves’Tara keeps the families together by the platform rail. “Four hundred on the list. Two hundred bunks. We board in list order, unless somebody changes it.”\n\nA Centauri in a burgundy coat steps out of the crowd with a data wand.\n\nVaro Senn: “A small suggestion. Some of my clients would pay very well for a bunk, and my bond would cover your fuel. Everyone gets home in the end, yes?”\n\nVes’Tara: “For every bunk you sell, someone here has to wait.”',
        objective:{type:'choice'},
        choices:[
          {id:'list',label:'Board by G’Kar’s list',pull:'order',consequence:'Fill the two hundred bunks in list order. The fuel comes out of the charter.',
            next:'escort',effects:[flag('ch2.berths','list'),reputation('narn',3),remember('canon_gkar')]},
          // Word of mouth: `ch2.berths` keeps the value later chapters read; `ch2.berthsShared` is what this answer adds.
          {id:'shared',label:'Two to a bunk, and leave the luggage',pull:'order',
            when:{word:'two-to-a-bunk'},requirement:'The tail escort at D’Grn Convoy Shelter, one jump past Tau Ceti, knows how to carry more people than you have bunks. You can leave and come back.',
            consequence:'Three hundred people board in list order and sleep in turns. Everything they own stays on the platform, and the fuel comes out of the charter.',
            next:'escort',effects:[flag('ch2.berths','list'),flag('ch2.berthsShared',true),reputation('narn',3),remember('canon_gkar')]},
          {id:'varo',label:'Fill the berths Varo’s bond pays for',pull:'ambition',consequence:'Varo pays for your fuel. His clients take bunks that were meant for families on the list, and those families stay behind on Narn. Varo has a bond with your signature.',
            next:'escort',effects:[flag('ch2.berths','varo'),credits(90),reputation('narn',1),remember('varo_senn')]}
        ]
      },
      escort:{
        title:'Get Ka’Dar out of the lane',
        voices:[{speaker:'Ves’Tara, transport Ka’Dar',text:'You helped my uncle get the offering home. I said I’d return the favor. My tug will fly with you.',when:{completed:'side-elder'}}],
        hails:[
          {id:'vestara',speaker:'Ves’Tara, transport Ka’Dar',text:'Their blocker is coming for you. The other two are on us. Raiders, of course. War is a market.',systemId:'narn',trigger:{kind:'proximity',group:'raiders',distance:1800}},
          {id:'taren',speaker:'Ta’Ren, transport Ka’Dar',text:'The ship in raider colours with a Narn transponder is flown by a Narn. He was a soldier last month. Do not tell me his name.',systemId:'narn',trigger:{kind:'proximity',group:'deserter',distance:1200}}
        ],
        // Mercy for the deserter (card 2.2 idea 2, the chapter’s secret): nothing asks the player to spare him but Ta’Ren’s line.
        events:[{id:'deserter-spared',after:0,trigger:{kind:'disabled',group:'deserter'},effects:[flag('secret.ch2.deserterSpared',true)],
            hail:{speaker:'Ta’Ren, transport Ka’Dar',text:'He is dead in the water, and alive. Leave him there. His mother is on my list.',systemId:'narn'}},
          {id:'deserter-killed',after:0,trigger:{kind:'destroyed',group:'deserter'},effects:[flag('secret.ch2.deserterSpared',false)]},
          // A second wave waits on the gate lane, out past the Narn patrols that cover the anchorage: the escort still needs the pilot. The patrols often stop the first pair by themselves, so these
          // two are veterans, and the long way round leaves them time to stop Ka’Dar (escort-needs-pilot.test.mjs).
          {id:'lane-raiders',after:26,trigger:{kind:'proximity',group:'relief',distance:1500},effects:[{type:'spawn',group:'lane-raiders',systemId:'narn',position:landmarkPoint('narn','gate',{across:-1200,up:118,along:-1058.2}),ships:[{hullId:'salt-jackal',name:'Gate-lane raider',role:'attacker',count:2,tier:'veteran'}],hostile:true,attackGroup:'relief',formation:'loose'}],
            hail:{speaker:'Ves’Tara, transport Ka’Dar',text:'Two more, coming off the gate lane ahead of us. The patrol is busy behind. Captain, they are yours.',systemId:'narn'}}],
        text:'Fly with the relief transport Ka’Dar from the anchorage, out round the lane buoy, to the departure lane by the Narn gate. Keep it alive and stay with it until it arrives.',
        alert:'If Ka’Dar is destroyed, or does not reach the lane within seven minutes, the relief run fails.',
        enter:[
          {type:'spawn',group:'relief',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:150,up:28,along:260}),ships:[{hullId:'bulk-freighter',name:'Relief transport Ka’Dar',role:'freighter'}],route:{destination:landmarkPoint('narn','gate',{up:28,along:-758.2}),stop:{position:landmarkPoint('narn','gate',{across:-6370,up:205,along:275}),seconds:0,name:'the lane buoy'}},formation:'loose',hostile:false},
          {type:'spawn',group:'raiders',systemId:'narn',position:landmarkPoint('narn','gate',{across:-6570,up:270,along:-705}),ships:[{hullId:'salt-jackal',name:'War-lane raider',role:'attacker',tier:'standard'},{hullId:'salt-jackal',name:'Blocking raider',role:'attacker',tier:'green'}],hostile:true,attackGroup:'relief',attackPattern:'split',escortGraceSeconds:8,formation:'loose'},
          {type:'spawn',group:'deserter',systemId:'narn',position:landmarkPoint('narn','gate',{across:-6365,up:280,along:-1040}),ships:[{hullId:'salt-jackal',name:'Narn deserter',role:'attacker',tier:'standard'}],hostile:true,attackGroup:'relief',escortGraceSeconds:8,formation:'loose'},
          // Earned support: Ves’Tara's tug flies with you if What an elder owes was a success.
          {type:'spawn',group:'tug',systemId:'narn',position:landmarkPoint('narn','narn-port',{across:-150,up:38,along:180}),ships:[{hullId:'frazi',name:'Ves’Tara’s tug escort',role:'support',faction:'narn'}],hostile:false,defendGroup:'relief',defendFightersOnly:true,returnPortId:'narn-port',formation:'loose',when:{completed:'side-elder'}}
        ],
        objective:{type:'escort',group:'relief',systemId:'narn',destination:landmarkPoint('narn','gate',{up:28,along:-758.2}),radius:250,minSurvivors:1},
        timeout:420,onSuccess:'lane',onFailure:'transportLost'
      },
      lane:{
        title:'Two roads home',
        text:'Ka’Dar clears the gate lane with its own escort.\n\nVes’Tara: “Ka’Dar goes on to Babylon 5. Collect your pay at Cutter Anchorage in Tau Ceti once I confirm arrival.”\n\nTake Sheridan’s posted lane through Quadrant 14, or cut through the war lane and scan a burned freighter.',
        objective:{type:'choice'},
        choices:[
          {id:'posted',label:'Keep to Sheridan’s posted lane',pull:'order',consequence:'You come home on the lane Earth said you would.',
            next:'reception',effects:[flag('ch2.lane','posted'),flag('ch2.reliefSurvived',true),remember('canon_sheridan')]},
          {id:'warLane',label:'Cut through the war lane and scan a wreck',pull:'ambition',consequence:'Scan a marked wreck within 300 m for eight seconds before continuing to Tau Ceti.',
            next:'wreck',effects:[flag('ch2.lane','warLane'),flag('ch2.reliefSurvived',true),credits(70),reputation('centauri',-1),remember('taren')]}
        ]
      },
      wreck:{
        title:'Burned freighters on the war lane',
        text:'Jump to Quadrant 14. Two burned freighters drift off the war lane. Come in slow, within 300 m of the marked wreck, and scan it for anything worth carrying home.',
        enter:[{type:'spawn',group:'wrecks',systemId:'gthar_approach',position:landmarkPoint('gthar_approach','gate',{across:-425,up:52,along:-862.2}),ships:[{hullId:'cargo',name:'Burned freighter',role:'freighter',count:2,disabled:true}],hostile:false,formation:'loose'}],
        // The ◆ road home costs a fight (card 2.2 idea 3): scavengers want the same wreck.
        events:[{id:'scavengers',after:0,trigger:{kind:'proximity',group:'wrecks',distance:900},effects:[{type:'spawn',group:'scavengers',systemId:'gthar_approach',position:landmarkPoint('gthar_approach','gthar_approach-port',{across:675,up:152,along:656}),ships:[{hullId:'salt-jackal',name:'War-lane scavenger',role:'attacker',count:2,tier:'green'}],hostile:true,formation:'loose'}],
          hail:{speaker:'Quadrant 14 traffic, by relay',text:'Freighter, Quadrant 14 traffic. Two contacts just lit their drives off that wreck field, no transponders. Scavengers, probably. Watch yourself.',systemId:'gthar_approach'}}],
        objective:{type:'scan',group:'wrecks',systemId:'gthar_approach',radius:300,duration:8},
        onSuccess:'reception'
      },
      reception:{
        title:'Close the relief charter at Tau Ceti',
        text:'Jump to Tau Ceti and dock at Cutter Anchorage. Ka’Dar has reached Babylon 5; the Blue Sector reception is confirmed over the relief corridor. The Tau Ceti traffic clerk will close the charter against that accepted handoff.',
        hails:[{id:'taren',speaker:'Ta’Ren, by relay',text:'Ka’Dar is through. The first families are already asking the Babylon 5 shuttle crews about the ones still on the platform. I have no answer for them yet.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'ch2.lane',equals:'posted'}},
          {id:'isn',speaker:'ISN, station news',text:'Babylon 5 has opened its Blue Sector to Narn civilians. Captain Sheridan says Earth remains neutral. Ambassador G’Kar has not left the council chamber in two days.',systemId:'wayfarer',trigger:{kind:'presence'}}],
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'thanks'
      },
      thanks:{
        title:'The relief charter closes',at:at('wayfarer','wayfarer-port'),
        departLine:'The traffic clerk stamps the accepted handoff. “That closes the charter. Babylon 5 has the families.” A station relay chimes once.',
        text:'The Tau Ceti traffic clerk closes Ta’Ren’s charter against the accepted handoff. Ka’Dar has reached Babylon 5, and families from Narn are coming ashore in the Blue Sector.\n\nG’Kar’s message arrives over the relay: “You brought them. I will remember it longer than my government will.” Behind him, someone is shouting in Narn about blankets.',
        voices:[{speaker:'Ves’Tara',text:'Two hundred people reached Babylon 5. Uncle checked their names against the boarding list. He’s working on passage for the two hundred still waiting.',when:{all:[{flag:'ch2.berths',equals:'list'},{not:{flag:'ch2.berthsShared',equals:true}}]}},
          {speaker:'Ves’Tara',text:'Three hundred people reached Babylon 5, and not one suitcase. They were given a bed each tonight, and half of them are still sleeping in turns. Uncle’s working on passage for the last hundred.',when:{flag:'ch2.berthsShared',equals:true}},
          {speaker:'Ves’Tara',text:'Ka’Dar’s passengers are here, including the ones Varo sold bunks to. My uncle’s looking for passage for the families still on the list.',when:{flag:'ch2.berths',equals:'varo'}}],
        objective:{type:'choice',systemId:'wayfarer'},
        choices:[continueTo('stay','success','Stay a while','Ka’Dar’s reception is confirmed.',{epilogue:'Ka’Dar reached the Babylon 5 lanes. In the Blue Sector, families from Narn are sleeping in a corridor that was empty last week.'})]
      },
      transportLost:{
        title:'Ka’Dar did not clear the lane',
        text:'Ka’Dar did not make it to the Narn departure lane.',
        objective:{type:'choice'},
        choices:[continueTo('names','failure','Hear the names','No charter fee.',{effects:[flag('ch2.reliefSurvived',false)],epilogue:'Ka’Dar did not clear the lane. Ves’Tara reads the names aloud anyway, on the platform, so they are heard once more. Ta’Ren asks you not to come to the reading.'})]
      }
    }
  },
  {
    id:'ch2-twilight',version:52,kind:'campaign',chapter:2,resolutionYear:2260,
    canon:{event:'The Narn fleet is destroyed at Gorash 7 by Shadow ships; Narn is bombarded and surrenders; G’Kar is granted sanctuary; on the day of The Fall of Night, Kosh leaves his encounter suit',episode:'The Long, Twilight Struggle; The Fall of Night',year:2259},
    title:'2.3 · The Long, Twilight Struggle',
    contact:{name:'Mara Venn',role:'Red Sector dock coordinator',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Mara Venn',approach:'person'},
    premise:'Narn’s cities are under bombardment. Dr. Franklin has sent a crate of clinic supplies to Mara Venn’s dock office, and someone has to get them to the relief anchorage before the Centauri decide who gets in.',
    brief:{job:'Carry a crate of clinic supplies from Babylon 5 to the relief anchorage on Narn, then come home to Babylon 5.',
      success:'The supplies reach the relief anchorage.',failure:'The supplies are lost or confiscated, or the escort you fly is lost.',
      risks:['armed-opposition','cargo-inspection','war-lane','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'One hold unit, five jumps each way, and an inspection at Narn. 450 cr for each eligible pilot on success. The year turns when it ends.',
    requirements:{resolved:['ch2-coming-of-shadows'],minYear:2259,maxYear:2259},
    start:'crates',
    rewards:{credits:450,failureCredits:0},
    nodes:{
      crates:{
        title:'Under rocks',at:at('epsilon','station'),
        departLine:'Mara Venn plants a boot on the nearer crate as you head for the hatch. “They’re taking up half my office, Captain. Yes or no?”',
        text:'Mara Venn has a sealed crate at her feet and a list in her hand.\n\nMara: “Narn’s cities are under rocks. Real rocks, dropped from orbit. Franklin sent me one crate and a list of what a clinic needs to stay open. Can you be there before the Centauri decide who gets in?”\n\nDr. Franklin, on a message chip: “Anaesthetic, sutures, antibiotics. Nothing anyone can call a weapon. That won’t stop someone calling it one.”',
        voices:[{speaker:'Mara Venn',text:'You told the truth for Jessa last year and put your own name on the report. That’s why I’m asking you and not the next pilot in the queue.',when:{flag:'ch1.report',equals:true}},
          {speaker:'Mara Venn',text:'Last year you signed what the company put in front of you. This time, sign nothing. Just fly.',when:{flag:'ch1.report',equals:'company'}}],
        objective:{type:'choice'},
        choices:[continueTo('load','narnApproach','Load the crate','The crate of clinic supplies goes into your hold.',{effects:[cargo('clinic-supplies','Clinic supplies',{contraband:true,inspection:'patrol'})]})]
      },
      narnApproach:{
        title:'Approach to Narn',text:'Plot a course to Narn. The council feed is coming in as you emerge from the gate.',
        hails:[{id:'isn',speaker:'ISN, station news',text:'Centauri warships are striking Narn’s cities from orbit with mass drivers, banned weapons that throw asteroids. The Babylon 5 council is in emergency session, and Ambassador G’Kar has asked to address it.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'vestara',speaker:'Ves’Tara, by relay',text:'Captain, it is Ves’Tara. Ka’Dar’s families keep asking me about home. If you are going there, look at it for them.',systemId:'wayfarer',trigger:{kind:'presence'}},
          {id:'turned-back',speaker:'Relief tug Ka’Lar, outbound',text:'You’re flying for Narn? Centauri warships hold the gate. They turned me around and kept half my cargo for my trouble. Fly carefully.',systemId:'gthar_approach',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'narn',position:gateArrival('narn'),radius:900},onSuccess:'surrender'
      },
      surrender:{
        title:'Every relay carries the council feed',
        text:'Every relay carries the Babylon 5 council feed. The Narn fleet is gone at Gorash 7, and Narn has surrendered. G’Kar is being taken from the chamber, and he is still speaking: “No dictator, no invader can hold an imprisoned population by force of arms forever.” The guards have his arms. “Though it take a thousand years, we will be free.”\n\nThen a Centauri notice: all cargo bound for Narn will be inspected by the occupation authority.\n\nCaptain Sheridan, by message: “Earth recognises the surrender. I don’t have to like it. If you’re flying relief, declare it. Neutral is all I’ve got to protect you with.”',
        enter:[flag('canon.gorashShadowStrike',true),flag('canon.narnSurrender',true)],
        voices:[{speaker:'Quadrant 14 Relief Platform',text:'Your hull was on the war lane last month. The occupation will have that on file. Declare, or fly very carefully.',when:{flag:'ch2.lane',equals:'warLane'}},
          // Same shape (card 2.3 idea 1): the black ship from 2258 was real, and it killed a fleet.
          {speaker:'Narn relay, Gorash 7 survivors',text:'The survivors say nothing could lock on to the ships that killed the fleet. Black, and the wrong shape. Your sensor log flags one contact from last year with the same blank return.',when:{flag:'ch1.shadowGlimpse',equals:true}}],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (audit 2026-11-28, option A): declaring pays Refa’s occupation (◆); running serves G’Kar (◇).
          {id:'declare',label:'Declare the cargo at the occupation post',pull:'ambition',consequence:'The occupation takes a third as “duty”. The rest arrives, and your papers stay clean.',
            next:'declared',effects:[{type:'cargo',id:'clinic-supplies',register:true},flag('ch2.clinicCargo','declared'),reputation('narn',1)]},
          {id:'run',label:'Run the blockade for G’Kar’s people',pull:'order',consequence:'Customs will pursue as soon as you run. Stay outside its scan ring until you reach the Relief Anchorage. A completed scan costs the shipment and brings the occupation down on you.',
            next:'run',effects:[flag('ch2.clinicCargo','smuggled'),reputation('narn',2),remember('canon_gkar')]}
        ]
      },
      declared:{
        title:'Declared at the occupation post',
        text:'Jump to Narn and dock at the Narn Relief Anchorage. The occupation customs ship has your declaration and waves you through, a third lighter.',
        enter:[{type:'spawn',group:'duty-post',systemId:'narn',position:landmarkPoint('narn','gate',{up:8,along:-1358.2}),ships:[{hullId:'vorchan',name:'Occupation customs',role:'customs-checkpoint',faction:'centauri',stock:0,credits:0}],hostile:false,formation:'loose'}],
        events:[{id:'resistance-raid',after:1,trigger:{kind:'proximity',group:'duty-post',distance:4000},effects:[],fleetEncounter:{row:'centauri-narn-occupation',position:landmarkPoint('narn','narn-port',{across:1200,up:168,along:1160}),axis:Math.PI/2},hail:harinRaid},jadorCover('duty-post'),...jadorEngage,jadorHail],
        objective:{type:'deliver',cargo:'clinic-supplies',systemId:'narn',portId:'narn-port'},
        onSuccess:'clinic',onFailure:'seized'
      },
      run:{
        title:'Past the occupation customs',
        hails:[{id:'closing',speaker:'Occupation customs',text:'Vessel on approach to Narn, you are closing on our inspection range. Stand by to be scanned.',systemId:'narn',trigger:{kind:'scanWarning',group:'customs'}}],
        text:'The occupation customs ship has turned to intercept. Keep moving beyond its scan ring and dock at the Narn Relief Anchorage. The charted left flank gives you room to get around it.',
        alert:'A completed scan costs the crate. If customs identifies it or you open fire, expect a Centauri response.',
        enter:[{type:'spawn',group:'customs',systemId:'narn',position:landmarkPoint('narn','gate',{up:8,along:-1958.2}),ships:[{hullId:'vorchan',name:'Occupation customs',role:'customs-checkpoint',faction:'centauri',stock:0,credits:0}],hostile:false,formation:'loose'}],
        events:[{id:'resistance-raid',after:1,trigger:{kind:'proximity',group:'customs',distance:4000},effects:[],fleetEncounter:{row:'centauri-narn-occupation',position:landmarkPoint('narn','narn-port',{across:1200,up:168,along:1160}),axis:Math.PI/2},hail:harinRaid},jadorCover('customs'),...jadorEngage,jadorHail],
        optional:{id:'flank',label:'Fly the left flank',navigateFirst:true,objective:{type:'travel',systemId:'narn',position:landmarkPoint('narn','gate',{across:1300,along:-1358.2}),radius:250}},
        objective:{type:'smuggle',cargo:'clinic-supplies',systemId:'narn',portId:'narn-port',mustAvoidDetection:true,detectorGroup:'customs',detectionRadius:420,pursueOnActivation:true,scannerLabel:'occupation customs',
          inspectionResponse:{speaker:'Occupation customs, open channel',text:'All Centauri vessels in this system, I regret that this captain has mistaken our courtesy for permission. You have the transponder. Stop that ship.'}},
        onSuccess:'clinic',onFailure:'seized'
      },
      clinic:{
        title:'After they won',at:at('narn','narn-port'),
        departLine:'Ha’Rin catches your sleeve at the anchorage hatch. “A moment, Captain. I have not finished counting, and I do not let a ship go before I have.”',
        text:'Ha’Rin checks the crate twice. A nurse takes the anaesthetic straight to the treatment table, where a patient with a crushed leg is waiting.\n\nHa’Rin: “The last relief ship came a week ago. Since the surrender, nobody. They think it is over.” Ha’Rin starts the count again.\n\nThen Ha’Rin nods at the stretchers by the hatch. “Ja’Dor’s cruiser kept your lane open. The Kha’Ri is gone, so that ship has nowhere left to go, and these are its worst wounded. I have no beds. Babylon 5 has a Medlab. One hold unit, Captain. I counted.”',
        voices:[{speaker:'Ha’Rin',text:'A third short. The occupation will sell it back to us, I expect. The rest is enough for a month.',when:{flag:'ch2.clinicCargo',equals:'declared'}},
          {speaker:'Ha’Rin',text:'All of it. Every crate. I will not ask how.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[continueTo('open','homeward','Take the wounded home','The clinic on Narn is open. Ja’Dor’s wounded ride in your hold to Babylon 5’s Medlab, five jumps away.',{effects:[flag('ch2.clinicOpen',true),remember('ha_rin'),woundedLot,flag('ch2.narnWounded','aboard')]})]
      },
      seized:{
        title:'The occupation took the crate',
        text:'The occupation customs took the crate, or it was lost before the anchorage. Ha’Rin’s clinic stays open on half of nothing.\n\nHa’Rin, by relay: “Dock anyway, Captain. The crate is gone. The wounded are not.”',
        objective:{type:'dock',systemId:'narn',portId:'narn-port'},onSuccess:'seizedWounded'
      },
      seizedWounded:{
        title:'Nothing to unload',at:at('narn','narn-port'),
        text:'Ha’Rin meets you at the hatch with an empty list and a row of stretchers.\n\nHa’Rin: “No crate, so your hold is empty. Good. Ja’Dor’s cruiser kept the lane open for you, and it has nowhere left to go. These are its worst wounded. Babylon 5 has a Medlab. Take them there.”',
        objective:{type:'choice'},
        choices:[continueTo('turnHome','homeward','Take the wounded home','Ja’Dor’s wounded ride in your hold to Babylon 5’s Medlab, five jumps away.',{effects:[flag('ch2.clinicOpen',false),woundedLot,flag('ch2.narnWounded','aboard')]})]
      },
      homeward:{title:'Return to Babylon 5',text:'Plot a course home and bring Ja’Dor’s wounded to Babylon 5’s Medlab.',hails:[{id:'sheridan',speaker:'Captain John Sheridan, Babylon 5',text:'This is Sheridan. G’Kar asked this station for sanctuary. He has it, for as long as he needs it. Anybody flying Narn relief can tell their people that.',systemId:'wayfarer',trigger:{kind:'presence'}},
        {id:'cc-cleared',speaker:'Babylon 5 C&C',text:'Civilian, you’re cleared straight in, bay four. Commander Ivanova wants you on the deck before your engines cool. Her words: don’t keep her waiting.',systemId:'epsilon',trigger:{kind:'presence'}},
        {id:'clinic-open',slot:'clinic',speaker:'Ha’Rin, by relay',text:'The patient with the crushed leg is awake. The nurse thinks we saved it.',systemId:'epsilon',trigger:{kind:'presence'},when:{flag:'ch2.clinicOpen',equals:true}},
        {id:'clinic-short',slot:'clinic',speaker:'Ha’Rin, by relay',text:'We have sent two patients to a clinic across town. I hope they have what we ran out of.',systemId:'epsilon',trigger:{kind:'presence'},when:{flag:'ch2.clinicOpen',equals:false}},
        {id:'medlab',speaker:'Dr. Franklin, Medlab',text:'Captain, Franklin. Ha’Rin’s list came through: burns, blast injuries, two I don’t like the sound of. My team is at bay four, so fly smooth. I’d like them delivered in the condition you found them.',systemId:'epsilon',trigger:{kind:'presence'},when:{flag:'ch2.narnWounded',equals:'aboard'}}],
        // The wounded go to Medlab on docking. A hold lost on the way (ship destroyed) still comes home to the sanctuary briefing, without them.
        objective:{type:'deliver',cargo:'narn-wounded',systemId:'epsilon',portId:'station'},branches:[{when:{flag:'ch2.narnWounded',equals:'aboard'},next:'sanctuaryDock',effects:[flag('ch2.narnWounded','medlab')]}],onSuccess:'sanctuaryDock',onFailure:'sanctuaryDock'},
      sanctuaryDock:{
        title:'Sanctuary',at:at('epsilon','station'),
        departLine:'Ivanova taps the panel without looking up. “Civilian, the clock is running. Whatever he’s selling, trust me: the price goes up later.”',
        text:'The bay crew waves you in and clears the deck behind you. Commander Ivanova is at the hatch panel, already in a flight suit, helmet under her arm.\n\nIvanova: “A Narn cruiser asked us for sanctuary an hour ago. Captain Ja’Dor. He says you’ve met: you were the relief ship on his lane at Narn. It’s crippled and hiding behind Epsilon III, and every Centauri with a sensor is sniffing for it. Alpha Wing launches in ten minutes. You fly with us. Fuel, arm, and don’t make me come looking for you.”\n\nAt the hatch, a Centauri in house colours bows a little lower than he needs to. Lord Refa’s attaché: “Captain, a moment, I beg you. I have the honour to speak for Lord Refa, one of the great lords of the Centauri court, who has done more than any man there to win this war. Our scouts will find that unfortunate ship within the hour. You could spare them the trouble, and be thanked most generously. The Narn have surrendered, Captain. History has chosen its side. It is so much more comfortable to be on the right page of its ledger.”',
        voices:[{speaker:'Commander Susan Ivanova',text:'Franklin has your passengers, and he’s already yelling at them to lie still. Their ship is still out there. Let’s go get the rest of them.',when:woundedHome}],
        objective:{type:'choice'},
        choices:[
          {id:'bounty',label:'Sell Refa the cruiser’s hiding place',pull:'ambition',consequence:'Refa’s office pays you, and the Centauri scouts go straight to the cruiser. If it falls, the two hundred Narn aboard are killed or taken prisoner. The fight is harder.',next:'sanctuaryBattle',
            effects:[{type:'credits',amount:bountyCredits,scope:'actor',timing:'immediate'},flag('ch2.sanctuaryBounty','taken'),reputation('centauri',2)]},
          {id:'refuse',label:'Refuse, and fly with Ivanova',pull:'order',consequence:'The attaché lets you pass, and you launch in Alpha Wing’s formation.',next:'sanctuaryBattle',
            effects:[flag('ch2.sanctuaryBounty','refused'),remember('canon_ivanova')]},
          // Word of mouth: `ch2.sanctuaryBounty` stays 'refused' (the cruiser was never sold); `ch2.sanctuaryDecoy` is what this answer adds.
          {id:'decoy',label:'Sell him a wreck instead',pull:'order',
            when:{word:'warm-wreck'},requirement:'The salvage witness at Gorash VII Civilian Anchorage once lost something near Babylon 5 that looks like a ship in hiding. You can leave and come back.',
            consequence:'You give him the position of a dead cruiser with a warm reactor. Refa’s office pays half in advance. The scouts still search behind Epsilon III, and the Centauri will remember who lied to them.',next:'sanctuaryBattle',
            effects:[{type:'credits',amount:bountyCredits/2,scope:'actor',timing:'immediate'},flag('ch2.sanctuaryBounty','refused'),flag('ch2.sanctuaryDecoy',true),reputation('centauri',-3),remember('canon_ivanova')]}]
      },
      sanctuaryBattle:{
        title:'Behind Epsilon III',
        text:'Launch with Alpha Wing and form on Commander Ivanova. Fly to the Narn cruiser behind Epsilon III. Keep the Centauri fighters off it until it reaches the gate and jumps.',
        alert:'Keep the Narn cruiser alive. It must hold short of the gate until the Centauri warship is destroyed.',
        hails:[
          {id:'bounty-reply',speaker:'Lord Refa’s attaché',text:'A wise answer, Captain. Lord Refa remembers his friends, and remembers them generously. The credits will be waiting. Do fly carefully. It would be a shame to lose an investment.',systemId:'epsilon',when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'presence'}},
          {id:'refuse-reply',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Good. I didn’t like his hair, and I liked his offer less. Alpha launches in ten. Be on my wing, or be in my report.',systemId:'epsilon',when:{all:[{flag:'ch2.sanctuaryBounty',equals:'refused'},{not:{flag:'ch2.sanctuaryDecoy',equals:true}}]},trigger:{kind:'presence'}},
          {id:'decoy-reply',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Civilian, two Centauri fighters just opened fire on a piece of scrap. They are demanding its surrender. I don’t know what you told that man, and I’d like to hear it twice. Form on my wing. The rest are still coming.',systemId:'epsilon',when:{flag:'ch2.sanctuaryDecoy',equals:true},trigger:{kind:'presence'}},
          {id:'launch',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Alpha Wing, form on me. Civilian, you’re Alpha Six. Stay on my wing, keep the chatter short, and if you see anything Centauri, say so before it shoots you.',systemId:'epsilon',trigger:{kind:'presence'}},
          {id:'terminator',speaker:'Alpha 2',text:'Alpha Two. Crossing the terminator. Sensors are mush this close to the planet: rocks, ice, and my own reflection.',systemId:'epsilon',trigger:{kind:'proximity',group:'narn-cruiser',distance:10000}},
          {id:'discipline',speaker:'Commander Susan Ivanova, Alpha Leader',text:'Then stop admiring your reflection, Alpha Two. If we can’t see her, neither can the Centauri. Radio discipline. That means you too, Civilian.',systemId:'epsilon',trigger:{kind:'proximity',group:'narn-cruiser',distance:9300}},
          {id:'there-she-is',slot:'there-she-is',speaker:'Commander Susan Ivanova, Alpha Leader',text:'There she is: two engines and a prayer. Narn cruiser, Babylon 5 Alpha Leader. You asked for sanctuary. Congratulations, you got us.',systemId:'epsilon',when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'proximity',group:'narn-cruiser',distance:3000}},
          {id:'there-she-runs',slot:'there-she-is',speaker:'Commander Susan Ivanova, Alpha Leader',text:'There she is, already burning for the gate. Somebody gave the Centauri directions. When this is over, I’m going to give them some too. Alpha Wing, close on her.',systemId:'epsilon',when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'proximity',group:'narn-cruiser',distance:3000}},
          {id:'jador',speaker:'Captain Ja’Dor, Narn cruiser',text:'Alpha Leader, this is Captain Ja’Dor. Two engines, half a crew, wounded in every corridor. We waited a century for the Centauri to leave Narn. We will not die waiting for them here.',systemId:'epsilon',when:{all:[{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},{not:woundedHome}]},trigger:{kind:'proximity',group:'narn-cruiser',distance:1500}},
          {id:'jador-carried',speaker:'Captain Ja’Dor, Narn cruiser',text:'Alpha Leader, this is Captain Ja’Dor. Two engines, half a crew, and my worst wounded already in your Medlab. Relief ship, I see you. You carried my crew once today. Carry the rest of us to that gate.',systemId:'epsilon',when:{all:[{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},woundedHome]},trigger:{kind:'proximity',group:'narn-cruiser',distance:1500}},
          {id:'scouts-limb',speaker:'Alpha 3',text:'Alpha Leader, Alpha Three. Contacts rounding the limb of the planet, small and quick. Centauri scouts, and they’re looking hard.',systemId:'epsilon',when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'proximity',group:'centauri-scouts',distance:4000}},
          {id:'scout-mark',speaker:'Centauri scout',text:'Scout Two to the hunt. The Narn is cowering behind the third planet, like a rat behind a wall. Marking it for you now.',systemId:'epsilon',when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'proximity',group:'centauri-scouts',distance:1800}}
        ],
        events:[
          {id:'alpha-launch',after:0,trigger:{kind:'elapsed',since:'flight'},effects:[
            {type:'spawn',group:'alpha-lead',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{up:90,along:70}),ships:[{hullId:'starfury',name:'Commander Ivanova, Alpha Leader',role:'support',invulnerable:true,faction:'earth'},{hullId:'starfury',name:'Alpha Wing Starfury',role:'support',tier:'veteran',toughness:2,faction:'earth'}],hostile:false,defendGroup:'narn-cruiser',defendFightersOnly:true,defendRadius:1500,formation:'loose'},
            {type:'spawn',group:'alpha-wing',systemId:'epsilon',returnPortId:'station',position:landmarkPoint('epsilon','station',{across:60,up:60,along:40}),ships:[{hullId:'starfury',name:'Alpha Wing Starfury',role:'support',tier:'veteran',toughness:2,count:wingSize,faction:'earth'}],hostile:false,defendGroup:'narn-cruiser',defendFightersOnly:true,formation:'loose'}]},
          // Approaching the ward brings the scouts immediately. Without an escort they find her themselves after a head start.
          // Bounty: they come early on a timer, the cruiser runs before Alpha Wing is there, and the paid scout gloats on the open channel. Either way
          // the scouts mark it and stay on it holding fire (escortGraceSeconds) until an Alpha pilot is with the cruiser, then engage: one takes that
          // pilot (split), two strafe the cruiser. If the scouts all go down before one spots the cruiser, `scouts-down` releases it anyway.
          // An idle pilot cannot stall them: `scouts-engage` turns them loose scoutPress seconds after the spotting (owner playtest 2026-12-04).
          {id:'hunt-late',after:0,when:{not:{flag:'ch2.sanctuaryBounty',equals:'taken'}},trigger:{kind:'elapsed',since:'flight'},stage:{group:'narn-cruiser',distance:scoutTrip,patience:90},effects:[spawnSanctuaryScouts]},
          {id:'hunt-early',after:70,when:{flag:'ch2.sanctuaryBounty',equals:'taken'},trigger:{kind:'elapsed',since:'flight'},effects:[spawnSanctuaryScouts],
            hail:{speaker:'Centauri scout',text:'Scout Two to the hunt. The Narn is exactly where our human friend said. How reliable they are, when paid. Marking it.',systemId:'epsilon'}},
          {id:'spotted',after:0,trigger:{kind:'range',group:'centauri-scouts',of:'narn-cruiser',distance:1800},effects:[{type:'release',groups:['narn-cruiser']}],
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'They have us. Babylon 5, we go to full burn for the gate. If we die, we die moving. G’Quan never taught us to die sitting still.',systemId:'epsilon'}},
          // Scouts shot down (or disabled) before any of them got near enough to spot the cruiser: it goes anyway, so the warship still comes.
          {id:'scouts-down',after:0,unless:'spotted',trigger:{kind:'down',group:'centauri-scouts'},effects:[{type:'release',groups:['narn-cruiser']}],
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'The scouts are gone, but they will have called us in. Babylon 5, we go to full burn for the gate now. Stay with us.',systemId:'epsilon'}},
          {id:'scouts-engage',after:scoutPress,following:'spotted',trigger:{kind:'elapsed'},effects:[{type:'retarget',group:'centauri-scouts',attackGroup:'narn-cruiser'}],
            hail:{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Alpha Wing, stay with the cruiser. Civilian, if you’re looking for a medal, it’s on the other side of that gate.',systemId:'epsilon'}},
          {id:'signature',after:30,following:'spotted',unless:'warship-entry',trigger:{kind:'elapsed'},effects:[],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. The gate lane is clear of traffic. We have a jump signature building on the far side, and it is not small.',systemId:'epsilon'}},
          // The capital and the gate fighters hold fire through the open-channel exchange.
          {id:'warship-entry',after:0,trigger:{kind:'range',group:'narn-cruiser',of:'gate',distance:6000},effects:[
            {type:'spawn',group:'centauri-warship',systemId:'epsilon',position:warshipEntry,post:warshipPost,postYaw:warshipPostYaw,ships:[{hullId:'octurion',name:'Centauri warship',role:'attacker',faction:'centauri',tier:'champion'}],hostile:true,hostileOnRelease:true,attackGroup:'narn-cruiser',hold:true,arrival:'gate',formation:'loose'}]},
          {id:'warship',after:0,trigger:{kind:'gateArrival',group:'centauri-warship'},effects:[
            {type:'spawn',group:'centauri-wave',systemId:'epsilon',position:wavePost,ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:waveSize,tier:'green',faction:'centauri'}],hostile:true,hostileOnRelease:true,attackGroup:'alpha-wing',hold:true,formation:'loose'},
            {type:'spawn',group:'centauri-wave-b',systemId:'epsilon',position:waveFlank,ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',count:waveSizeB,tier:'veteran',faction:'centauri'}],hostile:true,hostileOnRelease:true,attackGroup:'narn-cruiser',hold:true,formation:'loose'}],
            beat:{focus:'centauri-warship',seconds:wardGateSeconds+ultimatumSeconds+protectionSeconds,cue:'critical',camera:'gate-arrival'},
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Jumpgate active. One Centauri battlecruiser coming through. Clear the lane.',systemId:'epsilon'}},
          {id:'vettari',after:0,trigger:{kind:'gateArrival',group:'centauri-warship',phase:'emerged'},effects:[],
            hail:{...vettariUltimatum,systemId:'epsilon',urgent:true}},
          {id:'sheridan',after:ultimatumSeconds,following:'vettari',trigger:{kind:'elapsed'},effects:[],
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
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'Hull at half. Fires on three decks. We are still moving. Tell the Centauri it will take more than this.',systemId:'epsilon'}},
          {id:'hull-quarter',after:0,trigger:{kind:'hull',group:'narn-cruiser',fraction:.25},effects:[],
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'We are losing the engines. One more pass and we will not reach the gate. Alpha Leader, if you have a miracle, spend it now.',systemId:'epsilon'}},
          {id:'warship-disabled',after:0,trigger:{kind:'disabled',group:'centauri-warship'},effects:[],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Centauri battlecruiser disabled, not destroyed. Narn cruiser, hold short of the gate.',systemId:'epsilon',urgent:true}},
          {id:'warship-down',after:0,trigger:{kind:'destroyed',group:'centauri-warship'},effects:[
            {type:'ceaseFire',groups:centauriScreen},{type:'release',groups:centauriScreen,depart:true}],
            hail:{speaker:'Babylon 5 C&C',text:'Alpha Leader, C&C. Centauri battlecruiser destroyed. Keep the gate approach clear for the Narn.',systemId:'epsilon',urgent:true}},
          // The reserves initially pin Alpha Wing. They join the strike only if it stays intact after the escort has time to intercept.
          {id:'reserve-attack',after:20,following:'reserve',unless:'warship-down',
            trigger:{kind:'pressure',group:'narn-cruiser',attackers:['centauri-wave-b'],distance:3000,atLeast:waveSizeB},
            effects:[{type:'retarget',group:'centauri-reserve',attackGroup:'narn-cruiser'}]},
          {id:'jump-out',after:0,when:{not:woundedHome},trigger:{kind:'departed',group:'narn-cruiser'},effects:[],
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'Babylon 5, Alpha Wing. On Narn they will hear who stood with us when no one else would. G’Quan keep you. Jumping now.',systemId:'epsilon'}},
          {id:'jump-out-carried',after:0,when:woundedHome,trigger:{kind:'departed',group:'narn-cruiser'},effects:[],
            hail:{speaker:'Captain Ja’Dor, Narn cruiser',text:'Babylon 5, Alpha Wing, relief ship. Keep my wounded until we can come for them. On Narn they will hear who stood with us. G’Quan keep you. Jumping now.',systemId:'epsilon'}}
        ],
        enter:[
          {type:'spawn',group:'narn-cruiser',systemId:'epsilon',position:cruiserHide,ships:[{hullId:'gquan',name:'Damaged Narn cruiser',role:'passenger-ferry',tier:'elite',canDisable:false,friendGuard:true,battleDamage:.6,faction:'narn'}],route:{destination:gateStop('epsilon'),speed:cruiserSpeed,independent:true,gateDeparture:true,gateWaitForDestroyed:'centauri-warship',gateHoldPosition:cruiserHold,holdWeapons:'guns',pace:true},hold:true,hostile:false,formation:'loose'}
        ],
        objective:{type:'escort',group:'narn-cruiser',systemId:'epsilon',destination:gateStop('epsilon'),radius:250,minSurvivors:1},
        failureBranches:[{when:{not:{groupDestroyed:'narn-cruiser'}},next:'cruiserStranded'}],timeout:900,onSuccess:'cruiserEscaped',onFailure:'cruiserLost'},
      cruiserEscaped:{title:'Through the gate',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        text:'The Narn cruiser slips through the gate and vanishes into hyperspace. Babylon 5 recalls Alpha Wing. Command has a great deal to explain to Earth.\n\nIvanova: “Earth is going to scream. The Centauri are going to scream. There\'s always a boom tomorrow. Today, the Narn got home. Good flying, Alpha Wing. Civilian, first round’s on Babylon 5. Second’s on you.”',
        voices:[{speaker:'Your account',text:'A transfer from a Centauri trading house clears while you taxi in. The memo line is blank. The amount is not.',when:{flag:'ch2.sanctuaryBounty',equals:'taken'}},
          {speaker:'Dr. Franklin, Medlab',text:'I just told a ward full of Narn their ship made the jump. Half of them tried to get out of bed. Captain, next time warn me before you bring me good news.',when:woundedHome}],
        objective:{type:'choice'},choices:[continueTo('homeSafe','night','The cruiser got away','Return to Babylon 5.',{effects:[flag('ch2.sanctuaryCruiser','escaped')]})]},
      cruiserStranded:{title:'The crossing closes',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        text:'The cruiser missed its departure window. Babylon 5 recalls Alpha Wing. The Narn captain is still trying to negotiate passage.',
        objective:{type:'choice'},choices:[continueTo('homeStranded','night','Report the missed crossing','Return to Babylon 5.',{effects:[flag('ch2.sanctuaryCruiser','stranded')]})]},
      cruiserLost:{title:'Short of the gate',at:at('epsilon','station'),enter:[{type:'release',groups:['alpha-lead','alpha-wing'],depart:true},{type:'stationFire',systemId:'epsilon',portId:'station',group:'centauri-warship'}],
        text:'The Narn cruiser breaks apart short of the gate. Babylon 5’s rescue shuttles go out into the debris and come back with eleven Narn. The cruiser had more than two hundred aboard.\n\nIvanova: “Two hundred Narn asked us for one thing, and we were it. Land, Civilian. Write it up, and don’t make it sound better than it was.”',
        voices:[{speaker:'Commander Susan Ivanova, Alpha Leader',text:'Somebody sold them that ship. Two hundred Narn for a handful of Centauri ducats. Land, Civilian. When I find the seller, I’ll be very Russian about it.',when:{flag:'ch2.sanctuaryBounty',equals:'taken'}},
          {speaker:'Dr. Franklin, Medlab',text:'The Narn you brought me are asking for names from the debris field. I’m giving them the eleven I have. It isn’t enough, and they know it.',when:woundedHome}],
        objective:{type:'choice'},choices:[continueTo('homeLost','night','The cruiser was lost','Return to Babylon 5.',{effects:[flag('ch2.sanctuaryCruiser','lost')]})]},
      night:{
        title:'Home to Babylon 5',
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
        text:'You come up from the docks into the garden as a transport car explodes high in the station’s spin. A man is falling across the open drum.\n\nThen there is light, too bright to look at, and something with wings catches him.\n\nThe Narn dockhand beside you whispers G’Lan. The Drazi behind her says Droshalla. A Centauri pilot says he saw nothing at all.\n\nMara, by message: “Tell me what you saw. No. Don’t. Keep it.”',
        // `fall` always follows an escape (night's branch), so it carries no debris-field voice.
        voices:[{speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Captain Ja’Dor sent a message for you: the Narn remember. He said you would understand.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},{not:woundedHome}]}},
          {speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Captain Ja’Dor sent a message for you: the Narn remember. In Medlab, the wounded you carried home asked a nurse to tell you too, in case nobody else had.',when:{all:[{flag:'ch2.sanctuaryCruiser',equals:'escaped'},woundedHome]}},
          // The Vorlon question (card 2.3 idea 2), in the captain's own thoughts, for anyone Morden has asked.
          {speaker:'In the garden',text:'A year ago a pleasant man at a bar asked you what you wanted. Under that light you have the odd feeling of being asked something else. Who you are, perhaps.',when:{any:[{flag:'ch1.mordenAnswer',equals:'want'},{flag:'ch1.mordenAnswer',equals:'duty'}]}}],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keep','success','Keep it to yourself','End Chapter 2 · the year turns to 2260',{epilogue:'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5 under Sheridan’s protection, and the clinic on Narn is open.\n\n'+vorlonRecap})]
      },
      fallAfter:{
        title:'The fall of night',at:at('epsilon','station'),
        departLine:'Half the garden is still looking up at the empty drum. Nobody is in a hurry to go back to work, and for a moment neither are you.',
        text:'You come up from the docks into the garden as a transport car explodes high in the station’s spin. A man is falling across the open drum.\n\nThen there is light, too bright to look at, and something with wings catches him.\n\nThe Narn dockhand beside you whispers G’Lan. The Drazi behind her says Droshalla. A Centauri pilot says he saw nothing at all.\n\nMara, by message: “Tell me what you saw. No. Don’t. Keep it.”',
        voices:[{speaker:'Babylon 5 control',text:'The Narn cruiser that kept your lane open at Narn reached hyperspace. Its captain asked us to pass on his thanks.',when:{flag:'ch2.sanctuaryCruiser',equals:'escaped'}},{speaker:'Babylon 5 control',text:'Rescue crews have finished in the debris field. Eleven survivors from the Narn cruiser are in Medlab.',when:{flag:'ch2.sanctuaryCruiser',equals:'lost'}},
          // The Vorlon question (card 2.3 idea 2), in the captain's own thoughts, for anyone Morden has asked.
          {speaker:'In the garden',text:'A year ago a pleasant man at a bar asked you what you wanted. Under that light you have the odd feeling of being asked something else. Who you are, perhaps.',when:{any:[{flag:'ch1.mordenAnswer',equals:'want'},{flag:'ch1.mordenAnswer',equals:'duty'}]}}],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keepAfter','failure','Keep it to yourself','No fee · End Chapter 2 · the year turns to 2260',{epilogue:'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5 under Sheridan’s protection. The occupation customs took the crate. Ha’Rin’s clinic stays open on half of nothing.\n\n'+vorlonRecap})]
      },
      fallLost:{
        title:'The fall of night',at:at('epsilon','station'),
        departLine:'Half the garden is still looking up at the empty drum. Nobody is in a hurry to go back to work, and for a moment neither are you.',
        text:'You come up from the docks into the garden as a transport car explodes high in the station’s spin. A man is falling across the open drum.\n\nThen there is light, too bright to look at, and something with wings catches him.\n\nThe Narn dockhand beside you whispers G’Lan. The Drazi behind her says Droshalla. A Centauri pilot says he saw nothing at all.\n\nMara, by message: “Tell me what you saw. No. Don’t. Keep it.”',
        voices:[{speaker:'Babylon 5 control',text:'Rescue crews have finished in the debris field. Eleven survivors from the Narn cruiser are in Medlab. Nobody is expecting more.',when:{flag:'ch2.sanctuaryCruiser',equals:'lost'}},
          {speaker:'Babylon 5 control',text:'No departure confirmed. We’re keeping the channel open for the Narn captain.',when:{flag:'ch2.sanctuaryCruiser',equals:'stranded'}},
          // The Vorlon question (card 2.3 idea 2), in the captain's own thoughts, for anyone Morden has asked.
          {speaker:'In the garden',text:'A year ago a pleasant man at a bar asked you what you wanted. Under that light you have the odd feeling of being asked something else. Who you are, perhaps.',when:{any:[{flag:'ch1.mordenAnswer',equals:'want'},{flag:'ch1.mordenAnswer',equals:'duty'}]}}],
        enter:[flag('canon.vorlonsRevealed',true)],
        objective:{type:'choice'},
        choices:[continueTo('keepLost','failure','Keep it to yourself','No fee · End Chapter 2 · the year turns to 2260',{epilogue:'The Centauri occupy Narn. G’Kar has sanctuary on Babylon 5, and the clinic on Narn is open. The Narn cruiser you flew cover for never made the crossing.\n\n'+vorlonRecap})]
      }
    }
  },
  {
    id:'side-missing',version:20,kind:'arc',chapter:2,
    canon:{event:'The Psi Corps tightens its hold under President Clark, and Talia Winters leaves Babylon 5',episode:'Divided Loyalties',year:2259},
    title:'One missing person',
    contact:{name:'Nella Orr',role:'Freeport shift worker',systemId:'copper_exchange',portId:'copper_exchange-port'},
    offer:{systemId:'copper_exchange',portId:'copper_exchange-port',by:'Nella Orr',approach:'bar'},
    premise:'Nella Orr’s friend Sera has missed two shifts. Sera is a telepath who never registered, and since Talia Winters left Babylon 5 the Corps has been jumpy.',
    brief:{job:'Find out where Nella’s friend Sera has gone, and help if she asks.',success:'Sera’s own answer reaches Nella.',failure:'No answer comes back or the ferry’s route is not secured.',
      risks:['psi-attention','lasting-choices','armed-opposition'],recommend:'Combat-capable ship recommended'},
    stakes:'Two to four jumps, depending on who you ask, and perhaps an escort. 200 cr on success.',
    requirements:{resolved:['ch1-chrysalis'],minYear:2259},
    start:'missing',
    rewards:{credits:200,failureCredits:0},
    nodes:{
      missing:{
        title:'Two missed shifts',at:at('copper_exchange','copper_exchange-port'),
        departLine:'Nella Orr slaps the folded file flat on the bar as you rise. “Two shifts, Captain. Three tomorrow. Help me decide where this goes before I lose my nerve.”',
        text:'Nella Orr has a folded file under her palm.\n\nNella: “Sera’s missed two shifts. Sera doesn’t miss shifts.” She taps the file. “Work record, family, all of it. The Corps has been twitchy since Talia Winters left Babylon 5, and Sera’s a telepath who never registered. When they find one, they take her. You leave your family, and you work for the Corps till you die. Tamsin Roke at Proxima could find her through the Corps, but Roke keeps copies. Ketra Voss in Down Below will trade her address for the file. The whole file.”',
        voices:[{speaker:'Nella Orr',text:'Iona Vale says the liaison was decent to her.',when:{any:[{flag:'ch1.ionaFate',equals:'registered'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:true}]}]}},
          {speaker:'Nella Orr',text:'Iona Vale says never give the Corps a file you can’t take back.',when:{any:[{flag:'ch1.ionaFate',equals:'free'},{all:[{completed:'ch1-mind-war'},{flag:'ch1.ionaRegistered',equals:false}]}]}},
          {speaker:'Nella Orr',text:'I was expecting to hear from Iona Vale at Cutter Anchorage. Quiet Ash never made it in.',when:{flag:'ch1.ionaFate',equals:'ferry-failed'}}],
        objective:{type:'choice'},
        choices:[
          // Fork marks by canon camp (audit 2026-11-28): serving the Psi Corps is ◆; keeping the Corps out is ◇.
          {id:'liaison',label:'Report her through the Corps liaison',pull:'ambition',consequence:'Tamsin Roke gives you the address and keeps a copy of Sera’s private information on Corps records.',
            next:'liaison',effects:[flag('side.missing','liaison'),remember('psi_liaison_tamsin_roke'),{type:'psiHeat',amount:-2,reason:'You reported a telepath through the Corps liaison'}]},
          {id:'fixer',label:'Keep the Corps out of it: trade their file for her address',pull:'order',consequence:'Ketra Voss keeps the file and can use or sell it. The Corps gets no new report.',
            next:'fixer',effects:[flag('side.missing','fixer'),remember('nella_orr'),{type:'psiHeat',amount:3,reason:'You traded a Corps file in Down Below'}]},
          // Word of mouth: `side.missing` keeps the value later chapters read (Nella's side, not the Corps'); `side.missingBoard` is what this adds.
          {id:'board',label:'Pin a card where Sera will look for work',pull:'order',
            when:{word:'hiring-board'},requirement:'The pier warden at New Harbor Exchange finds people who have gone off without ever asking for them by name. You can leave and come back.',
            consequence:'No name, only a kettle that Nella draws because Sera would know it. The answer comes on the back: Tau Ceti, the bunk room past Cutter Anchorage. The file never leaves Nella’s hands.',
            next:'wayfarer',effects:[flag('side.missing','fixer'),flag('side.missingBoard',true),remember('nella_orr')]}
        ]
      },
      liaison:{
        title:'See the Corps liaison at Proxima',
        text:'Take the gate course to Proxima and dock at the Proxima III Freight Ring, where Tamsin Roke keeps the Corps liaison office.',
        objective:{type:'dock',systemId:'proxima',portId:'proxima-port'},
        onSuccess:'roke'
      },
      roke:{
        title:'The liaison keeps a copy',at:at('proxima','proxima-port'),
        departLine:'Tamsin Roke speaks without looking up from her desk. “You came a long way to leave without the address, Captain. The Corps finds that interesting.”',
        text:'Tamsin Roke reads the file once, makes a copy for the Corps, and hands back the original.\n\nRoke: “Tau Ceti. A bunk room by Cutter Anchorage. She is not in trouble yet. Tell her the word ‘yet’ is doing a lot of work.”',
        objective:{type:'choice'},
        choices:[continueTo('toTau Ceti','wayfarer','Go to Tau Ceti','Sera is at Tau Ceti.')]
      },
      fixer:{
        title:'Down Below trades',
        text:'Jump to Epsilon and dock at Babylon 5. Ketra Voss keeps the quiet trade in Down Below.',
        objective:{type:'dock',systemId:'epsilon',portId:'station'},
        onSuccess:'voss'
      },
      voss:{
        title:'An address for a file',at:at('epsilon','station'),
        departLine:'Ketra Voss whistles once, low, and two large friends drift into the corridor ahead of you. “We traded, pilot. You don’t walk off before you hear what you paid for.”',
        text:'Ketra Voss takes the file without looking at it.\n\nVoss: “Tau Ceti. Bunk room past Cutter Anchorage. The Corps will never know where this went. Neither will your friend, if she has any sense.”',
        objective:{type:'choice'},
        choices:[continueTo('toTau CetiB','wayfarer','Go to Tau Ceti','Sera is at Tau Ceti.')]
      },
      wayfarer:{
        title:'Find Sera at Tau Ceti',
        text:'Fly to Tau Ceti and dock at Cutter Anchorage.',
        objective:{type:'dock',systemId:'wayfarer',portId:'wayfarer-port'},
        onSuccess:'sera'
      },
      sera:{
        title:'A packed bag',at:at('wayfarer','wayfarer-port'),
        departLine:'Sera sets her packed bag down across the bunk-room door. “The ferry goes tonight whatever happens. I’d like to know what you’re telling Nella first.”',
        text:'Sera is alive, in a Tau Ceti bunk room, with a packed bag.\n\nSera: “My boss wants me back with a Corps badge on my collar. There’s a ferry out tonight. If you fly with it, I’m on it. If not, I stay, and I walk into the liaison’s office myself before anyone drags me there.”',
        voices:[{speaker:'Sera, at Tau Ceti',text:'Nella sold my file to find me? Of course she did. She always did think a door was for kicking.',when:{all:[{flag:'side.missing',equals:'fixer'},{not:{flag:'side.missingBoard',equals:true}}]}},
          {speaker:'Sera, at Tau Ceti',text:'That’s our kettle on the card. It only pours if you hold the lid. I stood at that hiring board for ten minutes, telling myself not to write on the back.',when:{flag:'side.missingBoard',equals:true}}],
        objective:{type:'choice'},
        choices:[
          {id:'lawful',label:'Let the Corps process her',pull:'ambition',consequence:'Sera stays at Tau Ceti and goes to the Corps liaison herself. The Corps will keep her, and it keeps people for life.',
            next:'success',effects:[flag('side.sera','lawful'),credits(40),remember('psi_liaison_tamsin_roke')],epilogue:'Sera gives you a message for Nella. “Tell Nella where I am. I’ll see the liaison myself.”'},
          {id:'fled',label:'Fly her out tonight, as she asks',pull:'order',consequence:'Escort Open Choice to the Tau Ceti gate lane and stop her employer’s lead retriever.',
            next:'ferry',effects:[flag('side.sera','fled'),remember('sera_tal'),{type:'psiHeat',amount:4,reason:'You agreed to fly an unregistered telepath out of Tau Ceti'}]}
        ]
      },
      ferry:{
        title:'Fly the ferry Open Choice out',
        text:'Fly with Open Choice from Cutter Anchorage, out round the lane beacon, to the Tau Ceti gate lane. Disable or destroy the lead retriever blocking the lane. A second ship is after the ferry.',
        // Iona on the comm (card idea 1): the telepath from 1.2 knows this lane, or the Corps watches it.
        hails:[{id:'iona',speaker:'Iona Vale, by relay',text:'I flew this lane unregistered last year. The retrievers wait past the beacon, high. Keep the ferry low and they have to come down to you.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'ch1.ionaFate',equals:'free'}},
          {id:'roke',speaker:'Tamsin Roke, Corps liaison',text:'Captain, the Corps notes an unscheduled ferry leaving Tau Ceti. I am sure it is nothing to do with Sera Tal. I am noting it anyway.',systemId:'wayfarer',trigger:{kind:'presence'},when:{flag:'ch1.ionaFate',equals:'registered'}}],
        alert:'You have six minutes to stop the lead retriever and reach the gate lane with Open Choice. If the ferry is disabled or destroyed, the escort fails.',
        enter:[
          {type:'spawn',group:'open-choice',systemId:'wayfarer',position:landmarkPoint('wayfarer','wayfarer-port',{across:75,up:92,along:206}),ships:[{hullId:'cargo',name:'Ferry Open Choice',role:'passenger-ferry'}],route:{destination:landmarkPoint('wayfarer','gate',{across:45,up:92,along:-561.6}),stop:{position:landmarkPoint('wayfarer','gate',{across:6010,up:60,along:-5850}),seconds:0,name:'the lane beacon'}},formation:'loose',hostile:false},
          {type:'spawn',group:'retriever',systemId:'wayfarer',position:landmarkPoint('wayfarer','gate',{across:2845,up:300,along:-5330}),ships:[{hullId:'salt-jackal',name:'Employer’s retriever',role:'attacker',tier:'green'}],hostile:true,attackGroup:'open-choice',escortGraceSeconds:4,formation:'loose'},
          {type:'spawn',group:'retriever-lead',systemId:'wayfarer',position:landmarkPoint('wayfarer','gate',{across:3295,up:500,along:-3380}),ships:[{hullId:'salt-jackal',name:'Lead retriever',role:'attacker',tier:'green'}],hostile:true,formation:'loose'}
        ],
        objective:{type:'all',objectives:[
          {type:'escort',group:'open-choice',systemId:'wayfarer',destination:landmarkPoint('wayfarer','gate',{across:45,up:92,along:-561.6}),radius:250,minSurvivors:1},
          {type:'down',group:'retriever-lead'}
        ]},
        timeout:360,onSuccess:'away',onFailure:'ferryLost'
      },
      away:{
        title:'Open Choice is gone',
        text:'Open Choice slips into the gate’s light. Sera sends one line before the jump: “Tell Nella I chose.”',
        objective:{type:'choice'},
        choices:[continueTo('tellNella','success','Tell Nella','Nella has Sera’s answer.',{epilogue:'Nella has Sera’s answer in Sera’s words: she chose. Her employer failed to bring her back.'})]
      },
      ferryLost:{
        title:'No word from Open Choice',
        text:'The escort ended without a confirmed crossing. Nella checks the arrivals board again. Still no word from Sera.',
        objective:{type:'choice'},
        choices:[continueTo('emptySpace','failure','Tell Nella','No fee.',{epilogue:'Sera’s whereabouts are unknown. Nella keeps the empty space on her shift board.'})]
      }
    }
  },
  {
    id:'side-body',version:15,kind:'arc',chapter:2,
    canon:{event:'Delenn emerges from her chrysalis changed, and Minbari caste tension runs through the station',episode:'Revelations',year:2259},
    title:'A body is not a banner',
    contact:{name:'Shaal',role:'Minbari maintenance worker',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Shaal',approach:'person'},
    premise:'A Minbari worker died in an inspection that should not have happened. His sister Shaal wants him mourned for the life he lived, not used for either caste’s cause.',
    brief:{job:'Take a Minbari worker’s body from Babylon 5 to the ship that will carry it home.',success:'The handoff is made.',failure:'The handoff is lost.',
      risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
    stakes:'An escort or a handoff in Epsilon space. 220 cr on success, a basic Minbari purchase licence and Minbari regard.',
    requirements:{resolved:['ch1-chrysalis'],access:{stationId:'epsilon',zone:'blue'},minYear:2259},
    start:'custody',
    rewards:{credits:220,failureCredits:0,licenses:[{vendor:'minbar',level:2}]},
    nodes:{
      custody:{
        title:'Who will take him home',at:at('epsilon','station'),
        departLine:'Shaal steps into your path at the corridor’s end, very still. “He has waited long enough in a cold room, Captain. Please do not make him wait for you.”',
        text:'Shaal is still in her work gloves.\n\nShaal: “My brother died in an inspection that should never have been ordered. The religious caste will take him home in silence. The warrior caste will take him home with speeches, and most of them will be about humans.” She pulls one glove off, then the other. “He was worker caste, as I am. He tended the water lines on this station, and he did it well. Since Ambassador Delenn emerged from her chrysalis, my people look for signs in everything. They would make one of him. I ask only that he be mourned for the life he lived.”\n\nA warrior-caste envoy waits at the end of the corridor with a fee for carrying the bier to their frigate.',
        voices:[{speaker:'Shaal',text:'You carried the customs record openly, the night their President died. People noticed.',when:{flag:'ch1.ruskRecord',equals:'whole'}},
          {speaker:'Shaal',text:'You carried the customs record the night their President died. People noticed you kept a copy.',when:{flag:'ch1.ruskRecord',equals:'copy'}}],
        objective:{type:'choice'},
        choices:[
          {id:'rite',label:'Take him with the funeral tender',pull:'order',consequence:'Escort Quiet Return to the gate for the religious caste’s private rite.',
            next:'tender',effects:[flag('side.body','rite'),reputation('minbari',2),remember('shaal')]},
          {id:'claim',label:'Hand him to the warrior frigate',pull:'ambition',consequence:'The warrior caste pays for the handoff and holds a public ceremony. They will speak about his death.',
            next:'warrior',effects:[flag('side.body','claim'),credits(110),reputation('minbari',1),remember('shaal')]}
        ]
      },
      tender:{
        title:'Fly with the funeral tender',
        text:'Fly with the funeral tender Quiet Return from Babylon 5, out round the lane marker, to the gate lane. Keep it operational and stay with it until it arrives.',
        // Name the retrievers (card idea 1): the reason the brother died is the reason someone wants the body.
        hails:[{id:'retrievers',speaker:'Custody contractor, open band',text:'Funeral tender, heave to. We are contracted to recover evidence from that inspection, and the evidence is in your hold. Nobody needs to get hurt over a body.',systemId:'epsilon',trigger:{kind:'proximity',group:'custody-retriever',distance:2500}}],
        alert:'Stay with Quiet Return to the gate lane. If it is disabled, destroyed or misses the six-minute deadline, the handoff is lost.',
        enter:[
          {type:'spawn',group:'quiet-return',systemId:'epsilon',position:landmarkPoint('epsilon','station',{across:120,up:60,along:330}),ships:[{hullId:'cargo',name:'Funeral tender Quiet Return',role:'freighter'}],route:{destination:landmarkPoint('epsilon','gate',{across:60,up:60,along:-462.7}),stop:{position:landmarkPoint('epsilon','gate',{across:5570,up:135,along:-4180}),seconds:0,name:'the lane marker'}},formation:'loose',hostile:false},
          {type:'spawn',group:'custody-retriever',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:6150,up:190,along:-3970}),ships:[{hullId:'salt-jackal',name:'Private custody retriever',role:'attacker',count:2,tier:'green'}],hostile:true,attackGroup:'quiet-return',escortGraceSeconds:4,formation:'loose'}
        ],
        objective:{type:'escort',group:'quiet-return',systemId:'epsilon',destination:landmarkPoint('epsilon','gate',{across:60,up:60,along:-462.7}),radius:250,minSurvivors:1},
        timeout:360,onSuccess:'settle',onFailure:'tenderLost'
      },
      warrior:{
        title:'The warrior-caste frigate',
        text:'The warrior caste’s frigate holds station off Babylon 5. Fly out to it with the bier and meet it within 400 m of the marked point.',
        enter:[{type:'spawn',group:'frigate',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-500,up:100,along:-1312.7}),ships:[{hullId:'tinashi',name:'Warrior-caste frigate',role:'support',faction:'minbari'}],hostile:false,formation:'loose'}],
        objective:{type:'travel',systemId:'epsilon',position:landmarkPoint('epsilon','gate',{across:-500,up:100,along:-1432.7}),radius:400},
        onSuccess:'settle'
      },
      settle:{
        title:'Gone home',at:at('epsilon','station'),
        departLine:'Shaal calls softly after you down the corridor. “You will not even say goodbye? He would have. He was polite to everyone.”',
        text:'Dock at Babylon 5. Shaal is waiting in the Blue Sector corridor where you met her.\n\nShaal: “He has gone home. Thank you for carrying him.”',
        voices:[{speaker:'Shaal',text:'They read his name in front of the whole frigate. I thought I was ready to hear strangers tell his story. They never said a word about the man I knew.',when:{flag:'side.body',equals:'claim'}}],
        objective:{type:'choice'},
        choices:[continueTo('farewell','success','Say goodbye','The handoff is made.',{epilogue:'Shaal’s brother has gone home.'})]
      },
      tenderLost:{
        title:'The tender was stopped',
        text:'Quiet Return was stopped short of the gate lane.',
        objective:{type:'choice'},
        choices:[continueTo('silence','failure','Tell Shaal','No fee.',{epilogue:'The tender was stopped. Shaal does not blame you. She does not speak to you either.'})]
      }
    }
  },
  {
    id:'side-kindness',version:8,kind:'arc',chapter:2,
    canon:{event:'The technomages have withdrawn from known space, leaving promises behind them',episode:'The Geometry of Shadows',year:2259},
    title:'A kindness without an audience',
    contact:{name:'Edda Pell',role:'Pump mechanic',systemId:'new_harbor',portId:'harbor'},
    offer:{systemId:'new_harbor',portId:'harbor',by:'Edda Pell',approach:'bar'},
    premise:'A letter in a technomage’s handwriting, or a good forgery, says an old technician at Procyon will freeze this winter without a new heating loop.',
    brief:{job:'Carry a heating loop to Procyon, where a letter says someone needs it.',success:'The loop is fitted.',failure:'The loop is lost.',
      risks:['armed-opposition','lasting-choices']},
    stakes:'One hold unit, two jumps by Vega. 210 cr on success.',
    requirements:{resolved:['ch2-geometry'],minYear:2259},
    start:'letter',
    rewards:{credits:210,failureCredits:0,rewardFamily:'reactor',gearWhen:{flag:'side.kindness',equals:'kept'}},
    nodes:{
      letter:{
        title:'For the pilot who kept the road',at:at('new_harbor','harbor'),
        departLine:'Edda Pell slides the letter after you along the counter. “Their heater’s been dead a week, Captain. I can have the loop crated in an hour. All it’s missing is a pilot.”',
        text:'Edda Pell has a letter on the counter.\n\nEdda: “It’s from Elric. Or somebody who writes like him.” She smooths it flat. “Says the mages left a family at Procyon with a broken heater. They’re living in an old technician’s workshop. I can get them a new heating loop. I can’t get it there.”',
        voices:[{speaker:'Edda Pell',text:'The second page goes on: “for the pilot who kept the road, to see if they’ll keep this too.”',when:{flag:'ch2.navLog',equals:'kept'}},
          {speaker:'Edda Pell',text:'He said you’d want an answer. I suppose this is one.',when:{flag:'ch2.elricGift',equals:'answer'}}],
        objective:{type:'choice'},
        choices:[continueTo('carry','farpoint','Carry the loop','One hold unit: a heating-loop replacement for Procyon.',{effects:[cargo('heating-loop','Heating-loop replacement')]})]
      },
      farpoint:{
        title:'Carry the loop to Procyon',
        // The collector is the broker from 2.1 (card idea 1), and docking is all that counts (idea 2).
        hails:[{id:'stalker',speaker:'Procyon Packet Station',text:'Inbound freighter, Procyon traffic. Two contacts loitering inside our gate, one with its transponder off. A route broker’s people, we hear. Get past them and dock, and we’ll take the loop from there.',systemId:'farpoint_relay',trigger:{kind:'presence'}},
          {id:'broker-kept',speaker:'Broker’s hireling, open band',text:'You’re the pilot who kept the mages’ road in your log. My employer pays well for roads. Sell it to me and I’m gone.',systemId:'farpoint_relay',trigger:{kind:'proximity',group:'stalker',distance:1500},when:{flag:'ch2.navLog',equals:'kept'}},
          {id:'broker-burned',speaker:'Broker’s hireling, open band',text:'You’re the pilot who burned the mages’ road. My employer would have paid for it. He wants you to know he is disappointed.',systemId:'farpoint_relay',trigger:{kind:'proximity',group:'stalker',distance:1500},when:{flag:'ch2.navLog',equals:'burned'}}],
        text:'Fly to Procyon by way of Vega, two jumps, and dock at the Procyon Packet Station with the heating loop.',
        alert:'If the loop is lost, the technician goes without.',
        // Storyboard C3 (v5): a second hireling on the dock approach, so a pilot who never fires does not reach the berth; docking is still all that counts.
        enter:[{type:'spawn',group:'stalker',systemId:'farpoint_relay',position:landmarkPoint('farpoint_relay','gate',{across:650,up:100,along:-1659.6}),ships:[{hullId:'sentri',name:'Broker’s hireling',role:'attacker'},{hullId:'sentri',name:'Broker’s second hireling',role:'attacker',tier:'green'}],hostile:true,formation:'loose'}],
        objective:{type:'deliver',cargo:'heating-loop',systemId:'farpoint_relay',portId:'farpoint_relay-port'},
        onSuccess:'gift',onFailure:'lost'
      },
      gift:{
        title:'For the family, or for you',at:at('farpoint_relay','farpoint_relay-port'),
        departLine:'The old technician shuffles after you to the hatch, the sealed case in both arms. “You’re forgetting this. Somebody has to decide what it’s for.”',
        text:'The loop is fitted. The workshop family’s children are warm for the first time in weeks. On the bench is a sealed case holding a reactor and a note from Elric. The technician reads it twice. “The family could sell this for a place of their own. Or you could take it to the outfitter for your ship. It’s your decision, he says.”',
        objective:{type:'choice'},
        choices:[
          {id:'family',label:'Leave the reactor with the Procyon family',pull:'order',consequence:'The family sells the reactor to buy a home. You earn access to the technomage haven.',
            next:'success',effects:[flag('side.kindness','family'),permit('haven'),reputation('civilian',3),remember('edda_pell')],epilogue:'The heating loop holds. Procyon is warm, and a family there has a home of its own.'},
          {id:'kept',label:'Claim the reactor for your ship',pull:'ambition',consequence:'Collect the reactor at Procyon Packet Station. It goes into storage when you have room.',
            next:'success',effects:[flag('side.kindness','kept'),remember('edda_pell')],epilogue:'The heating loop holds. The family stays warm in the technician’s workshop, and you can collect the reactor at Procyon.'}
        ]
      },
      lost:{
        title:'The loop never arrived',
        text:'The heating loop was lost before Procyon.',
        objective:{type:'choice'},
        choices:[continueTo('tellEdda','failure','Tell Edda','No fee.',{epilogue:'The loop never arrived. Edda keeps the letter and doesn’t read it again.'})]
      }
    }
  }
];

// Compact scenes (compact-scenes.md, plan 3.2): the patron's broker approaches once the pull is there. Kind `compact`: repeatable per
// pilot, "Sign / Not yet" carries no pull (decision 7), one compact at a time, and each signature is the pilot's own (`permit` is
// staged for the chooser only). A holder may break it once, at the broker (owner answer 3, the `breakCompact` effect).
// Brokers here are Kosh and Morden, while the registry has them on the station (to 2260). Kosh brokers until his death
// (`canon.koshDead`, set as 3.3 opens); then Neris Quill brokers the Vorlon compact at Valens Passage (to 2262). A world in 2261 from a
// save made before the flag existed counts as after his death. (todo: ch4 adds Hadrik Sorel at Gorash.)
const koshAlive={not:{flag:'canon.koshDead',equals:true}};
const koshGone={any:[{flag:'canon.koshDead',equals:true},{yearAtLeast:2261}]};
const brokerGate=side=>({any:[{pull:{side,min:12}},{all:[{yearAtLeast:2260},{pullLeads:side}]}]});
const signGate=(side,compact,{minYear=2259,maxYear=2260,also=[]}={})=>({resolved:['ch2-twilight'],minYear,maxYear,compact:'none',
  when:{all:[...also,{not:{compactBroken:compact}},{not:{flag:'canon.ancientsDeparted',equals:true}},brokerGate(side)]}});
const breakGate=(compact,{minYear=2259,maxYear=2260,also=[]}={})=>({minYear,maxYear,compact,when:also.length?{all:[...also,{not:{compactBroken:'any'}}]}:{not:{compactBroken:'any'}}});
const quillContact={name:'Neris Quill',role:'Relief worker, Valens Passage',systemId:'valens_passage',portId:'valens_passage-port'};
const quillCanon={event:'Kosh is killed by the Shadows; the Vorlons’ camp still keeps its compacts',episode:'Interludes and Examinations',year:2260};
export const compactScenes=[
  {
    id:'compact-vorlon',version:8,kind:'compact',chapter:2,
    canon:{event:'The Vorlon ambassador on Babylon 5, after the station has seen him outside his encounter suit',episode:'The Fall of Night',year:2259},
    title:'Who are you?',
    contact:{name:'Kosh',role:'Vorlon ambassador',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'blue',by:'Kosh',approach:'broker'},
    premise:'An old power has watched you keep your word when it cost you. It would like to make you an offer.',
    brief:{job:'Hear an offer from an old power.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
    stakes:'A compact: a road to their world, permit equipment and service fits no one else will sell you. One compact at a time.',
    requirements:signGate('order','vorlon',{also:[koshAlive]}),
    start:'offer',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      offer:{
        title:'Who are you?',at:at('epsilon','station'),
        departLine:'Kosh does not move, but the corridor lights dim ahead of you, one by one, until only his remain. He says nothing. He is waiting.',
        text:'The Blue Sector corridor empties as you walk it. At the far end the Vorlon ambassador stands where nobody saw him arrive.\n\nKosh: “You have kept your word. Often. When it was costly.”\n\nA long silence. The light in his encounter suit shifts.\n\nKosh: “Answer with your hands. Not now. Always.”',
        // Re-keyed with 2.3 option A: the Vorlon side praises the crates carried past the occupation.
        voices:[{speaker:'Kosh',text:'You carried what was needed past those who forbade it. Good.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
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
    id:'compact-vorlon-break',version:6,kind:'compact',chapter:2,
    canon:{event:'The Vorlon ambassador on Babylon 5, after the station has seen him outside his encounter suit',episode:'The Fall of Night',year:2259},
    title:'An answer after all',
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
        text:'Kosh is where he always is, at the end of the corridor, as if he had been waiting since before you docked.\n\nKosh: “You have come to say something.”',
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
    id:'compact-vorlon-quill',version:5,kind:'compact',chapter:3,
    canon:quillCanon,
    title:'A message for you',
    contact:quillContact,
    offer:{systemId:'valens_passage',portId:'valens_passage-port',by:'Neris Quill',approach:'broker'},
    premise:'A relief worker at Valens Passage carries messages for an old power. It has watched you keep your word when it cost you.',
    brief:{job:'Hear an offer from an old power.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
    stakes:'A compact: a road to their world, permit equipment and service fits no one else will sell you. One compact at a time.',
    requirements:signGate('order','vorlon',{minYear:2260,maxYear:2262,also:[koshGone]}),
    start:'offer',
    rewards:{credits:0,failureCredits:0},
    nodes:{
      offer:{
        title:'The one who spoke for them',at:at('valens_passage','valens_passage-port'),
        departLine:'Neris Quill leaves the sealed slip on the table and doesn’t get up. “Take your time. Finish the tea, at least. It’s the only thing here that isn’t rationed.”',
        text:'A woman in a Valens Passage relief worker’s jacket sits down across from you with two cups of shelter tea and pushes one over.\n\nNeris Quill: “I carry messages for some very old friends. The one who spoke for them on Babylon 5 is dead. They still keep their compacts.”\n\nShe sets a sealed slip between the cups.\n\nNeris Quill: “You’ve kept your word when it cost you. They noticed. This is their offer. Nobody’s making you sign it today.”',
        voices:[{speaker:'Neris Quill',text:'The clinic crate on Narn. You carried it past the people who said no. That was noticed too.',when:{flag:'ch2.clinicCargo',equals:'smuggled'}}],
        objective:{type:'choice'},
        choices:[
          {id:'sign',label:'Sign the Vorlon compact',consequence:'The Vorlon road opens. Check “Your compact” on the Pilot screen for the route and equipment. Later they will send you orders. You may refuse an order, and lose any reward it carried. You can hold only one compact at a time, so while you hold this one nobody else will offer you theirs.',
            next:'success',effects:[permit('vorlon'),remember('valens_relief_intermediary')],epilogue:'Neris tucks the signed slip into her jacket without reading it. “The gate will know you now.”'},
          {id:'notYet',label:'Not yet',consequence:'“I’m here most days.” The offer stays open.',next:'success',epilogue:'Neris finishes her tea. “I’m here most days. Usually at this table.” The offer stays open.'}
        ]
      }
    }
  },
  {
    id:'compact-vorlon-quill-break',version:3,kind:'compact',chapter:3,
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
    id:'compact-shadow',version:8,kind:'compact',chapter:2,
    canon:{event:'Morden on Babylon 5, recruiting for his associates',episode:'Signs and Portents; The Coming of Shadows',year:2259},
    title:'What do you want?',
    contact:{name:'Morden',role:'Visitor at the bar',systemId:'epsilon',portId:'station'},
    offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Morden',approach:'broker'},
    premise:'A patient man in the Zócalo bar has been watching you take what you want. His associates would like to help.',
    brief:{job:'Hear an offer from a patient man.',success:'You sign the compact.',failure:'None: “Not yet” keeps the offer open.',risks:['lasting-choices']},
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
          {speaker:'Morden',text:'I hear you paid the occupation its duty on Narn. Sensible. My associates appreciate people who understand how things work now.',when:{flag:'ch2.clinicCargo',equals:'declared'}}],
        objective:{type:'choice'},
        choices:[
          {id:'sign',label:'Sign with Mr Morden’s associates',consequence:'Their restricted route opens. Check “Your compact” on the Pilot screen for the route and equipment. Later they will ask you for favours. You may refuse one, and lose whatever it would have paid. You can hold only one compact at a time, so while you hold this one nobody else will offer you theirs.',
            next:'success',effects:[permit('shadow'),remember('canon_morden')],epilogue:'Morden slides the drink toward you. “Sigma 957. You’ll find the last gate answers you now. Curious, isn’t it, how doors open once you know what you want?”'},
          {id:'notYet',label:'Not yet',consequence:'“Take your time. We have plenty.” The offer stays open.',next:'success',epilogue:'Morden smiles. “Take your time. We have plenty.” The offer stays open.'}
        ]
      }
    }
  },
  {
    id:'compact-shadow-break',version:5,kind:'compact',chapter:2,
    canon:{event:'Morden on Babylon 5, recruiting for his associates',episode:'Signs and Portents; The Coming of Shadows',year:2259},
    title:'A disappointing answer',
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
