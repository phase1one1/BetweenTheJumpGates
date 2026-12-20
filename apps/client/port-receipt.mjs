// Receipts are durable account data, but the station banner is transient.
// Observe while flying too, so an old flight warning is not redisplayed on landing.
export function createPortReceipt({lifetimeMs=8000,now=()=>performance.now()}={}) {
  let seen=false,previous='',order,until=0,active='',stationReceipt='';
  return {
    observe(pilot) {
      if(!pilot?.account)return '';
      const value=pilot.account.receipt || '',nextOrder=pilot.account.lastOrder;
      if(!seen){seen=true;previous=value;order=nextOrder;return '';}
      const changed=value!==previous,ordered=pilot.docked && nextOrder!==order && Number.isSafeInteger(nextOrder) && value===stationReceipt && !!value;
      previous=value;order=nextOrder;
      if((changed || ordered) && pilot.docked && value){active=value;stationReceipt=value;until=now()+lifetimeMs;}
      if(!pilot.docked){active='';stationReceipt='';until=0;}
      if(!pilot.docked || now()>=until)return '';
      return active;
    },
    reset(){seen=false;previous='';order=undefined;until=0;active='';stationReceipt='';}
  };
}
