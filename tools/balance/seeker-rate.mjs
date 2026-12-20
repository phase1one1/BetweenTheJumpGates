// Player seeker hit rate under a guidance setting, from real duels (the balance kit's average pilot, real content), in this one process.
//   node tools/balance/seeker-rate.mjs [--gain 1] [--turn 1] [--seeds 20] [--ships aurora-standard,frazi-retrofit] [--enemies starfury,frazi,thentus]
// --gain sets missileGuidance.leadGain (0 = the old pure pursuit); --turn multiplies the seeker's turnRate. Prints seeker rounds fired, hits and the rate.
import {missileGuidance} from '../../packages/sim/flight-combat.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {runDuel} from './lib/duel.mjs';
import {loadCalibration} from './lib/calibration.mjs';

const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at>=0&&args[at+1]&&!args[at+1].startsWith('--')?args[at+1]:fallback;};
missileGuidance.leadGain=Number(option('gain',missileGuidance.leadGain));
const turn=Number(option('turn',1));if(turn!==1)weapons.seeker.turnRate*=turn;
const seeds=Number(option('seeds',20)),ships=option('ships','aurora-standard').split(','),enemies=option('enemies','starfury,frazi').split(',');
const calibration=loadCalibration();
let fired=0,hit=0,wins=0,runs=0;
for(const ship of ships)for(const enemy of enemies)for(let seed=1;seed<=seeds;seed++){
  const run=runDuel({ship,enemy,kind:'average',limit:90,calibration},seed);
  fired+=run.fired?.seeker??0;hit+=run.hitByWeapon?.seeker??0;wins+=run.won?1:0;runs++;
}
console.log(`gain ${missileGuidance.leadGain} seekerTurn x${turn}: seeker ${hit}/${fired} = ${fired?Math.round(hit/fired*100):'-'}%, duels won ${wins}/${runs}`);
