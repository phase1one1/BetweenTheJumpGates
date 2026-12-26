// Where the campaign stands when word-of-mouth-seasons-edge.mjs visits the ports: one entry per stage of a chapter, in play order.
// `state` goes to the staging host's `chapter` command. A chapter has more than one stage when its word opens or closes part way through.
const c1 = ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis'];
const c2 = ['ch2-geometry', 'ch2-coming-of-shadows', 'ch2-twilight'];
const c3 = ['ch3-severed-dreams', 'ch3-ship-of-tears', 'ch3-shadow-dancing'];
const c4 = ['ch4-into-the-fire', 'side-proxima', 'ch4-darkness-light', 'ch4-endgame'];
const zones = ['blue'];
export const wordStages = {
  2: [
    {state: {resolved: c1, year: 2259, zones}},
    {state: {resolved: c2.slice(0, 2), year: 2259}},
    {state: {resolved: c2, year: 2260, flags: {'canon.narnSurrender': true}}},
  ],
  3: [
    {state: {resolved: [...c1, ...c2], year: 2260, zones, flags: {'canon.narnSurrender': true}}},
    {state: {resolved: c3.slice(0, 1), year: 2260}},
    {state: {resolved: c3, year: 2260, flags: {'canon.shadowsRevealed': true, 'canon.koshDead': true}}},
  ],
  4: [
    {state: {resolved: [...c1, ...c2, ...c3], year: 2261, zones}},
    {state: {resolved: ['ch4-apotheosis', 'ch4-long-night', ...c4.slice(0, 1)], year: 2261, flags: {'canon.narnFreed': true, 'canon.ancientsDeparted': true}}},
    {state: {resolved: c4.slice(0, 2), year: 2261}},
  ],
  5: [
    {state: {resolved: [...c1, ...c2, ...c3, ...c4], year: 2262, zones, flags: {'canon.clarkDead': true, 'canon.earthLiberated': true, 'canon.ivanovaWounded': true}}},
    {state: {resolved: ['ch5-tragedy', 'ch5-veil', 'ch5-ragged-edge'], year: 2262}},
  ],
};
