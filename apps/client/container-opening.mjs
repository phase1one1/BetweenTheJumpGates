const acknowledgementMs=10_000;

export function createContainerOpening({
  now=()=>performance.now(),
  reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,
}={}){
  let pending,view,handled,failure,acquiredItemId;
  const reset=()=>{pending=view=handled=failure=acquiredItemId=undefined;};
  return {
    get pending(){return pending;},
    get view(){return view;},
    get failure(){return failure;},
    get acquiredItemId(){return acquiredItemId;},
    begin({seat,portId,containerId,sequence,orderId}){
      pending={seat,portId,containerId,sequence,orderId,until:now()+acknowledgementMs};
      failure=undefined;
    },
    observe(pilot,showing){
      acquiredItemId=undefined;
      const account=pilot.account;
      if(!account){reset();return;}
      const atBerth=transaction=>pilot.docked&&transaction.seat===pilot.id&&transaction.portId===pilot.portId;
      if(view&&(!atBerth(view)||account.lastContainer?.sequence!==view.receipt.sequence))view=undefined;
      if(handled&&(!atBerth(handled)||account.lastOrder!==handled.orderId))handled=undefined;
      if(failure&&(!atBerth(failure)||account.lastOrder>failure.orderId||
         (failure.timeout&&account.lastOrder===failure.orderId)))failure=undefined;
      if(!pending)return;
      if(!atBerth(pending)){pending=undefined;return;}

      const {seat,portId,containerId,sequence,orderId,until}=pending;
      const receipt=account.lastContainer;
      // The previous receipt also survives a rejected order. Open only the new receipt
      // for this confirmation, authenticated by the account's order and delivery counters.
      if(account.lastOrder===orderId&&account.containerSequence===sequence+1&&
         receipt?.sequence===sequence+1&&receipt.containerId===containerId&&receipt.portId===portId){
        if(showing){
          handled={seat,portId,orderId,text:account.receipt};
          view={seat,portId,receipt,phase:'sealed'};
          acquiredItemId=receipt.item.id;
        }
        pending=undefined;
      }else if(account.lastOrder>=orderId||(account.containerSequence??0)!==sequence){
        if(showing&&account.lastOrder===orderId)failure={seat,portId,orderId,text:account.receipt};
        pending=undefined;
      }else if(now()>=until){
        failure={seat,portId,orderId,timeout:true,text:'The port hasn’t confirmed this purchase. Check the last delivery before reviewing again.'};
        pending=undefined;
      }
    },
    banner(text){return handled?.text===text?'':text;},
    activate(){
      if(view?.phase!=='sealed')return false;
      view.phase=reducedMotion()?'result':'opening';
      return true;
    },
    reveal(){
      if(view?.phase!=='opening')return false;
      view.phase='result';
      return true;
    },
    // A prize that already belongs to the pilot (the mission result): sealed at once, with no purchase to wait for.
    present(receipt){view={receipt,phase:'sealed'};return view;},
    review(pilot){
      const receipt=pilot.account?.lastContainer;
      if(view||pending||!pilot.docked||!receipt)return false;
      view={seat:pilot.id,portId:pilot.portId,receipt,phase:'result',archive:true};
      return true;
    },
    finish(){view=undefined;},
    clearFailure(){failure=undefined;},
    reset,
  };
}
