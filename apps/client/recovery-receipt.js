import {pilotDefeatTiming,recoveryReadySeconds} from '../../packages/sim/pilot-defeat.mjs';

export function createRecoveryReceipt({release,confirm}) {
  const byId=id=>document.getElementById(id);
  const recoveryDialog=byId('recoveryReceipt'),respawnButton=byId('confirmRecovery');
  recoveryDialog.addEventListener('cancel',event=>event.preventDefault());
  let generation;
  respawnButton.onclick=()=>confirm(generation);
  return function updateRecoveryReceipt(pilot) {
    const remaining=pilot?.trainingRecoverySeconds;
    if(!remaining || remaining>pilotDefeatTiming.recovery-pilotDefeatTiming.blast){
      if(recoveryDialog.open)recoveryDialog.close();
      return;
    }
    generation=pilot.account.shipGeneration ?? 0;
    const fee=pilot.account.recoveryDeductible ?? 0;
    const bill='Insurance deductible paid for recovery: '+fee.toLocaleString()+' cr';
    const balance='Remaining balance: '+pilot.account.credits.toLocaleString()+' cr';
    if(byId('recoveryBill').textContent!==bill)byId('recoveryBill').textContent=bill;
    if(byId('recoveryBalance').textContent!==balance)byId('recoveryBalance').textContent=balance;
    // Older hosts lack this projection; describe their existing flight recovery honestly.
    const destination=pilot.recoveryDestination;
    const label=destination?'Recover docked at '+destination.name+' ':'Return to flight in this system ';
    if(respawnButton.textContent!==label+'Enter'){
      respawnButton.replaceChildren(document.createTextNode(label));
      const shortcut=document.createElement('kbd');shortcut.textContent='Enter';respawnButton.append(shortcut);
    }
    const ready=remaining<=recoveryReadySeconds,focus=ready && (!recoveryDialog.open || respawnButton.disabled);
    respawnButton.disabled=!ready;
    if(!recoveryDialog.open){release();recoveryDialog.showModal();}
    if(focus)respawnButton.focus();
  }
}
