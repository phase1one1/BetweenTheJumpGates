// The coda of 5.6 (ch5-fall.mjs): the last week, the flight beside the President's ship, Delenn's slate, two sets of papers, and Mara Venn’s light.
// What became of everyone in 2281 is told after Sleeping in Light, on the campaign record (last-light.mjs).
// What has not changed since the retired 'Objects at Rest' is taken from there; the retired mission keeps its own stored text.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {favour} from './standing.mjs';
import {objectsAtRest} from './ch5-objects-at-rest.mjs';
import {flag,remember,at,continueTo,is,timed,cruiserHulls} from './ch5-shared.mjs';

const old=structuredClone(objectsAtRest.nodes);
const rewrite=(text,from,to)=>{if(!text.includes(from))throw new Error('5.6 coda: missing text '+from);return text.replace(from,to);};
const not=test=>({not:test}),both=(...tests)=>({all:tests}),either=(...tests)=>({any:tests});
const station=at('epsilon','station');

// ---- The flown farewell -------------------------------------------------------------------------------------------------------------
// The White Star is an ordinary ward, so she waits for a pilot who falls behind, and everyone with her does too. 5 km at 75 m/s: every line is
// heard before she jumps, and no more than two are on the screen together. Each friend waits beside the lane and falls in as she comes level, to a place of their own. A place nobody comes to stays empty.
const start=landmarkPoint('epsilon','station',{up:40,along:260}),far=landmarkPoint('epsilon','gate',{across:7154,up:300,along:-962}),rendezvous=start.map((v,i)=>Math.round(v+(far[i]-v)*2/3)),speed=60,realSpeed=75;
const length=Math.hypot(...rendezvous.map((v,i)=>v-start[i])),ahead=rendezvous.map((v,i)=>(v-start[i])/length),flat=Math.hypot(ahead[0],ahead[2]),side=[ahead[2]/flat,0,-ahead[0]/flat];
const beside=(from,{along=0,across=0,up=0})=>from.map((v,i)=>Math.round(v+ahead[i]*along+side[i]*across+(i===1?up:0)));
const PULL_AWAY=6;// she needs a few seconds to get up to speed
// A set-piece ship carries no Protect marker: nobody has to look after these.
// place: where the ship flies, metres from the White Star. It waits `out` metres further from the lane.
const friend=(group,after,place,ship,when,{out=260}={})=>({group,after,when,spawn:{type:'spawn',group,systemId:'epsilon',
  position:beside(start,{...place,along:Math.max(0,after-PULL_AWAY)*realSpeed+place.along+200,across:place.across+Math.sign(place.across||1)*out}),
  ships:[{role:'set-piece',invulnerable:true,...ship}],hostile:false,hold:true,defendGroup:'whitestar',slot:beside([0,0,0],place),formation:'loose',...(when&&{when})}});
const sawThemOff=either(is('side.tuesday','clear'),is('side.tuesday','read'));
const convoyHome=not(is('ch5.convoy','lost')),mine=answer=>is('ch4.coopSurvivors',answer);
const marshFree=both(is('ch5.byron','dossier'),either(is('ch5.quarantine',true),is('ch5.sera','corps')));
// They fly ahead of her, not far to either side, where a pilot who follows her has them all in view. The near place on the starboard side, behind her, is the pilot's.
const friends=[
  friend('mara',6,{along:260,across:-150,up:-20},{hullId:'cargo',name:'Dock tug, Mara Venn',faction:'civilian'}),
  friend('barge',11,{along:230,across:270,up:-40},{hullId:'bulk-freighter',name:'Ore barge, Kel’Rosh',faction:'narn'},either(mine('full'),mine('half'))),
  friend('ninth-home',18,{along:320,across:-310,up:10},{hullId:'bulk-freighter',name:'Green Ninth',faction:'drazi'},convoyHome),
  friend('ninth-guard',18,{along:320,across:-430,up:10},{hullId:'sun-hawk',name:'Drazi escort, beside an empty place',faction:'drazi'},is('ch5.convoy','lost')),
  friend('windows',23,{along:330,across:450,up:20},{hullId:'bulk-freighter',name:'Common Ground',faction:'narn'},is('ch5.restitution','public')),
  friend('cousin',23,{along:330,across:450,up:20},{hullId:'bulk-freighter',name:'Liner Quiet Cousin',faction:'centauri'},is('ch5.restitution','family')),
  friend('noname',28,{along:110,across:-180,up:50},{hullId:'cargo',name:'A ship with no name',faction:'civilian'},is('ch5.sera','hidden')),
  friend('courier',28,{along:110,across:-180,up:50},{hullId:'psi-starfury',name:'Psi Corps courier',faction:'earth'},is('ch5.sera','corps')),
  friend('marsh',34,{along:120,across:150,up:60},{hullId:'starfury',name:'Starfury, Daniel Marsh',faction:'civilian'},marshFree),
  friend('clinic',39,{along:170,across:-450,up:30},{hullId:'cargo',name:'Clinic ship, Ha’Rin',faction:'narn'},is('ch4.longNight','council')),
  friend('seven-home',44,{along:200,across:0,up:130},{hullId:'white-star',name:'White Star Seven',faction:'minbari'},not(is('ch5.standoff','fired')),{out:420})];
const spawnOf=group=>friends.find(row=>row.group===group);
// A line a friend says as their ship leaves the side of the lane.
const joins=(group,speaker,text,extra={})=>{
  const {after,when}=spawnOf(group);
  return {...timed(extra.id??group,after,'epsilon',speaker,text,[{type:'release',groups:[group]}]),trigger:{kind:'elapsed',since:'flight'},...((extra.when??when)&&{when:extra.when??when})};
};
const says=(id,after,speaker,text,extra={})=>({...timed(id,after,'epsilon',speaker,text),...extra,trigger:{kind:'elapsed',since:'flight'}});
// Everyone at once, on Sheridan's word: from ahead, with the station behind them. The four groups named span the whole company, whoever came.
const company={beat:{camera:'frame',focus:'whitestar',with:['ninth-home','ninth-guard','windows','cousin'],from:'front',withPilot:true,seconds:7,line:null}};
const farewellLines=[
  says('cleared',1,'Captain Lochley, Babylon 5 command','White Star, you are cleared. All other traffic will hold. If you were planning to cross that lane today, plan something else.'),
  joins('mara','Mara Venn, dock tug','Five years on that dock and I’ve never been outside. Don’t make a thing of it, Captain.'),
  joins('barge','Kel’Rosh, ore barge','You got every one of us away from Ventari, Captain, and all of us are here. We are heavy and slow. Do not wait for us. We will arrive.',{id:'barge-full',when:mine('full')}),
  joins('barge','Kel’Rosh, ore barge','Not all of us got away from Ventari, Captain. We have brought the names of the others. They would have wished to see this.',{id:'barge-half',when:mine('half')}),
  joins('ninth-home','Captain of the Green Ninth','Green Ninth is here! With grain! There is always grain!'),
  joins('ninth-guard','Drazi escort','This is the place of the freighter Green Ninth. She was lost at Zagros with forty crew. Do not fly there.'),
  joins('windows','Ves’Tara, Common Ground','Captain. Every one of mine is working again. They wanted a window. So I brought them a ship full of windows.'),
  joins('cousin','Varo Senn, liner Quiet Cousin','My daughter is waving. She does it very hard. Please wave back, or we shall have to go round again.'),
  joins('noname','A ship with no name','No name, please. You carried me in a crate once. I’m learning to fly. I’m not good yet.'),
  joins('courier','Psi Corps courier','Courtesy flight. … Captain? It’s me, from the crate. They let me come. They’ll want to know what I was thinking about. I was thinking about onions.'),
  joins('marsh','A plain Starfury','Daniel Marsh. The Corps called me Black Omega Three. My real name was on that crystal you carried for Byron. I called my mother.'),
  joins('clinic','Ha’Rin, clinic ship','You gave our council the list of everyone in the labour camps. Eleven of them were ours. We found them, and they are aboard. They asked to be.'),
  joins('seven-home','White Star Seven','White Star Seven. All hands present.'),
  says('job',48,'Sheridan, White Star channel','I spent four years thinking my job was to win wars. Look at all those ships, Captain. They came out here just to say goodbye. This is what we did it for.',company),
  says('found',55,'Delenn, White Star channel','You will expect a word from me, Captain, and Minbari has none for this. We say only where we may be found. I shall be on Minbar.'),
  says('forming',61,'Lennier, White Star bridge','The jump point is forming. This ship has no captain, so the President commands her. We will take him the rest of the way. … Safely. Please stand clear.')];

// ---- Delenn's slate -----------------------------------------------------------------------------------------------------------------
// One page, in one order. What it says about a person who is lost must agree with the campaign record (packages/sim/campaign-record.mjs).
const entry=(id,name,text,when)=>({id,text:name+'. '+text,...(when&&{when})});
const ionaLost=is('ch1.ionaFate','ferry-failed');
export const slatePage={id:'delenns-slate',title:'Delenn’s slate',header:'In a small, careful hand. The name, and what became of them.',entries:[
  entry('jessa-claim','Gwen, New Harbor docks','You told the truth about the loader that crushed her hand, and she got her claim. The hand works well enough to wave.',is('ch1.report',true)),
  entry('jessa-none','Gwen, New Harbor docks','You signed the company’s version of her accident, and she never got her claim. She has not forgotten whose name was on the form.',is('ch1.report','company')),
  entry('iona-corps','Iona Vale','Teaches for the Corps. Calls once a year and never says much.',both(is('ch1.ionaRegistered',true),not(ionaLost))),
  entry('iona-free','Iona Vale','You told the Corps you had never heard of her, and she got away. Teaches children to read at Tau Ceti, and nothing else, on purpose.',both(is('ch1.ionaRegistered',false),not(ionaLost))),
  // Rusk's hearing was a retired side story (`ch4.testimony`, old saves). Without it the page reads what the pilot did with him in 1.3.
  entry('rusk-told','Tomas Rusk, customs officer','Told a hearing which crates he had stamped, and who told him to. Signed his own name. Sleeps at night.',
    either(is('ch4.testimony','full'),both(is('ch1.ruskHidden',true),not(is('ch4.testimony','sanitized'))))),
  entry('rusk-cleaned','Tomas Rusk, customs officer','What he saw was cleaned out of the record. He still remembers the crates.',
    either(is('ch4.testimony','sanitized'),both(is('ch1.ruskHidden',false),not(is('ch4.testimony','full'))))),
  entry('edda-kept','Edda Pell','Still fixing pumps. Kept the box. No word from the technomages. There never is.',is('side.kindness','kept')),
  entry('edda-family','Edda Pell','Her children have the box now. No word from the technomages. There never is.',is('side.kindness','family')),
  entry('oren-posted','Oren Pell','Kilo’s prices are still posted on the foundry door. People still argue with them.',is('side.foundry','posted')),
  entry('oren-shortage','Oren Pell','The foundry came through the shortage. He says it was close. It was.',is('side.foundry','shortage')),
  entry('joss-held','Joss Harrow','The lamp still buzzes. The pier is still the pier’s. The dockers tell the cutter story wrong, in your favour.',is('side.pier','held')),
  entry('joss-petition','Joss Harrow','The lamp still buzzes. The petition is still on file at Tau Ceti, and so is your name.',is('side.pier','petition')),
  entry('neris','Neris Quill','Runs the relief office at Valen’s Passage under her own name now. She doesn’t carry anyone’s messages.',either(is('ch3.patronRoute','formation'),is('ch3.patronRoute','broke'))),
  entry('hadrik','Hadrik Sorel','Selling ships at Gorash. Ordinary ones.',both(either(is('ch3.patronRoute','delivered'),is('ch3.patronRoute','turned')),not(is('ch3.blackGlassLost',true)))),
  entry('last-light','Last Light','Everyone aboard. The ferry never made the Gorash gate.',is('ch3.lastLightLost',true)),
  entry('third-mercy','Third Mercy','The wounded who did not get off the hospital ship. You were ordered to hold your place in the line, and you held it.',is('ch3.patronRoute','formation')),
  entry('marcus','Marcus Cole','A Ranger. Delenn wrote his name and nothing else.'),
  entry('mine-full','Kel’Rosh’s people','All of them out. Kel’Rosh weighs ore on Narn now, on a new scale.',mine('full')),
  entry('mine-half','Kel’Rosh’s people','Not all of them. Kel’Rosh keeps a list of the rest and reads it out once a year.',mine('half')),
  entry('mine-none','Kel’Rosh’s people','None of them came out of the mine. The scale is still there. Nobody weighs anything on it.',mine('none')),
  entry('harin-council','Ha’Rin','The council read Vasca’s registry aloud for three days. Her clinic found eleven people on it.',is('ch4.longNight','council')),
  entry('harin-fee','Ha’Rin','The registry went to Centauri Prime with Vasca. Her clinic still keeps the beds it made up for them.',is('ch4.longNight','fee')),
  entry('spine-free','The woman from the spine','You took her to a doctor, so she could choose for herself. She chose Byron’s people, and then she chose to live.',is('ch4.darkness','franklin')),
  entry('spine-corps','The woman from the spine','The Corps took her home. Bester signs her reviews too.',is('ch4.darkness','corps')),
  entry('byron-crystal','Byron','His crystal is somewhere the Corps can’t reach. You know where.',is('ch5.byron','dossier')),
  entry('byron-terms','Byron','You signed Lochley’s statement, and it is on the record. The crystal he offered you burned with him.',is('ch5.byron','terms')),
  entry('runaway-hidden','The runaway','At Tau Ceti under a name they picked themselves. They send nothing, which is the point.',is('ch5.sera','hidden')),
  entry('runaway-corps','The runaway','Wears a Corps badge now. Bester signs their reviews.',is('ch5.sera','corps')),
  entry('natoth-safe','Na’Toth of Narn','Awake, walking, and very rude to her doctors. She asked that you be told: she has decided not to kill Mollari. He has not been told.',is('ch5.veil','safe')),
  entry('natoth-caught','Na’Toth of Narn','Awake and walking. She tells everyone you flew badly, and that you came.',is('ch5.veil','caught')),
  entry('vestara-public','Ves’Tara','Common Ground’s crew were paid in public. She had the notice framed.',is('ch5.restitution','public')),
  entry('vestara-quiet','Ves’Tara','Common Ground’s crew were paid quietly. She took the money and stopped answering your messages.',is('ch5.restitution','family')),
  entry('varo','Varo Senn','His house got through the year. A bottle of brivari turns up at your berth every new year, with no name on it, which is how you know it’s him.',is('ch5.restitution','family')),
  entry('varo-witness','Varo Senn','He signed as a witness before anyone accused him, and he still has his name.',{all:[is('ch5.varoWitness',true),is('ch5.restitution','public')]}),
  entry('gate-held','Ragesh','Three freighters of flour reached Ragesh the day the war began. The children there do not know why there was bread.',is('ch5.gate','held')),
  entry('lyta-read','Lyta Alexander','Lyta has changed ships. She did not say where, and I did not ask.',is('side.tuesday','read')),
  entry('gkar-gone','G’Kar','G’Kar left on Tuesday, with Lyta. He looked for you. He was not offended.',not(sawThemOff)),
  entry('unsigned','Unsigned','Someone in a hood still knows your hull.',is('ch5.remnant',true)),
  entry('palace','The palace','Someone in the palace still has your name.',is('ch5.conduct','court')),
  entry('garibaldi-told','Michael Garibaldi','John sat him down after Centauri Prime. Michael was sober a month at the wedding. He raised a glass of water to you.',is('ch5.flask','told')),
  entry('garibaldi-kept','Michael Garibaldi','Michael was sober at the wedding. He looked at you once, and that was the thank-you.',is('ch5.flask','kept')),
  entry('list-whole','In a different hand, Leth Oran’s list','Your dead are on it, by name. Delenn copied it out.',is('side.remembrance','rite')),
  entry('list-missing','In a different hand, Leth Oran’s list','One of your names is missing from it. Delenn has written it back in, in the margin.',is('side.remembrance','sold')),
  entry('you','You','You answered. Not always well, and not always in time. I kept count of the times you came at all.')
]};

// ---- Two sets of papers -------------------------------------------------------------------------------------------------------------
// Four pilots read this card: one Delenn can still give a White Star, one who has a White Star already, one she has closed it to (closed on the
// first card, by its `requirement`), and any of them can take the order instead. The choice ids and the flag are the same on both cards.
export const cruiserOrder={type:'grant',order:{hulls:cruiserHulls,maxValueCr:7200,change:true}};
// Three Uniques that go where any ship has room for them, 1,074 cr together, and the rest of the order's 7,200 cr in money. A pilot who already
// owns one of them gets one they lack.
export const rangerFittings={type:'grant',outfits:['listeningArray','gimbalJets','regimePlating'].map(outfit=>({outfit,grade:'Unique',ifOwned:['focus','capacitor','regulator']}))};
const rangerUpkeep={type:'credits',amount:6100};
const papers='Mara Venn: “Two sets of papers came for you. One’s sealed, Minbari wax. The other’s an order for a warship, already paid, and I’ve read it twice to be sure it’s yours.” She doesn’t push either one. “I’ve been at this desk since before your first report. Pick one. I’ve got a queue.”';
const want={id:'want',label:'“What I want.” An order for 7,200 cr',pull:'ambition',consequence:'One cruiser at any navy’s yard, up to 7,200 cr. You keep the change. Nobody will ask for you.',
  next:'frame2262',effects:[flag('ch5.forward','want'),cruiserOrder,remember('mara_venn')]};
const who=effects=>({id:'who',pull:'order',next:'frame2262',effects:[flag('ch5.forward','who'),...effects,remember('canon_delenn'),...favour('ranger')]});
const forward={title:'Two sets of papers',at:station,departLine:old.forward.departLine,objective:{type:'choice'}};

export const coda={
  departures:{...old.departures,
    // G’Kar leaves in He Left on Tuesday, which stays open until 5.6 is resolved: he is at his table unless the pilot has seen him off.
    text:rewrite(rewrite(rewrite(old.departures.text,'G’Kar’s table at the café has a book on it and nobody at it. He left on Tuesday, with Lyta. On the screen above it the Declaration recording loops,','On the café screen the Declaration recording loops,'),'The station is emptying of people you know.','Months after Centauri Prime, the station is emptying of people you know.'),
      '“Earth’s offered me xenobiology. A whole department. Me, behind a desk.” He shakes his head. “I said yes before I could talk myself out of it.”',
      '“Earth’s offered me xenobiology. Dr. Hobbes has Medlab now. I showed her where everything is. She showed me where I’d left everything.”'),
    voices:[{speaker:'G’Kar, at his table',text:'Captain. Before you go up. I am leaving the station too, and I would like to ask you something. I shall be at my table in the Zócalo until the President has gone. After that, I am afraid, it will only be a table.',when:not(either(sawThemOff,is('side.tuesday','asked')))},
      {speaker:'The café',text:'G’Kar’s table has a book on it and nobody at it. He left on Tuesday, with Lyta. You saw them as far as the gate.',when:sawThemOff},...old.departures.voices,
      {speaker:'Garibaldi',text:'You told Sheridan I was drinking. I hated you for about a month. … Thanks.',when:is('ch5.flask','told')},
      {speaker:'Garibaldi',text:'Lise says no more secrets. So I told her about the drinking, and the five hundred I paid you to keep quiet. That was a long night.',when:is('ch5.flask','kept')}]},
  farewell:{...old.farewell,
    text:'Delenn: “We leave for Minbar tomorrow. John has asked that there be no ceremony, so I am not asking you to one. I ask only whether you will be flying in the same direction, at the same time, rather close to us.” She gives you a slate. “I have kept this for five years. It is not a report. Please read it when we have gone.”\n\nSheridan, from the doorway: “I told Lochley no speeches, no band, nobody lining the halls. She said, ‘Yes, sir.’ I’ve known her a long time, Captain. That was not a yes.”',
    choices:[continueTo('fly','escort','Fly in the same direction','Launch and take your place beside the President’s ship.')]},
  escort:{
    title:'The same direction',instruction:'Stay beside the President’s White Star until it jumps for Minbar.',
    text:'Fly beside the President’s White Star to her jump point. If you fall behind, she slows down for you, and so does everybody else.',
    enter:[
      {type:'stationLights',systemId:'epsilon',portId:'station',row:'outer-lock-windows',state:'on',color:'warm'},
      {type:'stationLights',systemId:'epsilon',portId:'station',row:'outer-lock-lamp',state:'on',color:'warm'},
      {type:'spawn',group:'whitestar',systemId:'epsilon',position:start,ships:[{hullId:'white-star',name:'White Star',role:'support',invulnerable:true,faction:'minbari'}],
        route:{destination:rendezvous,speed,silent:true},hostile:false,formation:'loose'},
      ...friends.map(row=>row.spawn),
      // Nobody came out of the mine: their place stays empty, and a lamp hangs where they would have waited.
      {type:'spawn',group:'lamp',systemId:'epsilon',position:spawnOf('barge').spawn.position,ships:[{hullId:'cargo-crate',name:'A lamp, for Kel’Rosh’s people',role:'set-piece',invulnerable:true,faction:'narn'}],hostile:false,hold:true,formation:'loose',when:mine('none')}],
    events:farewellLines,
    nameTags:friends.map(row=>row.group),
    objective:{type:'escort',group:'whitestar',systemId:'epsilon',destination:rendezvous,radius:200,minSurvivors:1},
    onSuccess:'crossing'
  },
  crossing:{
    title:'Where you may be found',instruction:'Stay clear of the White Star’s jump point until it has gone.',
    text:'The White Star’s jump point opens. Stay clear of it.',
    enter:[{type:'jumpOut',group:'whitestar'},{type:'ceaseFire',groups:friends.map(row=>row.group)}],
    events:[timed('resumes',12,'epsilon','Captain Lochley, Babylon 5 command','All right. Traffic resumes. … Slowly.')],
    objective:{type:'wait',seconds:16},
    onSuccess:'return'
  },
  return:{...old.return,instruction:'Dock at Babylon 5.',
    text:'The White Star is gone. Dock at Babylon 5. Delenn’s slate is still in your jacket.',
    hails:[{id:'traffic',speaker:'Babylon 5 traffic',text:'Welcome back, Captain. Your berth’s where you left it.',systemId:'epsilon',trigger:{kind:'presence'}}],
    onSuccess:'slate'},
  slate:{
    title:'Delenn’s slate',at:station,
    text:'You read it at the Red Sector dock desk, where you started.',
    page:slatePage,
    objective:{type:'choice'},
    choices:[continueTo('done','forward','Put it in your jacket','You can read it again in your Journal.',{record:false})],
    branches:[{when:{commission:'held'},next:'forwardFlown'}]
  },
  forward:{...forward,text:papers,
    voices:[{speaker:'Mara Venn',text:'The sealed one was for a White Star. Delenn told me today that it isn’t for you, after what you signed with the Shadows. The warship order’s still yours.',when:{commission:'closed'}}],
    choices:[
      {...who([]),label:'“Who I am.” A White Star',consequence:'Delenn’s commission. A White Star is yours at the Minbar shipyard, and the Rangers may ask for you.',
        when:not({commission:'closed'}),requirement:'Delenn’s offer is closed to you. You signed with the Shadows, and she will not give a White Star to someone who did. She asked Mara to tell you today, so that you would not wait for it.'},
      want]},
  forwardFlown:{...forward,text:papers,
    choices:[
      {...who([rangerFittings,rangerUpkeep]),label:'“Who I am.” The Rangers’ stores',consequence:'You already have the ship. The Rangers open their stores to you and pay to keep her flying, and they may ask for you.'},
      want]},
  // The campaign ends here. That night the dock desk's screen carries the news from Centauri Prime.
  frame2262:{...old.frame2262,voices:[...old.frame2262.voices,{speaker:'ISN, on the desk screen',text:'The Centauri border is closed to Alliance shipping until further notice.',when:is('canon.centauriWithdrawn',true)}],
    choices:[continueTo('on','success','Good night, Mara','You go back to your ship.',{record:false,
      epilogue:'The President brought Delenn home from Centauri Prime. Londo Mollari is Emperor, and Centauri Prime wants nothing more from the Alliance.',
      epilogues:[{when:is('ch5.standoff','held'),text:'The President brought Delenn home from Centauri Prime. Londo Mollari is Emperor, and Centauri Prime wants nothing more from the Alliance.\n\nThe last line in your log that night is in your own hand: “If you call, I’ll come.”'}]})]}
};
