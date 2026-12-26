// Service fits follow from the personal permit a story scene grants. There is no separate "earned" record:
//   mage-service-fit   <- haven authorization   <- 2.1 The Geometry of Shadows (letting the ship forget Elric's road) or A kindness without an audience
//   vorlon-service-fit <- Vorlon compact        <- the compact scene "Who are you?" (Kosh, Blue Sector, Babylon 5)
//   shadow-service-fit <- Shadow compact        <- the compact scene "What do you want?" (Morden, Zócalo bar, Babylon 5)
// Haven is stored as account.patrons.haven===true; the two compacts as account.patrons.compact (exclusive).
const fits=Object.freeze({
  'mage-service-fit':{permit:'haven',permitName:'technomage haven authorization',missionId:'ch2-geometry',mission:'2.1 · The Geometry of Shadows',where:'Babylon 5',how:'Let your ship forget Elric’s road in'},
  'vorlon-service-fit':{permit:'vorlon',permitName:'Vorlon compact',missionId:'compact-vorlon',mission:'Who are you?',where:'the Blue Sector, Babylon 5',how:'Sign the compact in'},
  'shadow-service-fit':{permit:'shadow',permitName:'Shadow compact',missionId:'compact-shadow',mission:'What do you want?',where:'the Zócalo, Babylon 5',how:'Sign the compact in'}
});
export const serviceFitIds=Object.freeze(Object.keys(fits));
export const serviceFitSource=fit=>fits[fit];
export function serviceFitEarned(account,fit){
  const source=fits[fit];if(!source)return false;
  const patrons=account?.patrons;
  return source.permit==='haven'?patrons?.haven===true:patrons?.compact===source.permit;
}
// One sentence for any screen or receipt that has to say why a service fit is closed.
export const serviceFitRequirement=fit=>{
  const source=fits[fit];
  return source?'Requires the '+source.permitName+'. '+source.how+' "'+source.mission+'" ('+source.where+').':'This fit is not available.';
};
