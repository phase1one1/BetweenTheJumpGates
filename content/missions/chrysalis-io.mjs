import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
// 1.3 Chrysalis, the last hour at Io (script: docs/missions/ch1/ch1-chrysalis.md). chapter1.mjs places these nodes between Rusk's desk and
// the way home. Canon (Chrysalis): the President's New Year speech from Io is ten minutes late, every channel but the ISN news feed is jammed by
// transmitters shipped as medical supplies, and Earthforce One is lost before he says a word. Nobody could have stopped it. Invented: the customs
// lane, the six crates standing at Io, the escort's callsigns and the unmarked ship.
// Steps: io -> crates (three pairs of crates, one minute) -> midnight (across to her; she is lost) -> wreckage (look for pods) -> pods -> clear.
// `ch1.ioScan` is what the pilot carries away: 'stamp' (one or two pairs scanned), 'code' (all three), or absent.
const SOL='sol',flag=(key,value)=>({type:'flag',key,value}),hidden={flag:'ch1.ruskHidden',equals:true},turnedIn={flag:'ch1.ruskHidden',equals:false};
const LINER=landmarkPoint(SOL,'port',{across:-350,up:390,along:2060});
// The crates stand in three pairs round the transfer dock, on its far side from the President's ship. From any of them it is about 4 km to her, so
// that a pilot sent across has read his order and heard the news break off, and is still on the way when she is lost.
const PAIRS=[{across:2400,up:218,along:-784},{across:-529,up:298,along:-1891},{across:-2412,up:368,along:-1472}].map((at,i)=>({group:'io-crates-'+['near','far','out'][i],position:landmarkPoint(SOL,'port',at)}));
const [NEAR,,OUT]=PAIRS,HUNTERS=landmarkPoint(SOL,'port',{across:-1722,up:388,along:831});
const urgent=event=>({...event,hail:{...event.hail,urgent:true}});
const beside=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
const say=(id,after,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:{speaker,text,systemId:SOL},...extra});
// The pieces of her that are big enough to hide a pod: a wedge of her disc, a length of a tank, an engine.
const WRECKS=[[-250,30,-150],[120,-120,260],[420,60,-180]].map((off,i)=>({group:'io-wreck-'+(i+1),name:['Bow','Midships','Engine'][i]+' wreckage',hullId:'earth-wreck-'+['disc','hull','engine'][i],position:beside(LINER,...off)}));
const setPiece=({group,position,hullId='cargo-crate'},name,count)=>({type:'spawn',group,systemId:SOL,position,ships:[{hullId,name,role:'set-piece',count,invulnerable:true,silent:true}],hostile:false,hold:true,formation:'loose'});
const fired=id=>({eventFired:id});
const scanned={any:[{flag:'ch1.ioScan',equals:'stamp'},{flag:'ch1.ioScan',equals:'code'}]};
const NEWS='ISN, open band',ESCORT='Escort One, Earthforce Starfury';

/** Rusk's lane: one jump out, one jump home. Every node a pilot may still be standing at Io in carries both fields. */
export const ioLanes=[['wayfarer',SOL],[SOL,'epsilon']];
export const ioPlace={lanes:ioLanes,sky:'io'};

export const ioNodes={
  io:{
    title:'The crates at Io',instruction:'Jump to Io. Nobody can call the President’s ship: find the six crates jamming her.',...ioPlace,keepsCargo:true,music:'tension',
    text:'Io is a moon of Jupiter, in Sol, Earth’s own solar system. The jump gate there is the way in and out for every ship bound for Earth, and tonight the President’s ship is parked beside it.\n\nRusk’s customs lane is open to your ship: one jump from Tau Ceti to Io, and one jump from Io home to Babylon 5. Nobody can call Earthforce One, the President’s ship. Find the six crates that are jamming her.',
    hails:[
      {id:'statement-read',slot:'rusk-news',speaker:'Earthforce post, Tau Ceti',text:'Courier, Earthforce post. Rusk’s statement went up the chain, and a question came straight back: which ship has the original? I had to answer. They’ve put you on the cleared list at Babylon 5. I don’t know who else has read it. Watch yourself.',systemId:'wayfarer',trigger:{kind:'presence'},when:turnedIn},
      {id:'rusk-sick-note',slot:'rusk-news',speaker:'Tomas Rusk, aboard the courier',text:'My shift sheet says I went home sick. So nobody knows there’s a record to look for. The President’s meant to be speaking by now. If we’re quick, somebody can still tell him. Please hurry.',systemId:'wayfarer',trigger:{kind:'presence'},when:hidden},
    ],
    // The way to the crates is short: the escort's order has it to itself, and the news comes on beside them.
    events:[{id:'waved-off',after:0,trigger:{kind:'proximity',group:'io-escort',distance:3200},effects:[],hail:{speaker:ESCORT,text:'Courier, Escort One. This approach is closed. I can see you transmitting and I can’t hear a word of it. I can’t hear her either. It’s static on everything but the news. Come about.',systemId:SOL}}],
    enter:[
      {type:'spawn',group:'earthforce-one',systemId:SOL,position:LINER,ships:[{hullId:'earthforce-one',name:'Earthforce One',role:'set-piece',faction:'earth',invulnerable:true}],hostile:false,hold:true,formation:'loose'},
      {type:'spawn',group:'io-escort',systemId:SOL,position:beside(LINER,230,40,-330),ships:[{hullId:'starfury',name:'Escort Starfury',role:'set-piece',faction:'earth',count:4,invulnerable:true}],hostile:false,hold:true,formation:'loose'},
      ...PAIRS.map(pair=>setPiece(pair,'Medical supplies crate',2))
    ],
    objective:{type:'travel',systemId:SOL,position:NEAR.position,radius:1200},
    onSuccess:'crates'
  },
  crates:{
    title:'Six crates, one minute',instruction:'Scan the three marked pairs of crates: within 300 m of each, at 80 m/s or slower.',alert:'Escort One will not let you stay. Whatever you have scanned by then is yours to keep.',...ioPlace,keepsCargo:true,music:'tension',
    text:'Six crates marked as medical supplies stand in three pairs round the transfer dock, and every one of them is transmitting static. This is what is keeping Earthforce One deaf. Fly from pair to pair and scan each one. The more pairs you scan, the more you will have to show for it.',
    clockLabel:'Escort’s warning',timeout:85,
    objective:{type:'all',objectives:PAIRS.map(({group})=>({type:'scan',systemId:SOL,group,radius:300,duration:6,maxSpeed:80,keeps:true,task:{line:'Scan the '+group.slice('io-crates-'.length)+' pair of crates',doing:'Scanning the crates'}}))},
    events:[
      say('rusk-pods',1,'Tomas Rusk, aboard the courier','Those are mine. Medical supplies, it says on the side, and that’s my stamp under it.',{when:hidden}),
      // A pilot who scans all three pairs is through in about 45 s and has plenty to read: what only fills the time is for one who is slower.
      say('news-opens',4,NEWS,'This is ISN, live from Io. President Santiago is about to speak from Earthforce One, on Earth and its alien neighbors. He is running a little late.'),
      say('escort-warns',19,ESCORT,'Courier, I can’t leave her to come and move you. You’ve got one minute to do it yourself. After that I put a shot past your nose. And leave your guns alone. Anybody who fires this close to the President, we shoot.'),
      say('news-vice-president',30,NEWS,'Vice President Morgan Clark is not aboard: he left the ship at Mars with a viral infection. He hopes to rejoin the tour on its way home.'),
      // Each pair counts its own seconds, a second short of the whole scan, so that the last line is said before the step ends. What the scanner
      // finds goes by how many pairs have been read, not by which: a pilot may take them in any order.
      ...PAIRS.map(({group})=>({id:group,after:0,trigger:{kind:'scanHeld',group,seconds:5},effects:[]})),
      say('stamp-read',0,'Ship’s scanner','Customs stamp read. Tau Ceti, the same shift as the four crates on Babylon 5.',{when:{any:PAIRS.map(({group})=>fired(group))},effects:[flag('ch1.ioScan','stamp')]}),
      say('static-read',0,'Ship’s scanner','Second pair of crates scanned. The static on Earthforce One’s channels is coming from these crates.',{when:{any:PAIRS.map(({group})=>({all:PAIRS.filter(pair=>pair.group!==group).map(pair=>fired(pair.group))}))}}),
      say('code-read',0,'Ship’s scanner','Third pair of crates scanned. Something switched them on from outside. The order carries an Earthforce code.',{when:{all:PAIRS.map(({group})=>fired(group))},effects:[flag('ch1.ioScan','code')]}),
      say('escort-asks',50,ESCORT,'I know you can’t answer me, Courier. You could leave, and you’re not leaving. What are you looking at over there?',{when:{not:fired('static-read')}}),
      say('news-waits',62,NEWS,'If you’re just joining us: that is Earthforce One, with Jupiter behind her. The speech was due at midnight. We’ve had no word from the ship on why it hasn’t begun.',{when:{not:fired('static-read')}})
    ],
    onSuccess:'midnight',onFailure:'midnight',failureBranches:[{cause:'timeout',turn:true,next:'midnight'}]
  },
  midnight:{
    title:'Somebody to a window',instruction:'Fly to Earthforce One and put your lights on a window.',instructions:[{when:fired('loss'),text:'Earthforce One is lost. Stand by.'}],...ioPlace,keepsCargo:true,music:'silent',
    text:'The President should have started speaking ten minutes ago. Nobody can call his ship. Fly across to her and put your lights on a window, until somebody aboard looks up.',
    // Nobody is held to this place, and nobody gets there in time: only the loss ends the step.
    objective:{type:'wait',seconds:0,systemId:SOL,position:LINER,radius:900,place:'Earthforce One',label:'Fly to Earthforce One',noHold:true,until:fired('look-for-pods')},
    events:[
      // The order goes over the scanner's last line, and the news waits until it has been read.
      urgent(say('escort-understands',2,ESCORT,'Courier, nobody stays in front of my guns for bandages. It’s those crates jamming us. Get across to her. Put your lights on a window till somebody looks up—',{when:scanned})),
      urgent(say('escort-relents',0,ESCORT,'Courier, your minute’s up and you’re still here, with your guns cold. Something’s wrong, and I can’t raise her to ask. Get across to her. Put your lights on a window till somebody looks up—',{when:{not:scanned}})),
      say('news-stops',8,NEWS,'The President is now ten minutes late, and we— One moment. There’s an emergency signal from Earthforce One. We’re going to the pict'),
      // She is lost with the pilot on the way to her: once he is 1.1 km out, or after 16 seconds if nobody comes. The shot hides the radio, so
      // the news has its time before it. Neither she nor the voices after her play to an empty cockpit: a pilot who has lost his ship here is waited
      // for, and nothing touches him while he watches.
      {id:'loss',after:11,trigger:{kind:'elapsed'},stage:{group:'earthforce-one',distance:1100,patience:5,since:'flight'},effects:[{type:'scriptedStrike',group:'earthforce-one',kind:'internal',seconds:2}],beat:{focus:'earthforce-one',camera:'impact',seconds:8,cue:null,line:null,shelter:true}},
      {id:'voices',following:'loss',afterBeat:true,after:0,trigger:{kind:'elapsed'},stage:{group:'earthforce-one',patience:1,since:'flight'},effects:[{type:'hailBurst',systemId:SOL,spacing:2.5,lines:[
        {speaker:'Escort Two',text:'She’s gone. She’s gone, she just—'},
        {speaker:'Escort Three',text:'Who fired? Did anybody see who fired?'},
        {speaker:'Escort One',text:'Nobody fired. That came from inside her. All of you, look for pods.'}]}]},
      {id:'look-for-pods',following:'voices',after:5.5,trigger:{kind:'elapsed'},effects:[]}
    ],
    onSuccess:'wreckage'
  },
  wreckage:{
    title:'Look for pods',instruction:'Fly past the three marked pieces of wreckage and look for escape pods.',...ioPlace,keepsCargo:true,music:'silent',
    text:'Escort One has told everybody to look for escape pods. Three pieces of Earthforce One are big enough to hide one. Fly past each of them.',
    enter:WRECKS.map(piece=>setPiece(piece,piece.name,1)),
    objective:{type:'all',objectives:WRECKS.map(({group})=>({type:'scan',systemId:SOL,group,radius:350,duration:2,maxSpeed:400,keeps:true}))},
    // A pilot who does not look hears the same answer from the escort.
    events:[{id:'searched',after:40,trigger:{kind:'elapsed'},effects:[]}],
    failWhen:fired('searched'),onSuccess:'pods',onFailure:'pods',failureBranches:[{cause:'condition',turn:true,next:'pods'}]
  },
  pods:{
    title:'Station Io is calling',instruction:'Listen to the escort’s channel.',...ioPlace,keepsCargo:true,music:'silent',
    text:'The search is over. Station Io, the transfer dock, is calling the President’s escort.',
    objective:{type:'wait',seconds:15,label:'Station Io is calling the escort'},
    events:[{id:'no-pods',after:0,trigger:{kind:'elapsed'},effects:[{type:'hailBurst',systemId:SOL,spacing:5,lines:[
      {speaker:'Escort Four',text:'One, Four. I’m in the middle of it. There aren’t any pods.'},
      {speaker:'Station Io',text:'Station Io to escort. Hospital ships are launching. Tell me where to send them.'},
      {speaker:'Escort One',text:'Station Io, Escort One. There’s nobody to send them to.'}]}]}],
    onSuccess:'clear'
  },
  clear:{
    title:'Two ships with no markings',instruction:'Stop both unmarked ships, or run for the gate and jump to Babylon 5.',...ioPlace,music:'battle',
    text:'The static has stopped. Two ships with no markings are coming in past the transfer dock, one for the crates and one for whoever scanned them. Stop them, or run for the gate and jump to Babylon 5.',
    alert:'Stop both unmarked ships, or jump to Babylon 5. If your ship is lost, the record goes with it.',
    events:[
      say('hunters-know',2,'Unmarked ship','That’s the courier from the statement. Same hull, same number. The record’s aboard. You take the crates. I’ll finish this one.',{when:turnedIn}),
      say('hunters-see',2,'Unmarked ship','Somebody was at the crates. That one, by the wreck. You take the crates. I’ll finish this one.',{when:hidden}),
      say('escort-sees-them',9,ESCORT,'Courier, I can hear you now. It’s too late to help her. Two contacts, no transponders. One’s closing on you, and the other’s going for the crates. I can’t leave her, not until I’ve looked. Get out of here.'),
      say('one-ran',0,ESCORT,'Courier, one of them’s just jumped out. He’s not staying to finish this.',{when:{groupDeparted:'io-cleaners'}})
    ],
    // They split: the first goes for the crates, the second for a pilot within 2 km of it, which is where the search has left him.
    enter:[{type:'spawn',group:'io-cleaners',systemId:SOL,position:HUNTERS,ships:[{hullId:'salt-jackal',name:'Unmarked ship',role:'attacker',count:2,tier:'green',fleeAt:.5}],hostile:true,awake:true,attackGroup:OUT.group,attackPattern:'split',formation:'loose'}],
    objective:{type:'any',objectives:[{type:'down',group:'io-cleaners'},{type:'travel',systemId:'epsilon',position:landmarkPoint('epsilon','gate'),radius:2500,place:'Babylon 5'}]},
    // Rusk aboard: customs scans you like anyone else. Rusk turned in: you are on the cleared list.
    branches:[{when:turnedIn,next:'homeHunted'}],onSuccess:'home',failWhen:{cargoLost:'rusk-record'},onFailure:'seized'
  }
};

/** A ship that ran is spoken of: otherwise the job ends on one that is still in sight. */
export const ioRan=say('they-ran',1,ESCORT,'They’re gone, Courier, and I never got a name off either ship.',{when:{groupDeparted:'io-cleaners'}});
/** Escort One's last word, to a pilot who stopped the ships and is still at Io. By then the voices after the loss are off the screen. */
export const ioFarewell=say('home-now',10,ESCORT,'Courier, Escort One. You tried to tell us something and I told you to come about. That goes in my report, the way it happened. Go home.');

/** What the ship itself wrote down. Ivanova reads it at Garibaldi's desk, and the pilot keeps it in the Journal. */
export const ioLog={
  id:'ch1-io-log',title:'Ship’s log, the night of 2258 to 2259',header:'Written by the ship. Station time.',
  entries:[
    {id:'lane',text:'00:04. Left Tau Ceti by the customs lane. One jump to Io.'},
    {id:'arrived',text:'00:07. At the Io transfer point, in orbit round Jupiter. No channel to Earthforce One: static. No channel to her escort: static.'},
    {id:'stamp',text:'00:09. Scanned crates beside the transfer dock, marked as medical supplies. Customs stamp: Tau Ceti, the same shift as the four crates on Babylon 5. They were transmitting static.',when:scanned},
    {id:'code',text:'00:10. Recorded the signal that switched the crates on. It came from outside them, and it carries an Earthforce code.',when:{flag:'ch1.ioScan',equals:'code'}},
    {id:'unread',text:'00:09. Six crates beside the transfer dock, marked as medical supplies. Transmitting. No scan completed.',when:{not:scanned}},
    {id:'lost',text:'00:11. Earthforce One lost with all hands. No weapon was fired. No escape pods.'},
    {id:'left',text:'00:12. Two ships without transponders at the crates. Left Io for Babylon 5.'}
  ]
};
const ivanova=(text,when)=>({speaker:'Ivanova',text,when});
/** What she makes of the scan. */
export const ioVoices=[
  ivanova('An Earthforce code. That tells me somebody had one. It doesn’t tell me who. Who else have you told?',{flag:'ch1.ioScan',equals:'code'}),
  ivanova('The same stamp, the same shift. So it was one shipment. That’s more than I had an hour ago, and it isn’t enough to arrest a dockhand.',{flag:'ch1.ioScan',equals:'stamp'}),
  ivanova('No scan of the crates. Then all I have from Io is your word, and nobody at Earthforce will take a freighter pilot’s word for this.',{not:scanned})
];
