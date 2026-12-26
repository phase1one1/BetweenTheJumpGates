// The right-hand column (buttons, target card, point defense and target status) must end above the Weapons & wing panel. When it would not,
// the target card compacts one step at a time; the shield, armor and hull bars, the parts row and the boarding button stay on every step
// that shows the card. While a menu is open and even the smallest card does not fit, the card steps aside for the menu.
// The portrait alone already shrinks to fit (target-model.js); these steps cover what that cannot.
export const FIT_STEPS=Object.freeze(['','small','small side','small side tight','small side tight noview']);

export function fitSteps(overlaps,apply,{menuOpen=false}={}){
  let step=0;
  apply(FIT_STEPS[0]);
  while(step<FIT_STEPS.length-1 && overlaps())apply(FIT_STEPS[++step]);
  if(menuOpen && overlaps()){apply('aside');return 'aside';}
  return FIT_STEPS[step];
}

export function watchTargetCard(doc,win=window){
  const column=doc.querySelector('#navigation'),card=doc.querySelector('#targetCard');
  if(!column || !card || typeof ResizeObserver==='undefined')return;
  let queued=0;
  const panel=()=>doc.querySelector('.chase-stores')?.getBoundingClientRect();
  function overlaps(){
    const stores=panel();
    if(!stores?.width || card.hidden || win.innerWidth<=650)return false;
    const box=column.getBoundingClientRect();
    return box.bottom>stores.top-8 && box.right>stores.left;
  }
  function fit(){
    queued=0;
    fitSteps(overlaps,value=>{if(card.dataset.fit!==value)card.dataset.fit=value;},
      {menuOpen:!!column.querySelector('#flightLaw[open],#moreFlight[open]')});
  }
  const later=()=>{queued||=win.requestAnimationFrame(fit);};
  const sizes=new ResizeObserver(later);
  sizes.observe(column);sizes.observe(card);
  const stores=doc.querySelector('.chase-stores');
  if(stores)sizes.observe(stores);
  column.addEventListener('toggle',later,true);
  win.addEventListener('resize',later);
}
