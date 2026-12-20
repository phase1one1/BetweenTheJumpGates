// The contextual X key must match the nearby action advertised on the HUD.
// A selected prize can remain selected far beyond boarding range.
// An explicitly plotted, reachable port or signal remains intentional. Otherwise
// the gate is the default action throughout its activation envelope, even if
// the navigation destination is another, out-of-range object.
export function nearbyInteractionSite(sites,destination,contactable,gateUsable=true){
  const available=sites.filter(contactable);
  const selected=available.find(site=>site.id===destination?.id);
  if(selected && selected.kind!=='gate')return selected;
  const gate=available.find(site=>site.kind==='gate');
  if(gate && gateUsable)return gate;
  return available.find(site=>site.kind!=='gate') ?? gate;
}

export function siteOwnsInteraction(site,shown){
  return Boolean(shown&&site&&['gate','port'].includes(site.kind));
}

export function flightInteraction(site,shown,boardingTarget){
  if(siteOwnsInteraction(site,shown))return site.kind==='gate'?'gate':'site';
  return boardingTarget?'boarding':'site';
}

export function boardingReviewLabel(siteOwnsKey){
  return 'Review boarding'+(siteOwnsKey?'':' · X');
}
