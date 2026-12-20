import {mageToolView} from '../../packages/sim/mage-tools.mjs';
import {serviceFitEarned,serviceFitRequirement} from '../../packages/sim/service-fit.mjs';
// The mage tool button. Patron offers are gone; the tool follows the technomage haven authorization (service-fit.mjs).
export function createPatronUi(send) {
 const toolPanel=document.createElement('div'),toolButton=document.createElement('button'),toolText=document.createElement('span');
 toolButton.type='button';toolButton.onclick=()=>send({action:'tool'});toolPanel.append(toolButton,toolText);document.querySelector('#activityControls').append(toolPanel);
 return (state,pilot)=>{
  const tool=mageToolView(pilot);toolPanel.hidden=!tool || pilot.docked;
  if(!tool)return;
  const authorized=state.testMode || serviceFitEarned(pilot.account,'mage-service-fit');
  toolButton.textContent='Use '+tool.name;
  toolButton.disabled=!authorized || tool.remaining===0 || tool.waitMs>0;
  toolText.textContent=authorized ? ' '+tool.remaining+' charges · '+Math.ceil(tool.waitMs/1000)+' s cooldown' : ' '+serviceFitRequirement('mage-service-fit');
 };
}
