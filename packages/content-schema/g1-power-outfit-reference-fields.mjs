// Review helper only: input is bounded ordinary JSON, validated against the
// applicable draft v0 schema, and unchanged through extraction. No resolution.
export function g1PowerOutfitReferenceFields(record){
  if(record.recordType!=='reactor'&&record.recordType!=='drive')throw new TypeError('Expected draft reactor or drive');
  return [{path:'/assetId',id:record.assetId,category:'asset'}];
}
