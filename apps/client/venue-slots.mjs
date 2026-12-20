// Social areas v2 art (docs/plans/social-art-plan.md sections 2, 5, 6): where the people present stand in a venue, and which cut-out
// portrait is theirs. Pure presentation data and rules, so the port desk and the tests share them. Not sim content.
//
// A slot is {x, bottom, h}, fractions of the 16:9 background: the portrait's centre line, its bottom edge and its height. A rear slot
// is smaller and higher for depth. Slot 1 is the venue regular. The name marker sits at the slot's head point.

const FRONT = (x) => ({x, bottom: 1, h: 0.68});
const REAR = (x) => ({x, bottom: 0.96, h: 0.58, rear: true});

export const DEFAULT_SLOTS = [FRONT(0.48), FRONT(0.66), FRONT(0.84)];

// Keyed by the venue's artId. Every other venue (once it has a background) uses DEFAULT_SLOTS.
export const VENUE_SLOTS = {
  station: [FRONT(0.34), FRONT(0.52), FRONT(0.70), REAR(0.87)],
  harbor: [FRONT(0.40), FRONT(0.58), FRONT(0.76), REAR(0.90)],
  surface: [FRONT(0.45), FRONT(0.64), FRONT(0.82)],
  'copper_exchange-port': [FRONT(0.40), FRONT(0.58), FRONT(0.75), REAR(0.90)],
  'valens_passage-port': [FRONT(0.45), FRONT(0.64), FRONT(0.82)],
};

// The portrait is 2:3 on a 16:9 background: its width as a fraction of the background width is h * 9/16 * 2/3.
export const portraitWidth = (slot) => slot.h * 0.375;
// A face is about a third of the portrait's width (shoulders take 55-65 %).
export const headWidth = (slot) => portraitWidth(slot) * 0.35;
// The left of the frame stays calm for the UI (plan section 4).
export const CALM_LEFT = 0.22;

export const slotsFor = (artId) => VENUE_SLOTS[artId] ?? DEFAULT_SLOTS;
// Where the name marker (and the banner focus) sits: the head point.
export const headPoint = (slot) => [slot.x, slot.bottom - slot.h + 0.1];
// Where a v2 figure's name marker sits: just above the portrait's top edge (the head top is about 6 % down the portrait), with the label
// above the dot, so neither covers the face (owner review 2026-12-06: a marker on the head point sat over the eyes and mouth).
export const markerPoint = (slot) => [slot.x, slot.bottom - slot.h + 0.01];

// 'Ta’Ren' -> 'ta-ren'. Lowercase ASCII only.
export function portraitSlug(name) {
  return String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// The portrait id for one contact in a game year. `available` is the set of portrait ids that exist. An original is its name slug
// and a canon character is `canon-<speakerId>`; each may carry several looks, `<id>-<era>` (the first year that look applies), and
// the bare id counts as the look before every era. Use the latest look not after the year; if every look is later, the earliest.
export function resolvePortrait(contact, year, available) {
  const base = contact.canon ? 'canon-' + contact.canon : portraitSlug(contact.name);
  const looks = [];
  for (const id of available) {
    if (id === base) looks.push({id, era: 0});
    else if (id.startsWith(base + '-') && /^\d{4}$/.test(id.slice(base.length + 1))) looks.push({id, era: Number(id.slice(base.length + 1))});
  }
  if (!looks.length) return undefined;
  looks.sort((a, b) => a.era - b.era);
  const current = looks.filter((look) => look.era <= year);
  return (current.length ? current.at(-1) : looks[0]).id;
}

// Who is shown, and where. `cast` is venueCast()'s list (the regular first or among them), `offerNames` the people linked to the
// active offer. With no v2 background for the venue the answer is {v2:false} and the caller keeps today's plate and markers.
// Otherwise {v2:true, background, people, figures}: `people` is everyone with a portrait (the conversation view shows it),
// `figures` the ones who stand in a slot. More people than slots: the regular stays, then the canon character, then the person linked
// to the offer, then the rest in cast order; the others are reachable only from the roster. Nobody without a portrait gets a figure.
export function layoutVenue({artId, cast, year = 2258, backgrounds, portraits, offerNames = []}) {
  const background = backgrounds?.get?.(artId);
  if (!background) return {v2: false};
  const available = new Set(portraits.keys());
  const people = [];
  for (const contact of cast) {
    const portraitId = resolvePortrait(contact, year, available);
    if (portraitId) people.push({contact, portraitId, url: portraits.get(portraitId), slot: undefined, index: undefined});
  }
  const slots = slotsFor(artId);
  const linked = new Set(offerNames);
  const rank = ({contact}) => (contact.regular ? 0 : contact.canon ? 1 : linked.has(contact.name) ? 2 : 3);
  // Stable sort: ties keep cast order. The chosen people then stand in cast order, the regular in slot 1.
  const chosen = people.length <= slots.length ? people : [...people].sort((a, b) => rank(a) - rank(b)).slice(0, slots.length);
  const picked = people.filter((person) => chosen.includes(person));
  const standing = [...picked.filter((person) => rank(person) === 0), ...picked.filter((person) => rank(person) !== 0)];
  standing.forEach((person, index) => {
    person.index = index;
    person.slot = slots[index];
  });
  return {v2: true, background, people, figures: standing, slots};
}
