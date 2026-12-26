// Settings: a list of categories on the left, one page at a time on the right. The markup keeps the last category while
// the page is open; main.js, audio-volume.mjs and sound-credits.mjs own the controls themselves.
import './settings.css';
import {bindTabs,markTabs} from './tab-list.mjs';

export function createSettingsPages(dialog){
  const tabs=[...dialog.querySelectorAll('[role=tab]')],scroller=dialog.querySelector('.settings-pages');
  const pageOf=tab=>dialog.querySelector('#'+tab.getAttribute('aria-controls'));
  function select(tab){
    markTabs(tabs,tab);
    for(const entry of tabs){
      pageOf(entry).hidden=entry!==tab;
      entry.toggleAttribute('autofocus',entry===tab); // the dialog opens with the focus on the shown category
    }
    scroller.scrollTop=0;
    tab.focus({preventScroll:true});
  }
  bindTabs(tabs,select,{vertical:true});
}
