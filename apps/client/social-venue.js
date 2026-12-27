import './social-venue.css';
import {headPoint,markerPoint} from './venue-slots.mjs';
import {briefPlateFile,loadArtUrl} from './mission-art-banner.js';
import {createWordBox,wordFor,digitQuestion} from './venue-word-ui.js';
import {createVenueGreetings} from './venue-greeting.mjs';

const visits = new WeakMap();

function append(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function button(parent, label, onClick) {
  const control = append(parent, 'button', label);
  control.type = 'button';
  control.onclick = onClick;
  return control;
}

// `offers` is venueOffers() over the live projection: who wants a word and the one approach card. `renderOffer(root,row)` draws an
// offer with its Accept button (mission-system-ui); `dismiss(id)` is Not now. The venue is built once per visit; every later
// call refreshes the offers in place so the person the player is talking to keeps the conversation.
// `stage` is layoutVenue() (venue-slots.mjs) when the venue has v2 art: the empty background plus cut-out portraits standing in slots.
// Without it the venue keeps its v1 plate and the anchor markers.
// A 3:4 window on a 16:9 picture shows 42% of its width: where to put it so that the person at `x` (0 to 1) is in the middle.
export const sideFocus = x => Math.round(Math.max(0, Math.min(1, (x - 0.211) / 0.578)) * 100);
export const stripFocus = y => Math.round(Math.max(0, Math.min(1, (y - 0.23) / 0.86)) * 100);

export function renderSocialVenue(desk, venue, {art, stage, cast = venue?.contacts, offers, renderOffer, dismiss, ...extra}) {
  if (!venue) return;
  if (!stage?.v2) stage = undefined;
  if (stage) art = stage.background;
  const castKey = cast.map(contact => contact.name).join('|') + (stage ? '#' + stage.people.map(person => person.portraitId + '@' + (person.index ?? '-')).join(',') : '');
  const reasonsOf = list => new Map(list.map(contact => [contact.name, contact.reason]));
  const previous = visits.get(desk);
  if (previous?.id === venue.artId && previous.art === art && previous.castKey === castKey) {
    previous.refresh({offers, renderOffer, dismiss, reasons: reasonsOf(cast), ...extra});
    return;
  }
  // The room is rebuilt when somebody new belongs in it, for example because what you just heard is something they want. The open
  // conversation goes on in the new room: same person, greeting, answer and focus.
  const kept = previous?.id === venue.artId ? previous.keep() : undefined;
  previous?.dispose();
  previous?.view.remove();

  const view = append(desk, 'div');
  view.className = 'social-venue';
  const approachCard = append(view, 'section');
  approachCard.className = 'social-approach';
  approachCard.setAttribute('role', 'region');
  approachCard.setAttribute('aria-live', 'polite');
  approachCard.hidden = true;
  const description = append(view, 'p', venue.description);
  description.className = 'social-description';

  const layout = append(view, 'div');
  layout.className = 'social-layout';
  const scene = append(layout, 'div');
  scene.className = 'social-scene';
  scene.hidden = !art;
  if (art) {
    const image = append(scene, 'img');
    image.alt = '';
    image.src = art;
    image.addEventListener('error', () => { scene.hidden = true; }, {once: true});
  }

  // v2: the open conversation shows the speaker's portrait larger, beside the dialogue (never mirrored).
  let speakerPortrait;
  if (stage) {
    layout.classList.add('social-v2');
    speakerPortrait = append(layout, 'img');
    speakerPortrait.className = 'social-speaker-portrait';
    speakerPortrait.alt = '';
    speakerPortrait.hidden = true;
  }
  // An open offer with a briefing plate: the plate stands in for the venue scene and the standing portrait (3:1, cover) until the offer
  // closes. The late load checks that this plate is still the one wanted.
  const plate = append(layout, 'div');
  plate.className = 'social-plate';
  plate.hidden = true;
  const plateImage = append(plate, 'img');
  plateImage.alt = '';
  // The offer's kicker, title and opening quote sit over the bottom-left of the art (arrangePlated); the rest of the offer is the side sheet.
  const plateText = append(plate, 'div');
  plateText.className = 'social-plate-text';
  const failedPlates = new Set();
  plateImage.addEventListener('error', () => { failedPlates.add(plateFile); setPlate(''); showOffers(); });
  let plateFile = '', plateCard;
  function setPlate(file) {
    if (file === plateFile) return;
    plateFile = file;
    plate.hidden = true;
    layout.classList.remove('social-plated');
    view.classList.remove('social-plated');
    plateImage.removeAttribute('src');
    if (!file) return;
    loadArtUrl(file).then(url => {
      if (plateFile !== file || !url) return;
      plateImage.src = url;
      plate.hidden = false;
      layout.classList.add('social-plated');
      view.classList.add('social-plated');
      arrangePlated();
    });
  }
  // Moves the plated offer's kicker, title and opening onto the art. Runs when the offers are drawn and when the plate arrives.
  function arrangePlated() {
    if (!plateCard?.isConnected || !layout.classList.contains('social-plated')) return;
    const kicker = plateCard.querySelector(':scope > small');
    if (kicker && resident) kicker.textContent += ' · ' + resident.name;
    for (const node of [kicker, plateCard.querySelector(':scope > h3'), plateCard.querySelector(':scope > .mission-opening')]) if (node) plateText.append(node);
  }
  // The person's name and role, on the lower left of the scene while it stands beside the conversation (owner 2026-12-19).
  const nameplate = append(layout, 'div');
  nameplate.className = 'social-nameplate';
  const nameplateName = append(nameplate, 'b');
  const nameplateRole = append(nameplate, 'span');
  const panel = append(layout, 'div');
  panel.className = 'social-panel';
  const roster = append(panel, 'div');
  roster.className = 'social-roster';
  const invitation = append(roster,'small','Select a person to talk');
  invitation.className='social-invitation';
  roster.setAttribute('role', 'group');
  roster.setAttribute('aria-label', 'People in the venue');
  const dialogue = append(panel, 'section');
  dialogue.className = 'social-dialogue';
  dialogue.id = 'social-dialogue';
  dialogue.setAttribute('aria-labelledby', 'social-speaker');
  dialogue.hidden = true;
  const heading = append(dialogue, 'div');
  heading.className = 'social-heading';
  const speaker = append(heading, 'h4');
  speaker.id = 'social-speaker';
  speaker.tabIndex = -1;
  const speakerRole = append(heading, 'span');
  speakerRole.className = 'social-role';
  const close = button(dialogue, 'Leave \u00b7 Esc', dismissConversation);
  close.className = 'social-close';
  close.setAttribute('aria-label', 'Close conversation');
  const offerBox = document.createElement('div');
  offerBox.className = 'social-offers';
  // Everything the person says and everything to ask them (venue-word-ui.js): one speech area, consequence cards, one question list.
  // `greetings` keeps a reaction on screen for the visit; the offers sit between the speech and the questions.
  const wordHost = append(dialogue, 'div');
  wordHost.className = 'social-word-host';
  const greetings = kept?.greetings ?? createVenueGreetings();
  // Small talk heard this visit, by person: `cast` is the room as first built, so its own heard marks go stale.
  const visitHeard = kept?.heard ?? new Map();
  let wordBox;

  let resident, trigger, live = {offers, renderOffer, dismiss, reasons: reasonsOf(cast), ...extra};
  const controls = new Map();

  function refreshControls() {
    for (const [contact, entry] of controls) {
      const expanded = contact === resident;
      for (const control of [entry.rosterButton, entry.marker, entry.figure].filter(Boolean)) control.setAttribute('aria-expanded', String(expanded));
    }
  }

  // "Wants a word" marks, the approach card and the open conversation's offers follow the live projection.
  function showOffers() {
    for (const [contact, entry] of controls) {
      const waiting = wants(contact).length > 0;
      // The reason tag says why this person is here (has work, wants a word, rumours, in town); an offer in hand always shows one.
      const tag = live.reasons?.get(contact.name) ?? (waiting ? 'wants a word' : '');
      for (const control of [entry.rosterButton, entry.marker, entry.figure].filter(Boolean)) control.classList.toggle('wants-word', waiting);
      entry.badge.hidden = !tag;
      entry.badge.textContent = tag;
      if (entry.marker) entry.marker.setAttribute('aria-label', contact.name + (tag ? ', ' + tag : ''));
    }
    const walkUp = live.offers?.approach;
    approachCard.replaceChildren();
    approachCard.hidden = !walkUp;
    if (walkUp) {
      const who = cast.find(contact => contact.name === walkUp.resident);
      append(approachCard, 'strong', walkUp.resident + (who?.role ? ' · ' + who.role : ''));
      append(approachCard, 'p', walkUp.approach === 'broker' ? walkUp.resident + ' has been looking for you.' : walkUp.resident + ' walks up to you.');
      const row = append(approachCard, 'div');
      row.className = 'social-approach-actions';
      const listen = button(row, 'Listen', () => {
        const entry = controls.get(who);
        if (who) select(who, entry?.rosterButton);
      });
      listen.dataset.venueControl = 'listen';
      const later = button(row, 'Not now', () => live.dismiss?.(walkUp.id));
      later.dataset.venueControl = 'not-now';
    }
    offerBox.replaceChildren();
    plateCard = undefined;
    plateText.replaceChildren();
    const plated = resident ? wants(resident).map(row => ({row, file: briefPlateFile(row.id)})).find(entry => entry.file && !failedPlates.has(entry.file)) : undefined;
    setPlate(plated?.file ?? '');
    if (resident) greet();
    if (resident) wordBox?.update(wordFor(live.word, resident.name), conversationExtras());
    // With no offer to read, the room stands beside the conversation at full height (the person in front of it when there is a cut-out).
    layout.classList.toggle('social-split', Boolean(resident && art && !plated && !wants(resident).length));
    if (resident) {
      for (const row of wants(resident)) {
        live.renderOffer?.(offerBox, row);
        if (plated && row === plated.row) plateCard = offerBox.lastElementChild;
        if (!plated) splitOffer(offerBox.lastElementChild);
      }
      arrangePlated();
      // Compact scenes are conversations (owner 2026-11-29): the open scene, then the closing line, drawn inline under the person.
      live.renderConversation?.(offerBox, resident.name);
    }
  }

  // A reaction of the open person to what the pilot has done, also one that has just come up while they talk.
  function wants(row) { return live.offers?.wantsWord.get(row.name) ?? []; }

  // While they have a job to offer they speak of the job; their news keeps until it is answered.
  function greet(opened = false) {
    if (wants(resident).length) return;
    const reaction = greetings.look(resident.name, live.word?.greet?.[resident.name], {opened, answering: Boolean(wordBox?.answering())});
    if (!reaction) return;
    if (!opened) wordBox?.speakUp();
    if (reaction.id) live.wordOrder?.({action: 'wordSeen', reaction: reaction.id});
  }

  // What the open conversation shows besides the word: the person's own topics, the held compact's plain "About the compact" topic (its text
  // and buttons come from the mission UI, built from the live summary) and the greeting the visit keeps on screen.
  function conversationExtras() {
    const row = live.offers?.compactTopics?.get(resident.name);
    return {topics: resident.topics, compact: (row && live.aboutCompact?.(row)) || undefined, greeting: greetings.text(resident.name) ?? (live.employs?.(resident.name) ? undefined : resident.greeting), name: resident.name};
  }

  // Two columns for the open offer: title, Situation, Your job, requirements and risks on the left; reward and the Accept row first
  // (always above the fold), then steps and outcome, on the right.
  function splitOffer(card) {
    if (!card?.classList.contains('mission-offer')) return;
    const kids = [...card.children];
    const left = new Set(['Situation', 'Your job', 'Requires', 'Risks']);
    const isLeft = node => node.matches('small, h3, .mission-contact, .mission-opening') || (node.classList.contains('mission-brief-block') && left.has(node.querySelector('h4')?.textContent));
    const right = kids.filter(node => !isLeft(node));
    if (!right.length) return;
    const column = document.createElement('div');
    column.className = 'social-offer-right';
    right.forEach(node => column.append(node));
    card.append(column);
  }

  function select(contact, control, again) {
    trigger = control;
    if (resident !== contact) {
      if (resident) live.closeConversation?.(resident.name);
      resident = contact;
      speaker.textContent = contact.name;
      speakerRole.textContent = contact.role ?? '';
      nameplateName.textContent = contact.name;
      nameplateRole.textContent = contact.role ?? ''; // no per-line "Original adaptation" label (spec 3.5, owner 2026-11-29)
      wordBox?.destroy();
      wordBox = undefined;
      if (!again) greet(true);
      wordHost.replaceChildren();
      if (!visitHeard.has(contact.name)) visitHeard.set(contact.name, new Set());
      wordBox = createWordBox(wordHost, {send: order => live.wordOrder?.(order), plot: live.plot ? row => live.plot?.(row) : undefined,
        hear: topic => live.hearTopic?.(contact, topic), between: offerBox, memory: again?.memory ?? {heard: visitHeard.get(contact.name)}});
    }
    listen(true);
    if (!again) live.openConversation?.(contact.name); // an earlier closing line is stale once the person is spoken to again
    // Talking to a broker opens its compact scene directly: no briefing card, nothing to accept first.
    if (!again) for (const row of live.offers?.wantsWord.get(contact.name) ?? []) if (row.conversation) live.converse?.(row);
    dialogue.hidden = false;
    view.classList.add('social-open');
    const person = stage?.people.find(entry => entry.contact === contact);
    const [fx, fy] = person?.slot ? headPoint(person.slot) : contact.anchor ?? [0.5, 0.5];
    // A v1 anchor sits on the chest: the short strip aims higher, at the face.
    view.style.setProperty('--focus', fx * 100 + '% ' + (stage ? fy * 100 : stripFocus(fy)) + '%');
    view.style.setProperty('--side-focus', sideFocus(fx) + '%');
    if (speakerPortrait) {
      speakerPortrait.hidden = !person;
      if (person) speakerPortrait.src = person.url;
      layout.classList.toggle('social-has-portrait', Boolean(person));
    }
    for (const [who, entry] of controls) entry.rosterButton.title = who.role ?? '';
    showOffers();
    refreshControls();
    if (again && !again.focused) return; // the pilot is busy elsewhere, for example in the Journal
    const same = again?.focusKey && [...wordHost.querySelectorAll('button')].find(node => node.dataset.key === again.focusKey);
    (same || speaker).focus({preventScroll: true});
    if (!same) speaker.scrollIntoView({block: 'nearest'});
  }

  for (const contact of cast) {
    const rosterButton = button(roster, null, () => select(contact, rosterButton));
    // v2: a round face (the cut-out portrait cropped to the head) shows who is who while the conversation is open.
    const face = stage?.people.find(entry => entry.contact === contact);
    if (face) append(rosterButton, 'i').style.backgroundImage = 'url("' + face.url + '")';
    const words = append(rosterButton, 'div');
    append(words, 'strong', contact.name);
    append(words, 'span', contact.role);
    const badge = append(words, 'em', 'wants a word');
    badge.className = 'social-wants-word';
    badge.hidden = true;

    let marker, figure;
    const standing = stage?.figures.find(entry => entry.contact === contact);
    if (standing) {
      // v2: a cut-out portrait in its slot (clickable, drawn by depth) and the name marker at the slot's head point.
      const {slot} = standing, [x, y] = markerPoint(slot);
      figure = button(scene, null, () => select(contact, figure));
      figure.className = 'social-figure' + (slot.rear ? ' rear' : '');
      figure.style.left = slot.x * 100 + '%';
      figure.style.bottom = (1 - slot.bottom) * 100 + '%';
      figure.style.height = slot.h * 100 + '%';
      figure.dataset.name = contact.name;
      figure.setAttribute('aria-label', contact.name);
      const picture = append(figure, 'img');
      picture.alt = '';
      picture.src = standing.url;
      picture.draggable = false;
      picture.addEventListener('error', () => { figure.hidden = true; }, {once: true});
      marker = button(scene, null, () => select(contact, marker));
      marker.className = 'social-hotspot social-hotspot-v2';
      marker.style.left = x * 100 + '%';
      marker.style.top = y * 100 + '%';
      marker.setAttribute('aria-label', contact.name);
      marker.title = contact.name;
      marker.dataset.name = contact.name;
      marker.classList.toggle('label-before', slot.x > 0.65);
    } else if (art && !stage && contact.anchor) {
      const [x, y] = contact.anchor;
      marker = button(scene, null, () => select(contact, marker));
      marker.className = 'social-hotspot';
      marker.style.left = x * 100 + '%';
      marker.style.top = y * 100 + '%';
      marker.setAttribute('aria-label', contact.name);
      marker.title = contact.name;
      marker.dataset.name = contact.name;
      marker.classList.toggle('label-before', x > 0.65);
    }
    for (const control of [rosterButton, marker, figure].filter(Boolean)) {
      control.setAttribute('aria-controls', dialogue.id);
    }
    controls.set(contact, {rosterButton, marker, figure, badge});
  }

  function dismissConversation() {
    dialogue.hidden = true;
    view.classList.remove('social-open');
    if (resident) live.closeConversation?.(resident.name);
    resident = undefined;
    wordBox?.destroy();
    wordBox = undefined;
    listen(false);
    setPlate('');
    plateText.replaceChildren();
    offerBox.replaceChildren();
    refreshControls();
    trigger?.focus();
  }

  // While a conversation is open: 1 to 9 ask the first nine questions, Escape leaves (not while a dialog is open: Escape belongs to it).
  const dialogOpen = () => Boolean(document.querySelector('dialog[open], [aria-modal="true"]'));
  function onKey(event) {
    if (!resident || dialogue.hidden) return;
    if (event.key === 'Escape') {
      if (event.defaultPrevented || dialogOpen()) return;
      event.stopPropagation();
      dismissConversation();
      return;
    }
    const index = digitQuestion(event, {dialog: dialogOpen()});
    // Stopped here, before the flight keys on window: docked, 1 to 3 would also move ship power.
    if (index >= 0 && wordBox?.ask(index)) { event.preventDefault(); event.stopPropagation(); }
  }
  let listening = false;
  function listen(on) {
    if (on === listening) return;
    listening = on;
    document[on ? 'addEventListener' : 'removeEventListener']('keydown', onKey);
  }

  showOffers();
  refreshControls();
  visits.set(desk, {id: venue.artId, art, castKey, view, refresh(next) {live = next; showOffers();}, leave() {if (resident) live.closeConversation?.(resident.name);},
    dispose() {listen(false); wordBox?.destroy();},
    // What a rebuilt room needs to go on with the open conversation. The old word box stops here.
    keep() {
      const at = document.activeElement, memory = wordBox?.memory;
      const state = {greetings, heard: visitHeard, name: resident?.name, memory, focused: view.contains(at), focusKey: wordHost.contains(at) ? at.dataset.key : undefined};
      wordBox?.destroy();
      return state;
    }});
  const talking = kept?.name && cast.find(contact => contact.name === kept.name);
  if (talking) select(talking, controls.get(talking)?.rosterButton, kept);
}

export function closeSocialVenue(desk) {
  visits.get(desk)?.leave?.();
  visits.get(desk)?.dispose?.();
  visits.get(desk)?.view.remove();
  visits.delete(desk);
}
