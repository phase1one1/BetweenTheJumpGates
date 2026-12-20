import {describeLoadout} from '../../packages/sim/flight-content.mjs';

// Remote ships and preview models only carry a fit id. Read their geometry
// even when the fit requires Load Distribution. Never use for a fit order.
export function displayLoadout(id){
  return describeLoadout(id)??describeLoadout(id,{'mass-1':5});
}
