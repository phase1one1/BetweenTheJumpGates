import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {wronged} from './standing.mjs';
// Faction consequences P8: four short original arcs that give the consequence systems something to do in play.
// All characters are original. Each arc is refusable at every step, none removes the neutral berth, and every shared
// consequence (influence, relief, war) is stated in the offer text before acceptance (Spec 10.2).
//   a. Holding the Pier   - civilian presence at New Harbor and Tau Ceti against an Earth security review (influence, contacts).
//   b. (deleted in P5 chapter 1; Blue Sector access now comes from 1.1 Midnight on the Firing Line.)
//   c. Two Forms              - a favour and cooling path with Tamsin Roke, ending in the tier 4 resolution (psiHeat, contact).
//   d. Cargo for the Front  - convoys into Narn and Zagros (supply link, authored relief, a failure that raises war) and one
//      Vorlon discovery at Valen’s Passage.
// Story pass (version 2, 2026-11-25, docs/reviews/arc-story-review-20261125.md): text only. Every id, objective, choice id,
// effect, requirement, fee and reward is unchanged from version 1. The text now ties each arc to the year it is played in:
// Clark's Earth and its Ministry of Peace (2259 on), the missing ships and silent lanes civilians see from 2258
// (Spec 3.3), the Narn-Centauri war and its refugees, the Corps' black gloves and ratings, and Babylon 5's quiet guest
// quarters. Invented incidents are game fiction.
// Version 4 (2026-11-25, docs/reviews/arc-canon-cameos-20261125.md): named canon cameos under Spec 3.5 and 3.6. Canon
// characters speak only through presence hails (message channel), each gated by `when` to the years and status registered in
// content/consequences/canon-speakers.json, each speaker header ending in the original-adaptation label. All their lines are
// original; the only verbatim phrase is one allowlisted entry in content/consequences/canon-phrases.json. Cameos are text
// only: no ids, objectives, choices, effects, requirements, fees or rewards changed, no canon ship is spawned, and no cameo
// changes an outcome. Touched definitions are version 4; the others stay at version 3.
const choice=(id,label,consequence,next,effects,when,requirement)=>({id,label,consequence,next,...(effects&&{effects}),...(when&&{when}),...(requirement&&{requirement})});
const speaker=(name,role,channel='local')=>({name,role,channel});
const choiceNode=(title,text,choices,extra={})=>({title,text,objective:{type:'choice'},choices,...extra});
const contact=(contactId,trust)=>({type:'contact',contactId,trust});
// Which form she filed, on the pilot’s own record with her (read with contactFlag): 4.3 has a line for each.
const rokeFile=flag=>({type:'contact',contactId:'psi_liaison_tamsin_roke',flag,value:true});
const cargo=(id,name,quantity=1)=>({type:'cargo',id,name,quantity});
// Version 3 (2026-11-25, docs/reviews/arc-fixes-20261125.md): closing epilogues on every ending, a flyable convoy-clinic-stock
// (four crates, 260 cr) and a real errand for blue-door. Epilogues are applied from the table at the foot of this file.
// Version 4/5 (2026-11-26, docs/reviews/arc-canon-cameos-20261125.md, "Node voices" section): docked canon lines as node
// `voices` ({speaker,text,when?}, presentation only) on the five arcs that had no canon voice (now version 4), and the
// pier-petition ivanova-seceded header without the rank word, since she is a Captain in the last weeks of 2261 (version 5).
// Version 5/6 (2026-11-26, docs/reviews/canon-pivot-lines-20261126.md): every canon line rewritten for weight (same speakers,
// years, gates and facts), Sheridan's voice at the pier-holding brief after the secession, and one pivot line (spec 3.6):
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
const arcVersionById={'convoy-clinic-stock':17,'convoy-zagros':19,'corps-stand-down':15,'convoy-valens-ledger':20};
const arcBriefs={
  'corps-stand-down':{job:'Choose a supervised audit or a signed statement of conduct for Tamsin Roke to file.',success:'You accept the audit or sign the statement, and the immediate pursuit ends.',failure:'You refuse both, or you abandon the mission. Roke keeps both forms for you.',risks:['psi-attention','lasting-choices','faction-standing']},
  'convoy-clinic-stock':{job:'Buy 4 units of Medical supplies (about 180 cr at Mokafa’s Trading post), dock at Narn Relief Anchorage within 30 minutes, then return to Vahl for your pay.',success:'You dock at Narn Relief Anchorage with all 4 in your own hold. Vahl pays you 340 cr back at Mokafa Station.',failure:'The 30 minutes run out, time spent docked included, or you abandon the mission. No pay, but the Medical supplies you bought stay yours.',risks:['time-pressure','war-lane']},
  'convoy-zagros':{job:'Clear the Zagros lane for Vahl’s two food haulers.',success:'Stop the ship blocking the route and escort at least one operational hauler to the marked lane.',failure:'Both haulers are lost, the route is not secured in five minutes, or you abandon the mission.',risks:['armed-opposition','escort-at-risk','time-pressure','war-lane','faction-standing'],recommend:'Combat-capable ship recommended'},
  'convoy-valens-ledger':{job:'Carry Vahl\'s sealed convoy ledger from Mokafa Station to the relief office at Valen’s Passage, then report back to her.',success:'The ledger reaches the Valen’s Passage relief office, and Vahl gets her answer.',failure:'You leave the ledger for the packet, it is lost, or you abandon the mission.',risks:['faction-standing']}
};
const arc=(id,title,contactInfo,premise,stakes,requirements,start,rewards,nodes,extra={})=>({id,version:arcVersionById[id]??3,kind:'arc',title,contact:contactInfo,premise,brief:arcBriefs[id],stakes,requirements,start,rewards:{credits:rewards,failureCredits:0},nodes,...extra});
// Canon cameo hails: a presence transmission on the message channel, labelled, in a slot so year variants never double up.
// No per-line "Original adaptation" label (spec 3.5, owner 2026-11-29: the credits say dialogue is an original adaptation).
const adaptation='';
const cameo=(id,slot,voice,text,systemId,when)=>({id,slot,speaker:voice+adaptation,text,systemId,trigger:{kind:'presence'},...(when&&{when})});
// Docked canon line (node voice): presentation only, labelled, gated by `when` to the registered years.
const canonVoice=(voice,text,when)=>({speaker:voice+adaptation,text,...(when&&{when})});
const seceded={flag:'canon.b5Secession',equals:true};
// 4.2 lifts the Centauri blockade of Zagros: nobody speaks of their patrols after it.
const blockadeLifted={flag:'canon.zagrosBlockadeLifted',equals:true};
const beforeSurrender={not:{flag:'canon.narnSurrender',equals:true}};
const before=year=>({not:{yearAtLeast:year}});
const during=(from,to)=>to>=2262?{yearAtLeast:from}:{all:[{yearAtLeast:from},before(to+1)]};
const decline=(label,text)=>choice('decline',label,text,'failure');

// Her office is on Proxima, but no Earth port lets a pilot dock whom the Corps is hunting. Mokafa lets everybody dock (psi-heat.mjs psiSafeHarbour).
const roke={name:'Tamsin Roke',role:'Psi Corps liaison',systemId:'copper_exchange',portId:'copper_exchange-port'};
const vahl={name:'Renske Vahl',role:'Convoy master',systemId:'copper_exchange',portId:'copper_exchange-port'};

// The Corps sends hunters after a pilot from 60 up, so an order to stand down leaves nobody above this.
const STOOD_DOWN=59;

// convoy-clinic-stock: the crates must reach Narn within 30 minutes, including time spent docked.
const clinicWindow=1800;

// The start reuses the evacuation lanes of the campaign (a known clear approach).
const zagrosStart=[450,80,1050],zagrosLane=landmarkPoint('zagros','gate',{across:8260,up:90,along:50});// 9.5 km at the haulers' own 200 m/s
const zagrosColony=zagrosLane.map((v,i)=>Math.round(v+(v-zagrosStart[i])*.55));// the food goes on the same way, out of sight

const arcMissions=[
  // ---------------- c. Two Forms (P5 chapter 3: corps-courier merged into 3.2 Ship of Tears; corps-quiet-word cut) ----------------
  arc('corps-stand-down','Two Forms',roke,
    'Veyre’s Psi Corps wing has orders to pursue you. Tamsin Roke will carry one resolution to her superiors if you give her something she can put on the record.',
    'Offered only to a pilot at the highest level of Psi Corps pursuit (heat 80 or more). One resolution, in writing. No fee is paid. A supervised audit costs 150 credits; a signed statement costs 3 points of civilian standing. Either lowers your heat by 30 or more and ends the immediate pursuit; neither removes your name from the Corps\' files.',
    {resolved:['ch1-mind-war'],psiHeat:{min:80},minYear:2258},'terms',0,{
      terms:choiceNode('Put it in writing','Roke sets two forms on the desk and turns them to face you. “This one, you pay for a supervised audit. A clerk reads your manifests, your logs, your passenger lists. This one costs nothing. You sign, and the Corps posts your name as cooperating.” A small, patient smile. “Either way Mr. Veyre goes home. Nobody wants a confession. They want something they can show.”',[
        choice('audit','Accept a supervised audit','Costs 150 credits now. Psi Corps heat falls by 30 or more, enough to end the pursuit, and Roke\'s regard rises.','success',[{type:'credits',amount:-150,scope:'actor',timing:'immediate'},{type:'psiHeat',amount:-30,to:STOOD_DOWN,scope:'actor',reason:'A supervised audit set the pursuit aside'},contact('psi_liaison_tamsin_roke',4),rokeFile('standDownAudit')]),
        choice('statement','Sign a statement of conduct','No fee. Psi Corps heat falls by 30 or more, enough to end the pursuit. The statement is public: Civilian −3.','success',[{type:'psiHeat',amount:-30,to:STOOD_DOWN,scope:'actor',reason:'A signed statement set the pursuit aside'},contact('psi_liaison_tamsin_roke',2),rokeFile('standDownStatement'),...wronged('civilian','The Corps posted your name as cooperating.')]),
        decline('Refuse both','No change. The pursuit continues.')],{speaker:speaker('Tamsin Roke','Psi Corps liaison'),voices:[
        {speaker:'Psi Cop Halden Veyre, Black Vigil Wing',text:'Veyre, Black Vigil. My wing holds at the edge of the scan until Ms. Roke files one of those forms. I do not care which. Choose.'},
        canonVoice('Mr. Bester, Psi Corps, by Corps relay','Captain. Mr. Veyre tells me you’ve been hard to find. Coming from him, that’s almost a compliment. Ms. Roke goes first. Sign either form; I really don’t mind which. I’d hate for this to become personal.')]}),
    },{reopens:true}),

  // ---------------- d. Cargo for the Front ----------------
  arc('convoy-clinic-stock','Cargo for the Front: medicine for the Narn lanes',vahl,
    'Narn\'s clinics are counting bandages by the roll, and every convoy master is quoting raider rates. Renske Vahl, convoy master at Mokafa Station, wants a pilot to buy 4 units of Medical supplies and carry them to Narn Relief Anchorage.',
    'Deliver 4 units of Medical supplies in one load to Narn Relief Anchorage. The 30-minute timer starts when you accept and runs while you are docked. They need 4 free hold units. You buy them yourself: about 180 cr for 4 at Mokafa’s Trading post, and more at Narn. Renske Vahl pays 340 cr at Mokafa Station after the delivery. No planned combat.',
    {minYear:2258},'load',340,{
      load:{title:'Buy 4 Medical supplies and dock at Narn Relief Anchorage',instruction:'Buy 4 units of medical supplies and dock with them at the Narn Relief Anchorage.',speaker:speaker('Renske Vahl','Convoy master','message'),text:'“Buy four units of Medical supplies at Mokafa’s Trading post. That’s about 180 credits and four units of hold space. Narn’s Trading post has them too, but they cost a lot more there. Dock at Narn Relief Anchorage with all four in your own hold and my quartermaster takes them off you. You’ve got 30 minutes, and the clock runs while you’re docked. Then come back to me at Mokafa Station and I’ll pay you the 340.”',
        objective:{type:'supply',commodityId:'medical-supplies',quantity:4,systemId:'narn',portId:'narn-port'},timeout:clinicWindow,onSuccess:'receipt',onFailure:'late'},
      receipt:choiceNode('Delivered: collect 340 cr from Renske Vahl','All 4 units of Medical supplies are delivered. The quartermaster at Narn Relief Anchorage counted them in and signed your receipt, and a clinic runner had the first lid off before she finished. Renske Vahl pays you 340 cr for that receipt at Mokafa Station. There is no time limit on the way back.',[
        choice('send','Hand Renske Vahl the receipt','Vahl pays you 340 cr and trusts you more.','success',[contact('convoy_master',4)])],{
        // Heard on the way out of Narn, when the crates are there.
        hails:[cameo('gkar-bandages','embassy','Ambassador G\'Kar, relayed from Babylon 5','Captain, this is G\'Kar. Four crates is not many. My people will open them with knives, and they will remember that a stranger brought bandages while the council counted ships. Narn have long memories.','narn',{all:[before(2260),{not:{flag:'canon.narnSurrender',equals:true}}]})]}),
      late:choiceNode('Too late for the clinics','The 30 minutes ran out before all 4 units of Medical supplies reached Narn Relief Anchorage. The clinics bought what they could at the raider rate, and Renske Vahl pays nothing for a late order. Any Medical supplies in your hold are still yours. You can sell them at any Trading post.',[
        choice('tell','Tell Renske Vahl you were late','No fee. Vahl trusts you a little less.','failure',[contact('convoy_master',-1)])]),
    }),
  arc('convoy-zagros','Cargo for the Front: preserved food for Zagros',vahl,
    'Bridie Cobb: “Vahl’s got two haulers of food and nobody to fly beside them.” Renske Vahl has two unarmed haulers of preserved food waiting at the Zagros lane for a Drazi colony that is running short. She needs an escort for the run to the marked lane.',
    'Escort at least one hauler and clear the route within five minutes. 260 cr.',
    {resolved:['convoy-clinic-stock'],minYear:2259},'reach',260,{
      reach:{title:'Reach the Zagros lane',instruction:'Fly to Zagros and meet the two haulers at the marked departure lane.',text:'Fly to the Zagros departure lane where the haulers are holding. They are loaded and will leave on your signal. Their hulls are streaked with scorch from earlier runs. Nothing else is moving on the lane, not even the usual ore haulers.',
        // Her reason for the job is heard on leaving Mokafa, where there is time for it. At the lane she only points.
        hails:[{id:'vahl-opens',speaker:'Renske Vahl, convoy channel',text:'Zagros is running out of food, Captain. Two of mine are taking it in, and neither carries a gun. That’s what you’re for.',systemId:'copper_exchange',trigger:{kind:'presence'}},
          {id:'vahl-points',speaker:'Renske Vahl, convoy channel',text:'There they are. Quiet Margin, Late Tide. Go with them.',systemId:'zagros',trigger:{kind:'presence'}}],
        objective:{type:'travel',systemId:'zagros',position:zagrosStart,radius:700},onSuccess:'launch'},
      launch:{title:'Two haulers, one lane',instruction:'Stay with Quiet Margin and Late Tide.',speaker:speaker('Renske Vahl','Convoy master','message'),text:'Quiet Margin and Late Tide pull away from the departure lane.\n\nVahl on the convoy channel: “They’re moving. Stay close.”',
        enter:[
          {type:'spawn',group:'zagros-haulers',systemId:'zagros',position:zagrosStart,ships:[{hullId:'cargo',name:'Convoy hauler Quiet Margin',role:'convoy'},{hullId:'cargo',name:'Convoy hauler Late Tide',role:'convoy'}],route:{destination:zagrosLane},onward:{name:'the colony',position:zagrosColony},formation:'loose',hostile:false}],
        // The raiders belong to the escort itself. Launch ends after one second.
        hails:[{id:'convoy',speaker:'Convoy hauler Quiet Margin',text:'Escort, Quiet Margin. Raiders on our beam. We’re staying with Late Tide. Keep them off us!',systemId:'zagros',trigger:{kind:'proximity',group:'zagros-haulers',distance:1800}}],
        objective:{type:'wait',seconds:1},onSuccess:'escort'},
      escort:{title:'Clear the Zagros lane',instruction:'Stop the lead raider and get at least one hauler to the marked lane.',text:'Disable or destroy the lead raider blocking the route. Stay with Quiet Margin and Late Tide until at least one reaches the marked lane.',
        alert:'Stop the lead raider and arrive with an operational hauler within five minutes. The convoy fails if both haulers are disabled or destroyed.',
        enter:[
          {type:'spawn',group:'zagros-lane-raiders',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:2490,up:165,along:-2030}),ships:[{hullId:'frazi',name:'Lane raider',role:'attacker',tier:'green'}],hostile:true,attackGroup:'zagros-haulers',formation:'screen'},
          {type:'spawn',group:'zagros-lead',systemId:'zagros',position:landmarkPoint('zagros','gate',{across:2720,up:185,along:-700}),ships:[{hullId:'frazi',name:'Lead raider',role:'attacker',tier:'green'}],hostile:true,formation:'screen'}
        ],
        hails:[{id:'vahl-embassy',speaker:'Renske Vahl, convoy channel',text:'Vahl. I asked the Centauri embassy to call off the patrols here. Ambassador Mollari’s office regrets the inconvenience, at length, and can’t discuss fleet movements. So the patrols stay, and so do the raiders.',systemId:'zagros',trigger:{kind:'presence'},when:{all:[before(2261),{not:blockadeLifted}]}},
          {id:'vahl-recording',speaker:'Renske Vahl, convoy channel',text:'Vahl. Every crew on this lane has the same recording tonight. It’s Ivanova of Babylon 5, talking to the Earthforce warships that came to stop her: “I am Death Incarnate, and the last living thing that you are ever going to see.” Half my haulers cheered. The rest have cousins in Earthforce. Fly.',systemId:'zagros',trigger:{kind:'presence'},when:{all:[during(2261,2261),{resolved:'ch4-darkness-light'}]}}],// she says it in 4.4
        objective:{type:'all',objectives:[
          {type:'escort',group:'zagros-haulers',systemId:'zagros',destination:zagrosLane,radius:230,minSurvivors:1},
          {type:'down',group:'zagros-lead'}
        ]},timeout:300,onSuccess:'delivered',onFailure:'lost'},
      delivered:choiceNode('The food is through','“Depot’s counted it twice and signed. He says they queued without a sound. Drazi. That’s how hungry they were.”',[
        choice('log','Log the convoy with Vahl','The food reaches the colony. Renske Vahl trusts you more. 260 cr.','success',[contact('convoy_master',4)])],{speaker:speaker('Renske Vahl','Convoy master','message')}),
      lost:choiceNode('The convoy did not get through','The colony never received the food. The colony was short already. Now it is shorter.',[
        choice('record','Record the loss','No fee. Vahl trusts you less.','failure',[contact('convoy_master',-3)])]),
    },{quietReturn:true}),
  arc('convoy-valens-ledger','Cargo for the Front: a ledger for the Valen’s Passage office',vahl,
    'A relief office at Valen’s Passage keeps a ledger of what every convoy brought to the front. Its clerk wants Mokafa Station\'s copy brought by a pilot who flew the lanes.',
    'A sealed ledger to Valen’s Passage. No planned combat. 180 cr. The clerk needs the convoy’s call signs to find its departure entry.',
    {resolved:['convoy-zagros'],minYear:2259},'brief',180,{
      brief:choiceNode('A ledger to carry','Vahl has Mokafa Station\'s copy of the convoy ledger bound and sealed, the cord knotted twice and her stamp pressed into the wax. Teague wants a pilot who can identify the Zagros convoy by its call signs, so he can find the correct departure entry. “Nobody’s books are that clean,” she says. “Find out why his are.”',[
        choice('carry','Carry the ledger to Valen’s Passage','Carried aboard; it takes no hold space.','run',[cargo('convoy-ledger','Convoy relief ledger',0)]),
        decline('Leave it for the packet','No cargo and no payment.')],{speaker:speaker('Renske Vahl','Convoy master')}),
      run:{title:'Deliver the ledger',instruction:'Fly to Valen’s Passage and dock at the Passage Survey Shelter with the ledger.',text:'Dock at Valen’s Passage and hand the ledger to Oswin Teague at the relief office.',
        // Heard on the beam, as the ship passes Tau Ceti: there is a minute with nothing to do.
        hails:[cameo('garibaldi-check','security','Michael Garibaldi, Babylon 5 security','Garibaldi, security. Vahl asked me to run a check on that office at Valen’s Passage. No address, no complaints, books balanced to the credit. That’s a saint or a front, and I’ve met maybe one saint. Deliver it. Watch your back.','wayfarer',before(2261))],
        objective:{type:'deliver',cargo:'convoy-ledger',systemId:'valens_passage',portId:'valens_passage-port'},onSuccess:'office',onFailure:'lost'},
      office:choiceNode('The office and its books','Teague reads the ledger against a second, thicker book and doesn’t say what it is. “Quiet Margin. Late Tide. You flew with them? Mm. Yes. That one.” Teague turns the thicker book round for you without being asked. A third of the entries were paid by a patron with no name.\n\nThe office is warm and still, and the air smells of nothing at all. You have felt that kind of stillness once before, outside the one embassy door on Babylon 5 that never opens.',[
        choice('leave','Take the receipt','You collect the receipt. Vahl is waiting to hear why his books are clean.','home')],
        {speaker:speaker('Oswin Teague','Relief ledger clerk')}),
      home:{title:'Back to Vahl',instruction:'Fly back to Mokafa Station and dock.',text:'Vahl wants to know why the clerk’s books are so clean. Fly back to Mokafa Station and dock.',
        objective:{type:'dock',systemId:vahl.systemId,portId:vahl.portId},onSuccess:'answer'},
      answer:choiceNode('Vahl’s question','Vahl checks the receipt, and puts it down.\n\n“Well? Why are his books clean?”',[
        {...choice('name','“A third of it is paid by a patron with no name.”','You tell her what is in the second book. Renske Vahl trusts you more. 180 cr.','success',[contact('convoy_master',2)]),pull:'order'},
        {...choice('keep','“They just are.”','You keep the patron with no name to yourself. 180 cr.','success'),pull:'ambition'}],
        {at:{systemId:vahl.systemId,portId:vahl.portId},speaker:speaker('Renske Vahl','Convoy master')}),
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
    send:"Vahl checks the quartermaster’s signature and pays you 340 cr. “All four signed for. Good. That keeps the clinics going for the week.” She pins the receipt to the chart beside the lane insurance rates.",
    tell:"Vahl crosses the order off the chart. “They had to buy at the raider rate. No delivery, no fee. If you’ve still got the supplies, sell them and get your money back.”"},
  'convoy-zagros':{
    log:"Vahl checks the convoy’s arrival reports against the departure list and files the depot receipt. At the Zagros depot a Drazi child eats preserved food off the rail while a Centauri patrol sweeps past on the scan. The lane is open this week. Nobody on it is betting on next week.",
    record:"Vahl writes the missed delivery in her log and asks the depot to keep listening. Zagros goes a little hungrier tonight. She doesn't ask you to say it wasn't your fault."},
  'convoy-valens-ledger':{
    decline:"Vahl hands the sealed ledger to the packet clerk with the cord still knotted twice. It reaches Valen’s Passage three days late, and the office there asks no one why.",
    name:"Vahl: “With no name. And that’s who feeds my crews. I’ll sleep worse, Captain. Thank you.”",
    keep:"Vahl: “Nobody’s are. All right. Keep it. I would.”",
    tell:"Vahl enters the missing ledger in her book without a word. A week later Valen’s Passage sends her a polite note asking for it by its seal number, which she never gave them."},
};
// The same ending told another way when something has changed since.
const epilogueVariants={'convoy-zagros':{log:[{when:blockadeLifted,text:"Vahl checks the convoy’s arrival reports against the departure list and files the depot receipt. At the Zagros depot a Drazi child eats preserved food off the rail. The lane is open this week. Nobody on it is betting on next week."}]}};
const used=new Set();
export const consequenceArcMissions=arcMissions.map(mission=>({...mission,nodes:Object.fromEntries(Object.entries(mission.nodes).map(([nodeId,node])=>[nodeId,node.choices?{...node,choices:node.choices.map(item=>{
  if(item.next!=='success'&&item.next!=='failure')return item;
  const text=epilogues[mission.id]?.[item.id];
  if(!text)throw Error('Missing epilogue for '+mission.id+'.'+item.id);
  used.add(mission.id+'.'+item.id);const variants=epilogueVariants[mission.id]?.[item.id];return {...item,epilogue:text,...(variants&&{epilogues:variants})};
})}:node]))}));
for(const [id,table] of Object.entries(epilogues))for(const choiceId of Object.keys(table))if(!used.has(id+'.'+choiceId))throw Error('Unused epilogue '+id+'.'+choiceId);
