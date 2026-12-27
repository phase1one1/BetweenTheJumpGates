// Does a line of the job panel tell the player what to do? It begins with a verb and names what to act on. A title or a place name does not.
const VERBS=new Set(`aim answer approach ask attack avoid board bring buy call carry catch check choose chase clear climb close collect come cover cut deliver
  defend destroy disable dive dock draw drop engage enter escape escort evade fetch find fire fly follow form get give go guard guide head help hide hold hunt
  intercept join jump keep kill knock land launch lead leave let lift listen look lose make mark match meet move open pass pick plant protect pull pursue push
  put reach read recover rejoin rendezvous repair report request rescue return ride run save scan search see sell send shadow shake shoot show signal sink slip slow
  speak stand stay steer stop strike sweep take talk tell tow track trade trail turn undock unload wait warn watch withdraw`.split(/\s+/));
// Words that name nothing: “Move away”, “Let them see you”, “Hold on here”.
const EMPTY=new Set(`a an the this that these those it its him her them they he she you your we us our me my i and or but if then than when where while until so
  to at in on of for from with by into onto out up down off over under past through away back near close clear here there now soon again still just only not no can will
  must may be is are was see stay home everything something anything nothing one ones all both it’s they’re`.split(/\s+/));
// “Approach to Narn”, “Report”, “Watch on the lane”: the same word as a noun, by what follows it.
const NOUN_BEFORE=/^(?:approach (?:to|at|by)|run of|call of|call from|answer to|return of|cover of|escort (?:to|for|of|duty)|word|report (?:of|from)|signal (?:from|of)|mark of|watch (?:on|at)|hold of|help (?:for|from)|strike (?:on|at)|sweep of|search (?:of|for)$)\b/i;

/** The first instruction in a text, or null. A text is read by its lines, its “ · ” parts and its sentences. */
export function instructionIn(text){
  for(const part of String(text??'').split(/\n| · |(?<=[.!?:;])\s+/)){
    const line=part.replace(/^[\s•\-–—“"‘✓○●\d/.)]+/,'').trim(),words=line.toLowerCase().match(/[\p{L}\d’']+/gu)??[];
    let from=0;
    // “Optional: scan the wreck” and “Don't let the patrol finish a scan” are orders; “please” and “now” may come first.
    while(['please','now','then','do','don’t',"don't",'not','never','quickly','carefully','optional'].includes(words[from]))from++;
    // “Wait 10 s” names no object and needs none.
    if(words[from]==='wait'&&/^\d+$/.test(words[from+1]??''))return line;
    if(!VERBS.has(words[from])||NOUN_BEFORE.test(line))continue;
    if(words.slice(from+1).some(word=>/^\p{L}.*\p{L}/u.test(word)&&!EMPTY.has(word)&&!VERBS.has(word)&&!/^don.t$/.test(word)))return line;
  }
  return null;
}

/** For a pilot who has to keep still: the line that tells him to move, when no line tells him to stay. Otherwise null. */
export function contraryIn(screen){
  const says=['scanReadout','flightObserve','dispatch','missionChecklist','assignment'].map(area=>screen.line(area)??'').join(' · '),move=screen.line('approachHint')??'';
  if(!/to approach/i.test(move)||/\b(hold|stay|keep|remain|stand|match)\b[^·]*\b(still|steady|position|here|within|put|station|there|speed|beside|alongside|beneath)\b/i.test(says))return null;
  return [screen.line('resumeObjective'),move].filter(Boolean).join(' ');
}
/** What the job panel says and the banner over the ship (cover, scans), a line for each of its parts, without the titles that head it. A step's title can be the instruction (“Dock at Cutter
    Anchorage”) when it passes instructionIn itself; “The gate lane” does not. */
export function panelText(screen,titles=[]){
  const drop=new Set(titles.filter(Boolean).flatMap(text=>[text,...text.split(' · ')]).map(text=>text.trim().toLowerCase()));
  return ['dispatch','missionChecklist','assignment','scanReadout'].flatMap(area=>(screen.line(area)??'').split(/\n| · /)).map(text=>text.trim()).filter(text=>text&&!drop.has(text.toLowerCase())).join('\n');
}
