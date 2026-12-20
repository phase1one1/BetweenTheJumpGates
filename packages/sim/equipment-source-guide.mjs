// Client-safe guide metadata. The Node consistency check compares this list to
// the authored registry without importing full story graphs into the client.
export const currentEquipmentMissions=Object.freeze([
  {id:'ch4-into-the-fire',title:'4.1 · Into the Fire',family:'mixed'},
  {id:'side-proxima',title:'4.2 · No Surrender, No Retreat',family:'weapon'},
  {id:'ch5-movements',title:'5.3 · Movements of Fire and Shadow',family:'auxiliary'},
  {id:'ch2-geometry',title:'2.1 · The Geometry of Shadows',family:'reactor'},
  {id:'ch3-severed-dreams',title:'3.1 · Severed Dreams',family:'weapon'},
  {id:'side-kindness',title:'A kindness without an audience',family:'reactor'},
  {id:'side-remembrance',title:'A place at the remembrance',family:'thrusters'},
].map(Object.freeze));

export function equipmentMissionSources(family){
  return currentEquipmentMissions.filter(source=>source.family===family).map(source=>source.title).join('; ');
}
