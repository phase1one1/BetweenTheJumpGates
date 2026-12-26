import {rememberServer} from './recent-servers.js';
const keyPattern = /^[a-f0-9]{64}$/;
const ownerStorageKey = 'epsilon.pilotOwnerKey';
const legacyStorageKey = 'epsilon.savedPilotKey';
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short'});

function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createPilotEntry({byId, localHost, recall, remember, showStatus, previewFit}) {
  const inviteField = byId('invite');
  const launch = byId('launchButton');
  const callsign = byId('callsign');
  const loadout = byId('loadout');
  const choice = byId('pilotChoice');
  const savedMode = byId('savedPilotMode');
  const newMode = byId('newPilotMode');
  const claim = byId('claimPilot');
  const help = byId('pilotHelp');
  const recovery = byId('pilotRecovery');
  const owner = byId('ownerKey');
  const intro = byId('entryIntro');
  const opening = intro.textContent, claimLabel = claim.textContent;
  let settings, roster, mode, ready = false, busy = false;
  let lastPilotId, verifiedInvite;
  const deviceKey = () => getKey('epsilon.campaignDeviceKey');
  const invite = () => inviteField.value.trim();
  const legacyKey = () => recall(legacyStorageKey);
  const currentOwner = () => recall(ownerStorageKey) || legacyKey();

  function writeKey(storageKey, key) {
    remember(storageKey, key);
    if (recall(storageKey) !== key) throw new Error('Enable browser storage to use a saved pilot.');
    return key;
  }

  function getKey(storageKey, fallback) {
    const key = recall(storageKey) || fallback;
    return keyPattern.test(key || '') ? key : writeKey(storageKey, randomKey());
  }

  function showPanel(id, visible) {
    const panel = byId(id);
    panel.hidden = !visible;
    panel.disabled = !visible || busy;
  }

  function render() {
    const registered = settings?.pilotRoster;
    const choosing = registered && !!roster && verifiedInvite === invite();
    const hasPilots = choosing && roster.pilots.length > 0;
    const newPilot = settings && (!registered || (choosing && mode === 'new'));
    const resume = choosing && mode === 'resume';
    const selected = hasPilots && roster.pilots.find(row => row.id === choice.value);
    previewFit(resume && selected ? selected.loadoutId : loadout.value, resume && selected ? selected : null);
    const waiting = registered && !choosing;
    byId('entryHeading').textContent=waiting?'Server':resume?'Select':'Create';
    byId('entrySubtitle').textContent=waiting?'access':resume?'a pilot':settings?.saved===false?'a flight':'a pilot';
    intro.textContent = resume ? 'Choose your pilot to continue from your last berth or flight position.' : settings?.saved === false ? 'Temporary server. Your flight lasts until the host closes.' : opening;
    if (choosing && roster.rememberedHost) intro.textContent += ' This browser has remembered host access.';
    byId('pilotActions').hidden = !hasPilots;
    savedMode.disabled = newMode.disabled = busy;
    savedMode.setAttribute('aria-pressed', String(!!resume));
    newMode.setAttribute('aria-pressed', String(!!newPilot));
    showPanel('resumePilot', resume);
    showPanel('newPilot', newPilot);
    recovery.hidden = !registered;
    claim.hidden = !choosing || !roster.legacyAvailable;
    claim.textContent = roster?.readyPilot ? 'Take over ' + roster.readyPilot : claimLabel;
    // A pilot who is ready to fly comes first, above the form for a new one.
    if (roster?.readyPilot) byId('newPilot').before(help, claim);
    claim.classList.toggle('primary', !!roster?.readyPilot);
    byId('forgetCampaign').hidden = !roster?.remembered;
    byId('forgetCampaign').textContent = roster?.rememberedHost ? 'Forget host access and require an invite' : 'Require an invite on this browser';
    byId('clearMemberships').hidden = !registered || !(roster?.rememberedHost || new URLSearchParams(location.hash.slice(1)).has('hostKey'));
    claim.disabled = busy;
    inviteField.readOnly = busy;
    byId('recoverPilots').disabled = busy;
    owner.value = currentOwner() || '';
    byId('pilotSummary').textContent = selected ? [selected.shipName, selected.locationName].filter(Boolean).join(' · ') : '';
    const playedAt = Date.parse(selected?.lastPlayed);
    const lastPlayed = byId('pilotLastPlayed');
    lastPlayed.hidden = !Number.isFinite(playedAt);
    lastPlayed.textContent = lastPlayed.hidden ? '' : 'Last played ' + dateFormat.format(playedAt);
    help.hidden = !waiting && !(choosing && !hasPilots);
    help.textContent = waiting ? 'Connect to the host to find your saved pilots.' : roster?.readyPilot ? roster.readyPilot + ' is ready to fly. Take over this pilot, or create your own.' : 'Create a pilot to join this campaign.';
    launch.textContent = waiting ? 'Find pilots' : resume ? 'Resume as ' + (selected?.name || 'pilot') : registered ? 'Create pilot and launch' : 'Launch shuttle ↗';
    launch.disabled = busy || !ready || !settings || (resume && !selected);
  }

  async function request(action, fields, code = invite()) {
    const response = await fetch('/game/pilots/' + action, {
      method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({invite:code, deviceKey:deviceKey(), worldId:new URLSearchParams(location.hash.slice(1)).get('world') || 'main', ...fields}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 403 && result.error === 'Campaign invite rejected.') {
        byId('inviteLabel').hidden = false;
        inviteField.required = true;
        if (!code) throw new Error('Open a current invite link or paste its code to join this campaign. This browser will be remembered for 30 days.');
        throw new Error('The host rejected this invite. Open the latest invite link or paste the code from the host.');
      }
      throw new Error(result.error || 'Could not reach the pilot roster.');
    }
    return result;
  }

  async function list(ownerKey, preferredId = choice.value || lastPilotId, recovering = false) {
    const code = invite();
    const hostKey = new URLSearchParams(location.hash.slice(1)).get('hostKey');
    const result = await request('list', {ownerKey, sortieKey:legacyKey() || undefined,...(hostKey && {hostKey})}, code);
    if (invite() !== code) return;
    if (recovering) {
      if (!result.pilots.length) throw new Error('No saved pilots matched that recovery key.');
      writeKey(ownerStorageKey, ownerKey);
      byId('recoverOwnerKey').value = '';
    }
    roster = result;
    if (result.remembered) {
      inviteField.value = '';
      inviteField.required = false;
      byId('inviteLabel').hidden = true;
      const url = new URL(location.href);
      const fragment = new URLSearchParams(url.hash.slice(1));
      fragment.delete('invite');
      if (result.rememberedHost) fragment.delete('hostKey');
      fragment.set('connect','1');
      url.hash = fragment;
      history.replaceState(null,'',url);
      remember('epsilon.lastServerInvite','');
    }
    verifiedInvite = invite();
    choice.replaceChildren(...result.pilots.map(pilot => {
      const matches = result.pilots.filter(row => row.name === pilot.name);
      const details = [pilot.shipName, pilot.locationName].filter(Boolean);
      if (matches.some(row => row.id !== pilot.id && row.shipName === pilot.shipName && row.locationName === pilot.locationName)) {
        details.push(pilot.id.slice(0, 8));
      }
      const label = matches.length === 1 ? pilot.name : [pilot.name, ...details].join(' · ');
      return new Option(label, pilot.id);
    }));
    if (result.pilots.some(pilot => pilot.id === preferredId)) choice.value = preferredId;
    mode = result.pilots.length ? 'resume' : 'new';
    showStatus('', false);
  }

  async function refresh(ownerKey) {
    if (busy) return;
    busy = true;
    showStatus('Checking for saved pilots…', false);
    render();
    try {
      await list(ownerKey || getKey(ownerStorageKey, legacyKey()), undefined, !!ownerKey);
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      busy = false;
      render();
    }
  }

  function loadInvite() {
    const sharedInvite = new URLSearchParams(location.hash.slice(1)).get('invite');
    inviteField.value = sharedInvite?.trim() ?? recall('epsilon.lastServerInvite') ?? '';
    inviteField.setCustomValidity('');
    byId('inviteLabel').hidden = localHost && !sharedInvite;
    inviteField.required = !byId('inviteLabel').hidden;
    if (settings?.pilotRoster && (!inviteField.required || invite()) && verifiedInvite !== invite()) void refresh();
  }
  loadInvite();
  window.addEventListener('hashchange', loadInvite);
  inviteField.addEventListener('input', () => {
    inviteField.setCustomValidity('');
    render();
  });
  choice.addEventListener('change', render);
  loadout.addEventListener('change',render);
  savedMode.onclick = () => { mode = 'resume'; render(); choice.focus(); };
  newMode.onclick = () => { mode = 'new'; render(); callsign.focus(); };
  claim.onclick = async () => {
    if (busy) return;
    busy = true;
    render();
    try {
      const ownerKey = getKey(ownerStorageKey, legacyKey());
      const {pilot} = await request('claim', {ownerKey, sortieKey:legacyKey()});
      await list(ownerKey, pilot.id);
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      busy = false;
      render();
    }
  };
  async function forget(all) {
    if (busy || (all && !window.confirm('Require every remembered browser to use a current invite on its next join?'))) return;
    busy = true;
    render();
    try {
      const hostKey = new URLSearchParams(location.hash.slice(1)).get('hostKey');
      await request(all ? 'clear-memberships' : 'forget',{ownerKey:getKey(ownerStorageKey,legacyKey()),...(all && {hostKey})});
      roster = undefined;
      verifiedInvite = undefined;
      inviteField.value = '';
      inviteField.required = true;
      byId('inviteLabel').hidden = false;
      showStatus('A current invite is required to join again. Your saved pilots are preserved.',false);
    } catch (error) {
      showStatus(error.message,true);
    } finally {
      busy = false;
      render();
    }
  }
  byId('forgetCampaign').onclick = () => forget(false);
  byId('clearMemberships').onclick = () => forget(true);
  recovery.addEventListener('toggle', () => {
    if (!recovery.open) {
      owner.type = 'password';
      byId('showOwnerKey').textContent = 'Show key';
    }
  });
  byId('showOwnerKey').onclick = () => {
    owner.type = owner.type === 'password' ? 'text' : 'password';
    byId('showOwnerKey').textContent = owner.type === 'password' ? 'Show key' : 'Hide key';
  };
  byId('copyOwnerKey').onclick = async () => {
    if (!owner.value) return;
    try {
      await navigator.clipboard.writeText(owner.value);
      showStatus('Recovery key copied.', false);
    } catch {
      owner.type = 'text';
      byId('showOwnerKey').textContent = 'Hide key';
      owner.select();
      showStatus('Copy the selected recovery key.', false);
    }
  };
  byId('recoverPilots').onclick = () => {
    const field = byId('recoverOwnerKey');
    const key = field.value.trim().toLowerCase();
    if (!keyPattern.test(key)) {
      showStatus('Enter the 64-character recovery key from your other browser.', true);
      field.focus();
      return;
    }
    if (!inviteField.reportValidity()) return;
    void refresh(key);
  };

  return {
    async prepare() {
      ready = true;
      try {
        const response = await fetch('/game/sortie', {cache:'no-store'});
        if (!response.ok && response.status !== 404) throw new Error('Could not check the sortie settings.');
        settings = response.status === 404 ? {} : await response.json();
        if(typeof settings.saved==='boolean')rememberServer(location.origin,settings.saved);
        if (!settings.pilotRoster) {
          callsign.value = recall('epsilon.callsign') || 'Meridian One';
          showStatus('Flight deck ready.', false);
        } else {
          byId('loadoutLabel').firstElementChild.textContent = 'Starter ship';
          await refresh();
        }
      } catch (error) {
        showStatus(error.message, true);
      }
      render();
    },
    async joinOptions(onDeparture) {
      if (busy || !settings) return;
      const code = invite();
      if (settings.pilotRoster && (!roster || verifiedInvite !== code)) {
        await refresh();
        return;
      }
      const name = callsign.value.trim();
      const loadoutId = loadout.value;
      const creating = !settings.pilotRoster || mode === 'new';
      if (creating && !name) throw new Error('Enter a callsign.');
      busy = true;
      render();
      onDeparture();
      if (!settings.pilotRoster) {
        const sortieKey = settings.saved ? getKey(legacyStorageKey) : undefined;
        return {invite:code, name, loadoutId, sortieKey};
      }
      const ownerKey = getKey(ownerStorageKey, legacyKey());
      let pilotId = choice.value;
      if (creating) {
        showStatus('Creating pilot…', false);
        const {pilot} = await request('create', {ownerKey, name, loadoutId}, code);
        pilotId = pilot.id;
        roster.pilots.push(pilot);
        choice.add(new Option(pilot.name, pilot.id));
        choice.value = pilotId;
        mode = 'resume';
        callsign.value = '';
      }
      return {invite:code, ownerKey, pilotId, deviceKey:deviceKey(),worldId:new URLSearchParams(location.hash.slice(1)).get('world') || 'main'};
    },
    joined(options) {
      remember('epsilon.lastServerInvite',options.invite || '');
      if (options.name) remember('epsilon.callsign', options.name);
      lastPilotId = options.pilotId;
      byId('sortieNotice').textContent = settings.saved ? (byId('brief').dataset.worldName || 'Saved world') : 'Temporary flight';
      byId('sortieNotice').hidden = false;
      busy = false;
      render();
    },
    returned(refreshRoster) {
      busy = false;
      byId('sortieNotice').hidden = true;
      if (refreshRoster && lastPilotId && roster && verifiedInvite === invite()) void refresh();
      else render();
    },
  };
}
