import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
import {isContentId} from '../../packages/contracts/content-id.mjs';

// Draft reviewer-supplied categories, not an accepted content registry.
const expected=Object.freeze({factionId:'faction',assetId:'asset',collisionId:'collision',defaultLoadoutId:'loadout',hullId:'hull',outfitId:'outfit',weaponId:'weapon',ammoId:'ammo'});
const categories=new Set([...Object.values(expected),'license']);
// Trusted, bounded JSON-derived documents only; no generic path security claim.
export function reviewG1Categories(documents, identities){
  if(!Array.isArray(documents))throw new TypeError('Expected documents');
  // Some callers pass fragments without IDs. Where an ID is declared at the
  // document root, reject invalid/duplicate identities; no authenticity claim.
  const seenIds=new Set();
  for(const document of documents){
    if(document && typeof document==='object' && !Array.isArray(document) && Object.hasOwn(document,'id')){
      if(!isContentId(document.id) || seenIds.has(document.id)) throw new Error('Invalid or duplicate source document ID');
      seenIds.add(document.id);
    }
  }
  const registry=createReferenceRegistry(identities,categories),errors=[],stack=documents.map((value,index)=>({value,path:`/${index}`}));
  while(stack.length){
    const {value,path}=stack.pop();if(!value||typeof value!=='object')continue;
    if(Array.isArray(value)){value.forEach((item,index)=>stack.push({value:item,path:`${path}/${index}`}));continue;}
    for(const [key,child] of Object.entries(value)){
      const childPath=`${path}/${key.replace(/~/g,'~0').replace(/\//g,'~1')}`;
      if(Object.hasOwn(expected,key)){
        const result=registry.resolve(child,expected[key]);if(!result.ok)errors.push({path:childPath,category:expected[key],code:result.code});
      } else if(key==='licenseIds'){
        if(!Array.isArray(child))errors.push({path:childPath,category:'license',code:'INVALID_REFERENCE'});
        else child.forEach((id,index)=>{const result=registry.resolve(id,'license');if(!result.ok)errors.push({path:`${childPath}/${index}`,category:'license',code:result.code});});
      } else if(child&&typeof child==='object')stack.push({value:child,path:childPath});
    }
  }
  return errors.sort((a,b)=>a.path.localeCompare(b.path));
}
