// Test-only fixed-time driver. Policies and staging belong to the scenario.
import {setInput} from './flight.mjs';
import {locate,tickRegion} from './regional.mjs';
import {advanceMissionSystem} from './mission-system.mjs';

export function createFlightDriver(region, definitions, pilots, {dt=1/30, afterStep=()=>{}}={}) {
  const seq=new Map(pilots.map(p=>[p.id,p.seq??0]));
  let ticks=0;
  return {
    get seconds(){return ticks*dt;},
    input(pilot,command){
      const next=seq.get(pilot.id)+1; seq.set(pilot.id,next);
      setInput(locate(region,pilot.id),pilot.id,{seq:next,...command});
    },
    step(commands=[]){
      for(const [pilot,command] of commands) this.input(pilot,command);
      tickRegion(region,dt); advanceMissionSystem(region,dt,definitions); ticks++;
      afterStep(ticks*dt);
    }
  };
}
