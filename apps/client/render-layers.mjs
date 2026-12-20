// Babylon layer bits above the ordinary scene layers (0x0FFFFFFF). Each private camera owns one bit, and no two may share it:
// the target card's model window once used the hyperspace bit, so in a hyperspace fight (where the flight camera adds the
// hyperspace layer) the flight camera drew the window's dark backdrop plane behind the target ship (owner 2026-12-05, screenshot 140).
export const SCENE_LAYERS=0x0FFFFFFF;
export const HYPER_LAYER=0x10000000;        // hyperspace-scene.js: the beam, orbs, sky and the lane ship
export const TARGET_MODEL_LAYER=0x20000000; // target-model.js: the target card's model window and its backdrop
export const ECLIPSE_LIGHT_LAYER=0x40000000; // environment-lighting.js: light membership only, ignored by all cameras
