// From where a place is looked at, for the place sheets of a packet: on the line the ship came in on from far, middle and near, then from the
// left, the right and behind, far enough out that all within about a kilometre of it is in the picture once.
const FAR=[['far',6000],['middle',1500],['near',400]],ROUND=[['from the left',Math.PI/2],['from the right',-Math.PI/2],['from behind',Math.PI]],OUT=1100;
const unit=v=>{const size=Math.hypot(...v)||1;return v.map(value=>value/size);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/** `place`: a row of the recording's places.json. Returns [{name,metres,at:{x,y,z,yaw,pitch}}]. */
export function viewsOf(place){
  const {at,from}=place,sites=(place.state?.sites??[]).filter(row=>row.kind==='port'),gap=row=>Math.hypot(row.x-at.x,row.y-at.y,row.z-at.z),site=sites.sort((a,b)=>gap(a)-gap(b))[0];
  // On the ground up is away from the planet. Elsewhere it is the up of the pictures.
  const ground=!!site?.surface&&gap(site)<1000,up=ground&&site.departure?unit(site.departure):[0,1,0],line=unit([from.x-at.x,from.y-at.y,from.z-at.z]);
  const rise=dot(line,up);let flat=line.map((value,i)=>value-rise*up[i]);if(Math.hypot(...flat)<.05)flat=cross(up,Math.abs(up[0])<.9?[1,0,0]:[0,0,1]);flat=unit(flat);
  const side=cross(up,flat),tilt=ground?Math.max(.45,Math.min(.8,Math.asin(rise))):Math.max(-.35,Math.min(.35,Math.asin(rise)));
  const view=(name,metres,way)=>({name,metres,at:{x:at.x+way[0]*metres,y:at.y+way[1]*metres,z:at.z+way[2]*metres,yaw:Math.atan2(-way[0],-way[2]),pitch:Math.asin(Math.max(-1,Math.min(1,-way[1])))}});
  return [...FAR.map(([name,metres])=>view(name,metres,line)),...ROUND.map(([name,turn])=>view(name,OUT,flat.map((value,i)=>(value*Math.cos(turn)+side[i]*Math.sin(turn))*Math.cos(tilt)+up[i]*Math.sin(tilt))))];
}
