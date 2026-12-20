// Stages the story and travel around a real two-client reconnect and berth settlement.
import assert from 'node:assert/strict';
import {matchMaker} from '@colyseus/core';
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {advanceMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {interactionPoint,interactionRadius} from '../../packages/sim/flight.mjs';
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';

const definition=missionDefinitions.find(mission=>mission.id==='ch2-coming-of-shadows');
let run,lead,wing;
const step=region=>advanceMissionSystem(region,.1,missionDefinitions);
const choose=(region,pilot,choiceId)=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),run.notice);

await serveStaging({
  commands:{
    stage(_command,{region}){
      [lead,wing]=[...region.get('epsilon').pilots.values()];
      assert.ok(lead&&wing,'Both seats must be connected before staging');
      const graph=prepare(region,definition,lead);
      place(region,lead,'epsilon',{portId:'station'});
      assert.ok(missionOrder(region,lead,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},missionDefinitions),graph.notice);
      run=graph.runs.at(-1);
      assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),run.notice);
      choose(region,lead,'go');
      assert.equal(run.node,'platform');
      const {systemId,portId}=run.definitionSnapshot.nodes.platform.objective;
      place(region,lead,systemId,{portId});
      step(region);
      choose(region,lead,'list');
      assert.equal(run.node,'escort');
      const [ward]=findMissionEntities(region,run,'relief');
      place(region,lead,'narn',{position:[ward.x,ward.y+70,ward.z-380]});
      place(region,wing,'narn',{position:[ward.x+110,ward.y+60,ward.z-520]});
      return 'escort active';
    },
    async dropWing(_command,{region}){
      const [listing]=await matchMaker.query({name:'epsilon'});
      const room=matchMaker.getLocalRoomById(listing.roomId);
      const client=room.clients.find(seat=>seat.sessionId===wing.id);
      assert.ok(client&&region.missionOnline.has(wing.legalId),'Wing has no live transport to drop');
      client.ref.terminate();
      return 'wing transport interrupted';
    },
    prepareSettlement(_command,{region}){
      assert.equal(run.node,'escort');
      const [ward]=findMissionEntities(region,run,'relief');
      const [x,y,z]=run.definitionSnapshot.nodes.escort.objective.destination;
      assert.ok(ward.hull>0);
      Object.assign(ward,{x,y,z,missionStop:{arrived:true,left:0,done:true}});// past the buoy on her way
      place(region,lead,'narn',{position:[x,y+55,z]});
      step(region);
      assert.equal(run.node,'lane');
      choose(region,lead,'posted');
      assert.equal(run.node,'reception');
      const berth=region.get('wayfarer').sites.find(site=>site.id==='wayfarer-port');
      place(region,lead,'wayfarer',{portId:berth.id});
      const arrival=interactionPoint(berth);
      place(region,wing,'wayfarer',{position:[arrival.x,arrival.y,arrival.z-interactionRadius(berth)*.7]});
      step(region);
      assert.equal(run.node,'thanks');
      return 'lead at relay; wing undocked';
    },
    report(){return 'report';},
  },
  view:({region})=>run&&({node:run.node,stage:run.stage,wingOnline:region.missionOnline.has(wing.legalId),wingDocked:wing.docked,wingCredits:wing.account.credits,
    wingReceipts:(wing.account.sharedMissionReceipts??[]).filter(row=>row.runId===run.id).length}),
});
