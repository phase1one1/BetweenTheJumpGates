import {battleOutlook,battleSceneEligible} from './battle-theatres.mjs';
import {routeScene} from './route-clashes.mjs';
import {recentBattle} from './battle-bulletins.mjs';
import {factionNames} from './fleet-roster.mjs';
import {travelAuthorized} from './location-access.mjs';
import {liveMissionTraffic,pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {simNow} from './sim-random.mjs';
import {reportedClashSeconds} from './fleet-ops.mjs';
import {battleHeldBy,routeMusterActive} from './route-battle-state.mjs';
import {routeClashScale} from './route-battle-fleet.mjs';
import {bulletinsHeld} from './story-quiet.mjs';

const names={...factionNames,outlaw:'Raiders'};
const summary=(row,a,b)=>routeScene(row)?.title??[names[a],names[b]].filter(Boolean).join(' / ');

// The same short list serves chart and lane. Quantize the arrival window
// so the report updates at most once every ten seconds.
export function battleIntel(region,pilot,home,routes,hyper,intercept){
  if(region.trainingReplay)return;
  const next=hyper?.next?.id,near=new Set([home.systemId,pilot.course?.destination,...routes.map(r=>r.destination)]);
  const now=simNow(region),items=[];
  for(const [id,world] of region){
    if(world.tradeRestricted||world.dockingClosed||world.storyClash||world.clash?.authored||
      !travelAuthorized(region.missionGraph,pilot.account,world.permit))continue;
    const clash=world.clash;
    // News of another battle where the pilot's mission is at work waits until they are done there.
    if(world===home&&!battleHeldBy(pilot,world)&&bulletinsHeld(world,pilot))continue;
    const inProgress=clash?.phase==='abstract'||clash?.phase==='live';
    const recent=recentBattle(world,now);
    const outlook=battleOutlook(world);
    if(!outlook&&!inProgress&&!recent)continue;
    let state='risk',title=outlook?.title,secondsLeft,interceptFields;
    const reported=clash?.phase==='abstract'&&clash.sides&&reportedClashSeconds(world,clash);
    const reserved=battleHeldBy(pilot,world);
    const approach=reported>0&&intercept?.(world);
    if(reported>0 && (reserved || approach?.eta<=reported)){
      state='reported';
      title=summary(clash.row,...clash.sides);
      secondsLeft=Math.ceil(reported/10)*10;
      interceptFields={
        ...(Number.isFinite(approach?.eta)&&{etaSeconds:Math.ceil(approach.eta/5)*5}),
        ...(approach?.canIntercept&&{canIntercept:true}),
        ...(reserved&&{reserved:true}),
        ...(home===world&&!hyper&&clash.center&&{position:clash.center}),
      };
    }else if(clash?.phase==='live' && clash.sides && clash.endedAt==null && clash.elapsed<clash.duration &&
      (!routeScene(clash.row)||battleSceneEligible(world,clash.row)) &&
      !world.frontierEncounter&&!liveMissionTraffic(world)&&!pendingAuthoredFleetEncounter(world)){
      state='active';
      title=summary(clash.row,...clash.sides);
      if(home===world&&!hyper&&clash.center&&routeMusterActive(world)){
        interceptFields={position:clash.center,...(reserved&&{reserved:true})};
      }
    }else if(recent&&!inProgress){
      state='recent';
      title=summary(recent.row,recent.a,recent.b);
    }
    if(!title)continue;
    const priority=(state==='active'?11:state==='reported'?10:state==='recent'?5:0)+(id===next?20:near.has(id)?2:0)+(outlook?.chance??0);
    items.push({id,priority:priority+(reserved?40:0),row:{state,title,tier:outlook?.tier??'frontier',
      ...(secondsLeft&&{secondsLeft}),...interceptFields,
      ...((state==='reported'||state==='active')&&routeClashScale(world,clash))}});
  }
  if(!items.length)return;
  items.sort((a,b)=>b.priority-a.priority);
  return Object.fromEntries(items.slice(0,8).map(item=>[item.id,item.row]));
}
