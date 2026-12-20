import catalog from './outfit-catalog.json' with {type:'json'};

export const allItems=Object.entries(catalog).map(([id,item])=>({...item,id}));
export const catalogItems=allItems.filter(item=>item.category!=='auxiliary' && item.category!=='ammunition');
export const systemStock=catalogItems.filter(item=>item.category!=='weapon');
export const systemSlots=['marines','plating','scanner','drive','reactor','thrusters'];
export const auxiliaryReactorSlot='aux-reactor';
export const auxiliaryReactorBonusW=outfit=>(outfit?.reactorBonusW??0)*.5;
// Slots that follow the mage tool in a saved fit id, so ids written before they existed still resolve unchanged.
// (The 'nav' launcher mount was retired 2026-12-05: the beacon launcher fits the scanner slot. Old fit ids are converted by retireNavMountId.)
export const trailingSystemSlots=['hold','adapter',auxiliaryReactorSlot];

