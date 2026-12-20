// Draft source-path helper: bounded ordinary JSON must already satisfy the
// applicable hull schema and remain unchanged until extraction. No resolution,
// authorization, immutable-pack binding or general object safety is provided.
export function g1HullReferenceFields(hull){
  if(hull.recordType!=='hull')throw new TypeError('Expected draft hull');
  return [
    {path:'/factionId',id:hull.factionId,category:'faction'},
    {path:'/assetId',id:hull.assetId,category:'asset'},
    {path:'/collisionId',id:hull.collisionId,category:'collision'},
    {path:'/defaultLoadoutId',id:hull.defaultLoadoutId,category:'loadout'},
    ...hull.acquisition.licenseIds.map((id,index)=>({path:`/acquisition/licenseIds/${index}`,id,category:'license'})),
  ];
}
