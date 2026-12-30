// Port station design table (station models plan section 3, with the owner decisions of 2026-12-05 in section 6).
// Pure data plus small helpers: one entry per port id, shared by the client (mesh) and, later, the sim (collision).
// No imports from apps/ (import-boundaries). Not wired into the game yet (batch B1 renders standalone).
//
// Fields per port id:
//   archetype  'babylon5' (own builder, never changed) | 'surface' (Kilo, unchanged) | 'spindle' | 'ring' | 'cluster' |
//              'yard' | 'spire'. For a hero without its own builder yet, the archetype it renders with until then.
//   form       archetype sub-variant ('squat', 'sphere', 'disc', 'crystal', 'small', 'platform', 'spar', 'freight',
//              'wedge', 'organic', 'spined'), or null.
//   kit        faction material kit (KIT_IDS).
//   variant    per-port texture variation: {tint:[r,g,b] multipliers near 1, marking: League species marking or null}.
//   weathering 0 (fresh) .. 1 (war-scarred, patched).
//   roles      role modules (ROLE_IDS) the recipe adds.
//   seed       fixed integer per port id (composition, greeble placement); never Math.random.
//   hero       true for bespoke hero designs; heroBuilder names the client hero recipe when one exists.

export const ARCHETYPE_IDS=Object.freeze(['babylon5','surface','spindle','ring','cluster','yard','spire']);
export const KIT_IDS=Object.freeze(['earthforce','civil','centauri','narn','minbari','drazi','league','frontier','vorlon','shadow','haven']);
export const ROLE_IDS=Object.freeze(['trade','defense','science','rescue','clinic','shipyard','breakers','refinery','foundry','mining']);
export const FORM_IDS=Object.freeze(['squat','sphere','disc','crystal','small','platform','spar','freight','wedge','organic','spined','palace','oldcity','farm','sea','survey','circle','crystalcity']);
export const LEAGUE_MARKINGS=Object.freeze(['brakiri','markab','vree','mokafa']);

const T=(r=1,g=1,b=1)=>Object.freeze([r,g,b]);
const d=(archetype,kit,roles,seed,{form=null,tint=T(),marking=null,weathering=.3,hero=false,heroBuilder=null}={})=>
  Object.freeze({archetype,form,kit,variant:Object.freeze({tint,marking}),weathering,roles:Object.freeze(roles),seed,hero,heroBuilder});

export const STATION_DESIGNS=Object.freeze({
  // Epsilon and the regional ports.
  'station':d('babylon5','earthforce',['defense'],1001,{hero:true,heroBuilder:'babylon5',weathering:.2}),
  'surface':d('surface','civil',['science'],1013,{weathering:.4}),
  'harbor':d('yard','civil',['trade','refinery'],1031,{form:'freight',weathering:.45}),
  'harbor-surface':d('surface','civil',['trade'],1049,{form:'sea'}),
  'spur':d('yard','earthforce',['mining','refinery'],1063,{weathering:.7,tint:T(.96,.94,.9)}),
  'spur-surface':d('surface','frontier',['science'],1087,{form:'survey'}),
  'coriana-surface':d('surface','civil',[],1103,{form:'farm'}),
  // `palace`: a landing site with its own buildings (palace-site.mjs); `oldcity` and later forms: site-layouts.mjs.
  // A surface port without a form is the weather station.
  'centauri_prime-surface':d('surface','centauri',[],1109,{form:'palace',weathering:.05}),
  'narn-surface':d('surface','narn',[],1123,{form:'oldcity',weathering:.6}),
  'minbar-surface':d('surface','minbari',[],1127,{form:'crystalcity',weathering:0}),
  // Neutral.
  'wayfarer-port':d('cluster','civil',['rescue','trade'],1117,{weathering:.5}),
  'riftwatch-port':d('cluster','civil',['science'],1129,{tint:T(.95,.97,1.02),weathering:.35}),
  // Earth Alliance.
  'sol-port':d('spindle','earthforce',['trade','defense','shipyard'],1151,{hero:true,heroBuilder:'io',weathering:.15}),
  'proxima-port':d('ring','earthforce',['trade','refinery'],1163,{weathering:.25}),
  'arcturus-port':d('spindle','earthforce',['trade'],1201,{weathering:.2}),
  'carthage_reach-port':d('yard','earthforce',['breakers'],1187,{weathering:.75,tint:T(.94,.92,.88)}),
  'farpoint_relay-port':d('cluster','earthforce',['science','defense'],1213,{weathering:.3}),
  // Centauri Republic.
  'centauri_prime-port':d('spire','centauri',['trade'],2257,{hero:true,heroBuilder:'centauri_prime',weathering:.05}),
  'ragesh-port':d('spire','centauri',['rescue','refinery'],1229,{form:'squat',weathering:.7,tint:T(.94,.92,.9)}),
  'vesari_gate-port':d('spire','centauri',['trade','defense'],1237,{weathering:.15}),
  'selari_crossing-port':d('ring','centauri',['trade'],1249,{weathering:.1,tint:T(1.03,1,1.04)}),
  'crestfall_estate-port':d('cluster','centauri',['rescue'],1259,{weathering:.35}),
  'silaris_foundry-port':d('yard','centauri',['foundry','shipyard'],1277,{weathering:.45}),
  // Narn Regime.
  'narn-port':d('spindle','narn',['rescue','defense'],2261,{form:'wedge',hero:true,heroBuilder:'narn',weathering:.6}),
  'gorash-port':d('cluster','narn',['breakers'],1283,{weathering:.65}),
  'kar_desh_belt-port':d('yard','narn',['mining'],1297,{weathering:.6,tint:T(1.02,.98,.95)}),
  'gthar_approach-port':d('cluster','narn',['rescue','defense'],1303,{form:'platform',weathering:.55}),
  // Frontier.
  'sigma_957-port':d('cluster','frontier',['science'],1319,{form:'small',weathering:.7}),
  // Minbari Federation.
  'minbar-port':d('spire','minbari',['science'],2263,{form:'crystal',hero:true,heroBuilder:'minbar',weathering:0}),
  'valens_passage-port':d('spire','minbari',['science'],1321,{form:'small',weathering:0,tint:T(.97,.99,1.03)}),
  'luminous_reach-port':d('spire','minbari',['science','trade'],1327,{weathering:0,tint:T(1.02,1,1.04)}),
  'teshar_gate-port':d('ring','minbari',['trade'],1361,{form:'crystal',weathering:0}),
  'silent_spire-port':d('spire','minbari',['science'],1367,{weathering:0,tint:T(.95,.97,1.02)}),
  // Drazi Freehold.
  'zhabar-port':d('cluster','drazi',['trade'],2267,{form:'spar',hero:true,heroBuilder:'zhabar',weathering:.4}),
  'zagros-port':d('cluster','drazi',['rescue'],1373,{weathering:.45}),
  'green_anvil-port':d('yard','drazi',['foundry','shipyard'],1381,{weathering:.55}),
  'split_crest-port':d('spindle','drazi',['trade'],1451,{weathering:.4}),
  'thorn_pass-port':d('cluster','drazi',['rescue','defense'],1399,{weathering:.5,tint:T(.96,1,.95)}),
  // League of Non-Aligned Worlds: one League kit, varied per port by tint and marking (owner 2026-12-05).
  'brakir-port':d('ring','league',['trade'],2269,{hero:true,heroBuilder:'brakir',tint:T(.42,.78,.8),marking:'brakiri',weathering:.15}),
  'markab-port':d('ring','league',['clinic'],1409,{form:'sphere',tint:T(.86,1.02,.86),marking:'markab',weathering:.2}),
  'vreetan-port':d('ring','league',['science'],1423,{form:'disc',tint:T(.84,.86,.9),marking:'vree',weathering:.2}),
  'copper_exchange-port':d('yard','league',['foundry','mining'],1427,{tint:T(1.02,.88,.7),marking:'mokafa',weathering:.65}),
  // Ancients (restricted ports).
  'vorlon_approach-port':d('spire','vorlon',[],1433,{form:'organic',hero:true,heroBuilder:'vorlon_approach',weathering:0}),
  'vorlon_homeworld-port':d('spire','vorlon',[],2271,{form:'organic',hero:true,heroBuilder:'vorlon_homeworld',weathering:0}),
  'zhadum-port':d('spire','shadow',[],2273,{form:'spined',hero:true,heroBuilder:'zhadum',weathering:0}),
  'outer_veil-port':d('surface','haven',[],1439,{form:'circle'}),
  'silent_archive-port':d('cluster','haven',['science'],1447,{form:'small',weathering:.2}),
});

// Archetypes built by the shared archetype recipes (the rest have their own builders).
export const KIT_ARCHETYPES=Object.freeze(['spindle','ring','cluster','yard','spire']);

export const stationDesignIds=()=>Object.keys(STATION_DESIGNS);
export const stationDesignFor=portId=>Object.hasOwn(STATION_DESIGNS,portId)?STATION_DESIGNS[portId]:null;
// Ports the archetype recipes build today: not Babylon 5, not the Kilo surface ports. withHeroes keeps the heroes that
// have no builder of their own yet (rendered on their fallback archetype).
export function archetypePortIds({withHeroes=false}={}){
  return stationDesignIds().filter(id=>{const s=STATION_DESIGNS[id];
    return KIT_ARCHETYPES.includes(s.archetype)&&(withHeroes?!s.heroBuilder:!s.hero);});
}
