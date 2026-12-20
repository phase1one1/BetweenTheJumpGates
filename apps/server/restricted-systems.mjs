import {createWorld} from '../../packages/sim/flight.mjs';
import {portApproach} from '../../packages/sim/port-services.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {privateSocialVenues} from './private-social-venues.mjs';
import {registerRegionalWorld} from '../../packages/sim/regional.mjs';

import {restrictedRecords as records} from '../../packages/sim/compact-routes.mjs';
import {patronYardService} from '../../packages/sim/patron-fighters.mjs';
const restrictedGateOffset=id=>id==='outer_veil'?{x:1000}:undefined;
const restrictedPortKind=id=>id==='outer_veil'?'planet':'station';
const restrictedPortApproach={x:100,y:20,z:525,radius:90,departure:[0,0,-1]};
const restrictedPortSite=(id,name)=>portApproach({
  systemId:id,id:id+'-port',name,kind:restrictedPortKind(id),approach:restrictedPortApproach,
});

// A restricted world is registered outside createRegion. Its old gate used the private port geometry and offset.
export function legacyRestrictedGate(id) {
  const record=records.find(entry=>entry[1]===id);
  if(!record)return null;
  const [,,name,,portName]=record;
  return createWorld(id,{name,sites:[restrictedPortSite(id,portName)],gateOffset:restrictedGateOffset(id),legacyGate:true}).gate;
}

export function attachRestrictedSystems(region) {
  for(const [from,id,name,permit,portName,berth,brief] of records) {
    const port={systemId:id,id:id+'-port',name:portName,kind:restrictedPortKind(id),berth,
      approach:restrictedPortApproach,services:{bar:{name:berth,venue:privateSocialVenues[id+'-port']}}};
    if(id==='zhadum' || id==='vorlon_homeworld')
      port.services.hangar={name:permit==='shadow'?'Basalt fitting berth':'Harmonic fitting berth',
        // Each patron fighter is sold only at its own homeworld (patron-fighters.mjs); the sale itself also checks the compact.
        repair:24,rearm:18,shipyard:patronYardService(permit),outfitter:{stock:[]}};
    // The haven's own berth sells the techno-mage transport to authorized pilots (owner decision 2026-11-27).
    if(id==='outer_veil')port.services.hangar={name:'Haven fitting berth',repair:24,rearm:18,shipyard:{stock:['technomage']},outfitter:{stock:[]}};
    const profile={culture:permit,backdrop:{vorlon:'#555931',shadow:'#482735',haven:'#344b63'}[permit],landmark:portName,brief};
    const world=createWorld(id,{name,sites:[portApproach(port)],gateOffset:restrictedGateOffset(id)});
    Object.assign(world,{permit,name,profile,privatePort:port});
    registerRegionalWorld(region,world);
    const origin=region.get(from);
    (origin.privateLinks??=[]).push({destination:id,name,permit});
    (world.privateLinks??=[]).push({destination:from,name:origin.name || systemNames[from],permit:origin.permit});
  }
}
