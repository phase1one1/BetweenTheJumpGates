// Public standing is per pilot. Temporary allegiance, legal heat and the navy
// actually on duty are resolved by the encounter, not stored as extra points.
export const thresholds=Object.freeze({distinguished:90,ally:75,trusted:40,friendly:15,suspicious:-15,hostile:-30,enemy:-60,publicEnemy:-90});
// The full name of each faction a pilot has standing with.
export const factionNames=Object.freeze({earth:'Earth Alliance',narn:'Narn Regime',centauri:'Centauri Republic',minbari:'Minbari Federation',drazi:'Drazi Freehold',ranger:'Rangers',civilian:'Civilian traders'});
export const publicEnemy=value=>Number.isFinite(value)&&value<=thresholds.publicEnemy;
// Prestige labels refine the existing ally and enemy bands without changing their mechanics.
export const standingTitle=value=>value>=100?'honored':value>=thresholds.distinguished?'distinguished':publicEnemy(value)?'public enemy':standingBand(value);
export const standingOf=(account,faction)=>{
  const n=account?.missionStanding?.[faction];
  return Number.isFinite(n)?Math.max(-100,Math.min(100,n)):0;
};
export function standingBand(value){
  if(value>=thresholds.ally)return 'ally';
  if(value>=thresholds.trusted)return 'trusted';
  if(value>=thresholds.friendly)return 'friendly';
  if(value<=thresholds.enemy)return 'enemy';
  if(value<=thresholds.hostile)return 'hostile';
  if(value<=thresholds.suspicious)return 'suspicious';
  return 'neutral';
}
