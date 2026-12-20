// Renders the real outfit card (model and markup) for a 1-, 2- and 3-boost Rare and a Unique of one weapon and one shield.
// Built by tools/validation/item-affix-cards-edge.mjs; not part of the game client.
import {describeLoadout} from '../../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../../packages/sim/hardware-inventory.mjs';
import {cardModel} from '../../../apps/client/outfit-card-model.mjs';
import {renderOutfitCard} from '../../../apps/client/outfit-card.js';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',account:{items:[],hardwareMounts:{},patrons:{}}};
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const out=document.getElementById('out');
const row=(title,items)=>{
  const heading=document.createElement('h2');heading.textContent=title;out.append(heading);
  const grid=document.createElement('div');grid.className='row';out.append(grid);
  for(const item of items){
    const cell=document.createElement('div');cell.className='cell';grid.append(cell);
    renderOutfitCard(cell,cardModel(item,{fit,pilot,testMode:true,price:'0 cr'}),{about:false});
  }
};
const lumen=(id,affixes)=>hardwareInstance(grade('laserHead_r2'),id,{affixes});
row('Lumen pulse laser: Regular, Rare with 1, 2 and 3 boosts',[
  hardwareInstance(grade('laserHead'),'regular'),
  lumen('w1',[{key:'damage',value:3,main:true}]),
  lumen('w2',[{key:'damage',value:3,main:true},{key:'fireRate',value:6.5}]),
  lumen('w3',[{key:'damage',value:3,main:true},{key:'range',value:12},{key:'capCost',value:10}]),
]);
row('Lumen pulse laser: Unique (two rolls)',[hardwareInstance(grade('laserHead_u'),'drop-unique-a'),hardwareInstance(grade('laserHead_u'),'drop-unique-b')]);
const screen=(id,affixes)=>hardwareInstance(grade('courierScreen_r2'),id,{affixes});
row('Courier shield generator: Regular, Rare with 1 and 2 boosts, Unique',[
  hardwareInstance(grade('courierScreen'),'sregular'),
  screen('s1',[{key:'shield',value:11,main:true}]),
  screen('s2',[{key:'shield',value:11,main:true},{key:'recharge',value:5.5}]),
  hardwareInstance(grade('courierScreen_u'),'drop-unique-s'),
]);
document.body.dataset.ready='true';
