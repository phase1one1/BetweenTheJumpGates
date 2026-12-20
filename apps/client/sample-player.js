// These are the reviewed CC0 originals. Vite fingerprints the same assets used in the audition report.
// This module only loads and decodes files; levelling, variation, spatial placement and playback are the
// sound engine's job (audio-engine.js), so a new recording is one more line here and one registry entry.
// `heavyGun` (laserLarge_001) is no longer loaded: no catalogue weapon reaches it (see the sound inventory, P5).
import {clipFiles} from './sound-clips.js';
const urls = {
  alarm: new URL('../../docs/reviews/evidence/sound-library/alarm_2.wav', import.meta.url),
  fighter: new URL('../../docs/reviews/evidence/sound-library/explosionCrunch_002.ogg', import.meta.url),
  heavyBlast: new URL('../../docs/reviews/evidence/sound-library/lowFrequency_explosion_000.ogg', import.meta.url),
  pulse: new URL('../../docs/reviews/evidence/sound-library/laserSmall_003.ogg', import.meta.url),
  shield: new URL('../../docs/reviews/evidence/sound-library/forceField_001.ogg', import.meta.url),
  metal: new URL('../../docs/reviews/evidence/sound-library/impactMetal_001.ogg', import.meta.url),
  gate: new URL('../../docs/reviews/evidence/sound-library/thrusterFire_002.ogg', import.meta.url),
  dock: new URL('../../docs/reviews/evidence/sound-library/doorClose_001.ogg', import.meta.url),
  pickup: new URL('../../docs/reviews/evidence/sound-library/drop_001.ogg', import.meta.url),
  hail: new URL('../../docs/reviews/evidence/sound-library/question_002.ogg', import.meta.url),
  switch: new URL('../../docs/reviews/evidence/sound-library/switch_003.ogg', import.meta.url),
  accepted: new URL('../../docs/reviews/evidence/sound-library/confirmation_001.ogg', import.meta.url),
};

// Average the channels of a decoded buffer to one mono Float32Array.
export function monoOf(buffer){
  const count=buffer.numberOfChannels;
  if(count===1)return buffer.getChannelData(0);
  const out=new Float32Array(buffer.length);
  for(let c=0;c<count;c++){const data=buffer.getChannelData(c);for(let i=0;i<out.length;i++)out[i]+=data[i]/count;}
  return out;
}

// The recorded clips (apps/client/assets/audio, listed in the generated sound-clips.js). OGG Vorbis is the primary
// format; Safari and older WebKit cannot always decode it, so those pick the AAC (M4A) file instead.
export function canPlayOgg(audio = globalThis.document?.createElement?.('audio')) {
  try { return !!audio?.canPlayType?.('audio/ogg; codecs="vorbis"'); } catch { return false; }
}
export const clipUrl = (clip, ogg) => (ogg || !clip.m4a) ? clip.ogg : clip.m4a;
// Clip files carry encoder padding after the nominal length (see assets/audio/clips.json). Cut every wave back to it,
// so a loop wraps exactly at its seam and one-shots end where they were faded.
export const nominalWave = (wave, rate, seconds) => wave.length > Math.round(seconds * rate) ? wave.subarray(0, Math.round(seconds * rate)) : wave;

export function createSamplePlayer(context, {ogg = canPlayOgg(), clips = clipFiles} = {}) {
  const waves = new Map();
  const controller = new AbortController();
  const decode = async (name, url, seconds) => {
    try {
      const response = await fetch(url, {signal: controller.signal});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      const wave = monoOf(buffer);
      if (!controller.signal.aborted) waves.set(name, {wave: seconds ? nominalWave(wave, buffer.sampleRate, seconds) : wave, rate: buffer.sampleRate});
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Could not load game sound', name, error);
    }
  };
  const ready = Promise.all([
    ...Object.entries(urls).map(([name, url]) => decode(name, url)),
    ...Object.entries(clips).map(([name, clip]) => decode(name, clipUrl(clip, ogg), clip.seconds)),
  ]);
  return {
    ready,
    // {wave, rate} for a decoded file, or undefined while it has not loaded.
    get: name => controller.signal.aborted ? undefined : waves.get(name),
    has: name => !controller.signal.aborted && waves.has(name),
    names: [...Object.keys(urls), ...Object.keys(clips)],
    dispose() { controller.abort(); waves.clear(); },
  };
}
