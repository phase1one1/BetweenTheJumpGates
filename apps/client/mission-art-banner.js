// Mission art (docs/plans/mission-art-plan.md section 6): the outcome banner on a result, and the briefing plate that replaces a venue's scene (social-venue.js).
// The manifest is content/missions/mission-art.json; the files are apps/client/mission-art/<path>.webp, fetched only when shown.
// A mission or ending without a plate gets no banner at all: the caller's markup stays as it was.
import {briefArtFile,sceneArtFile} from '../../packages/sim/mission-art.mjs';
import manifest from '../../content/missions/mission-art.json' with {type:'json'};

const plates=import.meta.glob('./mission-art/**/*.webp',{query:'?url',import:'default'});

// Puts a 3:1 banner box first in `card` at once (the box is reserved, so nothing jumps) and fills it when the file arrives. The
// late load checks that the box is still on the page: a card the Journal rebuilt meanwhile is simply dropped.
// A picture that has been shown before is drawn in the same frame, so a card that is rebuilt never blinks (owner 2026-12-20).
const shownUrls=new Map();
export function addArtBanner(card,file,{wide=false,plate=false,onFail}={}){
  const load=file&&plates['./mission-art/'+file];
  if(!load)return null;
  const frame=document.createElement('div');
  frame.className='mission-art'+(wide?' wide':'')+(plate?' plate':'');frame.dataset.art=file;
  const image=document.createElement('img');
  image.alt='';image.decoding='async';
  const drop=()=>{const shown=frame.isConnected;frame.remove();if(shown)onFail?.();};
  image.onerror=drop;
  const known=shownUrls.get(file);
  if(known){image.decoding='sync';image.src=known;}
  frame.append(image);card.prepend(frame);
  if(known)return frame;
  load().then(url=>{if(!frame.isConnected)return;image.onload=()=>shownUrls.set(file,url);image.src=url;},drop);
  return frame;
}
// The briefing plate's file for an offer row, and its url once loaded (null: no plate, or the file is missing).
export const briefPlateFile=missionId=>briefArtFile(manifest,missionId);
export const scenePictureFile=(missionId,nodeId)=>sceneArtFile(manifest,missionId,nodeId);
export const loadArtUrl=file=>{const load=file&&plates['./mission-art/'+file];return load?load().catch(()=>null):Promise.resolve(null);};
export {manifest as missionArtManifest};
