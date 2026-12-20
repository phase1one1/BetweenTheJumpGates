export function retrofitCapacity(fit,option) {
  const resultingKg=fit.massKg+option.massKg;
  return {resultingKg,capacityKg:fit.hull.outfitMassKg,overKg:Math.max(0,resultingKg-fit.hull.outfitMassKg)};
}

export function retrofitPrice(option,testMode=false) {
  return testMode?0:option.price;
}
