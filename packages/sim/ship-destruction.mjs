// Ship destruction entry point shared by combat and space law.
import {enqueueShipBlast} from './ship-blast.mjs';
import {recordBattleLoss} from './battle-aftermath.mjs';

export function destroyShip(world,craft,ownerId,authority,options) {
  const alreadyDestroyed=craft.destroyed;
  enqueueShipBlast(world,craft,ownerId,authority,options);
  craft.aggressor=null;
  if(!craft.account && !('hp' in craft)) {
    craft.disabled=true;craft.destroyed=true;craft.respawnSeconds=60;
    if(!alreadyDestroyed&&!options?.cosmetic&&!authority?.instigator)recordBattleLoss(world,craft,ownerId);
  }
}
