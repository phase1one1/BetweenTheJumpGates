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
export function coolSection(materials,heat,char,fade,lights=char*char){
  const green=heat*heat*.54,blue=green*heat*.52;
  for(const {m,diffuse,emissive,alpha} of materials){
    if(diffuse)(m.diffuseColor??m.albedoColor).copyFrom(diffuse).scaleInPlace(char);
    if(emissive){
      m.emissiveColor.copyFrom(emissive).scaleInPlace(lights);
      m.emissiveColor.r+=heat;m.emissiveColor.g+=green;m.emissiveColor.b+=blue;
    }
    m.alpha=alpha*fade;
  }
}

// Lasting wreckage (High quality): how long the sections of a capital ship
// drift, when they thin out, and how their tumble settles after the breakup.
export const WRECK_LIFE=80,WRECK_REACH=4500,WRECK_RETIRE_S=3;
const share=v=>Math.max(0,Math.min(1,v));
// The sections separate as fast as ever, then coast slowly enough that the wreck still reads as one ship a minute later.
export const wreckCoast=age=>age<9?wreckTravel(age):wreckTravel(9)+.37*(.35*(age-9)+.65*4*(1-Math.exp(-(age-9)/4)));
// Fast in the blast, then a slow roll. Continuous in angle and rate.
export const wreckTumble=age=>age<4?age:4+.3*(age-4)+.7*3*(1-Math.exp(-(age-4)/3));
/** Opacity of one section: thin near the viewer, gone inside it, and faded at the end of its life, when retired or when far away. */
export function wreckPresence({age,distance,reach,retiredAt=Infinity}){
  const near=share((distance-reach*1.05)/(reach*.8));
  return Math.min(near*near*(3-2*near),share((WRECK_LIFE-age)/8),1-share((age-retiredAt)/WRECK_RETIRE_S),share((WRECK_REACH-distance)/700));
}

// At most `limit` lasting wrecks. A new death retires the oldest one that has settled; with none to retire it burns out as usual.
export function createWreckBudget(limit=3){
  const live=[];
  let lastFrame;
  return {
    // Cutting a hull into sections is the slow step. The sections of every dying ship take turns, one a frame, during the warning.
    turn(frame){if(frame===lastFrame)return false;lastFrame=frame;return true;},
    admit(){
      const standing=live.filter(w=>w.retiredAt===Infinity);
      if(standing.length>=limit){
        const old=standing.find(w=>w.age>12);
        if(!old)return null;
        old.retiredAt=old.age;
      }
      const wreck={age:-3,retiredAt:Infinity,release(){const i=live.indexOf(wreck);if(i>=0)live.splice(i,1);}};
      live.push(wreck);
      return wreck;
    },
    get size(){return live.length;},
  };
}
