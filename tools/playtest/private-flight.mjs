// The private room of a flight that stands apart from the campaign (packages/sim/apart-flight.mjs). The server's own desk for it hands out tickets
// for real rooms (`replays` in apps/server/main.mjs) and lives inside the running host, so this stands in for it: the same orders of the
// client, the same calls of the game and the same way home. Replays of finished missions are not in it: no test pilot asks for one.
import {missionDefinitions} from '../../content/missions/index.mjs';
import {campaignFinished,campaignRecordFor} from '../../packages/sim/campaign-record.mjs';
import {replayCargoReason} from '../../packages/sim/campaign-replay.mjs';
import {apartLibrary,prepareApartFlight,settleApartFlight} from '../../packages/sim/apart-flight.mjs';
import {clearInput} from '../../packages/sim/flight.mjs';
import {locate} from '../../packages/sim/regional.mjs';

/** `opened(context)` gives the id of the room made for the flight, `closed({missionId, status})` hears that its pilot is home. */
export function createFlightDesk({opened,closed}){
  let open=null;
  const pilotOf=(room,client)=>locate(room.region,client.sessionId)?.pilots.get(client.sessionId);
  const desk={
    parked:(room,client)=>open?.client===client,
    consume:()=>open,invite(){},
    finishOrigin(room,client){if(open?.client===client)desk.finish(open);},
    prepare(context,sessionId){
      context.world.pilots.set(context.client.sessionId,context.pilot);
      try{return prepareApartFlight(context.origin.region,context.pilot,context.apartId,missionDefinitions,{sessionId});}
      finally{context.world.pilots.delete(context.client.sessionId);}
    },
    settle(context){
      const replay=context?.replay,run=replay?.region.missionGraph.runs.find(row=>row.id===replay.checkpoint.sessionRunId);
      if(context&&!context.closed&&!context.settlement&&['success','failure'].includes(run?.stage))context.settlement=settleApartFlight(context.pilot,replay,context.checkpoint);
    },
    // The ship and the berth are as they were: nothing that happened out there comes home.
    finish(context,reason){
      if(!context||context.closed)return;context.closed=true;open=null;
      const {origin,client,pilot,world}=context;world.pilots.set(client.sessionId,pilot);origin.region.missionOnline.add(pilot.legalId||pilot.id);
      for(const sent of [origin.portIntelSent,origin.rosterSent,origin.partsSent])sent?.delete(client);
      origin.missions?.admit(pilot);closed({missionId:context.apartId,status:context.settlement?.status??null});client.send('campaignReplay',{action:'returned',ok:true,...(reason&&{reason})});
    },
    order(room,client,request,isPrivate){
      const action=request?.action,reply=data=>client.send('campaignReplay',{action,...data}),refuse=reason=>reply({ok:false,reason});
      if(isPrivate){
        const context=open;if(!context||context.room!==room)return;
        if(action==='return'){reply({ok:true});return desk.finish(context);}
        if(action!=='preview')return refuse('Unknown replay action.');
        desk.settle(context);return reply(context.settlement??{ok:false,reason:'Finish the flight first.'});
      }
      if(action==='cancel'){if(!open)return refuse('No replay is open.');reply({ok:true});return desk.finish(open);}
      if(open)return refuse('A replay is already open.');
      const pilot=pilotOf(room,client);if(!pilot)return refuse('Your pilot is unavailable.');
      if(action==='library')return reply({ok:true,library:[],apart:apartLibrary(room.region,pilot,missionDefinitions),finished:campaignFinished(room.region.missionGraph,missionDefinitions)});
      if(action==='record'){const record=campaignRecordFor(room.region,pilot,missionDefinitions,room.replayCheckpoint);return reply(record?{ok:true,record}:{ok:false,reason:'Finish the campaign to read this record.'});}
      const world=locate(room.region,client.sessionId),berth=world.sites.find(site=>site.id===pilot.portId),apartId=request?.missionId;
      if(action!=='start'||!apartId)return refuse('The harness has no replays.');
      if(!pilot.docked||berth?.kind!=='port'||berth.destroyed)return refuse('Dock at an open port before starting a replay.');
      if(pilot.account.missionCargo)return refuse('Finish your active mission and deliver its cargo before starting a replay.');
      if(!apartLibrary(room.region,pilot,missionDefinitions).some(row=>row.missionId===apartId))return refuse('Only your completed chapter missions can be replayed.');
      const cargo=replayCargoReason(pilot,missionDefinitions.find(row=>row.id===apartId));if(cargo)return refuse(cargo);
      room.replayCheckpoint?.();
      const context=open={key:'apart',origin:room,client,world,pilot,apartId,checkpoint:room.replayCheckpoint};
      room.region.missionOnline.delete(pilot.legalId||pilot.id);clearInput(world,client.sessionId);world.pilots.delete(client.sessionId);
      try{reply({ok:true,roomId:opened(context),ticket:'apart'});}catch(error){desk.finish(context);refuse('The replay room could not be opened. '+error.message);}
    },
  };
  return desk;
}
