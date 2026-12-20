// Where the trade screen's item preview card goes: in the free space right of the inventory column, below the
// offers panel; otherwise beside, above or below the hovered tile. It never overlaps the tile and stays in the viewport.
// All arguments are DOMRect-like {left,top,right,bottom,width,height}; inventory and review may be undefined.
export function placeInspector(tile,box,inventory,review,view) {
  const gap=8,inset=8,w=box.width,h=box.height;
  const clampLeft=left=>Math.max(inset,Math.min(view.width-w-inset,left));
  const clampTop=top=>Math.max(inset,Math.min(view.height-h-inset,top));
  const fits=c=>c.left>=inset && c.top>=inset && c.left+w<=view.width-inset && c.top+h<=view.height-inset;
  const hits=c=>c.left<tile.right+2 && c.left+w>tile.left-2 && c.top<tile.bottom+2 && c.top+h>tile.top-2;
  const below=review?review.bottom+gap:tile.top;
  const candidates=[];
  if(inventory)candidates.push({left:inventory.right+gap,top:clampTop(below)},{left:inventory.right+gap,top:clampTop(tile.top)});
  else if(review)candidates.push({left:review.left,top:review.bottom+gap});
  candidates.push({left:tile.right+gap,top:clampTop(tile.top)},{left:tile.left-w-gap,top:clampTop(tile.top)},
    {left:clampLeft(tile.left),top:tile.bottom+gap},{left:clampLeft(tile.left),top:tile.top-h-gap});
  const clamped=c=>({left:clampLeft(c.left),top:clampTop(c.top)});
  return clamped(candidates.find(c=>fits(c)&&!hits(c))??candidates.find(c=>!hits(clamped(c)))??candidates.at(-1));
}
