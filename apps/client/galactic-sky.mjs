// Basis for the baked panorama. The galactic centre is left of and above
// the forward axis, with the plane climbing towards the right. For the reviewed
// 1280×720 view, focal length f = 360/tan(.44). The third column is the unit
// vector towards pixel (320,165), or normalize([-320,195,f]). The second is
// the plane normal normalize([-.416,1,-(.416*320+195)/f]) for an ascending
// slope of .416. Their cross product (normal × centre) is the first column.
export function galacticDirection(u,v){
  const longitude=(u-.5)*Math.PI*2,latitude=(.5-v)*Math.PI/4;
  const x=Math.sin(longitude)*Math.cos(latitude),y=Math.sin(latitude),z=Math.cos(longitude)*Math.cos(latitude);
  return [
    x*0.855149197-y*0.357088191-z*0.375776362,
    x*0.459063428+y*0.858385074+z*0.228988721,
    x*0.240791652-y*0.368324706+z*0.897973436,
  ];
}
