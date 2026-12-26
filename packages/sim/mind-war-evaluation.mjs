import {evaluateMission} from './mission-evaluator.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';

// Staged movement and ferry damage isolate story and reward behaviour; this is not a flight playthrough.
export function evaluateMindWar({choice='register',survives=true,coop=true,onStep,definitions}={}){
  let joined=false;
  return evaluateMission({missionId:'ch1-mind-war',definitions,pilots:coop?[{},{},{},{}]:[{}],
    choices:{ask:'fly',corps:'later',ramp:choice,ashore:'homeward',ferryLost:'homewardAlone'},
    onStep(c,event){
      if(event.kind==='accept'&&coop&&!joined){joined=true;if(!c.order({action:'helpAndTrack'},c.pilots[1]))throw Error('Could not join');}
      onStep?.(c,event);
    },
    onObjective(c,objective){
      if(objective.type==='escort'){
        const ships=findMissionEntities(c.region,c.run(),objective.group);
        if(!ships.length)throw Error('Real ferry did not spawn');
        if(survives){const ship=ships[0];c.place(c.region,c.pilot,objective.systemId,{position:[ship.x+60,ship.y,ship.z]});ship.missionGateDone=true;}
        else for(const ship of ships){ship.hull=0;ship.destroyed=true;}
      }else if(objective.type==='travel')c.place(c.region,c.pilot,objective.systemId,{position:objective.position});
      else if(objective.type==='dock'){
        c.place(c.region,c.pilot,objective.systemId,{portId:objective.portId});
        if(coop){
          // A separated crew member reunites; an audience pilot is present in-system but has not docked.
          c.place(c.region,c.pilots[1],objective.systemId,{portId:objective.portId});
          c.place(c.region,c.pilots[3],objective.systemId,{position:[400,80,2200]});
        }
      }else throw Error('Unhandled objective '+objective.type);
      c.advance(.5);
    }});
}
