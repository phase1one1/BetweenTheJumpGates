// A step in which the radio is dead: node field `radio: {systemId, within, label}`. While it lasts, the mission's pilots in that system hear nothing
// but what reaches them without a radio: a ship of the mission that speaks for itself (`speakerGroup`, or the engine's own report of a ward) to pilots
// within `within` metres of it, and a line marked `lamp:true` (signalled by light) wherever it is sent. Everything a clear radio holds back
// (hail-turns.mjs clearRadio) is held back too. Nothing is saved for it: it follows the run's current step, so it ends with the step, for a pilot
// who leaves the system or the mission, and is there again for one who comes back.
import {clearRadio} from './hail-turns.mjs';

export function radioProblem(radio,systems){
  if(radio==='clear')return null;
  if(!radio||typeof radio!=='object'||Array.isArray(radio)||Object.keys(radio).some(key=>!['systemId','within','label'].includes(key)))return "radio must be 'clear' or {systemId, within, label}";
  if(!systems.has(radio.systemId))return 'dead radio in an unknown system';
  if(!Number.isFinite(radio.within)||radio.within<50||radio.within>5000)return 'dead radio within must be 50 to 5000 metres';
  return typeof radio.label==='string'&&radio.label.length>0&&radio.label.length<=40&&radio.label===radio.label.trim()?null:'dead radio needs a label of up to 40 characters';
}
/** The dead radio of the run's current step, or null. */
export const deadRadio=run=>{const radio=clearRadio(run)?run.definitionSnapshot.nodes[run.node].radio:null;return typeof radio==='object'?radio:null;};
/** Who hears a line sent now, of `pilots`. `lamp`: it is signalled by light. `ships`: the ships whose own voice it is. */
export function heardBy(run,systemId,pilots,{lamp=false,ships=[]}={}){
  const dead=deadRadio(run);
  if(!dead||dead.systemId!==systemId)return {pilots,silent:false};
  return {silent:true,pilots:lamp?pilots:pilots.filter(pilot=>ships.some(ship=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=dead.within))};
}
/** What the client is told: 'clear', or the label of a dead radio while this pilot is where it is dead. */
export const radioView=(radio,systemId)=>typeof radio!=='object'?radio:radio.systemId===systemId?{dead:true,label:radio.label}:undefined;
