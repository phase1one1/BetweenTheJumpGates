// The data side of overdrive (owner 2026-11-29), free of sim imports so the fit evaluator, the cards and the client can all read it.
// The rules are in overdrive.mjs.

/** Overdrive profile of a hull's stock drive; a drive outfit carries its own `overdrive` in outfit-catalog.json. */
export const stockOverdrive=Object.freeze({speed:.45,thrust:.30,drain:40});

/** The card line of a profile, for example "Overdrive +40% speed · +25% thrust · 35 energy/s". */
export function overdriveText(profile=stockOverdrive){
  const percent=value=>Math.round(value*100);
  return 'Overdrive +'+percent(profile.speed)+'% speed · +'+percent(profile.thrust)+'% thrust · '+profile.drain+' energy/s';
}
