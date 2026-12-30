// Hails with `inTurn` are said one after the other. Each is taken down when its trigger comes true, and spoken once there has been time to read the
// one before it, so a pilot who flies past six ships hears all six. The predicate {heardOut:true} is true once nothing waits and the last has been read.
// run.turn = {free, lines}: the clock second at which the last line has been read, and the lines still to be said. Saved with the run.
const MAX_WAITING=16;// as many hails as one step may have
// node.radio 'clear', or a dead one (radio-silence.mjs): what strangers say waits until the step is over (mission-hails.mjs, story-quiet.mjs).
export const clearRadio=run=>run.stage==='active'&&!!run.definitionSnapshot?.nodes?.[run.node]?.radio;
/** How long a line needs to be read: a word takes 0.4 s, and no line leaves in under 4 s. The client's hail box uses the same number. */
export const readSeconds=text=>Math.max(4,text.split(/\s+/).length*.4);
/** The longest a line keeps the top of the hail box while another one waits (seconds). */
export const TURN_SECONDS=6;
export function queueInTurn(run,line){(run.turn??={free:0,lines:[]}).lines.push(line);run.turn.lines=run.turn.lines.slice(0,MAX_WAITING);}
export const nextInTurn=(run,clock)=>run.turn?.lines.length&&clock>=run.turn.free?run.turn.lines[0]:undefined;
export function takeTurn(run,clock){const line=run.turn.lines.shift();run.turn.free=clock+readSeconds(line.text);return line;}
export const heardOut=(run,clock)=>!run.turn||!run.turn.lines.length&&clock>=run.turn.free;
