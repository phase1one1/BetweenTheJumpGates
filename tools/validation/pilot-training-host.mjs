import {pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {serveStaging} from './lib/host.mjs';
await serveStaging({commands:{
  seed(_cmd,h){const p=h.pilotOf();p.account.training={xp:pilotTrainingXpForLevel(25)+25,revision:1,resets:2,resetChapters:[1,2],ranks:{'active-1':3,'active-2':3,'active-3':1},cooldowns:{}};h.place(p,'epsilon',[0,0,1500],{portId:'station'});return 'seeded at Babylon 5';},
},view:h=>{const p=h.pilotOf();return p&&{docked:p.docked,training:p.account.training};}});
