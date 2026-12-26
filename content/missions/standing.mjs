// What a mission does to a pilot's standing. Every story fork uses these sizes, so an answer means the same in every chapter; the
// choice shows the numbers and the result screen shows `why` beside a loss. A loss needs someone who found out.
export const reputation=(faction,amount,why)=>({type:'reputation',faction,amount,...(why&&{why})});
export const favourSizes=Object.freeze({small:4,favour:8,great:12,loss:-3,greatLoss:-5});
// An answer that only wrongs someone. It pays in credits, gear or pull instead.
export const wronged=(faction,why)=>[reputation(faction,favourSizes.loss,why)];
// Helpful, and no rival cares.
export const smallFavour=faction=>[reputation(faction,favourSizes.small)];
// Someone asked. `rival` wanted the opposite and found out.
export const favour=(faction,rival,why)=>[reputation(faction,favourSizes.favour),...(rival?wronged(rival,why):[])];
// It changes the war for them, and the other side always hears.
export const greatFavour=(faction,rival,why)=>[reputation(faction,favourSizes.great),reputation(rival,favourSizes.greatLoss,why)];
