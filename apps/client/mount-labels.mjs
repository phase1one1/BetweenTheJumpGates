// One small label table for weapon mounts, used by slot tooltips, captions and locker text.
// Raw mount ids never reach the UI (owner 2026-11-28): known ids are listed, anything else is title-cased.
const labels={
  'aux-reactor':'Auxiliary reactor',
  chin:'Chin',flank:'Flank',keel:'Keel',rack:'Rack','wing-gun':'Wing','ventral-gun':'Ventral','aft-gun':'Aft','port-rack':'Port rack',
  'dorsal-gun':'Dorsal','port-gun':'Port','dorsal-turret':'Dorsal turret','ventral-turret':'Ventral turret',
  'port-forward':'Forward port','starboard-forward':'Forward starboard','port-wing':'Wing port','starboard-wing':'Wing starboard',
  'neutron-beam':'Bow beam','nose-beam':'Bow beam','nose-emitter':'Nose','keel-defense':'Keel','bow-gun':'Bow',
  'port-inner-plasma':'Inner port','port-outer-plasma':'Outer port','starboard-inner-plasma':'Inner starboard','starboard-outer-plasma':'Outer starboard',
  'port-launcher':'Launcher port','starboard-launcher':'Launcher starboard','petal-port':'Petal port','petal-starboard':'Petal starboard',lance:'Lance',
};
const titleCase=id=>{const words=String(id).replaceAll(/[-_]/g,' ');return words.charAt(0).toUpperCase()+words.slice(1);};
/** "Retrofit 2" for a retrofit position, the table label for stock mounts. */
export function mountLabel(mount) {
  if(mount?.retrofit){
    const match=/-(\d)$/.exec(mount.id);
    return 'Retrofit '+(match?match[1]:'1');
  }
  const id=mount?.id??mount;
  const side=/^broadside-(port|starboard)-(\d)$/.exec(id); // the Caravan's side guns keep their saved ids
  if(side)return titleCase(side[1])+' gun '+side[2];
  return labels[id]??titleCase(id);
}
/** "Retrofit position 1 of 2"; just "Retrofit position" when the hull has only one. */
export function retrofitPositionLabel(index,total) {
  return total>1?`Retrofit position ${index} of ${total}`:'Retrofit position';
}
