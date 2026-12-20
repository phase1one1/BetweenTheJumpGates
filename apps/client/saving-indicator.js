// "Saving…" indicator (async commit, owner 2026-12-02). The server marks a snapshot `saving` while a saved action has waited on the
// database for more than 500 ms; the action is applied but not yet stored. Normal saves finish in well under that, so the badge only
// appears when the database is slow. One fixed element, shown over flight and port screens alike.
let badge;

function element(){
  if(badge?.isConnected)return badge;
  badge=document.getElementById('savingIndicator');
  if(!badge){
    badge=document.createElement('div');
    badge.id='savingIndicator';
    badge.setAttribute('role','status');
    badge.hidden=true;
    badge.textContent='Saving… your last action is being stored';
    document.body.append(badge);
  }
  return badge;
}

/** Show or hide the badge from one snapshot. */
export function updateSavingIndicator(state){
  const show=state?.saving===true;
  const node=element();
  if(node.hidden===!show)return;
  node.hidden=!show;
}
