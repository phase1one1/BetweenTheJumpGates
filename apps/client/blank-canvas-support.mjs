// For tests that run the real builders without rasterising what they paint: every canvas is blank, and drawing on it does nothing.
export function blankCanvases(t,engine){
  const canvas=(width=1,height=1)=>{
    const box={width,height},blank=(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),gradient={addColorStop(){}};
    const context=new Proxy({canvas:box,createImageData:blank,getImageData:(x,y,w,h)=>blank(w,h),createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
      createPattern:()=>({setTransform(){}}),measureText:()=>({width:1})},{get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>{target[key]=value;return true;}});
    box.getContext=()=>context;
    return box;
  };
  engine.createCanvas=canvas;
  const before=globalThis.document;
  globalThis.document={createElement:()=>canvas(),addEventListener(){},removeEventListener(){}};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
}
