import groundLooks from '../../content/systems/ground-looks.json' with {type:'json'};

// How a planet landing site looks when the campaign has changed it. content/systems/ground-looks.json holds one row per change:
// {portId, systemId, flag, equals, look, arrivalReport?}. The first row whose campaign flag holds is sent as `groundLook`
// {portId, look, arrivalReport?} to pilots in that system (the report replaces the port's own words on landing); without one the site keeps its ordinary look and nothing is sent. The client draws it (apps/client/ground-sites.js).
export const GROUND_LOOKS=Object.freeze(['burning']);
export function groundLookView(region,world){
  const flags=region.missionGraph?.flags;
  const row=flags&&groundLooks.find(entry=>entry.systemId===world.systemId&&flags[entry.flag]===entry.equals);
  return row?{groundLook:{portId:row.portId,look:row.look,...(row.arrivalReport&&{arrivalReport:row.arrivalReport})}}:null;
}
// The look of one site for a snapshot's `groundLook`; undefined without a site, without a look, or for another site.
export const lookOf=(site,groundLook)=>site&&groundLook?.portId===site.id?groundLook.look:undefined;
// The words shown to a pilot who has landed: the look's own where it has them, else the port's.
export const arrivalReportOf=(port,groundLook)=>(groundLook?.portId===port?.id&&groundLook.arrivalReport)||port?.arrivalReport;
export {groundLooks};
