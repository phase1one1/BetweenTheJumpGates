// Mass expansion (owner request 2026-11-27): a hold converter gives up cargo hold units for fitting mass capacity.
// One hold unit is a standard shipping unit of about 200 kg of bulk goods (the goods in content/systems/commodities.json
// run 35 to 310 kg per unit, machine spares and coolant take two units). A conversion keeps only 55 percent of that mass as
// fitting capacity, so giving up cargo is never a free swap: 5 units become 550 kg, not 1,000 kg.
export const holdUnitKg=200;
export const holdConversionEfficiency=0.55;
export const fittingKgPerHoldUnit=holdUnitKg*holdConversionEfficiency;
/** Fitting mass capacity (kg) gained by converting this many hold units. */
export const holdConversionGain=units=>Math.round(units*fittingKgPerHoldUnit);
/** The hull as the fit sees it: the hold shrinks and the fitting capacity grows. `base*` records the unconverted figures. */
export function convertedHull(hull,units,gain=holdConversionGain(units)){
  if(!(units>0))return hull;
  return {...hull,cargoCrates:hull.cargoCrates-units,outfitMassKg:hull.outfitMassKg+gain,
    convertedHoldUnits:units,baseCargoCrates:hull.cargoCrates,baseOutfitMassKg:hull.outfitMassKg};
}
