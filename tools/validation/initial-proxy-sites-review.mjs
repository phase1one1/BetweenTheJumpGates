// Specification §32.5 review fixture; this does not set or authorize world state.
export const candidateSites=Object.freeze([
  Object.freeze({key:15,id:'crestfall_estate',name:'Gamma Pavonis'}),
  Object.freeze({key:16,id:'silaris_foundry',name:'Capella'}),
  Object.freeze({key:21,id:'gthar_approach',name:"Quadrant 14"}),
  Object.freeze({key:31,id:'thorn_pass',name:"D'Grn"}),
  Object.freeze({key:25,id:'teshar_gate',name:'Psi Draconis'}),
  Object.freeze({key:24,id:'luminous_reach',name:'Sigma Draconis'}),
  Object.freeze({key:8,id:'carthage_reach',name:'Orion'}),
]);
export function validateProxySiteReferences(systems) {
  if(!Array.isArray(systems)) throw new TypeError('Expected system records');
  for(const site of candidateSites){
    const matching=systems.filter(s=>s && s.key===site.key);
    const matchingIds=systems.filter(s=>s && s.id===site.id);
    if(matching.length!==1 || matchingIds.length!==1 || matching[0].id!==site.id || matching[0].name!==site.name) throw new Error(`Invalid proxy site reference: ${site.id}`);
  }
  return true;
}
