import {locate} from '../../packages/sim/regional.mjs';
import {bondedStorageView,bondedStorageOrder} from '../../packages/sim/bonded-storage.mjs';
import {readBondedStorage,validBondedStorage} from '../../packages/sim/bonded-storage-state.mjs';
import {canTradeStoredItem} from '../../packages/sim/property-protection.mjs';

export function attachBondedStorage(room,checkpoint){
  room.onMessage('bondedStorage',(client,request)=>{
    const world=locate(room.region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
    if(!pilot)return;
    const options={isReserved:id=>room.exchange?.isItemOffered?.(client.sessionId,id)===true};
    const reply=(result)=>client.send('bondedStorage',{
      ...bondedStorageView(world,pilot,options),
      ...(result&&Number.isSafeInteger(request?.seq)&&request.seq>0?{requestSeq:request.seq}:{}),
      ...(result?{ok:result.ok,receipt:result.receipt??result.reason??''}:{}),
    });
    if(request?.action==='view'){reply();return;}
    // The guild manages storage for the captain, so an open player trade may read the tradeable list in flight. Nothing else about the storage is sent.
    if(request?.action==='tradeView'){
      const bank=readBondedStorage(pilot.account);
      if(room.exchange?.view?.(client.sessionId)?.kind!=='player'||!validBondedStorage(bank))return client.send('bondedTrade',{available:false,revision:0,items:[]});
      client.send('bondedTrade',{available:true,revision:bank.revision,items:structuredClone(bank.items.filter(item=>canTradeStoredItem(pilot,item,'bonded')))});
      return;
    }
    try{
      const result=bondedStorageOrder(world,pilot,request,{...options,commit:checkpoint});
      // Manual storage can make room for a previously pending normal mission
      // item. Its original collection and no-automatic-custody terms remain.
      if(result.ok&&result.changed)room.missions?.collect(pilot);
      reply(result);
    }catch(error){
      if(error?.storageFatal||room.region.storageFatal){
        room.region.storageFatal=true;
        client.send('bondedStorage',{available:false,reason:'Save status is uncertain. Restart the host before continuing.',ok:false,...(Number.isSafeInteger(request?.seq)?{requestSeq:request.seq}:{}),items:[],options:{}});
        return;
      }
      throw error;
    }
  });
}
