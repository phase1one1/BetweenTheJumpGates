// The orders inside spoken words, as a pilot takes them: what kind, about which ship, and whether they are meant for this pilot at all.
// One small grammar for every mission. What it cannot read stays visible: orders-list.mjs prints every order in the game and how many it knows.
const KINDS=[
  ['hold fire',/\b(hold (?:your )?fire|cease fire|don[’']t shoot|check your fire)\b/i],
  ['spare',/\b(?:do not|don[’']t) (?:destroy|kill) (?<ship>[^:.,;!?]+)|\b(?:disable|cripple) (?<name>the [^:.,;!?]+|[^:.,;!?]+)|\btake out (?<drive>her|his|its|their|the) (?:drive|engines?)\b|\bwants? (?:that|the) (?<whole>[\w ]+?) (?:whole|alive|in one piece)\b|\blet (?:her|him|it|’em|them) (?:go|drift)\b/i],
  ['parts',/\b(?:shoot out|take out|go for|knock out|hit) (?:her|his|its|their|the|(?<ship>(?:an?|the) [\w ]+?)[’']s) (?<part>turrets?|launchers?|guns?|batteries|drive|engines?)\b/i],
  ['clear off',/\b(?:get|keep|clear) (?:that |those |the |their[s]?|them|him|her )?(?:raiders?|fighters?|guns?|them|him|theirs)? ?(?:off|away from) (?<ship>us|me|her|him|my back|the [\w ]+)\b|\bkeep (?<screen>that screen|the rear|the outer wings) (?:tight|clear)\b|\bstay between\b/i],
  ['stay with',/\b(?:stay|keep|stick) (?:close|on my wing|with (?<ship>us|me|them|her|him|the [\w ]+|your [\w ]+)|on (?<on>my wing|the [\w ]+|those [\w ]+|my wing)|where we can see you)\b|\bstay close\b|\bcome and keep me company\b|\bform (?:up )?on (?:me|my wing)\b|\bget alongside\b|\bfollow me\b/i],
  ['first',/\btake (?<ship>the [\w ]+?) first\b|\bstay on (?<those>those [\w ]+)\b|\bget him\b/i],
  ['get clear',/\b(?:get|stand|keep|break) clear\b|\bget out of (?:there|that line|the lane)\b|\bclear (?:that line|the lane|the gate approach|the [\w’]+(?: [\w’]+)? (?:path|lane))\b|\bgo wide\b|\bturn away\b/i],
  ['run',/\b(?:burn|make|run) for the gate\b|\bdo not (?:stop|loiter|be slow)\b|\bget your (?:charge|ward) clear\b|\bget (?:through|past)\b|\bget inside our\b|\bget them home\b|\bturn (?:around|back)(?:, (?:captain|civilian)| or be)\b|\bkeep us moving\b/i],
  ['hold still',/\bhold still\b|\bcome in slow\b|\bhold (?:within|alongside)\b|\b(?:cut|stop) (?:your )?(?:engines|thrust)\b|\bstand by (?:to be scanned|for clearance)\b|\bmatch its speed\b|\bstay put\b|\bslow down\b/i],
  ['mark',/\b(?:mark|record|scan) (?:them|it|faster|the [\w ]+|its [\w ]+)\b/i],
];
// Said to somebody else: the order starts with a name that is not the pilot's. A pilot is a captain, a civilian, a pilot, one of all ships.
const PILOT=/^(?:captain|civilian|pilot|friend|inbound|all (?:ships|wings|fighters|available ships|transports)|escort|rescue wing|wing|civilian vessel)\b/i;
// A sentence that opens with a verb gives the order itself; nobody has been named.
const VERB=/^(?:And|But|No|Now|So|Please|Then|Well|If|Hold|Shoot|Stay|Turn|Come|Get|Go|Keep|Take|Clear|Stand|Disable|Break|Cut|Form|Make|Burn|Do|Don[’']t)\b/;
export function ordersIn(text){
  const found=[];let other=false;
  for(const sentence of String(text).replace(/[“”"]/g,'').split(/(?<=[.!?…:])\s+/)){
    const to=/^((?:[A-Z][\w’']*|\d+)(?: [\w’']+){0,3}),\s/.exec(sentence)?.[1]??'',ending=/,\s([A-Z][\w’']+)[.!?]$/.exec(sentence)?.[1]??'';
    // “Alpha Leader, C&C. Clear the lane.” A call to somebody else holds until the pilot is called.
    if(to&&PILOT.test(to))other=false;
    if(to&&!PILOT.test(to)&&!VERB.test(to)){if(sentence.split(/\s+/).length<=to.split(' ').length+2)other=true;continue;}
    if(other)continue;
    if(/^(?:let me|if you|when|we |i |they |he |she )/i.test(sentence)&&!/, (?:hold|stay|go|get|do not)/i.test(sentence))continue;
    for(const [kind,pattern] of KINDS){const hit=pattern.exec(sentence);if(!hit)continue;
      const about=Object.entries(hit.groups??{}).find(([,value])=>value)?.[1]?.trim()??'',until=/\buntil ([^.!?]+)/i.exec(sentence)?.[1]??'';
      found.push({kind,about,...(hit.groups?.part&&{part:hit.groups.part.toLowerCase().replace(/^drive$/,'engines')}),...(until&&{until}),said:sentence.trim(),...(ending&&{ending})});break;}
  }
  return found;
}

// How long an order holds when nobody takes it back, in seconds.
const LASTS={'hold fire':45,spare:300,parts:90,'clear off':75,'stay with':90,first:75,'get clear':30,run:60,'hold still':20,mark:60};
const FREED=/\b(?:open fire|fire at will|weapons free|engage|return fire|let them have it|all wings, attack|take them)\b/i;
const words=text=>(String(text).toLowerCase().match(/[\p{L}’'-]{4,}/gu)??[]).map(word=>word.replace(/s$/,''));
const shares=(a,b)=>{const of=new Set(words(b));return words(a).filter(word=>of.has(word)).length;};
/** Remembers the orders on the radio, from the moment they have been read. `foes`: the names on the hostile marks; what an enemy tells its own
 * ships is no order to this pilot. */
export function createListener({read=2}={}){
  let line='';const held=[],enemies=new Set();
  const me={log:[],
    hear(text,time,foes=[],chasers=[]){
      // Whom the pilot has fought stays an enemy when the mark is gone.
      for(const foe of foes)if(foe&&enemies.size<60)enemies.add(foe.replace(/[\d.]+ k?m\b.*|\b(?:target|objective|destroy|disable|board|drive off|behind)\b/gi,''));
      const said=String(text).replace(/\s*×$/,'');if(!said||said===line)return;line=said;
      const [speaker,...rest]=said.split(' Open channel '),what=rest.join(' ')||speaker;
      if(rest.length&&[...enemies].some(foe=>shares(speaker,foe)))return;
      // Whoever is hunting this ship may ask it to stop; a pilot with something to hide does not.
      const hunted=rest.length&&chasers.some(name=>shares(speaker,name));
      if(FREED.test(what))for(const row of held)if(row.kind==='hold fire')row.until=Math.min(row.until,time+read);
      for(const order of ordersIn(what)){
        if(hunted&&order.kind==='hold still')continue;
        // The same words again, off the comms log or from the next flight, are no new order.
        if(held.some(row=>row.said===order.said))continue;
        held.push({...order,speaker:rest.length?speaker:'',from:time+read,until:time+read+LASTS[order.kind]});me.log.push({at:Math.round(time),kind:order.kind,said:order.said});if(held.length>20)held.shift();
      }
    },
    /** The latest order of a kind that still holds. */
    order:(kind,time)=>held.findLast(row=>row.kind===kind&&row.from<=time&&row.until>time)??null,
    /** Which ship an order asks for: more is better, 0 is none. `ships`: the marks on the screen. */
    wanted(ship,ships,time,part){
      if(part?.about&&part.about!==part.part&&words(part.about).length&&words(part.about).every(word=>words(ship.label).includes(word)))return 2;
      const first=me.order('first',time);if(first&&shares(first.about,ship.label))return 3;
      const clear=me.order('clear off',time);if(!clear)return 0;
      // “Off us”: off whoever says it. “Off her”: off the ship that is to be protected.
      const wards=ships.filter(row=>/^Protect/.test(row.label)),about=/^(?:us|me|my back)$/i.test(clear.about)?clear.speaker:clear.about,ward=wards.find(row=>shares(about,row.label))??wards[0];
      return ward&&!ward.edge&&!ship.edge&&Math.hypot(ship.x-ward.x,ship.y-ward.y)<220?2:0;
    },
  };
  return me;
}
