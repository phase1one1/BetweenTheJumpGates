// Air for Mars (chapter 4, 2261): what the gossip case “The word for Mars” opens (content/systems/word/cases/word-for-mars.mjs; script
// docs/plans/scripts/case-4.md, design card docs/missions/ch4/side-mars-air.md).
// Two crane drivers fly two ore boats from Io to the night side of Mars, and the pilot is the ship that the Nightwatch has to look at.
// The boats are two groups, not one, because later lines depend on which of them was lost.
import {landmarkPoint,nightSidePoint} from '../../packages/sim/mission-routes.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {favour,wronged} from './standing.mjs';
import {flag,credits,at,continueTo,is,timed} from './ch5-shared.mjs';

const sol='sol',io=at(sol,'sol-port'),missed={case:{id:'word-for-mars',is:'missed'}};
const told=is('side.marsAir','told'),dropped=is('side.marsAir','dropped');
const port=landmarkPoint(sol,'sol-port'),drop=nightSidePoint(sol,'mars',{from:port,altitude:1160,angle:120});
// A point on the straight lane from the port to the drop: metres out from the port, to the right of the boats, and up.
const [dx,dy,dz]=drop.map((value,axis)=>value-port[axis]),length=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dz);
const lane=(out,right=0,up=0)=>[port[0]+dx/length*out+dz/flat*right,port[1]+dy/length*out+up,port[2]+dz/length*out-dx/flat*right].map(Math.round);
// The crates each boat lets go: a string of them under her, one below the other, that falls to the dark ground and is gone. The camera
// stands behind the boat and under the lane, so that the ground is at the bottom of the picture and the crates sink to it.
const marsAt=systemBodies(sol).find(body=>body.id==='mars'),out=[drop[0]-marsAt.x,drop[1]-marsAt.y,drop[2]-marsAt.z].map((value,_,all)=>value/Math.hypot(...all));
const under=(right,metres)=>lane(length-140,right).map((value,axis)=>Math.round(value-out[axis]*metres));
const crates=(group,right,count)=>Array.from({length:count},(_,index)=>({type:'spawn',group,systemId:sol,position:under(right,40+index*45),ships:[{hullId:'cargo-crate',name:'Crate of filters',role:'set-piece',faction:'civilian',invulnerable:true}],
  hostile:false,formation:'loose',route:{destination:under(right,700),speed:45+index*8,independent:true,departs:true},...(index?{join:true}:{})}));
const lookDown=(boat,right)=>({camera:'frame',focus:boat,position:under(right,90),radius:70,from:[out[0],out[1]-.45,out[2]].map(value=>+value.toFixed(3)),seconds:8,line:null});
const lets=(id,when,effects,beat)=>({id,after:1,following:'second-beaten',when,trigger:{kind:'elapsed'},effects,...(beat&&{beat})});
export const marsAirLane={systemId:sol,drop,length,points:{patrol:lane(8000,350,250),second:lane(length-2600,-600,300),extra:lane(10600,2500,150)}};

const dot='Dot Kowalczyk, Long Handle',reyes='Reyes, Second Bell',nightwatch='Nightwatch patrol',numberOne='Number One, Mars resistance';
const lost=group=>({groupDown:group}),flying=group=>({not:lost(group)}),bothLost={all:[lost('long-handle'),lost('second-bell')]};
const say=(id,after,speaker,text,extra={})=>({...timed(id,after,sol,speaker,text),...extra});
const here=(id,speaker,text,extra={})=>({id,speaker,text,systemId:sol,trigger:{kind:'presence'},...extra});
const boat=(group,name,right)=>({type:'spawn',group,systemId:sol,position:lane(900,right),ships:[{hullId:'cargo',name,role:'freighter',faction:'civilian'}],
  route:{destination:lane(length,right),silent:true},hostile:false,formation:'loose'});
const fighters=(group,attackGroup,extra)=>({type:'spawn',group,systemId:sol,position:marsAirLane.points[group],
  ships:[{hullId:'starfury',name:'Nightwatch Starfury',role:'attacker',count:2,faction:'earth',tier:'green'}],hostile:true,attackGroup,escortGraceSeconds:12,formation:'loose',...extra});
const held={hold:true,hostileOnRelease:true};
// With their own boat gone, a pair turns on the other one.
const turnOn=(id,group,from,to,extra={})=>({id,after:0,trigger:{kind:'down',group:from},effects:[{type:'retarget',group,attackGroup:to}],...extra});
const attackers=['patrol','second','extra'],boats=['long-handle','second-bell'];
const arrive=(group,right)=>({type:'escort',group,systemId:sol,destination:lane(length,right),radius:700,minSurvivors:1});
const home=(hails,events)=>({title:'Back to Io',instruction:'Fly back to Io and dock at the Io Transfer Point.',text:'Fly back to Io and dock.',enter:[{type:'release',groups:boats,depart:true}],hails,events,
  objective:{type:'dock',systemId:sol,portId:'sol-port'},onSuccess:'board'});

export const marsAirMissions=[{
  id:'side-mars-air',version:7,kind:'arc',chapter:4,
  canon:{event:'President Clark’s embargo on Mars, and Number One’s promise to Sheridan that the Mars resistance will stop bombing civilians',episode:'Lines of Communication',year:2261},
  title:'Air for Mars',
  contact:{name:'Ruth Paredes',role:'Crane shop steward',...io},
  offer:{...io,by:'Ruth Paredes',approach:'bar'},
  premise:'President Clark is letting nothing through to Mars, and people in its lowest tunnels are running out of clean air. The crane crew at Io has filters, two old ore boats and two crane drivers to fly them.',
  brief:{job:'Lead the two ore boats from Io to the night side of Mars.',success:'At least one boat drops its filters on Mars.',failure:'Both boats are lost.',
    risks:['armed-opposition','escort-at-risk','lasting-choices','faction-standing'],recommend:'Combat-capable ship recommended'},
  stakes:'No jumps. Five minutes, there and back. 450 cr for each eligible pilot, and one part from the Lamp Room.',
  requirements:{resolved:['side-proxima'],when:{all:[{case:{id:'word-for-mars',is:'solved'}},{not:{resolved:'ch4-endgame'}}]},minYear:2261,maxYear:2261},
  start:'hall',
  rewards:{credits:450,failureCredits:0,poolFrom:'the Lamp Room',
    pool:[{outfit:'closeEscort',grade:'Unique',odds:40},{outfit:'screen',grade:'Unique',odds:35},{outfit:'laserHead',grade:'Unique',odds:25}]},
  nodes:{
    hall:{
      title:'Ruth’s request',at:io,
      departLine:'Ruth pushes a cup across to you. “They’ve air until Thursday, so finish your tea.”',
      text:'The union hall is at its tea when you come in. Ruth Paredes asks everybody to go and stand somewhere else for ten minutes, and they do. She puts the kettle between you and keeps her hand on it.\n\nRuth: “Then we needn’t waste time finding out who you are. Clark has shut off Mars. He says it’s to keep weapons out. It keeps air filters out as well. The company offices up top are fine. In the low tunnels there’s families breathing through wet towels. So we’ve got four hundred filters, and we never say how. We’ve got two ore boats that were due for scrap, and two of our crane drivers have put their hands up to fly them.” She lets go of the kettle. “What we haven’t got is anybody who’s been shot at.\n\n“Take them round to the night side. They drop the crates, and the tunnels come up and fetch them. That’s all it is. If the Nightwatch comes, they’ve to look at you and not at us.”',
      voices:[{speaker:'Ruth Paredes',text:'There’s a second patrol out since last week. They heard that a pilot had been asking round the bars for a word. We’re not going to ask which pilot. We’d like you to know that there’s a second patrol.',when:missed}],
      objective:{type:'choice'},
      choices:[continueTo('go','crossing','Launch','Two ore boats are waiting off the crane deck.')]
    },
    crossing:{
      title:'Same as any load',instruction:'Keep the Nightwatch off the two ore boats until they reach the night side of Mars.',enterOnArrival:sol,
      text:'Stay with the two ore boats and keep the Nightwatch off them until they reach the night side of Mars.',
      alert:'The boats aren’t armed. At least one must get there.',
      enter:[boat('long-handle','Ore boat Long Handle',-130),boat('second-bell','Ore boat Second Bell',130),
        fighters('patrol','long-handle',held)],
      hails:[here('dot',dot,'Dot Kowalczyk, on the Long Handle. Taking up the slack. You lead and I’ll follow, same as any load.'),
        here('reyes',reyes,'Reyes, on Second Bell. Two hundred metres a second, it says here. Is that a lot? I’ll stop reading it out.'),
        {id:'late',speaker:numberOne,text:'This is Mars. You’re late, and you’ve brought the Nightwatch to my front door. Keep coming.',systemId:sol,trigger:{kind:'proximity',position:drop,distance:5000}}],
      events:[say('halt',20,nightwatch,'Ore boats, this is the Nightwatch. You have no clearance for Mars. Cut your engines and wait to be boarded.'),
        {id:'patrol-out',after:23,trigger:{kind:'elapsed'},effects:[{type:'release',groups:['patrol']}]},
        say('keep-on',34,'Ruth Paredes, Io','Don’t any of you stop. They’ve two seats and two pilots. Who’s going to do the boarding?'),
        say('extra-out',46,reyes,'There’s two more! On the right! Were there meant to be two more?',{when:{all:[missed,flying('second-bell')]},effects:[fighters('extra','second-bell',{awake:true})]}),
        say('swinging',58,dot,'I’ve a crate swinging in the hold. Heavy one. Leave me be, I’ll steer round it.',{when:flying('long-handle')}),
        say('eighty',88,reyes,'Eighty per cent. That’s the engine. I don’t know what it was before.',{when:flying('second-bell')}),
        turnOn('patrol-turns','patrol','long-handle','second-bell'),
        turnOn('extra-turns','extra','second-bell','long-handle',{when:{eventFired:'extra-out'}})],
      objective:{type:'any',objectives:[arrive('long-handle',-130),arrive('second-bell',130)]},
      timeout:240,onSuccess:'drop',onFailure:'towels'
    },
    towels:{
      title:'Wet towels',
      text:'Ruth, by radio: “Both drivers are out. They’re cold and they’re cross, and we’ve got them. That was all the filters there were.” She is quiet for a moment. “They’ll wet the towels again.”',
      objective:{type:'choice'},
      choices:[continueTo('home','failure','Head home','No fee.',{epilogue:'The filters burned off Mars. The low tunnels closed two streets and moved the families in with their neighbours, and they held out until the fleet came.'})]
    },
    drop:{
      title:'Night side',
      instruction:'Keep the Nightwatch off the boats while they drop their crates.',
      text:'The boats lie still while they drop their crates. Two Nightwatch fighters are coming up behind them.',
      // The second pair comes for the boats while they lie still: this fight is the drop. The crates are down, and the heavy one is found, once it is won.
      enter:[fighters('second','second-bell',{awake:true})],
      hails:[here('lights',numberOne,'We see you. Drop it on the lights and don’t hang about up there. My people have to walk back.')],
      events:[say('second-out',1,nightwatch,'Patrol, forget the boarding. Orders from Mars. Shoot them down.'),
        turnOn('second-turns','second','second-bell','long-handle'),
        {id:'second-beaten',after:0,trigger:{kind:'down',group:'second'},effects:[]},
        lets('bell-drops',flying('second-bell'),crates('falling-bell',130,5),lookDown('second-bell',130)),lets('handle-drops',flying('long-handle'),crates('falling-handle',-130,2)),
        lets('handle-watched',lost('second-bell'),[],lookDown('long-handle',-130)),
        say('waving',3,reyes,'Crates away. Four, five. There’s people down there with lamps. They’re waving. Do I wave?',{following:'second-beaten',when:flying('second-bell')}),
        say('heavy',12,dot,'Stop. I’ve one here marked filters, and it’s half as heavy again as the rest. I know what a filter weighs.',{following:'second-beaten',when:flying('long-handle')}),
        say('heavy-reyes',12,reyes,'This one won’t shift. It says filters. The others I could push with my foot.',{following:'second-beaten',when:lost('long-handle')}),
        {id:'stopped',after:20,following:'second-beaten',trigger:{kind:'elapsed'},effects:[]}],
      objective:{type:'all',objectives:[{type:'down',group:'second'},{type:'wait',seconds:1,until:{eventFired:'stopped'}}]},
      failWhen:bothLost,onSuccess:'crate',onFailure:'towels'
    },
    crate:{
      title:'The heavy crate',
      text:'Under the filter wadding is a mining charge, big enough to bring down a building. A man calls on a narrow band, quick and friendly. He doesn’t give a name.\n\n“That one’s mine. Sorry, I should’ve said. There’s a hotel in the main dome, eleventh floor. That’s the lot who stopped your filters. There’s staff as well, I won’t lie to you. But you drop it with the others, and next month nobody needs an ore boat. Don’t tell Number One, and I’ll pay you four hundred. If anybody asks, you never looked inside.”\n\nYou send a picture of the charge to Dr. Franklin, who has lived with the Resistance on Mars. Number One is on the other channel. She hasn’t heard him. “Why have you stopped?”',
      enter:[{type:'ceaseFire',groups:attackers},{type:'release',groups:attackers,depart:true}],
      voices:[{speaker:'Dr. Franklin, by message',text:'I know that kind of charge. Some of the Resistance blew up a hotel on Mars while I was staying in it. Ten people died. Not one of them was a soldier. Sheridan promised Number One his help, and all he asked was that the bombing of civilians stop. She agreed.'}],
      objective:{type:'choice'},
      choices:[
        {id:'tell',label:'Tell Number One what is in it',pull:'order',consequence:'Civilian +8.',
          next:'homeTold',effects:[flag('side.marsAir','told'),...favour('civilian')]},
        {id:'drop',label:'Drop it with the others, and take his money',pull:'ambition',consequence:'+400 cr. You don’t tell her. Civilian −3.',
          next:'homeDropped',effects:[flag('side.marsAir','dropped'),credits(400),...wronged('civilian','Mars found a bomb in the filters you brought.')]}
      ]
    },
    homeTold:home([here('my-air',numberOne,'In my air. He put it in my air. … Let go of it over the desert. I know who he is, and he’s about to find out who decides these things on Mars.')],
      [say('went-off',16,reyes,'It went off when it landed. All by itself. That was next to me, wasn’t it? The whole way.',{when:flying('second-bell')})]),
    homeDropped:home([here('having-a-look',numberOne,'Four hundred, and one that takes three men to lift. I’ll be having a look at that one. Go home, pilot.')],
      [say('said-so',16,dot,'I said it was heavy. I said it so that you’d hear.',{when:flying('long-handle')}),
        say('said-so-reyes',16,reyes,'I told you it wouldn’t shift. I said it so that you’d hear.',{when:lost('long-handle')})]),
    board:{
      title:'Lifts completed',at:io,
      departLine:'Ruth holds the door of the hall open with her foot. The kettle is still on.',
      text:'Somebody has chalked your flight on the shift board, under Lifts completed. The kettle is on again, and this time everybody has stayed.\n\nRuth: “The low tunnels fitted the filters at six o’clock. They all did it at once, so that everybody could take the towels down together. They left a radio open for us.” She looks round at the thirty-one of them. “We didn’t know what we were listening to, to begin with. It was just people breathing.”',
      voices:[{speaker:'Dot Kowalczyk',text:'Forty years on the cranes, and I’ve never hurt anybody with a load. That crate was a bomb. I’d have set it down for them, and never known. You want us again, you say so.',when:{all:[told,flying('long-handle')]}},
        {speaker:'Dot Kowalczyk',text:'Forty years on the cranes, and that’s the first load I’ve lost. Reyes got hers there, and one of her crates was a bomb. She’d have set it down for them, and never known. You want us again, you say so.',when:{all:[told,lost('long-handle')]}},
        {speaker:'Reyes',text:'Dot’s gone home. She won’t fly with you again. I think I will. There were two fighters behind me, and you got rid of them.',when:{all:[dropped,flying('second-bell')]}},
        {speaker:'Reyes',text:'Dot’s gone home. She won’t fly with you again. I think I will. I haven’t got a boat now, but Ruth says there’s always another one due for scrap.',when:{all:[dropped,lost('second-bell')]}}],
      objective:{type:'choice'},
      choices:[continueTo('done','success','Sit down with them','The low tunnels have air.',{epilogue:'Mars had air until the fleet came.',
        epilogues:[{when:told,text:'Mars had air until the fleet came. A man with a friendly voice left Mars in an ore tub that week, going the other way.'},
          {when:dropped,text:'Mars had air until the fleet came. Number One found the charge in time. She has asked who flew it in.'}]})]
    }
  }
}];
