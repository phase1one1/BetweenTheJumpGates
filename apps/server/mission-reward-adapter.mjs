import {createHmac,randomBytes} from 'node:crypto';
import {drawItem} from './reward-ledger.mjs';

// The seed and nonce never leave the server's saved mission graph.
export function attachMissionRewardAdapter(region){
  region.missionRewardAdapter={
    seed:()=>randomBytes(32).toString('hex'),
    nonce:()=>randomBytes(32).toString('hex'),
    draw(run,nonce,pilot){
      const reward=run.definitionSnapshot?.rewards ?? {};
      if(!reward.rewardFamily)return null;
      const bytes=createHmac('sha256',Buffer.from(run.rewardV2.seed,'hex'))
        .update('shared-mission-gear-v2').update(JSON.stringify([run.id,nonce])).digest();
      const item=drawItem(bytes,{family:'mission',key:'mission:'+run.id,rewardFamily:reward.rewardFamily,
        odds:reward.odds,compact:pilot.account.patrons?.compact,namedGear:reward.namedGear});
      if(item.rarity!=='Regular')item.acquisition='Quest reward · '+run.title;
      item.sharedRewardRoll={id:item.id,rarity:item.rarity,...(Object.hasOwn(item,'rolledBonus')&&{rolledBonus:item.rolledBonus}),...(item.affixes&&{affixes:structuredClone(item.affixes)})};
      return item;
    }
  };
  return region.missionRewardAdapter;
}
