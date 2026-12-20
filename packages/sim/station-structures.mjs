// Station-local metres before the orbital model scale. The collision shell
// and renderer follow the same promenade centerline and crystalline ribs.
export const promenade={radius:57,thickness:6,depth:9,z:62,segments:32};
export const hasPromenade=culture=>['earth','neutral','frontier','league'].includes(culture);

// [radius, elevation, sweep angle, radial half-depth, tangential half-width]
// Each blade rises from a common keel, opens around an atrium, then tapers.
const crystalSections=[
  [7,-58,0,4,2],[26,-41,.04,9,6],[64,-12,.13,13,10],
  [83,22,.27,12,11],[80,53,.42,9,9],[62,80,.55,6,5],[39,105,.63,.7,.6],
];
export function diplomaticBlades(){
  return [0,1,2].map(i=>crystalSections.map(([r,y,sweep,depth,width])=>{
    const angle=i*Math.PI*2/3+sweep;
    return {x:r*Math.cos(angle),y,z:r*Math.sin(angle),angle,depth,width};
  }));
}
