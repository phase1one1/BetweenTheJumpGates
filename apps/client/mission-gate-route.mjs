import {itinerary} from './chart-routes.mjs';

// The HUD selects a neighboring gate for guidance. Only an explicit flight action
// turns that selection into a full course; the server still authorizes the route.
export function missionGateAction({state,objective,selected,missionSelected,waypointOverride}) {
  const destination=objective?.systemId===state?.systemId && objective?.jumpTo || objective?.systemId;
  const path=state && itinerary(state.systemId,destination,state.routes);
  if(missionSelected && !waypointOverride && !state?.course && path?.length>2 && path[1]===selected) {
    return {type:'plotCourse',destination};
  }
  return {type:'jumpRequest',destination:selected};
}
