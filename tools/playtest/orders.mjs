// Which part of a ship the mission panel asks the pilot to shoot at. The panel, the marker and the ship labels say what to do; what is said on the
// radio is story, and the test pilot never acts on it: a mission that needs a spoken order obeyed must put it on the panel too.
const PART=/\b(?:shoot out|take out|go for|knock out|hit) (?:her|his|its|their|the|(?<ship>(?:an?|the) [\w ]+?)[’']s) (?<part>turrets?|launchers?|guns?|batteries|drive|engines?)\b/i;
export function partIn(instruction){
  const hit=PART.exec(String(instruction));if(!hit)return null;
  return {about:hit.groups.ship?.trim()??'',part:hit.groups.part.toLowerCase().replace(/^drive$/,'engines')};
}
const words=text=>(String(text).toLowerCase().match(/[\p{L}’'-]{4,}/gu)??[]).map(word=>word.replace(/s$/,''));
/** Is this marked ship the one whose part is wanted? */
export const isPartOf=(ship,wanted)=>!!wanted?.about&&words(wanted.about).length>0&&words(wanted.about).every(word=>words(ship.label).includes(word));
/** Does the panel tell the pilot to hold fire? A sentence that offers it as a choice (“You can fire, or hold your fire”) does not. */
export const holdsFire=panel=>/(?:^|[.!·:]\s*)Hold (?:your )?fire\b/.test(String(panel))||/^[^.]*\band hold your fire\./.test(String(panel));
