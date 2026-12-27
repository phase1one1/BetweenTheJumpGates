// Under the Keel (chapter 3, 2260): nine runaway telepaths leave Procyon beneath the supply boat, after the pilot has lied the Psi Corps away
// in the case `quiet-road` (design card docs/missions/ch3/side-quiet-road.md; script docs/plans/scripts/case-3.md).
//
// Canon (A Race Through Dark Places): a chain of people moves unregistered telepaths out of the Corps' reach, and it has had to leave Babylon 5.
// Colm Ridley, the nine, the supply boat and the Minbari ship are original. No canon character speaks, and nobody here says who ran the
// road on Babylon 5.
//
// The flight is `cover` on a smuggle objective (packages/sim/mission-cover.mjs) with a scanner that waits: the Corps ship is friendly to look
// at and cannot be hurt until its scan is over, and then it fights (`hostileOnRelease`). A pilot who gave a wrong answer finds two more.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {smallFavour} from './standing.mjs';

const systemId='farpoint_relay',portId='farpoint_relay-port',CASE='quiet-road',nine='nine-passengers';
const procyon={systemId,portId};
const missed={case:{id:CASE,is:'missed'}},seen={cargoDetected:nine};
const isa='Isa, aboard',corps='Corps pilot',boat='Evening Round',sherann='Captain Sherann';
const attention=ships=>({type:'psiHeat',amount:8*ships,reason:'You fought the Psi Corps at Procyon'});// what the Corps' own hunters cost: 8 a ship (psi-heat.mjs)
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const hail=(speaker,text)=>({speaker,text,systemId});
const present=(id,speaker,text,extra={})=>({id,...hail(speaker,text),trigger:{kind:'presence'},...extra});
// Counted from lifting off, like the boat herself, so a captain who lingers at the dock misses nothing.
const flown=(id,after,speaker,text,effects=[],extra={})=>({id,after,trigger:{kind:'elapsed',since:'flight'},effects,...(text&&{hail:hail(speaker,text)}),...extra});

// The lane runs from the station away from the jumpgate and the planet: `along` it, `across` to its side, `up`.
const [sx,sy,sz]=landmarkPoint(systemId,portId),COURSE=[-.2,.03,-.98],size=Math.hypot(...COURSE),[dx,dy,dz]=COURSE.map(v=>v/size),flat=Math.hypot(dx,dz);
const lane=(along,across=0,up=0)=>[sx+dx*along-dz/flat*across,sy+dy*along+up,sz+dz*along+dx/flat*across].map(Math.round);
export const keelRoad={speed:60,start:lane(520),watcher:lane(3600,350,40),place:lane(8450),beyond:lane(10650),minbari:lane(9350),beside:lane(9170)};
const {speed,place}=keelRoad;
const corpsShips=(count=1)=>[{hullId:'psi-starfury',name:'Psi Corps ship',role:'attacker',faction:'earth',tier:'standard',...(count>1&&{count})}];
// The nine are aboard until they cross over, so every flown step is lost with the ship that carries them.
const aboard={type:'smuggle',cargo:nine,carries:'the nine people aboard',systemId,position:place,mustAvoidDetection:false,detectorGroup:'watcher',detectionRadius:1500,scanSeconds:5,scannerLabel:'Corps ship',
  listening:{meter:'He is reading your hold',speaker:corps,text:'Good evening, Captain. You have nine people aboard, and they are ours. Cut your engines, please. I’d rather not frighten them.'}};
const caught={id:'seen',after:0,trigger:{kind:'elapsed'},when:seen,effects:[{type:'release',groups:['watcher']}]};

export const quietRoadMission={
  id:'side-quiet-road',version:6,kind:'arc',chapter:3,
  canon:{event:'The road that hides telepaths has left Babylon 5, and other people keep it going',episode:'A Race Through Dark Places',year:2260},
  title:'Under the Keel',
  contact:{name:'Colm Ridley',role:'Relay technician',...procyon},
  offer:{...procyon,by:'Colm Ridley',approach:'bar'},
  premise:'Nine runaway telepaths are hidden behind the relay racks at Procyon. A ship is coming for them, to a place with no gate, and somebody has to take them there without being seen.',
  brief:{job:'Carry the nine out to the meeting place, hidden under the supply boat.',success:'All nine are taken aboard the ship that comes for them.',
    failure:'Your ship is lost with them aboard.',risks:['cargo-inspection','armed-opposition','faction-standing'],recommend:'Any armed ship with room for passengers'},
  stakes:'No jumps; it all happens at Procyon. 320 cr on success, and one thing the runaways left behind. Shooting at Psi Corps ships makes the Corps watch you more closely.',
  requirements:{when:{case:{id:CASE,is:'solved'}},minYear:2260,maxYear:2261},
  start:'racks',
  rewards:{credits:320,failureCredits:0,poolFrom:'what the runaways left behind',
    pool:[{outfit:'drive-speed',grade:'Unique',odds:55},{outfit:'gateScanner',grade:'Unique',odds:28},{outfit:'escortScreen',grade:'Unique',odds:17}]},
  nodes:{
    racks:{
      title:'Nine people behind the rack',at:procyon,
      departLine:'Isa is already counting heads. “Eight, and me. Shoes on, please. Quietly.”',
      text:'Colm Ridley moves a rack of dead relays that turns out to be on wheels. Behind it nine people, two of them children, are sitting on the floor in the dark, with their shoes off so as not to make a noise.\n\nColm: “I used to be in Nightwatch. Fifty credits a week, for writing down people’s names and sending them in. So I’ve not asked for any of theirs.”\n\nA woman of about sixty stands up. She has a schoolteacher’s voice. “I’m Isa. I’ll save you wondering, Captain. We can all hear you being worried. Please don’t stop, it’s very sensible.”\n\nColm: “The supply boat leaves on the hour. It’s called Evening Round, and it goes out empty. There’s one Corps ship still out there, watching. It looks at everything that moves by itself. It never looks at the supply boat. So get in under her, and stay under.”',
      voices:[{speaker:'Colm Ridley',text:'The two Corps ships at Vega believed your story. They’ve gone all the way to Krindar, and they’ll be asking a Drazi tow crew for nine people who were never there. I’d have liked to see that.',when:{case:{id:CASE,is:'right'}}},
        {speaker:'Colm Ridley',text:'I’m sorry. It’s worse than I said. The two Corps ships at Vega have gone, but there are two more here, right at the meeting place. The ship that’s coming for these people won’t come in while anyone’s shooting. You’d have to stop those two first.',when:missed}],
      objective:{type:'choice'},
      choices:[continueTo('carry','under','Take them aboard','They will be on your ship until the other one comes.',{effects:[{type:'cargo',id:nine,name:'Nine passengers',quantity:0,contraband:true}]})]
    },
    under:{
      title:'The space under the keel',instruction:'Stay under Evening Round, within 150 m of her hull, until she reaches the meeting place.',music:'tension',
      instructions:[{when:{eventFired:'turn'},text:'Fly to the meeting place.'}],// she has gone on; the marker leads there too
      text:'Fly under Evening Round’s hull and stay there until she reaches the meeting place. Keep within 150 m of her, and match her speed.',
      alert:'Out in the open, the Corps ship will look you over. If it finishes, it will know who is aboard.',
      enter:[
        {type:'spawn',group:'evening-round',systemId,position:keelRoad.start,hostile:false,hold:true,ships:[{hullId:'bulk-freighter',name:'Supply boat Evening Round',role:'set-piece',invulnerable:true}],
          route:{destination:keelRoad.beyond,speed,independent:true,departs:true}},
        {type:'spawn',group:'watcher',systemId,position:keelRoad.watcher,ships:corpsShips(),hostile:true,hostileOnRelease:'protected',hold:true}],
      hails:[present('outbound',boat,'Evening Round to Procyon, outbound and empty. Nothing under us but space, as usual.'),
        // Only between her line about the coffee and the time for the one about the dinner.
        {id:'coffee-forgotten',...hail(isa,'He’s stopped thinking about his coffee.'),trigger:{kind:'scanning',group:'watcher',share:.1},when:{all:[{eventFired:'coffee'},{not:{eventFired:'past-him'}}]}},
        // Said once the supply boat has gone by him, to a pilot who is hidden under it.
        {id:'dinner',...hail(isa,'He’s looking straight at the supply boat, and he’s thinking about his dinner. Keep going, Captain. Just like that.'),trigger:{kind:'covered',group:'evening-round'},when:{all:[{eventFired:'past-him'},{not:seen}]}}],
      events:[flown('sail',1,null,null,[{type:'release',groups:['evening-round']}]),
        flown('coffee',14,isa,'There’s somebody ahead. He’s bored, and his coffee’s cold. He’s thinking about the coffee. I’ll tell you if that changes.',[],{when:{not:seen}}),
        {id:'abeam',after:0,trigger:{kind:'range',group:'evening-round',of:'watcher',distance:500},when:{not:seen},effects:[]},
        {id:'past-him',after:12,following:'abeam',trigger:{kind:'elapsed'},effects:[]},
        flown('outer-lane',85,boat,'Evening Round. We turn for the outer lane in twenty seconds. If we’d dropped anything, this would be the place.'),
        {id:'turn',after:20,following:'outer-lane',trigger:{kind:'elapsed'},effects:[]},// she is at the meeting place now; the step ends and she goes her way
        caught],
      objective:{...aboard,radius:300,cover:{group:'evening-round',within:150,below:true,maxDrift:40},until:{eventFired:'turn'}},
      branches:[{when:missed,next:'pair'},{when:seen,next:'watched'}],
      onSuccess:'door',onFailure:'taken'
    },
    pair:{
      title:'Somebody was waiting',instruction:'Stop the two Psi Corps ships waiting beyond the meeting place.',music:'battle',
      text:'Two Psi Corps ships are waiting beyond the meeting place. The ship you are waiting for won’t come while they are shooting. Stop them.',
      enter:[{type:'spawn',group:'pair',systemId,position:keelRoad.beyond,ships:corpsShips(2).map(ship=>({...ship,unlit:true})),hostile:true,awake:true,hold:true,formation:'loose'}],
      events:[{id:'waited',after:1,trigger:{kind:'elapsed'},effects:[{type:'release',groups:['pair']}],hail:hail(corps,'There you are, Captain. Somebody has been so anxious for us to look everywhere but here. So we looked here.')},// their lights come on
        {id:'one-down',after:0,trigger:{kind:'down',group:'pair',losses:1},effects:[],hail:hail(isa,'The children are under the seats. So am I. Do go on, Captain, you’re doing very well.')},caught],
      objective:{type:'all',objectives:[{type:'down',group:'pair'},{...aboard,radius:2500}]},
      branches:[{when:seen,next:'watched',effects:[attention(2)]},{when:missed,next:'door',effects:[attention(2)]}],
      onSuccess:'door',onFailure:'taken'
    },
    watched:{
      title:'One left',instruction:'Stop the Corps ship, then come back to the meeting place.',music:'battle',
      text:'The Corps ship knows who is aboard, and it won’t go home without them. Stop it, and come back to the meeting place.',
      hails:[present('behind',isa,'He’s still behind us, and he’s frightened of going home without us. I’m afraid you’ll have to deal with him, Captain.',{when:{not:{groupDown:'watcher'}}})],
      objective:{type:'all',objectives:[{type:'down',group:'watcher'},{...aboard,radius:2500}]},
      branches:[{when:seen,next:'door',effects:[attention(1)]}],
      onSuccess:'door',onFailure:'taken'
    },
    door:{
      title:'Where there is no gate',
      instruction:'Fly to the marker beside the ship that is coming through and stop there.',
      text:'The ship you were waiting for is opening her own jump point. Fly to her and go alongside.',
      enter:[{type:'spawn',group:'minbari',systemId,position:keelRoad.minbari,hostile:false,hold:true,arrival:'vortex',ships:[{hullId:'torotha',name:'Minbari ship Unasked Name',role:'set-piece',faction:'minbari',invulnerable:true}]}],
      events:[{id:'arrival',after:2,trigger:{kind:'elapsed'},effects:[],beat:{camera:'frame',focus:'minbari',from:'front',seconds:5,line:null},hail:hail(sherann,'I am Captain Sherann. I have come for the nine people you are hiding. There will be no record that my ship was here, or that yours was.')},
        {id:'no-names',after:7,following:'arrival',trigger:{kind:'elapsed'},effects:[],hail:hail(sherann,'Please come alongside. I ask one thing. Do not tell me their names. I may be asked for them, and I do not lie.')},
        {id:'asked',after:12,following:'no-names',trigger:{kind:'elapsed'},effects:[]}],// time to read it: the step ends on this
      objective:{type:'wait',seconds:4,systemId,position:keelRoad.beside,radius:250,place:'Beside the Minbari ship',until:{eventFired:'asked'}},
      onSuccess:'aboard'
    },
    aboard:{
      title:'Eight, and one more',
      text:'They go across by twos, holding hands, because the tube is dark. Isa goes last. She stops at the hatch.\n\nIsa: “People are usually so careful about what they think near us. You’ve been thinking about whether you left the stove on.” She holds out her hand, without a glove, which none of her people ever do with strangers. “Thank you for that. It was like being at home.”\n\nCaptain Sherann: “Among my people, those who hear are not registered, and they are not sold. They will teach, if they wish to. We will leave a light burning on this road. You will be able to find it. I do not think that others will.”',
      objective:{type:'choice'},
      branches:[{when:{any:[missed,seen]},next:'back'}],// the same way home; with a branch it is a scene that waits for an answer (mission-offers.mjs flightScene), not a passing hail
      choices:[continueTo('home','back','Let them go','All nine are away.',{effects:[...smallFavour('civilian'),...smallFavour('minbari'),{type:'road',from:systemId,to:'luminous_reach'}]})]
    },
    // The crossing is played where it happens, so the way home is a step of its own: a last scene is otherwise told at the giver's berth.
    back:{
      title:'Room to spare',
      instruction:'Fly back to Procyon Packet Station and dock.',
      text:'Fly back to Procyon and dock. Colm Ridley will want to know.',
      events:[{id:'inbound',after:12,trigger:{kind:'elapsed'},effects:[],hail:hail(boat,'Evening Round to Procyon, inbound and empty. We didn’t drop a thing.')}],
      objective:{type:'dock',...procyon},
      onSuccess:'told'
    },
    told:{
      title:'An empty space',at:procyon,
      text:'Colm Ridley has pushed the rack back against the wall. He is sitting on the floor in front of it, where the nine sat.\n\nColm: “All of them?” You nod. “Good,” he says. “Then don’t tell me any more.”',
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave him to his relays','The job is done.',{epilogue:'Nine people left Procyon, and nothing in any record says so. Two Corps ships spent the evening at Krindar, where a Drazi charged them for the mooring.',
        epilogues:[{when:{any:[missed,seen]},text:'Nine people left Procyon. The Corps knows that they went, and whose ship they went on. It doesn’t know where.'}]})]
    },
    taken:{
      title:'They only wanted the nine',at:procyon,
      text:'You wake up in Procyon’s sick bay. Colm Ridley is sitting by the bed with his cap in his hands.\n\nColm: “They picked up the pods. All nine, and you. They only wanted the nine.” He looks at the wheels on the empty rack. “I’d got as far as thinking I could make up for some of it.”',
      objective:{type:'choice'},
      choices:[continueTo('close','failure','Get up','No fee.',{epilogue:'The Corps has the nine. The road through Procyon is closed.'})]
    }
  }
};
