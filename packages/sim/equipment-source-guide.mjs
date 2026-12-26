// Client-safe guide metadata. The Node consistency check compares this list to
// the authored registry without importing full story graphs into the client.
export const currentEquipmentMissions=Object.freeze([
  {id:'ch4-into-the-fire',title:'4.2 · Into the Fire',family:'mixed'},
].map(Object.freeze));

// Missions whose own prize list holds auxiliary components.
export const auxiliaryPrizeMissions=Object.freeze([
  {id:'ch3-ship-of-tears',title:'3.2 · Ship of Tears'},
  {id:'ch5-movements',title:'5.5 · Movements of Fire and Shadow'},
  {id:'side-kindness',title:'A heater for Procyon'},
  {id:'side-mars-air',title:'Air for Mars'},
  {id:'side-quiet-road',title:'Under the Keel'},
].map(Object.freeze));
const auxiliaryTitles=auxiliaryPrizeMissions.map(source=>source.title);
export const auxiliaryPrizeNote='Auxiliary components are on the prize lists of '+auxiliaryTitles.slice(0,-1).join(', ')+' and '+auxiliaryTitles.at(-1)+'.';

export const prizeListNote='Many story missions also have their own prize list. The offer names the kinds of prize, and the Journal lists each one with its odds.';

export function equipmentMissionSources(family){
  return currentEquipmentMissions.filter(source=>source.family===family).map(source=>source.title).join('; ');
}
