import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
// Faction consequences P8: four short original arcs that give the consequence systems something to do in play.
// All characters are original. Each arc is refusable at every step, none removes the neutral berth, and every shared
// consequence (influence, relief, war) is stated in the offer text before acceptance (Spec 10.2).
//   a. Holding the Pier   - civilian presence at New Harbor and Tau Ceti against an Earth security review (influence, contacts).
//   b. (deleted in P5 chapter 1; Blue Sector access now comes from 1.1 Midnight on the Firing Line.)
//   c. The Liaison's Ledger - a favour and cooling path with Tamsin Roke, ending in the tier 4 resolution (psiHeat, contact).
//   d. Cargo for the Front  - convoys into Narn and Zagros (supply link, authored relief, a failure that raises war) and one
//      Vorlon discovery at Valens Passage.
// Story pass (version 2, 2026-11-25, docs/reviews/arc-story-review-20261125.md): text only. Every id, objective, choice id,
// effect, requirement, fee and reward is unchanged from version 1. The text now ties each arc to the year it is played in:
// Clark's Earth and its Ministry of Peace (2259 on), the missing ships and silent lanes civilians see from 2258
// (Spec 3.1(7)), the Narn-Centauri war and its refugees, the Corps' black gloves and ratings, and Babylon 5's quiet guest
// quarters. Invented incidents are game fiction.
// Version 4 (2026-11-25, docs/reviews/arc-canon-cameos-20261125.md): named canon cameos under Spec 3.1(4) and 3.1(4a). Canon
// characters speak only through presence hails (message channel), each gated by `when` to the years and status registered in
// content/consequences/canon-speakers.json, each speaker header ending in the original-adaptation label. All their lines are
// original; the only verbatim phrase is one allowlisted entry in content/consequences/canon-phrases.json. Cameos are text
// only: no ids, objectives, choices, effects, requirements, fees or rewards changed, no canon ship is spawned, and no cameo
// changes an outcome. Touched definitions are version 4; the others stay at version 3.
const choice=(id,label,consequence,next,effects,when,requirement)=>({id,label,consequence,next,...(effects&&{effects}),...(when&&{when}),...(requirement&&{requirement})});
const speaker=(name,role,channel='local')=>({name,role,channel});
const choiceNode=(title,text,choices,extra={})=>({title,text,objective:{type:'choice'},choices,...extra});
const contact=(contactId,trust)=>({type:'contact',contactId,trust});
const rep=(faction,amount)=>({type:'reputation',faction,amount});
const cargo=(id,name,quantity=1)=>({type:'cargo',id,name,quantity});
// Version 3 (2026-11-25, docs/reviews/arc-fixes-20261125.md): closing epilogues on every ending, a flyable convoy-clinic-stock
// (four crates, 260 cr) and a real errand for blue-door. Epilogues are applied from the table at the foot of this file.
// Version 4/5 (2026-11-26, docs/reviews/arc-canon-cameos-20261125.md, "Node voices" section): docked canon lines as node
// `voices` ({speaker,text,when?}, presentation only) on the five arcs that had no canon voice (now version 4), and the
// pier-petition ivanova-seceded header without the rank word, since she is a Captain in the last weeks of 2261 (version 5).
// Version 5/6 (2026-11-26, docs/reviews/canon-pivot-lines-20261126.md): every canon line rewritten for weight (same speakers,
// years, gates and facts), Sheridan's voice at the pier-holding brief after the secession, and one pivot line (3.1(4b)):
// Ivanova's 2261 open-channel challenge, heard as a recording on the Zagros convoy channel. Text only, as before.
// Version 6/7 (2026-11-26, second pivot pass): Sheridan's secession address repeated by Ivanova (pier-petition, now 2260-2261
// only), Sheridan's ISN interview on the Tau Ceti berth screen (pier-wayfarer), and Kosh's avalanche line repeated by Ivanova
// at the berth vote (pier-holding, 2260 before the secession).
// Version 7/8 (2026-11-26, docs/reviews/mission-briefs-20261126.md): every arc gains an offer-card brief (job, success, failure,
// risk tags) and a plain premise without later names; convoy-zagros stakes no longer count its attackers. Text only.
// Version 8 (pier-wayfarer) and 7 (convoy-clinic-stock) (2026-11-26, mission-briefs-20261126.md, "Failure endings"): each gains
// a failure ending. pier-wayfarer fails if the review cutter is disabled or destroyed while you are there to witness it;
// convoy-clinic-stock has a 30-minute delivery window (node timeout). No other objective, choice, effect or reward changed.
// P4 (2026-11-27, mission design plan E10): the influence, relief, war and lean-discovery effects are removed from every arc (version +1
// on pier-petition, pier-wayfarer, pier-holding, blue-door, convoy-zagros and convoy-valens-ledger). P5 rewrites these arcs.
// P5 chapter 1 (2026-11-27): the Blue List arc (blue-docket, blue-vouch, blue-door) is deleted; Blue Sector access and Marek
// Ostrand's regard now come from 1.1 Midnight on the Firing Line (content/missions/chapter1.mjs).
// P5 chapter 3 (2026-11-27): Holding the Pier (pier-petition, pier-wayfarer, pier-holding) is merged into the side story side-pier and
// corps-courier into 3.2 Ship of Tears (content/missions/chapter3.mjs); corps-quiet-word, which needed corps-courier, is cut (plan section 5).
// Dialogue pass (2026-12-03, docs/plans/dialogue-style.md): speech and scene text only, every arc up by one.
const arcVersionById={'convoy-clinic-stock':13,'convoy-zagros':15,'corps-stand-down':10,'convoy-valens-ledger':13};
const arcBriefs={
  'corps-stand-down':{job:'Choose a supervised audit or a signed statement of conduct for Tamsin Roke to file.',success:'You accept the audit or sign the statement, and the immediate pursuit ends.',failure:'You refuse both, or you abandon the mission.',risks:['psi-attention','lasting-choices','faction-standing']},
  'convoy-clinic-stock':{job:'Buy four crates of Medical supplies, carry them together, and dock at Narn’s Relief Anchorage within 30 minutes. Time spent docked counts.',success:'One pilot delivers all four crates at the Narn homeworld.',failure:'The crates are not delivered before the timer expires, or you abandon the mission.',risks:['time-pressure','war-lane']},
  'convoy-zagros':{job:'Clear the Zagros lane for Vahl’s two food haulers.',success:'Stop the ship blocking the route and escort at least one operational hauler to the marked lane.',failure:'Both haulers are lost, the route is not secured in five minutes, or you abandon the mission.',risks:['armed-opposition','escort-at-risk','time-pressure','war-lane','faction-standing'],recommend:'Combat-capable ship recommended'},
  'convoy-valens-ledger':{job:'Carry Vahl\'s sealed convoy ledger from Mokafa Station to Oswin Teague at Valens Passage.',success:'The ledger reaches Oswin Teague at the Valens Passage relief office.',failure:'You leave the ledger for the packet, it is lost, or you abandon the mission.',risks:['faction-standing']}
};
const arc=(id,title,contactInfo,premise,stakes,requirements,start,rewards,nodes)=>({id,version:arcVersionById[id]??3,kind:'arc',title,contact:contactInfo,premise,brief:arcBriefs[id],stakes,requirements,start,rewards:{credits:rewards,failureCredits:0},nodes});
// Canon cameo hails: a presence transmission on the message channel, labelled, in a slot so year variants never double up.
// No per-line "Original adaptation" label (spec 3.1(4), owner 2026-11-29: the credits say dialogue is an original adaptation).
const adaptation='';
const cameo=(id,slot,voice,text,systemId,when)=>({id,slot,speaker:voice+adaptation,text,systemId,trigger:{kind:'presence'},...(when&&{when})});
// Docked canon line (node voice): presentation only, labelled, gated by `when` to the registered years.
const canonVoice=(voice,text,when)=>({speaker:voice+adaptation,text,...(when&&{when})});
const seceded={flag:'canon.b5Secession',equals:true};
const beforeSurrender={not:{flag:'canon.narnSurrender',equals:true}};
const before=year=>({not:{yearAtLeast:year}});
const during=(from,to)=>to>=2262?{yearAtLeast:from}:{all:[{yearAtLeast:from},before(to+1)]};
const decline=(label,text)=>choice('decline',label,text,'failure');

const roke={name:'Tamsin Roke',role:'Psi Corps liaison',systemId:'proxima',portId:'proxima-port'};
const vahl={name:'Renske Vahl',role:'Convoy master',systemId:'copper_exchange',portId:'copper_exchange-port'};
const teague={name:'Oswin Teague',role:'Relief ledger clerk',systemId:'valens_passage',portId:'valens_passage-port'};

// convoy-clinic-stock: the crates must reach Narn within 30 minutes, including time spent docked.
const clinicWindow=1800;

// The start reuses the evacuation lanes of the campaign (a known clear approach).
const zagrosStart=[450,80,1050],zagrosLane=landmarkPoint('zagros','gate',{across:8260,up:90,along:50});// 9.5 km at the haulers' own 200 m/s

const arcMissions=[
  // ---------------- c. The Liaison's Ledger (P5 chapter 3: corps-courier merged into 3.2 Ship of Tears; corps-quiet-word cut) ----------------
  arc('corps-stand-down','The Liaison\'s Ledger: when the wing stands down',roke,
    'Veyre’s Psi Corps wing has orders to pursue you. Tamsin Roke will carry one resolution to her superiors if you give her something she can put on the record.',
    'Offered only to a pilot at the highest level of Psi Corps pursuit (heat 80 or more). One resolution, in writing. No fee is paid. A supervised audit costs 300 credits; a signed statement costs civilian goodwill. Either lowers your heat by 30 and ends the immediate pursuit; neither removes your name from the Corps\' files.',
    {psiHeat:{min:80},minYear:2258},'terms',0,{
      terms:choiceNode('Put it in writing','Roke sets two forms on the desk and turns them to face you. “This one, you pay for a supervised audit. A clerk reads your manifests, your logs, your passenger lists. This one costs nothing. You sign, and the Corps posts your name as cooperating.” A small, patient smile. “Either way Mr. Veyre goes home. Nobody wants a confession. They want something they can show.”',[
        choice('audit','Accept a supervised audit','Costs 300 credits now. Psi Corps heat falls by 30 and Roke\'s regard rises.','success',[{type:'credits',amount:-300,scope:'actor',timing:'immediate'},{type:'psiHeat',amount:-30,scope:'actor',reason:'A supervised audit set the pursuit aside'},contact('psi_liaison_tamsin_roke',4)]),
        choice('statement','Sign a statement of conduct','No fee. Psi Corps heat falls by 30. Civilian goodwill falls; the statement is public.','success',[{type:'psiHeat',amount:-30,scope:'actor',reason:'A signed statement set the pursuit aside'},rep('civilian',-2),contact('psi_liaison_tamsin_roke',2)]),
        decline('Refuse both','No change. The pursuit continues.')],{speaker:speaker('Tamsin Roke','Psi Corps liaison'),voices:[
        {speaker:'Psi Cop Halden Veyre, Black Vigil Wing',text:'Veyre, Black Vigil. My wing holds at the edge of the scan until Ms. Roke files one of those forms. I do not care which. Choose.'},
        canonVoice('Mr. Bester, Psi Corps, by Corps relay','Captain. Mr. Veyre tells me you’ve been hard to find. Coming from him, that’s almost a compliment. Ms. Roke goes first. Sign either form; I really don’t mind which. I’d hate for this to become personal.')]}),
    }),

  // ---------------- d. Cargo for the Front ----------------
  arc('convoy-clinic-stock','Cargo for the Front: medicine for the Narn lanes',vahl,
    'Narn\'s clinics are counting bandages by the roll, and every convoy master is quoting war-risk rates. Renske Vahl wants four crates of medical supplies delivered to the Narn port in your own hold.',
    'Deliver four crates of medical supplies together to the Narn homeworld. The 30-minute timer starts when you accept, even while docked. Needs four free hold units, one per crate, so a starter shuttle with five units can fly it. Buy the crates at a trading post first: four cost roughly 165 to 220 cr at ordinary market prices, and the pay of 260 cr covers them with a margin. No planned combat.',
    {minYear:2258},'load',260,{
      load:{title:'Four crates for the Narn port',speaker:speaker('Renske Vahl','Convoy master','message'),text:'Buy four crates of Medical supplies if needed, carry all four in your hold, and dock at Narn’s Relief Anchorage within 30 minutes. The clock runs while you’re docked, too. Vahl\'s quartermaster there will count them in. Vahl has the relief office\'s stencil pinned to the chart beside the lane insurance rates. “Those rates are robbery,” she says. “The clinics won’t ask where the crates came from, and the pay covers the crates with a bit left for the lane. They’re counting bandages by the roll out there. Go.”',
        hails:[cameo('gkar-bandages','embassy','Ambassador G\'Kar, relayed from Babylon 5','Captain, this is G\'Kar. Four crates is not many. My people will open them with knives, and they will remember that a stranger brought bandages while the council counted ships. Narn have long memories.','narn',{all:[before(2260),{not:{flag:'canon.narnSurrender',equals:true}}]})],
        objective:{type:'supply',commodityId:'medical-supplies',quantity:4,systemId:'narn',portId:'narn-port'},timeout:clinicWindow,onSuccess:'receipt',onFailure:'late'},
      receipt:choiceNode('The quartermaster\'s count','The quartermaster counts four crates onto a trolley, one finger tapping each lid, and writes a short receipt in a tired hand. Behind her a clinic runner is already prising the first lid with a knife. She seals the receipt for Vahl at Mokafa.',[
        choice('send','Send the receipt to Renske Vahl','Renske Vahl trusts you more. 260 cr.','success',[contact('convoy_master',4)])]),
      late:choiceNode('The clinics could not wait','The crates did not reach the Narn port in time. The clinics bought what they could at war-risk prices, and the wards that could not pay went on counting bandages by the roll.',[
        choice('tell','Tell Renske Vahl the crates were late','No fee. Vahl trusts you a little less.','failure',[contact('convoy_master',-1)])]),
    }),
  arc('convoy-zagros','Cargo for the Front: preserved food for Zagros',vahl,
    'Renske Vahl has two unarmed haulers of preserved food waiting at the Zagros lane for a Drazi colony that is running short. She needs an escort for the run to the marked lane.',
    'Escort at least one hauler and clear the route within five minutes. 260 cr.',
    {resolved:['convoy-clinic-stock'],minYear:2259},'reach',260,{
      reach:{title:'Reach the Zagros lane',text:'Fly to the Zagros departure lane where the haulers are holding. They are loaded and will leave on your signal. Their hulls are streaked with scorch from earlier runs. Nothing else is moving on the lane, not even the usual ore haulers.',objective:{type:'travel',systemId:'zagros',position:zagrosStart,radius:700},onSuccess:'launch'},
      launch:{title:'Two haulers, one lane',speaker:speaker('Renske Vahl','Convoy master','message'),text:'Vahl on the convoy channel: “Stay with Quiet Margin and Late Tide. Stop the lead raider and get at least one hauler to the marked lane. You have five minutes.”',
        enter:[
          {type:'spawn',group:'zagros-haulers',systemId:'zagros',position:zagrosStart,ships:[{hullId:'cargo',name:'Convoy hauler Quiet Margin',role:'convoy'},{hullId:'cargo',name:'Convoy hauler Late Tide',role:'convoy'}],route:{destination:zagrosLane},formation:'loose',hostile:false}],
        // The raiders belong to the escort itself. Launch ends after one second.
        hails:[{id:'convoy',speaker:'Convoy hauler Quiet Margin',text:'Escort, Quiet Margin. Raiders on our beam. We’re staying with Late Tide. Keep them off us!',systemId:'zagros',trigger:{kind:'proximity',group:'zagros-haulers',distance:1800}}],
        objective:{type:'wait',seconds:1},onSuccess:'escort'},
      escort:{title:'Clear the Zagros lane',text:'Disable or destroy the lead raider blocking the route. Stay with Quiet Margin and Late Tide until at least one reaches the marked lane.',
        alert:'Stop the lead raider and arrive with an operational hauler within five minutes. The convoy fails if both haulers are disabled or destroyed.',
        enter:[
          {type:'spawn',group:'zagros-lane-raiders',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:2490,up:165,along:-2030}),ships:[{hullId:'frazi',name:'Lane raider',role:'attacker',tier:'green'}],hostile:true,attackGroup:'zagros-haulers',formation:'screen'},
          {type:'spawn',group:'zagros-lead',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:2720,up:185,along:-700}),ships:[{hullId:'frazi',name:'Lead raider',role:'attacker',tier:'green'}],hostile:true,formation:'screen'}
        ],
        hails:[{id:'vahl-embassy',speaker:'Renske Vahl, convoy channel',text:'Vahl. I asked the Centauri embassy. Ambassador Mollari’s office regrets the inconvenience, at length, and can’t discuss fleet movements. So the patrols are real, and nobody’s calling them off.',systemId:'zagros',trigger:{kind:'presence'},when:before(2261)},
          {id:'vahl-recording',speaker:'Renske Vahl, convoy channel',text:'Vahl. Every crew on this lane has the same recording tonight: an Earthforce warship, a White Star, Ivanova on the open channel. “I am Death Incarnate, and the last living thing that you are ever going to see.” Half my haulers cheered. The rest have cousins in Earthforce. Fly.',systemId:'zagros',trigger:{kind:'presence'},when:during(2261,2261)}],
        objective:{type:'all',objectives:[
          {type:'escort',group:'zagros-haulers',systemId:'zagros',destination:zagrosLane,radius:230,minSurvivors:1},
          {type:'down',group:'zagros-lead'}
        ]},timeout:300,onSuccess:'delivered',onFailure:'lost'},
      delivered:choiceNode('The food is through','The food comes off the hoist at the depot in front of a line of Drazi colonists at the rail. For Drazi, they are very quiet. The depot quartermaster counts it twice and signs.',[
        choice('log','Log the convoy with Vahl','The food reaches the colony. Renske Vahl trusts you more. 260 cr.','success',[contact('convoy_master',4)])]),
      lost:choiceNode('The convoy did not get through','The colony never received the food. The colony was short already. Now it is shorter.',[
        choice('record','Record the loss','No fee. Vahl trusts you less.','failure',[contact('convoy_master',-3)])]),
    }),
  arc('convoy-valens-ledger','Cargo for the Front: a ledger for the Valens office',teague,
    'A relief office at Valens Passage keeps a ledger of what every convoy brought to the front. Its clerk, Oswin Teague, wants Mokafa Station\'s copy brought by a pilot who flew the lanes.',
    'A sealed ledger to Valens Passage. No planned combat. 180 cr. Teague needs the convoy’s call signs to check the depot receipt against the departure entry.',
    {resolved:['convoy-zagros'],minYear:2259},'brief',180,{
      brief:choiceNode('A ledger to carry','Vahl has Mokafa Station\'s copy of the convoy ledger bound and sealed, the cord knotted twice and her stamp pressed into the wax. Teague wants a pilot who can identify the Zagros convoy by its call signs, so he can match the depot’s receipt to the correct departure entry. “Nobody’s books are that clean,” she says. “Find out why his are.”',[
        choice('carry','Carry the ledger to Valens Passage','Carried aboard; it takes no hold space.','run',[cargo('convoy-ledger','Convoy relief ledger',0)]),
        decline('Leave it for the packet','No cargo and no payment.')],{speaker:speaker('Renske Vahl','Convoy master'),voices:[
        canonVoice('Michael Garibaldi, Babylon 5 security','Garibaldi, security. Vahl asked me to run that Valens office. No address, no complaints, books balanced to the credit. That’s a saint or a front, and I’ve met maybe one saint. Carry it. Watch your back.',before(2261))]}),
      run:{title:'Deliver the ledger',text:'Dock at Valens Passage and hand the ledger to Oswin Teague at the relief office. The passage is a long quiet approach through a gap in the dust, and the traffic thins until your own engines are the loudest thing on the scan.',objective:{type:'deliver',cargo:'convoy-ledger',systemId:'valens_passage',portId:'valens_passage-port'},onSuccess:'office',onFailure:'lost'},
      office:choiceNode('The office and its books','Teague reads the ledger against a second, thicker book and doesn’t say what it is. “Mm. Yes. That one.” The office is warm and still, and the air smells of nothing at all. You have felt that kind of stillness once before, outside the one embassy door on Babylon 5 that never opens.',[
        choice('ask','Ask Teague what he checks in the second book','Teague shows you which entries were paid by an unnamed patron. 180 cr.','success',[contact('convoy_master',2)]),
        choice('leave','Take the receipt and say nothing','You collect the ledger receipt. 180 cr.','success')],
        {speaker:speaker('Oswin Teague','Relief ledger clerk')}),
      lost:choiceNode('The ledger was lost','The sealed ledger never reached the relief office. Vahl will want to know why. So, you suspect, will Teague.',[
        choice('tell','Tell Vahl','No fee.','failure',[contact('convoy_master',-1)])]),
    }),
];

// Closing scenes (optional `epilogue` on a choice that ends the mission; shown in the journal and the completion notice).
// Keyed by mission id, then choice id. Every choice that reaches success or failure must have one, and none may be left over.
const epilogues={
  'corps-stand-down':{
    audit:"Roke files your agreement to let a supervised clerk inspect your records. She sends Veyre the order to stand down. Your name remains on file.",
    statement:"Your statement goes up on the public registry in plain type, where the neighbours can read it. Roke files it as cooperation and orders Veyre to stand down. A few people on the dock stop meeting your eye.",
    decline:"Roke squares both forms and slides them into a drawer. \"I'll keep these here,\" she says. \"People usually come back for them.\" Veyre’s pursuit order stays in force."},
  'convoy-clinic-stock':{
    send:"The receipt goes to Mokafa Station in the next packet, and the clinic runner is already carrying the first crate down the corridor. Vahl pins it to the chart beside the lane insurance rates. \"Good,\" she says. \"Next run costs more.\"",
    tell:"Vahl crosses the order off the chart beside the lane insurance rates and writes the clinic's name under it. \"They paid the war rate,\" she says. \"Somebody always does.\""},
  'convoy-zagros':{
    log:"Vahl checks the convoy’s arrival reports against the departure list and files the depot receipt. At the Zagros depot a Drazi child eats preserved food off the rail while a Centauri patrol sweeps past on the scan. The lane is open this week. Nobody on it is betting on next week.",
    record:"Vahl writes the missed delivery in her log and asks the depot to keep listening. Zagros goes a little hungrier tonight. She doesn't ask you to say it wasn't your fault."},
  'convoy-valens-ledger':{
    decline:"Vahl hands the sealed ledger to the packet clerk with the cord still knotted twice. It reaches Valens Passage three days late, and the office there asks no one why.",
    ask:"Teague points to a circle beside the Zagros entry. The same mark appears on two other runs Vahl thought went unpaid. \"A circle means the fuel bill is already settled,\" he says. The column where the payer’s name should go is blank. Vahl wanted to know who was paying for those runs. This is the first thing you can bring her in writing.",
    leave:"You take the receipt and say nothing, and the office says nothing back. The stillness follows you out through the gap in the dust, and the traffic stays thin until the first beacon.",
    tell:"Vahl enters the missing ledger in her book without a word. A week later Valens Passage sends her a polite note asking for it by its seal number, which she never gave them."},
};
const used=new Set();
export const consequenceArcMissions=arcMissions.map(mission=>({...mission,nodes:Object.fromEntries(Object.entries(mission.nodes).map(([nodeId,node])=>[nodeId,node.choices?{...node,choices:node.choices.map(item=>{
  if(item.next!=='success'&&item.next!=='failure')return item;
  const text=epilogues[mission.id]?.[item.id];
  if(!text)throw Error('Missing epilogue for '+mission.id+'.'+item.id);
  used.add(mission.id+'.'+item.id);return {...item,epilogue:text};
})}:node]))}));
for(const [id,table] of Object.entries(epilogues))for(const choiceId of Object.keys(table))if(!used.has(id+'.'+choiceId))throw Error('Unused epilogue '+id+'.'+choiceId);
