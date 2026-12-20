import {isContentId} from '../contracts/content-id.mjs';

// Review helper for already schema-validated, bounded ordinary JSON bundles.
// Does not authenticate, freeze, categorize or resolve source records.
export function checkCandidateBundleIdentities(bundles){
  if(!Array.isArray(bundles))return {ok:false,code:'INVALID_BUNDLES'};
  const seen=new Map();let count=0;
  for(let i=0;i<bundles.length;i++){
    const bundle=bundles[i];
    if(!bundle||typeof bundle!=='object'||Array.isArray(bundle)||!Array.isArray(bundle.records))return {ok:false,code:'INVALID_BUNDLE',path:`/${i}`};
    for(let j=0;j<bundle.records.length;j++){
      const record=bundle.records[j],path=`/${i}/records/${j}/id`;
      if(!record||typeof record!=='object'||Array.isArray(record)||!Object.hasOwn(record,'id')||!isContentId(record.id))return {ok:false,code:'INVALID_ID',path};
      if(seen.has(record.id))return {ok:false,code:'DUPLICATE_ID',first:seen.get(record.id),second:path};
      seen.set(record.id,path);count++;
    }
  }
  return {ok:true,count};
}
