// Temporary in-memory content overrides for the sensitivity sweeps. Nothing here writes a file: the loaded content objects are changed in this
// process only. Path form: <root>.<id>.<field> (any depth). Roots: weapons (the weapon table of packages/sim/flight-equipment.json, by weapon id),
// fleetFits and fleetWeapons (packages/sim/faction-fleet.mjs, the NPC fleet). Fits copy weapon fields when they are first described, so this must run
// BEFORE packages/sim/flight-content.mjs is imported: the weapon root edits the JSON object (the same cached module instance flight-content reads)
// and the fleet roots are imported only after that edit.
import equipment from '../../../packages/sim/flight-equipment.json' with {type:'json'};

export async function applyOverrides(overrides){
  const entries=Object.entries(overrides??{});
  const needsFleet=entries.some(([path])=>/^fleet/.test(path));
  const fleet=needsFleet?await import('../../../packages/sim/faction-fleet.mjs'):null;
  const roots={weapons:equipment.weapons,fleetFits:fleet?.fleetFits,fleetWeapons:fleet?.fleetWeapons};
  for(const [path,value] of entries){
    const [rootName,...keys]=path.split('.');
    let at=roots[rootName];
    if(!at||keys.length<2)throw new Error('override path '+path+' must be <weapons|fleetFits|fleetWeapons>.<id>.<field>');
    for(const key of keys.slice(0,-1)){at=at[key];if(at===undefined)throw new Error('override path '+path+': no '+key);}
    const field=keys.at(-1);
    if(!(field in at))throw new Error('override path '+path+': no field '+field);
    at[field]=value;
  }
}
