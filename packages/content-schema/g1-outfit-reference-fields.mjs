// Draft review helper. Input must be bounded ordinary JSON, validated against
// the matching outfit-candidate schema and unchanged after validation.
// It does not perform validation, resolution, authorization or a pack commit.
export function g1OutfitReferenceFields(outfit){
  if(outfit.kind==='utility')return [{path:'/assetId',id:outfit.assetId,category:'asset'}];
  if(outfit.kind==='fixed_weapon')return [{path:'/assetId',id:outfit.assetId,category:'asset'},{path:'/weaponId',id:outfit.weaponId,category:'weapon'}];
  throw new TypeError('Unsupported draft outfit kind');
}
