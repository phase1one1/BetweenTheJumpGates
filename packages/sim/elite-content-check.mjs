import {eliteDesignOfItem} from './elite-uniques.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';

/** Content check reports schema errors together, with the row path for authors. */
export function checkEliteUniques(data,refs) {
  const file='content/loot/elite-uniques.json', findings=[];
  const report=(path,message)=>findings.push({file,path,message,severity:'error'});
  if (data?.version!==1) report('$.version','must be version 1');
  if (!Array.isArray(data?.entries) || data.entries.length!==59) {
    report('$.entries','must contain all 59 approved designs');
    if (!Array.isArray(data?.entries)) return findings;
  }
  const ids=new Set();
  for (const [i,row] of data.entries.entries()) {
    const path='$.entries['+i+']';
    if (!row || typeof row!=='object' || Array.isArray(row)) {report(path,'must be an object');continue;}
    for (const field of ['id','baseOutfitId','name','baseName','boost','tradeoff','skills','group','baseline']) {
      if (typeof row[field]!=='string' || !row[field].trim()) report(path+'.'+field,'must be non-empty text');
    }
    if (row.kind!=='hardware' && row.kind!=='auxiliary') report(path+'.kind','must identify a hardware or auxiliary design');
    if (!['A','B','C'].includes(row.choice)) report(path+'.choice','must identify the approved option');
    if (!/^[a-z][a-zA-Z0-9_-]*$/.test(row.baseOutfitId ?? '') || row.id!==row.baseOutfitId+'_e' || ids.has(row.id))
      report(path+'.id','must identify one unique canonical Elite design');
    ids.add(row.id);
    if (row.art!=='outfit-art/'+row.id+'.webp') report(path+'.art','must name the canonical Elite artwork');
    if (row.signature?.id!==row.id || typeof row.signature?.text!=='string' || !row.signature.text.trim() ||
        !Number.isFinite(row.signature?.cooldownSeconds) || row.signature.cooldownSeconds<=0 || row.signature.cooldownSeconds>180)
      report(path+'.signature','must contain a canonical identity, description and bounded positive cooldown');
    const instance=eliteInstanceForBase(row.baseOutfitId,'validate-elite-contract');
    if (eliteDesignOfItem(instance)?.id!==row.id) report(path+'.baseOutfitId','does not resolve to its real fitting outfit or auxiliary');
    if (row.kind==='hardware' && !instance?.outfitId) report(path+'.baseOutfitId','must resolve a hardware fit');
  }
  return findings;
}
