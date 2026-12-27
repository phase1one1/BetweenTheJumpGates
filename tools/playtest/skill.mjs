// Three fixed pairs of hands for the test pilot, as a yardstick: the same screen, the same decisions about the mission, another hand on the
// stick. They are not copies of people, and nobody tunes them to a mission: a change here changes what every mission is measured with.
//   habit  what createHands and the mission player take: `lag` seconds between seeing and acting, `spare` the charge at which the guns rest
//          and at which they fire again
//   sure   how the pilot shoots (senses.mjs `sure`): `wander` degrees the aim strays, `fire` degrees off the lead mark at which he still
//          fires, `far` metres from which he opens fire, `still` pixels a wound-up shot may be off
//   without  abilities of senses.mjs that these hands lack
import {ABILITIES,FOR_MISSIONS} from './senses.mjs';

export const SKILLS={
  weak:{
    habit:{
      lag:.4,          // twice the average: sees it, thinks, then acts
      spare:[.02,.15], // holds the trigger until the guns are dry, and again as soon as they can fire
    },
    sure:{
      wander:2,        // about three times the average: the mark leaves the ring of the sight (1.24 degrees) more often than not
      fire:2.5,        // fires as soon as the enemy is roughly in front of him, so most shots miss and cost power
      far:2000,        // waits until the enemy is large enough to feel sure of
      still:9,         // lets a wound-up shot go when it is nearly in the middle
    },
    without:['condition','missile','beam','sidestep'], // keeps shooting while he is hit: no dodge, no break to let the shield come back
  },
  average:{},          // today's `fighter`, unchanged: .2 s, .7 degrees, fires within .8 degrees from 3,500 m, rests the guns between 12 % and 40 %
  strong:{
    habit:{
      lag:.12,         // the short end of a trained reaction to something expected
      spare:[.12,.3],  // rests as early as the average, and is back in the fight sooner
    },
    sure:{
      wander:.25,      // about a third of the average: the mark stays in the middle of the ring
      fire:.6,         // fires only when it will hit, so the power goes into hits
      far:3500,        // as the average: the lead mark shows no further
      still:3,         // waits for the middle before he lets a wound-up shot go
    },
  },
};
export const ORDER=['weak','average','strong'];
/** The skill as createMissionPlayer takes it. Without a name: none, today's pilot. */
export function skillOf(name){
  if(!name)return null;const row=SKILLS[name];if(!row)throw Error('unknown skill '+name+'; there are '+ORDER.join(', '));
  return {name,habit:row.habit??{},sure:row.sure??{},lacks:row.without??[]};
}
for(const {without=[]} of Object.values(SKILLS))for(const name of without)if(![...ABILITIES,...FOR_MISSIONS].includes(name))throw Error('no ability is called '+name);
