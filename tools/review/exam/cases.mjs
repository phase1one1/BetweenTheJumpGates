// The exam of the mission review: does it speak where something is wrong, and is it silent where nothing is?
// A faulty case: {id, says, mission, steps, expect:['rule/kind',…], flights, and one of
//   revision   the game that had the fault, with the harness of today
//   plant      a change to the mission, made in a copy of today's game. It is written into that copy as it stands here, so it can use nothing from outside.}
// A planted case is flown without its change as well: a rule that says the same there has not seen the change.
// A clean case: {id, mission, steps, flights}: steps in which a judge of the ledger found nothing wrong.
// flights: [past, player, scene step?, number of steps?] (tools/playtest/past.mjs, mission-player.mjs, scene.mjs).
// The owner's points 1, 9, 10 and 11 on chapter 5 (order of the story, two models, a word) are nothing that a flight can show: the readers have those.
const VEIL=[['order','fighter'],['order','pauser']],FIRE=[['order','fighter'],['mixed','fighter'],['order','pauser']],OLD='366409a3';

export const FAULTY=[
  {id:'owner-2',says:'the panel shows a title, not an instruction',revision:OLD,mission:'ch5-movements',steps:null,flights:FIRE,expect:['instruction/no instruction']},
  {id:'owner-3',says:'hiding takes three minutes',revision:OLD,mission:'ch5-veil',steps:['column'],flights:VEIL,expect:['budgets/wait','budgets/nothing to do']},
  {id:'owner-4',says:'sitting still in the yard',revision:OLD,mission:'ch5-movements',steps:['yard','service'],flights:FIRE,expect:['budgets/hold','budgets/wait','budgets/nothing to do']},
  {id:'owner-5',says:'hiding used again without a reason',revision:OLD,mission:'ch5-movements',steps:['yard'],flights:[],expect:['repeats/repeat']},
  {id:'owner-6',says:'a fleet that hangs still',revision:OLD,mission:'ch5-movements',steps:['blockade'],flights:FIRE,expect:['world/hangs still']},
  {id:'owner-7',says:'shots from nowhere',revision:OLD,mission:'ch5-movements',steps:['blockade','landing','liftoff'],flights:FIRE,expect:['world/unseen shooter']},
  {id:'owner-8',says:'no role in the big moment',revision:OLD,mission:'ch5-movements',steps:['blockade'],flights:FIRE,expect:['hands-off/cannot go wrong','hands-off/idle pilot does it','budgets/wait','budgets/nothing to do']},

  {id:'long-wait',says:'a wait of 13 s made 75 s',mission:'side-proxima',steps:['recall'],flights:[['order','fighter','recall']],expect:['budgets/wait','budgets/nothing to do','hands-off/cannot go wrong'],
    plant(mission){const step=mission.nodes.recall;step.objective.seconds=75;step.events[0].after=68;}},
  {id:'no-words',says:'a place for an instruction',mission:'side-kindness',steps:['dark'],flights:[['order','fighter','dark']],expect:['instruction/no instruction'],
    plant(mission){mission.nodes.dark.instruction='Farpoint';}},
  {id:'cannot-win',says:'a place to hold that nobody can reach',mission:'ch5-veil',steps:['across'],flights:[['order','fighter','across'],['mixed','fighter','across']],expect:['beyond/nobody finished'],
    plant(mission){const step=mission.nodes.across;step.objective.position=[-90000,60,-858];step.timeout=90;step.onFailure??='failure';}},
  {id:'no-time',says:'a time limit of 240 s made 6 s',mission:'ch2-geometry',steps:['chase'],flights:[['order','fighter','chase'],['mixed','fighter','chase']],expect:['beyond/nobody finished'],
    plant(mission){mission.nodes.chase.timeout=6;}},
  {id:'wins-itself',says:'an escort whose ward nothing can hurt, and that a clock ends',mission:'ranger-quiet-cargo',steps:['raid'],flights:[['order','fighter','raid'],['order','idle','raid']],expect:['hands-off/idle pilot does it'],
    plant(mission){const ward=mission.nodes.outbound.enter.find(row=>row.group==='quiet-transport');ward.ships[0].invulnerable=true;mission.nodes.raid.objective={type:'wait',seconds:60};}},
  {id:'hangs-still',says:'the warships to be stopped are never let go',mission:'ch5-ragged-edge',steps:['raid'],flights:[['order','fighter','raid']],expect:['world/hangs still'],
    plant(mission){for(const row of mission.nodes.raid.enter)if(row.group==='raiders')row.hold=true;}},
  {id:'cut-short',says:'three voices within a second',mission:'side-kindness',steps:['dark'],flights:[['order','fighter','dark']],expect:['heard/cut short','heard/talked over'],
    plant(mission){for(const [id,after] of [['from-edda',23.4],['idris',23.8]])mission.nodes.dark.events.find(row=>row.id===id).after=after;}},
  {id:'marker-off',says:'the ship to be reached is 9 km from its marker',mission:'ch5-veil',steps:['run'],flights:[['order','fighter','run']],expect:['agrees/marker'],
    plant(mission){mission.nodes.run.enter.find(row=>row.group==='transport').position=[-5455,60,8142];}},
  {id:'long-hold',says:'a crossing of 10 s beside another ship made 45 s',mission:'ch5-veil',steps:['across'],flights:[['order','fighter','across']],expect:['budgets/hold','budgets/nothing to do'],
    plant(mission){mission.nodes.across.objective.seconds=45;}},
  {id:'blind-scanner',says:'guards who can see nobody',mission:'ch5-veil',steps:['run'],flights:[['order','fighter','run'],['order','pauser','run']],expect:['world/sleeping scanner'],
    plant(mission){mission.nodes.run.objective.detectionRadius=100;delete mission.nodes.run.objective.pursueOnActivation;}},
  {id:'again-next-door',says:'the marking of targets of 5.3 asked for again in 5.4',mission:'ch5-no-answer',steps:['crossfire'],flights:[],expect:['repeats/repeat'],
    plant(mission){const step=mission.nodes.crossfire,groups=[step.objective,...step.objective.objectives??[]].map(row=>row.group).filter(Boolean).slice(0,2);step.designation={groups,lockSeconds:5,holdSeconds:20,multiplier:1.6};}},
];
// Judged on 2026-12-26 by a judge who had not built the rules, from the flight of the “order” pilot who tries.
const sound=(id,mission,steps,...scene)=>({id,mission,steps,flights:[['order','fighter',...scene]]});
export const CLEAN=[
  sound('sound-governor','ch1-firing-line',['governor'],'governor'),
  {...sound('sound-ferry','ch1-mind-war',['depart'],'depart'),flights:[['order','fighter','depart'],['order','pauser','depart']]},
  sound('sound-io','ch1-chrysalis',['io'],'io'),
  sound('sound-bait','ch2-geometry',['launch','bait'],'launch',2),
  sound('sound-boarding','ch3-ship-of-tears',['intercept'],'intercept'),
  sound('sound-farpoint','side-kindness',['farpoint'],'farpoint'),
  sound('sound-screen','ranger-long-watch',['screen'],'screen'),
  sound('sound-mercy-bell','side-proxima',['rescue'],'rescue'),
  sound('sound-destroyers','ch4-darkness-light',['line'],'line'),
  sound('sound-holds','ch5-no-answer',['holds'],'holds'),
  sound('sound-hiding','ch5-veil',['column'],'column'),
  sound('sound-thieves','side-remembrance',['thieves'],'thieves'),
];
