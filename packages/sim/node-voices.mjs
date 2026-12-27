// Pure formatter for mission node voices (presentation only). A voice is {speaker,text}; a canon speaker's header ends in
// " · Original adaptation" (the shared label, kept in step with canon-speakers.mjs by a test). The client renders the result
// as attributed lines in the mission dialog and the choice panel; the comms log stores the same header and text.
const label='Original adaptation',suffix=' · '+label;
export const voiceLabel=label;
export function formatVoice(voice){
  if(!voice||typeof voice.speaker!=='string'||typeof voice.text!=='string'||!voice.speaker||!voice.text)return null;
  // The per-line label is no longer shown (spec 3.5, owner 2026-11-29). Headers saved with the old suffix (run snapshots, the comms
  // log) still parse: the suffix is dropped from the name and from the header.
  const canon=voice.speaker.endsWith(suffix),name=canon?voice.speaker.slice(0,-suffix.length):voice.speaker;
  return {name,label:null,text:voice.text,header:name};
}
/** The voices to show: those whose `when` passes, and of the variants that share a `slot` only the first. */
export function chooseVoices(voices,passes){
  const told=new Set();
  return (voices??[]).filter(voice=>{
    if(voice.slot!==undefined&&told.has(voice.slot)||voice.when&&!passes(voice.when))return false;
    if(voice.slot!==undefined)told.add(voice.slot);
    return true;
  }).map(({speaker,text})=>({speaker,text}));
}
// The names in "Name: “quote”" paragraphs of a scene's text, as written.
export const quoteLabels=text=>String(text??'').split(/\r?\n/).flatMap(paragraph=>{
  const match=paragraph.match(/^\s*([^:“"\n]{1,100}):\s*[“"]/u);
  return match?[match[1]]:[];
});
/** A label that says its speaker is heard from somewhere else ("Ves’Tara, by relay from the anchorage"). */
export const heardFromAfar=label=>/message|record(?:ed|ing)|relay|radio|channel|chip|debrief/i.test(label);
export const formatVoices=voices=>(Array.isArray(voices)?voices:[]).slice(0,3).map(formatVoice).filter(Boolean);
