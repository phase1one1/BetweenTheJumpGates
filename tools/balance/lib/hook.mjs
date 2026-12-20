// Instrumenting the real playFlown/flyPath from the outside (no edits to packages/sim). A region is a Map of worlds created inside playFlown, so
// while `watchRegion` runs, Map.prototype.set is wrapped just long enough to notice each sim world as it is registered (a Map value with a
// `pilots` Map and a numeric `tick`), and that world's `tick` counter becomes an accessor: every tick of a world calls `onTick(region, world)`.
// Nothing about the simulation changes; the accessor only reports. Runs are synchronous, so one hook is active at a time.
export function watchRegion(onTick,fn){
  const original=Map.prototype.set,regions=new WeakSet();
  Map.prototype.set=function(key,value){
    const result=original.call(this,key,value);
    if(value&&typeof value==='object'&&value.pilots instanceof Map&&typeof value.tick==='number'&&!value.__balanceHooked){
      const region=this;let tick=value.tick;
      Object.defineProperty(value,'__balanceHooked',{value:true,enumerable:false});
      Object.defineProperty(value,'tick',{configurable:true,enumerable:true,get:()=>tick,set(next){tick=next;onTick(region,value);}});
      regions.add(region);
    }
    return result;
  };
  try{return fn();}finally{Map.prototype.set=original;}
}
