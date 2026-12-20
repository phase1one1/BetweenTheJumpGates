// Native culture identifies a system's people and origins; live authority identifies
// the government whose forces and public offices control it at this campaign moment.
import {activeBelligerents} from './faction-war.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import belligerentRules from '../../content/systems/belligerents.json' with {type:'json'};

export function occupationAuthorities(systemId){
  const culture=systemProfiles[systemId]?.culture;
  return belligerentRules.rows.filter(row=>row.kind==='occupation' && (Array.isArray(row.b)?row.b:[row.b]).includes(culture)).map(row=>row.a);
}

export function resolveSystemAuthority(systemId,{year=2258,flags={},belligerents}={}){
  const nativeCulture=systemProfiles[systemId]?.culture ?? null;
  const rows=belligerents ?? activeBelligerents(year,flags);
  const occupation=rows.find(row=>row.kind==='occupation' && row.b.includes(nativeCulture));
  return {
    systemId,
    nativeCulture,
    authorityFaction:occupation?.a ?? nativeCulture,
    occupation:occupation ? {id:occupation.id,authority:occupation.a,subject:nativeCulture} : null
  };
}
