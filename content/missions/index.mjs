import {chapterOneMissions} from './chapter1.mjs';
import {chapterTwoMissions,compactScenes} from './chapter2.mjs';
import {chapterThreeMissions} from './chapter3.mjs';
import {rangerMissions} from './rangers.mjs';
import {chapterFourMissions} from './chapter4.mjs';
import {chapterFiveMissions} from './chapter5.mjs';
import {cultureMissions} from './cultures.mjs';
import {consequenceArcMissions} from './consequences-arcs.mjs';
import {applyCoopPolicy} from './coop-policy.mjs';
// Chapter definitions (P5) first, then the pre-plan definitions that later chapters will replace.
export const legacyMissionDefinitions = [...chapterOneMissions,...chapterTwoMissions,...compactScenes,...chapterThreeMissions,...rangerMissions,...chapterFourMissions,...chapterFiveMissions,...cultureMissions,...consequenceArcMissions];
export const missionDefinitions = legacyMissionDefinitions.map(applyCoopPolicy);
