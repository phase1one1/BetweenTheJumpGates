import {mountQuestGuide} from './quest-guide.mjs';
import {questGuideData} from './quest-guide-data.mjs';
import './quest-guide.css';

// The Missions dialog retains sole ownership of flight pause/resume.
export function attachQuestGuide(parent){
  const button=document.createElement('button');button.type='button';button.className='quest-guide-open';button.textContent='Quest guide';
  const form=parent.querySelector('form[method=dialog]');
  form.before(button);
  const dialog=document.createElement('dialog');dialog.className='quest-guide-dialog';dialog.setAttribute('aria-label','Quest guide');
  const close=document.createElement('button');close.type='button';close.className='quest-guide-close';close.textContent='Back to Journal';close.setAttribute('aria-keyshortcuts','Escape');
  const header=document.createElement('div');header.className='quest-guide-header';header.append(close);
  const content=document.createElement('div');dialog.append(header,content);document.body.append(dialog);
  button.addEventListener('click',()=>{mountQuestGuide(content,questGuideData);dialog.showModal();close.focus();});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{content.replaceChildren();if(parent.open)button.focus({preventScroll:true});});
  parent.addEventListener('close',()=>{if(dialog.open)dialog.close();});
  return {button,dialog};
}
