// Mission skies: a node may dress a system's sky for its members (node field `sky:'<name>'`), so a scene can stand at a place the system
// holds but the usual view does not show. Pictures only: every body keeps its position, size, gravity shell and shadow.
// Each entry names the system and the painted look of its bodies (apps/client/gas-giant.js).
export const missionSkies=Object.freeze({
  // The Io transfer point as the series shows it: Jupiter fills the sky, with Io beside it and Europa far off.
  io:Object.freeze({systemId:'sol',bodies:Object.freeze({earth:'jupiter',luna:'io',mars:'europa'})}),
});
/** The sky name the pilot's own runs ask for in this system, or null. `missions` is the mission view of a snapshot. */
export function missionSkyName(missions,systemId){
  for(const row of [missions?.active,...missions?.activeRuns??[]])
    if(row?.sky&&row.joined!==false&&Object.hasOwn(missionSkies,row.sky)&&missionSkies[row.sky].systemId===systemId)return row.sky;
  return null;
}
