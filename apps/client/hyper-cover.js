import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {HYPER_LAYER,SCENE_LAYERS} from './render-layers.mjs';

// The flash that covers the picture at both ends of a hyperspace ride. It belongs to neither side: at the exit it stays white while the new
// system is put together, then clears. It is drawn by the flight camera, so the HUD and the target card stay in front of it.
export const COVER_HOLD = 1, COVER_FADE = .4; // seconds: the longest wait for the arrival, and the time it takes to clear

/** When the cover is up. In the lane it shows what it is told; let go, it waits for the arrival and fades. Pure. */
export function createCoverClock() {
  let level = 0, held = -1, fading = -1;
  return {
    /** The lane's own flash this frame, 0 to 1. */
    show(value) { level = value; held = fading = -1; },
    /** The ride has ended. `cover` is false when the pilot did not leave by an exit, or wants no flashes: then nothing is held. */
    leave(cover) { fading = -1; held = cover ? 0 : -1; level = cover ? 1 : 0; },
    step(dt, ready) {
      if (held >= 0) {
        // The first frame is always covered: it is the one that builds the new system.
        const waited = held; held += dt;
        if (waited > 0 && ready || held >= COVER_HOLD) { held = -1; fading = 0; }
      } else if (fading >= 0) {
        fading += Math.min(dt, .05); // one long frame does not use up the fade
        level = Math.max(0, 1 - fading / COVER_FADE);
        if (!level) fading = -1;
      }
      return level;
    },
    get holding() { return held >= 0 || fading >= 0; },
    get level() { return level; },
  };
}

export function createHyperCover(scene) {
  const clock = createCoverClock(), mesh = new Mesh('hyper screen flash', scene), data = new VertexData();
  data.positions = [-1, -1, 0, 3, -1, 0, -1, 3, 0]; data.indices = [0, 1, 2]; data.applyToMesh(mesh);
  const material = new ShaderMaterial('hyper screen flash', scene, {
    vertexSource: 'precision highp float; attribute vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentSource: 'precision highp float; uniform vec4 flash; void main() { gl_FragColor = flash; }',
  }, {attributes: ['position'], uniforms: ['flash'], needAlphaBlending: true});
  material.alphaMode = Constants.ALPHA_COMBINE; material.disableDepthWrite = true; material.backFaceCulling = false; material.fogEnabled = false;
  material.depthFunction = Constants.ALWAYS;
  mesh.material = material; mesh.layerMask = SCENE_LAYERS | HYPER_LAYER; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = 3; mesh.setEnabled(false);
  const tint = [.72, .88, 1, 0];
  function draw() {
    const on = clock.level > .01;
    if (on !== mesh.isEnabled()) mesh.setEnabled(on);
    if (on) { tint[3] = clock.level; material.setArray4('flash', tint); }
  }
  return {
    mesh, material,
    show(level, r, g, b) { tint[0] = r; tint[1] = g; tint[2] = b; clock.show(level); draw(); },
    leave(cover) { tint[0] = .72; tint[1] = .88; tint[2] = 1; clock.leave(cover); draw(); },
    /** Once a frame outside the lane. Costs nothing when the cover is down. */
    frame(dt, ready) { if (!clock.holding) return; clock.step(dt, ready); draw(); },
    get level() { return clock.level; },
    dispose() { mesh.dispose(); material.dispose(); },
  };
}
