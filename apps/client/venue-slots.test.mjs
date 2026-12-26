// Social areas v2 art: slot table, portrait resolution and overflow order, against the real venues, the real canon registry and the
// portrait files that ship in apps/client/social/v2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {DEFAULT_SLOTS, VENUE_SLOTS, CALM_LEFT, headWidth, headPoint, markerPoint, layoutVenue, portraitSlug, portraitWidth, resolvePortrait, slotsFor} from './venue-slots.mjs';

const root = new URL('./social/v2/', import.meta.url);
const files = dir => readdirSync(new URL(dir, root));
const backgrounds = new Map(files('backgrounds/').filter(name => name.endsWith('.jpg')).map(name => [name.slice(0, -4), '/bg/' + name]));
const portraitIds = files('portraits/').filter(name => name.endsWith('.webp')).map(name => name.slice(0, -5));
const portraits = new Map(portraitIds.map(id => [id, '/p/' + id + '.webp']));
const batch1 = ['station', 'harbor', 'surface', 'copper_exchange-port', 'valens_passage-port'];
const venues = Object.values(socialVenues).filter(venue => batch1.includes(venue.artId));
const canonRegistry = JSON.parse(readFileSync(new URL('../../content/consequences/canon-speakers.json', import.meta.url), 'utf8'));
const canonYears = new Map((canonRegistry.speakers ?? canonRegistry.entries ?? Object.values(canonRegistry).find(Array.isArray)).map(row => [row.id, row.years]));

test('every batch-1 venue has a background and a slot row', () => {
  assert.equal(venues.length, batch1.length);
  for (const artId of batch1) {
    assert.ok(backgrounds.has(artId), artId + ' background');
    assert.ok(VENUE_SLOTS[artId], artId + ' slots');
  }
});

// Portraits still to be generated (art is the last phase). Until then the contact is reachable from the venue roster, not as a figure.
const portraitPending = new Set(['Marcus Cole']); // todo: canon-marcus-2260.webp for the chapter 3 Ranger side arc (2026-12-11)
test('every contact of a batch-1 venue resolves to an existing portrait file', () => {
  for (const venue of venues) for (const contact of venue.contacts) {
    if (portraitPending.has(contact.name)) continue;
    // The first year the contact can be present: the registry's, else any year.
    const year = canonYears.get(contact.canon)?.from ?? 2258;
    const id = resolvePortrait(contact, year, new Set(portraitIds));
    assert.ok(id && portraits.has(id), contact.name + ' in ' + venue.artId + ' has no portrait');
  }
});

test('portrait ids: originals are name slugs and canon characters carry their era', () => {
  assert.equal(portraitSlug('Ta’Ren'), 'ta-ren');
  assert.equal(portraitSlug('Ves’Tara'), 'ves-tara');
  const ivanova = {name: 'Susan Ivanova', canon: 'ivanova'};
  assert.equal(resolvePortrait(ivanova, 2258, new Set(portraitIds)), 'canon-ivanova-2258');
  assert.equal(resolvePortrait(ivanova, 2261, new Set(portraitIds)), 'canon-ivanova-2260', 'the latest era not after the year');
  const garibaldi = {name: 'Michael Garibaldi', canon: 'garibaldi'};
  assert.equal(resolvePortrait(garibaldi, 2258, new Set(portraitIds)), 'canon-garibaldi-2258');
  assert.equal(resolvePortrait(garibaldi, 2262, new Set(portraitIds)), 'canon-garibaldi-2261');
  const rusk = {name: 'Tomas Rusk'};
  assert.equal(resolvePortrait(rusk, 2258, new Set(portraitIds)), 'tomas-rusk-2258');
  assert.equal(resolvePortrait(rusk, 2258, new Set(['tomas-rusk-2261'])), 'tomas-rusk-2261', 'every era later: the earliest');
  assert.equal(resolvePortrait(rusk, 2262, new Set(portraitIds)), 'tomas-rusk-2261');
  assert.equal(resolvePortrait({name: 'Nobody Here'}, 2258, new Set(portraitIds)), undefined);
});

test('era choice with several looks: the latest not after the year, else the earliest', () => {
  const looks = new Set(['canon-garibaldi-2258', 'canon-garibaldi-2261', 'canon-ivanova-2258', 'canon-ivanova-2260', 'tomas-rusk', 'tomas-rusk-2261']);
  const garibaldi = {name: 'Michael Garibaldi', canon: 'garibaldi'};
  assert.equal(resolvePortrait(garibaldi, 2260, looks), 'canon-garibaldi-2258');
  assert.equal(resolvePortrait(garibaldi, 2261, looks), 'canon-garibaldi-2261');
  assert.equal(resolvePortrait(garibaldi, 2262, looks), 'canon-garibaldi-2261');
  assert.equal(resolvePortrait({name: 'Susan Ivanova', canon: 'ivanova'}, 2259, looks), 'canon-ivanova-2258');
  assert.equal(resolvePortrait({name: 'Susan Ivanova', canon: 'ivanova'}, 2261, looks), 'canon-ivanova-2260');
  assert.equal(resolvePortrait({name: 'Tomas Rusk'}, 2260, looks), 'tomas-rusk', 'the older look before 2261');
  assert.equal(resolvePortrait({name: 'Tomas Rusk'}, 2261, looks), 'tomas-rusk-2261');
});

const zocalo = socialVenues.station;
const cast = names => names.map(name => zocalo.contacts.find(contact => contact.name === name));
const layout = (names, extra = {}) => layoutVenue({artId: 'station', cast: cast(names), year: 2259, backgrounds, portraits, ...extra});

test('a venue without v2 art keeps the v1 plate', () => {
  const other = Object.values(socialVenues).find(venue => !backgrounds.has(venue.artId));
  assert.ok(other, 'some venue has no v2 art yet');
  assert.deepEqual(layoutVenue({artId: other.artId, cast: other.contacts, year: 2259, backgrounds, portraits}), {v2: false});
  assert.deepEqual(slotsFor('nowhere'), DEFAULT_SLOTS);
});

test('people stand in slots in cast order, the regular in slot 1', () => {
  const room = layout(['Daro Sek', 'Sera Imani', 'Susan Ivanova']);
  assert.equal(room.v2, true);
  assert.deepEqual(room.figures.map(person => person.contact.name), ['Sera Imani', 'Daro Sek', 'Susan Ivanova']);
  assert.deepEqual(room.figures.map(person => person.slot), VENUE_SLOTS.station.slice(0, 3));
  assert.equal(room.figures[2].portraitId, 'canon-ivanova-2258');
});

test('more people than slots: the regular, the canon character and the offer giver stay; the rest are roster only', () => {
  const names = ['Sera Imani', 'Daro Sek', 'Mara Venn', 'Ta’Ren', 'Shaal', 'Susan Ivanova', 'Leth Oran'];
  const room = layout(names, {offerNames: ['Shaal']});
  const standing = room.figures.map(person => person.contact.name);
  assert.equal(standing.length, 4);
  assert.equal(standing[0], 'Sera Imani');
  // Regular, canon and offer giver are chosen first; the next in cast order fills the last place. They stand in cast order.
  assert.deepEqual(standing, ['Sera Imani', 'Daro Sek', 'Shaal', 'Susan Ivanova']);
  assert.equal(room.people.length, names.length, 'everyone with a portrait is still reachable');
  assert.equal(room.people.filter(person => !person.slot).length, 3);
  // Without an offer the next in cast order stands instead.
  const plain = layout(names).figures.map(person => person.contact.name);
  assert.deepEqual(plain, ['Sera Imani', 'Daro Sek', 'Mara Venn', 'Susan Ivanova']);
});

test('a person with no portrait gets no figure and takes no slot', () => {
  const ghost = {name: 'Nobody Here', role: 'x', regular: false};
  const room = layoutVenue({artId: 'station', cast: [...cast(['Sera Imani']), ghost, ...cast(['Daro Sek'])], year: 2258, backgrounds, portraits});
  assert.deepEqual(room.figures.map(person => person.contact.name), ['Sera Imani', 'Daro Sek']);
  assert.equal(room.figures[1].slot, VENUE_SLOTS.station[1]);
  assert.ok(!room.people.some(person => person.contact === ghost));
});

test('slots: front faces never crowd each other and stay clear of the calm left of the frame', () => {
  for (const [artId, slots] of Object.entries({...VENUE_SLOTS, default: DEFAULT_SLOTS})) {
    const front = slots.filter(slot => !slot.rear);
    for (let i = 0; i < front.length; i++) {
      assert.ok(front[i].x - headWidth(front[i]) / 2 >= CALM_LEFT, artId + ' slot ' + (i + 1) + ' stands under the UI space');
      assert.ok(front[i].x + portraitWidth(front[i]) / 2 <= 1, artId + ' slot ' + (i + 1) + ' leaves the frame');
      for (let j = i + 1; j < front.length; j++) {
        const gap = Math.abs(front[i].x - front[j].x);
        assert.ok(gap >= Math.max(headWidth(front[i]), headWidth(front[j])), artId + ' slots ' + (i + 1) + '/' + (j + 1) + ' put faces too close');
      }
    }
    for (const slot of slots) {
      assert.ok(slot.bottom - slot.h >= 0, artId + ' head cut at the top');
      assert.ok(slot.bottom <= 1);
      const [, y] = headPoint(slot);
      assert.ok(y > slot.bottom - slot.h && y < slot.bottom);
    }
    // A rear slot is smaller and higher than the front ones.
    for (const slot of slots.filter(entry => entry.rear)) assert.ok(slot.h < front[0].h && slot.bottom < front[0].bottom);
    // A rear figure's face is not covered by a front figure's body: no front slot lies within the rear head's width.
    for (const slot of slots.filter(entry => entry.rear)) for (const other of front) {
      assert.ok(Math.abs(slot.x - other.x) >= (headWidth(slot) + headWidth(other)) / 2, artId + ' rear face behind a front face');
    }
  }
});

test('a v2 name marker sits above the head, never on the face', () => {
  for (const [artId, slots] of [...Object.entries(VENUE_SLOTS), ['default', DEFAULT_SLOTS]]) for (const slot of slots) {
    const [, y] = markerPoint(slot), headTop = slot.bottom - slot.h + 0.06 * slot.h;
    assert.ok(y < headTop, artId + ' marker below the head top');
    assert.ok(y > 0.05, artId + ' marker off the top of the frame');
  }
});
