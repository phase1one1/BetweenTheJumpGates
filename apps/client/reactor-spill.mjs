// The existing pooled discharge light also carries a reactor flash.
// Keep its radius and lifetime bounded, and honor the low-effects preset.
export function reactorSpillPlan(radius,distance,quality='high',out={}){
  if(quality==='low'||!Number.isFinite(radius)||!(radius>0)||!Number.isFinite(distance)||distance<0)return null;
  const range=Math.max(45,Math.min(650,radius*1.15));
  if(distance>=7000)return null;
  // Range describes the blast's neighbours. An observer kilometres away can
  // still see those hulls catch light, with a shorter, dimmer distant flash.
  const far=Math.min(1,Math.max(0,(distance-range-350)/450));
  const fall=Math.max(1/(1+distance/(range*1.4)),far*.30)*Math.min(1,(7000-distance)/1000);
  out.range=range;out.peak=(quality==='medium'?4.2:6)*fall;
  out.seconds=(.44+.41*Math.min(1,radius/500))*(1-far*.4);return out;
}
