import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
// 1.3 Chrysalis, the last hour at Io (script: docs/missions/ch1/ch1-chrysalis.md). chapter1.mjs places these nodes between Rusk's desk and
// the way home. Canon (Chrysalis): the President's New Year speech from Io is ten minutes late, every channel but the ISN news feed is jammed by
// transmitters shipped as medical supplies, and Earthforce One is lost before he says a word. Nobody could have stopped it. Invented: the customs
// lane, the six crates standing at Io, the escort's callsigns and the unmarked ship.
// `ch1.ioScan` is what the pilot carries away: 'stamp', 'code', or absent.
const SOL='sol',flag=(key,value)=>({type:'flag',key,value}),hidden={flag:'ch1.ruskHidden',equals:true},turnedIn={flag:'ch1.ruskHidden',equals:false};
const LINER=landmarkPoint(SOL,'port',{across:-350,up:390,along:2060}),CRATES=landmarkPoint(SOL,'port',{across:850,up:230,along:1060});
const beside=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
const say=(id,after,speaker,text,extra={})=>({id,after,trigger:{kind:'elapsed'},effects:[],hail:{speaker,text,systemId:SOL},...extra});
const NEWS='ISN, open band',ESCORT='Escort One, Earthforce Starfury';

/** Rusk's lane: one jump out, one jump home. Every node a pilot may still be standing at Io in carries both fields. */
export const ioLanes=[['wayfarer',SOL],[SOL,'epsilon']];
export const ioPlace={lanes:ioLanes,sky:'io'};

export const ioNodes={
  io:{
    title:'The crates at Io',instruction:'Jump from Tau Ceti to Sol and fly to the marker by Io to warn Earthforce One.',...ioPlace,music:'tension',
    text:'Io is a moon of Jupiter, in Sol, Earth’s own solar system. The jump gate there is the way in and out for every ship bound for Earth, and tonight the President’s ship is parked beside it.\n\nRusk’s customs lane is open to your ship: one jump from Tau Ceti to Io, and one jump from Io home to Babylon 5. Warn Earthforce One. If she can’t hear you, find the six crates.',
    hails:[
      {id:'statement-read',slot:'rusk-news',speaker:'Earthforce post, Tau Ceti',text:'Courier, Earthforce post. Rusk’s statement went up the chain, and a question came straight back: which ship has the original? I had to answer. They’ve put you on the cleared list at Babylon 5. I don’t know who else has read it. Watch yourself.',systemId:'wayfarer',trigger:{kind:'presence'},when:turnedIn},
      {id:'rusk-sick-note',slot:'rusk-news',speaker:'Tomas Rusk, aboard the courier',text:'My shift sheet says I went home sick. So nobody knows there’s a record to look for. The President’s meant to be speaking by now. If we’re quick, somebody can still tell him. Please hurry.',systemId:'wayfarer',trigger:{kind:'presence'},when:hidden},
      {id:'news-opens',speaker:NEWS,text:'This is ISN, live from Io. President Santiago is about to speak from Earthforce One: his first address of 2259, on how Earth means to live with its alien neighbors. He is running a little late.',systemId:SOL,trigger:{kind:'presence'}},
    ],
    // Not in the same breath as the news.
    events:[{id:'waved-off',after:7,trigger:{kind:'proximity',group:'io-escort',distance:3200},effects:[],hail:{speaker:ESCORT,text:'Courier, Escort One. This approach is closed. I can see you transmitting and I can’t hear a word of it. I can’t hear her either. It’s static on everything but the news. Come about.',systemId:SOL}}],
    enter:[
      {type:'spawn',group:'earthforce-one',systemId:SOL,position:LINER,ships:[{hullId:'earthforce-one',name:'Earthforce One',role:'set-piece',faction:'earth',invulnerable:true}],hostile:false,hold:true,formation:'loose'},
      {type:'spawn',group:'io-escort',systemId:SOL,position:beside(LINER,230,40,-330),ships:[{hullId:'starfury',name:'Escort Starfury',role:'set-piece',faction:'earth',count:4,invulnerable:true}],hostile:false,hold:true,formation:'loose'},
      {type:'spawn',group:'io-crates',systemId:SOL,position:CRATES,ships:[{hullId:'cargo-crate',name:'Medical supplies crate',role:'set-piece',count:6,invulnerable:true}],hostile:false,hold:true,formation:'loose'}
    ],
    objective:{type:'travel',systemId:SOL,position:CRATES,radius:1200},
    onSuccess:'crates'
  },
  crates:{
    title:'Hold the scan',instruction:'Stay within 450 m of the six marked crates, at 40 m/s or slower, while you scan them.',alert:'Escort One will not let you stay. Whatever the scan has read by then is yours to keep.',...ioPlace,music:'tension',
    text:'Six crates marked as medical supplies ride beside the transfer dock, and every one of them is transmitting static. This is what is keeping Earthforce One deaf. Hold a scan on them. The longer you hold it, the more you will have to show for it.',
    clockLabel:'Escort’s warning',timeout:85,
    objective:{type:'scan',systemId:SOL,group:'io-crates',radius:450,duration:40,maxSpeed:40,keeps:true},
    events:[
      say('rusk-pods',1,'Tomas Rusk, aboard the courier','Those are mine. Medical supplies, it says on the side, and that’s my stamp under it.',{when:hidden}),
      say('escort-warns',9,ESCORT,'Courier, I can’t leave her to come and move you. You’ve got one minute to do it yourself. After that I put a shot past your nose. And leave your guns alone. Anybody who fires this close to the President, we shoot.'),
      say('news-vice-president',22,NEWS,'The President is traveling without Vice President Morgan Clark, who left the ship at Mars with a viral infection. He hopes to catch up with the tour on its way home from Io.'),
      {id:'stamp-read',after:0,trigger:{kind:'scanHeld',group:'io-crates',seconds:12},effects:[flag('ch1.ioScan','stamp')],hail:{speaker:'Ship’s scanner',text:'Customs stamp read. Tau Ceti, the same shift as the four crates on Babylon 5.',systemId:SOL}},
      say('escort-asks',38,ESCORT,'I know you can’t answer me, Courier. You could leave, and you’re not leaving. What are you looking at over there?'),
      say('news-waits',56,NEWS,'If you’re just joining us: that is Earthforce One, with Jupiter behind her. The speech was due at midnight. We’ve had no word from the ship on why it hasn’t begun.'),
      {id:'code-read',after:0,trigger:{kind:'scanHeld',group:'io-crates',seconds:39},effects:[flag('ch1.ioScan','code')],hail:{speaker:'Ship’s scanner',text:'Signal recorded. Something switched these crates on from outside. The order carries an Earthforce code.',systemId:SOL}}
    ],
    onSuccess:'midnight',onFailure:'midnight',failureBranches:[{cause:'timeout',turn:true,next:'midnight'}]
  },
  midnight:{
    title:'Ten minutes late',instruction:'Wait here and listen for the President’s speech.',...ioPlace,music:'silent',
    text:'The President should have started speaking ten minutes ago.',
    objective:{type:'wait',seconds:38},
    events:[
      say('escort-understands',0,ESCORT,'Courier, I’ve got your scan. It’s those crates that are jamming us! Escort Two, get across to the President’s ship. Use your lights, get somebody to a window—',{when:{flag:'ch1.ioScan',equals:'code'}}),
      say('news-stops',5,NEWS,'The President is now ten minutes late, and we still have no— One moment. There’s an emergency signal from Earthforce One. We’re going to the pict'),
      {id:'loss',after:12,trigger:{kind:'elapsed'},effects:[{type:'scriptedStrike',group:'earthforce-one',kind:'internal',seconds:2}],beat:{focus:'earthforce-one',camera:'impact',seconds:8,cue:null,line:null}},
      {id:'voices',following:'loss',afterBeat:true,after:0,trigger:{kind:'elapsed'},effects:[{type:'hailBurst',systemId:SOL,spacing:1.1,lines:[
        {speaker:'Escort Two',text:'She’s gone. She’s gone, she just—'},
        {speaker:'Escort Three',text:'Who fired? Did anybody see who fired?'},
        {speaker:'Escort One',text:'Nobody fired. That came from inside her. All of you, look for pods.'},
        {speaker:'Escort Four',text:'One, Four. I’m in the middle of it. There aren’t any pods.'},
        {speaker:'Station Io',text:'Station Io to escort. Hospital ships are launching. Tell me where to send them.'},
        {speaker:'Escort One',text:'Station Io, Escort One. There’s nobody to send them to.'}]}]}
    ],
    onSuccess:'clear'
  },
  clear:{
    title:'A ship with no markings',instruction:'Stop the unmarked ship, or run for the gate and jump to Babylon 5.',...ioPlace,music:'battle',
    text:'The static has stopped. A ship with no markings is coming in from the far side of the transfer dock, for the crates and for whoever scanned them. Stop it, or run for the gate and jump to Babylon 5.',
    alert:'Stop the unmarked ship, or jump to Babylon 5. If your ship is lost, the record goes with it.',
    events:[
      say('hunters-know',2,'Unmarked ship','That’s the courier from the statement. Same hull, same number. The record’s aboard. I’ll finish it.',{when:turnedIn}),
      say('hunters-see',2,'Unmarked ship','Somebody was at the crates. That one, by the dock. I’ll finish it.',{when:hidden}),
      say('escort-sees-them',9,ESCORT,'Courier, I can hear you now. It’s too late to help her. One contact closing on you, no transponder. I can’t leave her, not until I’ve looked. Get out of here.')
    ],
    enter:[{type:'spawn',group:'io-cleaners',systemId:SOL,position:beside(CRATES,600,150,-1500),ships:[{hullId:'salt-jackal',name:'Unmarked ship',role:'attacker',count:1,tier:'green',fleeAt:.5}],hostile:true,awake:true,formation:'loose'}],
    objective:{type:'any',objectives:[{type:'down',group:'io-cleaners'},{type:'travel',systemId:'epsilon',position:landmarkPoint('epsilon','gate'),radius:2500}]},
    // Rusk aboard: customs scans you like anyone else. Rusk turned in: you are on the cleared list.
    branches:[{when:turnedIn,next:'homeHunted'}],onSuccess:'home'
  }
};

/** Escort One's last word, to a pilot who stopped the ship and is still at Io. By then the voices after the loss are off the screen. */
export const ioFarewell=say('home-now',3,ESCORT,'Courier, Escort One. You tried to tell us something and I told you to come about. That goes in my report, the way it happened. Go home.');

const scanned={any:[{flag:'ch1.ioScan',equals:'stamp'},{flag:'ch1.ioScan',equals:'code'}]};
/** What the ship itself wrote down. Ivanova reads it at Garibaldi's desk, and the pilot keeps it in the Journal. */
export const ioLog={
  id:'ch1-io-log',title:'Ship’s log, the night of 2258 to 2259',header:'Written by the ship. Station time.',
  entries:[
    {id:'lane',text:'00:04. Left Tau Ceti by the customs lane. One jump to Io.'},
    {id:'arrived',text:'00:07. At the Io transfer point, in orbit round Jupiter. Called Earthforce One. No answer: static. Called her escort. No answer: static.'},
    {id:'stamp',text:'00:09. Scanned six crates beside the transfer dock, marked as medical supplies. Customs stamp: Tau Ceti, the same shift as the four crates on Babylon 5. All six were transmitting static.',when:scanned},
    {id:'code',text:'00:10. Recorded the signal that switched the crates on. It came from outside them, and it carries an Earthforce code.',when:{flag:'ch1.ioScan',equals:'code'}},
    {id:'unread',text:'00:09. Six crates beside the transfer dock, marked as medical supplies. Transmitting. No scan completed.',when:{not:scanned}},
    {id:'lost',text:'00:11. Earthforce One lost with all hands. No weapon was fired. No escape pods.'},
    {id:'left',text:'00:12. A ship without a transponder at the crates. Left Io for Babylon 5.'}
  ]
};
const ivanova=(text,when)=>({speaker:'Ivanova',text,when});
/** What she makes of the scan. */
export const ioVoices=[
  ivanova('An Earthforce code. That tells me somebody had one. It doesn’t tell me who. Who else have you told?',{flag:'ch1.ioScan',equals:'code'}),
  ivanova('The same stamp, the same shift. So it was one shipment. That’s more than I had an hour ago, and it isn’t enough to arrest a dockhand.',{flag:'ch1.ioScan',equals:'stamp'}),
  ivanova('No scan of the crates. Then all I have from Io is your word, and nobody at Earthforce will take a freighter pilot’s word for this.',{not:scanned})
];
