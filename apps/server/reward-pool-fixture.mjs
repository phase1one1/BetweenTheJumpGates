// A one-answer story mission that pays a prize list, for the reward tests and the staged browser check. Not real content.
import {applyCoopPolicy} from '../../content/missions/coop-policy.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

export const testPool=Object.freeze([{outfit:'regimePlating',grade:'Rare',odds:30},{outfit:'heavyLauncher',grade:'Rare',odds:25},{outfit:'capacitor',grade:'Rare',odds:25},{outfit:'regimePlating',grade:'Unique',odds:10},{hull:'thunderbolt',odds:10}].map(Object.freeze));
/** `rewards` replaces the default list; `id` may be a real finale's, to close a chapter. */
export function poolMission({id='pool-test',kind='campaign',title='The quartermaster’s list',rewards={pool:testPool,poolFrom:'the Narn quartermaster'}}={}){
  const answer=(id,next,effects=[])=>({id,label:'Answer '+id,consequence:'It is done.',next,effects});
  return applyCoopPolicy({id,version:1,kind,title,brief:testBrief,contact:{name:'Quartermaster',role:'Quartermaster',systemId:'epsilon',portId:'station'},
    premise:'A test errand.',stakes:'A test prize.',requirements:{},start:'report',rewards:{credits:420,failureCredits:10,...rewards},
    nodes:{report:{title:'Report',text:'Report back.',objective:{type:'choice'},onFailure:'failure',choices:[answer('done','success',[{type:'flag',key:'pool.kept',value:'yes'}]),answer('refused','success',[{type:'flag',key:'pool.kept',value:'no'}]),answer('lost','failure')]}}});
}
