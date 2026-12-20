import {visibleLeaderSegments} from './ship-view-anchors.mjs';
import './ship-view-guides.css';

/** Keep the anchor points visible and light up only the guide the pilot is inspecting. */
export function mountGuides(overlay,slots){
  const guides=new Map(),ns=overlay.namespaceURI;
  for(const slot of slots){
    const segments=visibleLeaderSegments(slot,slots);
    if(!segments.length)continue;
    const guide=document.createElementNS(ns,'g');
    guide.dataset.leaderFor=slot.id;
    if(slot.side)guide.dataset.internal='';
    const path=document.createElementNS(ns,'path');
    path.setAttribute('class','mount-guide-line');
    path.setAttribute('d',segments.map(({from,to})=>
      `M${from.x.toFixed(2)} ${from.y.toFixed(2)} L${to.x.toFixed(2)} ${to.y.toFixed(2)}`).join(' '));
    const dot=document.createElementNS(ns,'circle');
    dot.setAttribute('class','mount-guide-anchor');
    dot.setAttribute('cx',slot.anchorX.toFixed(2));
    dot.setAttribute('cy',slot.anchorY.toFixed(2));
    dot.setAttribute('r','.85');
    guide.append(path,dot);
    overlay.append(guide);
    guides.set(slot.id,guide);
  }
  let active;
  return id=>{
    active?.removeAttribute('data-active');
    active=guides.get(id);
    active?.setAttribute('data-active','');
  };
}
