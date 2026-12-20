import {addArtBanner,briefPlateFile} from './mission-art-banner.js';
import {missionScenePortrait} from './mission-scene-portrait.mjs';

export const portraitUrls=new Map(Object.entries(import.meta.glob('./social/v2/portraits/*.webp',{eager:true,query:'?url',import:'default'}))
  .map(([path,url])=>[path.slice(path.lastIndexOf('/')+1,-5),url]));
export const portraitIds=new Set(portraitUrls.keys());

export function radioPortrait(name,year){
  const role=missionScenePortrait({speaker:{name}},year,portraitIds);
  return role&&portraitUrls.get(role.id);
}

// The picture beside the person in the departure catch. The docked scene itself has its own stage (dock-scene.js).
export function addDockedSceneArt(root,row,{year,speaker,text=row.text,voices=row.voices}){
  const plate=row.scene?.opening&&addArtBanner(root,briefPlateFile(row.missionId),{wide:true});
  if(plate){plate.classList.add('mission-scene-plate');return;}
  const portrait=missionScenePortrait({speaker,text,voices},year,portraitIds);
  if(!portrait)return;
  const figure=document.createElement('figure');
  figure.className='mission-scene-portrait';
  const image=document.createElement('img');
  image.alt='';
  image.decoding='async';
  image.dataset.portrait=portrait.id;
  image.onerror=()=>figure.remove();
  image.src=portraitUrls.get(portrait.id);
  const caption=document.createElement('figcaption');
  caption.textContent=portrait.name;
  figure.append(image,caption);
  root.prepend(figure);
}
