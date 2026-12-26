import {createHmac,randomBytes} from 'node:crypto';
import {drawItem,itemId,unit} from './reward-ledger.mjs';
import {drawFromPool,ownedEquipment} from '../../packages/sim/reward-draw.mjs';

// The boosts and bonus an item was sealed with, which a later catalogue never changes.
const sealRoll=item=>({id:item.id,rarity:item.rarity,...(Object.hasOwn(item,'rolledBonus')&&{rolledBonus:item.rolledBonus}),...(item.affixes&&{affixes:structuredClone(item.affixes)})});

// The seed and nonce never leave the server's saved mission graph.
export function attachMissionRewardAdapter(region){
  region.missionRewardAdapter={
    seed:()=>randomBytes(32).toString('hex'),
    nonce:()=>randomBytes(32).toString('hex'),
    // One prize from the mission's own list (rewards.pool), when the run ends: the seed was fixed at accept, the pilot's ship and gear are today's.
    drawPool(run,nonce,pilot){
      const pool=run.definitionSnapshot?.rewards?.pool;
      if(!pool)return null;
      const bytes=createHmac('sha256',Buffer.from(run.rewardV2.seed,'hex'))
        .update('shared-mission-pool-v1').update(JSON.stringify([run.id,nonce])).digest();
      const drawn=drawFromPool(pool,{pick:unit(bytes,0),quality:unit(bytes,8),id:itemId(bytes)},ownedEquipment(pilot,region));
      if(!drawn.item)return drawn;
      const from=run.definitionSnapshot.rewards.poolFrom;
      drawn.item.acquisition='Quest reward · '+run.title+(from?' · From '+from:'');
      if(drawn.item.category!=='certificate')drawn.item.sharedRewardRoll=sealRoll(drawn.item);
      return drawn;
    },
    draw(run,nonce,pilot){
      const reward=run.definitionSnapshot?.rewards ?? {};
      if(!reward.rewardFamily)return null;
      const bytes=createHmac('sha256',Buffer.from(run.rewardV2.seed,'hex'))
        .update('shared-mission-gear-v2').update(JSON.stringify([run.id,nonce])).digest();
      const item=drawItem(bytes,{family:'mission',key:'mission:'+run.id,rewardFamily:reward.rewardFamily,
        odds:reward.odds,compact:pilot.account.patrons?.compact,namedGear:reward.namedGear});
      if(item.rarity!=='Regular')item.acquisition='Quest reward · '+run.title;
      item.sharedRewardRoll=sealRoll(item);
      return item;
    }
  };
  return region.missionRewardAdapter;
}
