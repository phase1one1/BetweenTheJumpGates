// A page left open while the host is updated is an old client on a new server: it can miss what the server now sends differently. On 2026-12-25 such
// a page showed an empty Contracts terminal at every port. So the page compares its own start script (its name carries a hash of the build) with the
// one the server hands out now, and loads itself again before it joins.
export const startScript=text=>/\/assets\/(index-[\w-]+\.js)/.exec(text??'')?.[1];
const UPDATED='epsilon.updatedTo';
export const UPDATED_NOTICE='The game was updated while this page was open. It has loaded the new version. Launch again.';

/** `own` is the script this page runs, `storage` the tab's session storage. A development page has no built script and is never reloaded. */
export function createPageVersion({own,storage,load=()=>fetch('/',{cache:'no-store',signal:AbortSignal.timeout(3000)}).then(reply=>reply.ok?reply.text():''),reload=()=>location.reload()}){
  return {
    /** True when a newer page is on its way: stop what you were doing. A server that does not answer counts as unchanged. */
    async renew(){
      if(!own)return false;
      let now;try{now=startScript(await load());}catch{return false;}
      if(!now||now===own)return false;
      try{if(storage.getItem(UPDATED)===now)return false;storage.setItem(UPDATED,now);}catch{return false;}// tried once already: never loop
      reload();return true;
    },
    /** The notice to show after such a reload, once. */
    notice(){
      try{if(!own||storage.getItem(UPDATED)!==own)return '';storage.removeItem(UPDATED);return UPDATED_NOTICE;}catch{return '';}
    },
  };
}
