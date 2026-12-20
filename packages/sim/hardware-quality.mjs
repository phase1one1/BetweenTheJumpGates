export function qualityGrades(base,source=base) {
  if(!base.quality || base.permit)return [];
  const {property,label:statLabel,unit:statUnit,rareBonuses,uniqueBonus,uniqueName}=base.quality;
  const baseStat=source[property];
  if(!Number.isFinite(baseStat) || !Array.isArray(rareBonuses) || rareBonuses.length!==3 ||
    rareBonuses.some(b=>!Number.isFinite(b) || b<=0) || !(uniqueBonus>Math.max(...rareBonuses)) || !uniqueName)
    throw new Error('Invalid quality ratings for '+base.id);
  return [0,...rareBonuses,uniqueBonus].map((bonus,index)=>{
    const rarity=index===4?'Unique':index?'Rare':'Regular';
    const stat=Number((baseStat+bonus).toFixed(3));
    return {...base,id:base.id+(index===4?'_u':index?'_r'+index:''),
      baseName:base.name,baseOutfitId:base.id,name:index===4?uniqueName:base.name,rarity,tier:rarity,qualityIndex:index,
      stat,statLabel,statUnit,baseStat,signatureBonus:index===4?bonus:0,rolledBonus:index>0 && index<4?bonus:0,property,[property]:stat};
  });
}
