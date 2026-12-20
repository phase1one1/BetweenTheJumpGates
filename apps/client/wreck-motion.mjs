// Sample from the server event clock so missed frames cannot change the
// separation. The first vent is fast, then the pieces retain a ballistic drift.
export const wreckTravel=age=>.37*age+.7*(1-Math.exp(-.9*age));

// A short flare followed by a longer fall, confined to the failing section.
export function compartmentFlare(age,ignition){
  const t=age-ignition;
  return t>0&&t<1?Math.min(1,t*12)*(1-t)**2:0;
}

// Only private copies of hull materials reach here. As the plate cools,
// blue and green fall faster than red and the ship's own lights die away.
export function coolSection(materials,heat,char,fade){
  const green=heat*heat*.54,blue=green*heat*.52,lights=char*char;
  for(const {m,diffuse,emissive,alpha} of materials){
    if(diffuse)(m.diffuseColor??m.albedoColor).copyFrom(diffuse).scaleInPlace(char);
    if(emissive){
      m.emissiveColor.copyFrom(emissive).scaleInPlace(lights);
      m.emissiveColor.r+=heat;m.emissiveColor.g+=green;m.emissiveColor.b+=blue;
    }
    m.alpha=alpha*fade;
  }
}
