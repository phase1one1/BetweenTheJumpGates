// Sleeping in Light: the closing of Babylon 5 in 2281, after the campaign (design card docs/missions/ch5/sleeping-in-light.md).
// The captain is one guest among many. Canon people do what the series shows that day, in lines written for this game: they leave by shuttle
// between two rows of ships, the lights go out, and the station comes apart. The captain changes none of it.
// It stands apart from the campaign (`apart`, packages/sim/apart-flight.mjs): flown in a private copy of the world, so the year never moves.
// The rows also hold the pilot's own campaign: each of those guests is there only when the pilot's answers kept them, and a missing one
// leaves its place empty. Nothing is hostile and nothing can be lost.
const SYSTEM='epsilon',PORT='station';
const at={systemId:SYSTEM,portId:PORT};
const is=(key,value)=>({flag:key,equals:value});
const anyOf=(key,values)=>({any:values.map(value=>is(key,value))});
// Two rows on either side of the shuttle's way out. They run off to the side of the dock, so a ship in them sees the station's whole length.
// `along` runs outward from the dock; positive `across` is the row farther from the station.
const DOCK=[150,0,-40],OUT=[.98,0,-.199];
const lane=(along,across=0)=>[DOCK[0]+OUT[0]*along-OUT[2]*across,0,DOCK[2]+OUT[2]*along+OUT[0]*across];
export const rowPlaces={own:lane(900,170),survey:lane(420,170),mine:lane(660,170),grain:lane(1140,170),narn:lane(1650,300),centauri:lane(2150,300),
  ash:lane(420,-170),tug:lane(660,-170),clinic:lane(900,-170),ranger:lane(1140,-170),drazi:lane(1650,-300),earth:lane(2250,-420)};
const guest=(group,hullId,name,when)=>({type:'spawn',group,systemId:SYSTEM,position:rowPlaces[group],ships:[{hullId,name,role:'set-piece',invulnerable:true}],
  hostile:false,formation:'loose',...(when&&{when})});
const row=[
  guest('ranger','white-star','Ranger White Star'),
  guest('earth','omega','Earth destroyer'),
  guest('narn','gquan','Narn cruiser'),
  guest('drazi','sun-hawk','Drazi Sun-hawk'),
  guest('centauri','vorchan','Centauri warship'),
  guest('survey','cargo','Survey boat Second Reading'),
  guest('ash','cargo','Quiet Ash',is('ch1.ionaFate','free')),
  guest('tug','cargo','Tomas Rusk’s tug',is('ch1.ruskHidden',true)),
  guest('clinic','cargo','Clinic ship',is('ch2.clinicOpen',true)),
  guest('mine','bulk-freighter','Kel’Rosh’s ore barge',anyOf('ch4.colony',['warned','relayed','drill','listed'])),
  guest('grain','bulk-freighter','Green Ninth',anyOf('ch5.convoy',['clean','close']))
];
// Every friend's place is within 650 m of the pilot's own, so all of them speak, one after the other. The survey boat keeps its place and says
// nothing: the pilot has never met its crew.
const greeting=(group,speaker,text,extra={})=>({id:group,speaker,text,systemId:SYSTEM,trigger:{kind:'proximity',group,distance:650},inTurn:true,...extra});
const answering=row.map(entry=>entry.group);
// The last charge falls on the peak of the music, so the node's score names the same second.
const DARK=12,STILL=2.6,BREAK=26,LAST_CHARGE=DARK+STILL+BREAK;
// The middle of the station, seen from the rows.
const watch={systemId:SYSTEM,position:[0,0,-1050]};
// No distance rule holds the pilot from the moment they arrive; this only marks their own place and says when they drift off it.
const stay={systemId:SYSTEM,position:rowPlaces.own,radius:90,label:'Your place in the line'};
// Who leaves when, for which side of the sky, and how fast. All are on their way before the flight ends.
const LEFT=[600,900,-4200],RIGHT=[-3000,800,-300];
const homeward=[[13,['ranger',LEFT,110]],[16,['ash',RIGHT,55],['tug',RIGHT,55]],[19,['clinic',LEFT,60],['drazi',RIGHT,90]],[22,['narn',LEFT,70],['survey',RIGHT,55],['mine',LEFT,50]],[25,['centauri',RIGHT,80],['grain',LEFT,50],['earth',LEFT,60]]];

// What the campaign record says of 2281 (campaign-record.mjs): behind the flight, or when a pilot asks to read it instead.
const both=(...tests)=>({all:tests}),who=both(is('ch5.forward','who'),{pullLeads:'order'}),want=both(is('ch5.forward','want'),{pullLeads:'ambition'});
const traffic=(text,answers)=>({speaker:'Coriana traffic log',text:'Coriana keeps a list of the ships that stood by it in ’61. Yours '+text,when:anyOf('ch4.coriana',answers)});
const pages=[
  {title:'Coriana VI',text:'A small ship, built like a White Star but for one person, passes the planet alone. Coriana traffic calls it, as it calls every ship. Nobody answers. Days later a survey crew finds the ship drifting, sealed from the inside, with nobody in it.',
    // Each line reads the answer given in 4.2 today, and the one an older save stored for the same fork.
    voices:[traffic('is on it.',['close','center','stayed','line']),traffic('has a note beside it: under somebody else’s orders.',['vorlonFlank','shadowFlank','stood']),traffic('has a note beside it: made a profit.',['bounty','wrecks'])]},
  {title:'Babylon 5',text:'The station is decommissioned. The last crews leave in shuttles, in no particular order. The charges go off and it comes apart quietly, a piece at a time. The ships that came to watch turn their running lights on.\n\nISN anchor: “Five Babylon stations. Three blew up before they were finished, one vanished, and this one lasted. Nobody’s building a sixth.”',
    voices:[{speaker:'The watching line',text:'Your White Star is in the line, running lights on.',when:is('ch5.forward','who')},
      {speaker:'The watching line',text:'Your own hull is in the line, running lights on.',when:is('ch5.forward','want')}]},
  {title:'Your log',text:'The last entry.',
    voices:[{speaker:'Your log',text:'Asked who you are, you answered more often than not, and you meant it.',when:who},
      {speaker:'Your log',text:'Asked what you want, you answered more often than not, and you got some of it.',when:want},
      {speaker:'Your log',text:'You answered both questions. Most people never get asked.',when:{not:{any:[who,want]}}}]}
];

export const lastLightMissions=[{
  id:'sleeping-in-light',version:8,kind:'arc',chapter:5,side:'none',
  apart:{year:2281,after:'ch5-fall',empty:true,closing:'One by one the ships turned for home. On Minbar it was nearly morning.',pages},
  title:'Sleeping in Light',
  contact:{name:'Zack Allan',role:'EarthForce, Babylon 5',...at},
  offer:{...at,by:'Zack Allan',approach:'person'},
  premise:'2281. Babylon 5 is closing, and there is a place for you in the line.',
  stakes:'Nothing is at stake. Someone would like you to be there.',
  brief:{job:'Take your place in the line of ships outside Babylon 5 on its last day.',success:'You switch on your running lights when the last ship out has gone past.',failure:'You leave before the end.',risks:[]},
  requirements:{resolved:['ch5-fall']},
  start:'summons',
  rewards:{credits:0,summary:'No pay. Your campaign record follows.'},
  nodes:{
    summons:{
      title:'Nineteen years later',at,
      text:'2281. A Ranger was waiting at your ship this morning. She had walked past two guards to get to it, and she put a card in your hand.\n\nRanger: “It was to be your hand, Captain. Nobody else’s.”\n\nJohn Sheridan, the first President of the Alliance, is gone. He flew out to Coriana by himself, in a small ship built for one. Days later they found it sealed, with nobody aboard. Babylon 5 was already being emptied by then. Now it is ready to close.\n\nThe card has one line on it, in ink. “Four days. There’s a place for you in the line. Ivanova.”',
      objective:{type:'choice'},
      choices:[{id:'come',label:'Go to Babylon 5.',consequence:'You fly to Babylon 5.',next:'dock'}]
    },
    dock:{
      title:'The empty dock',at,
      text:'Yours is the only ship in the bay. The Zócalo is dark behind the glass, and the stalls are gone.\n\nZack Allan comes to meet you. He is back in EarthForce uniform, and he limps.\n\nZack: “Park anywhere. That yours? Somebody’s looked after her. I retired from this place once. Lasted about as long as you’d think.”\n\nZack: “They say she costs too much and the traders go around her now. Then they called her a hazard to navigation. I’ve been called worse on this deck before breakfast.”\n\nZack: “Captain Sheridan came through the other week, on his own, in a ship with one seat. Said he couldn’t stay. I’ve walked a lot of people to that door. I never wanted to hold one shut before.”\n\nZack: “There’s one man left in maintenance, doing the lights. When our shuttle’s gone by, put your running lights on for him, would you? It’s a big place to switch off by yourself.”',
      objective:{type:'choice'},
      choices:[{id:'there',label:'I’ll do it.',consequence:'Undock and take your place in the line.',next:'row'}]
    },
    row:{
      title:'Your place in the line',instruction:'Fly to the open place in the line of ships.',music:'calm',
      text:'Fly to the open place in the line of ships.',
      enter:row,
      hails:[
        greeting('ash','Iona Vale, Quiet Ash','It’s Iona, Captain. You lied to the Psi Corps for me once. They sent me papers to join them. I never opened them. They’re under the short leg of my table.'),
        greeting('tug','Tomas Rusk','Rusk, from customs. You hid me from Earthforce. I’ve a tug of my own now, and I open every crate.'),
        greeting('clinic','Clinic ship','This is the clinic on Narn, Captain. Your medicine saved a man’s leg. He’s flying this ship.'),
        greeting('mine','Kel’Rosh','It’s Kel’Rosh, Captain, from Ventari. You found a bunk for every one of us before the Vorlons came, and we lived. My granddaughter flies this ship. I have told her that the open place is yours.',{slot:'mine',when:is('ch4.colony','listed')}),
        {...greeting('mine','Kel’Rosh','It’s Kel’Rosh, Captain, from Ventari. You warned us before the Vorlons came, and we lived. My granddaughter flies this ship. I have told her that the open place is yours.',{slot:'mine'}),id:'mine-warned'},
        greeting('grain','Green Ninth','Green Ninth is here. At Zagros, forty crew. Now forty-three. Line is straight. We measured.')
      ],
      objective:{type:'travel',systemId:SYSTEM,position:rowPlaces.own,radius:90},
      onSuccess:'neighbours'
    },
    neighbours:{
      title:'Your place in the line',instruction:'Hold your place in the line of ships.',music:'calm',stay,
      text:'Hold your place in the line of ships.',
      objective:{type:'wait',seconds:1,until:{heardOut:true}},// no distance rule, as in the next step
      onSuccess:'shuttle'
    },
    shuttle:{
      title:'The last shuttle',instruction:'Hold your place while the last shuttle goes past.',music:'calm',stay,
      text:'Hold your place while the last shuttle goes past.',
      enter:[{type:'spawn',group:'shuttle',systemId:SYSTEM,position:lane(120),ships:[{hullId:'cargo',name:'Last shuttle',role:'set-piece',invulnerable:true}],
        route:{destination:lane(2900),speed:45,independent:true},hostile:false}],
      events:[
        {id:'places',after:5,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Zack Allan, last shuttle',text:'If there’s a space next to you, leave it be. It isn’t a mistake. It’s somebody’s.',systemId:SYSTEM}},
        {id:'order',after:16,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Ivanova, last shuttle',text:'This is Ivanova. I wrote a speech. It’s in the trash with everything else. All ships, hold your line until it’s over.',systemId:SYSTEM},
          // Seen from over the lane ahead of her, clear of the rows, with the lit station behind her.
          beat:{camera:'frame',focus:'shuttle',from:[1,.2,0],seconds:7,line:null}}
      ],
      objective:{type:'wait',seconds:32},// no distance rule: a pilot who overshoots their place must not be held here
      onSuccess:'lamp'
    },
    lamp:{
      title:'Running lights',music:'calm',stay,
      text:'The shuttle has gone by. Behind it, every window on Babylon 5 is still lit.',
      objective:{type:'choice',systemId:SYSTEM},
      // The branch keeps this the pilot's own press: a scene with one plain answer and no branch moves on by itself in flight.
      branches:[{when:{visited:'shuttle'},next:'answer'}],
      choices:[{id:'lights',label:'Switch on your running lights',consequence:'The line answers, ship by ship.',next:'answer'}]
    },
    answer:{
      title:'The line answers',instruction:'Hold your place in the line of ships.',music:{cue:'signal'},quiet:watch,stay,
      text:'Hold your place.',
      enter:[{type:'runningLights',systemId:SYSTEM,groups:answering,spacing:1.1}],
      objective:{type:'wait',seconds:14},
      onSuccess:'dark'
    },
    dark:{
      title:'Lights out',instruction:'Hold your place in the line of ships.',music:{cue:'farewell',peak:LAST_CHARGE},quiet:watch,stay,
      text:'Hold your place.',
      enter:[{type:'runningLights',systemId:SYSTEM,groups:answering,spacing:.1},
        {type:'stationBreakup',...at,levels:8,darkSeconds:DARK,breakSeconds:BREAK,charges:{perSeam:10,still:STILL}}],
      // Delenn speaks in the quiet after the last charge. Then the line turns for home, a few at a time.
      events:[{id:'lights',after:LAST_CHARGE+7,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Delenn, last shuttle',text:'There were nights on that station when I could not sleep, and I would go and look at the ships. I never knew whose lights they were. Thank you, Captain.',systemId:SYSTEM}},
        ...homeward.map(([after,...ships],i)=>({id:'home-'+(i+1),after:LAST_CHARGE+after,trigger:{kind:'elapsed'},effects:ships.map(([group,destination,speed])=>({type:'maneuver',group,destination,speed}))}))],
      objective:{type:'wait',seconds:LAST_CHARGE+36},
      onSuccess:'success'
    }
  }
}];
