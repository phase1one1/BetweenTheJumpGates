import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// The beam and the waypoint orbs. Both are glows drawn by the graphics card: the beam is one ribbon that always faces the camera, bright in the
// middle and fading to nothing at its edges, and an orb is one square on which the shader draws a round, lit ball.

export const BEAM_REACH = 3600;  // metres ahead of the ship at which the beam has faded out
const STEP = 40, AHEAD = 440;    // metres between two points of the line, and how far the ship flies before the line is laid again
const ROWS = Math.ceil((BEAM_REACH + 2 * AHEAD) / STEP) + 1;

const beamVertex = `precision highp float;
  attribute vec3 position; // a point of the centre line
  attribute vec3 normal;   // the way the line runs there
  attribute vec2 uv;       // side (-1 or 1), metres along the line from its first point
  uniform mat4 world, view, projection;
  uniform float ship;      // where the ship is, on the same scale
  varying float offset, width, ahead;
  void main() {
    mat4 seen = view * world;
    vec3 at = (seen * vec4(position, 1.)).xyz, along = (seen * vec4(normal, 0.)).xyz;
    ahead = uv.y - ship;
    vec3 across = cross(along, at);
    across /= max(length(across), .001);
    // Wider with distance, so that the bends can be read from afar. The bright core is a third of the ribbon.
    float reach = (.2 + max(0., ahead) * .0035) * 2.6;
    // In metres, not as -1 to 1: the ribbon widens, and a share of the width would bend the bright middle within each of its triangles.
    offset = uv.x * reach; width = reach;
    gl_Position = projection * vec4(at + across * offset, 1.);
  }`;
const beamFragment = `precision highp float;
  varying float offset, width, ahead;
  uniform float strength, time;
  void main() {
    float side = offset / width, s = min(1., side * side), core = exp(-s * 26.), glow = exp(-s * 5.) * (1. - s);
    float shown = smoothstep(-10., 26., ahead) * (1. - smoothstep(1100., ${BEAM_REACH}., ahead));
    float beat = fract(ahead / 760. - time * .16) - .5; // a slow wave of light that runs ahead of the ship
    float pulse = exp(-beat * beat * 46.);
    vec3 light = vec3(1., .80, .48) * core * (.62 + .38 * pulse) + vec3(1., .43, .13) * glow * (.34 + .30 * pulse);
    gl_FragColor = vec4(light * shown * strength, 1.);
  }`;

/** Lays the centre line into two arrays (a point and a direction for each of two edges). `place(x, y, z)` and `heading(z)` are the bend map's. */
export function layBeam(map, from, points, runs, rows = ROWS, step = STEP) {
  const base = map.place(0, 0, from);
  for (let i = 0; i < rows; i++) {
    const z = from + i * step, at = map.place(0, 0, z), turn = map.heading(z), x = Math.sin(turn), forward = Math.cos(turn);
    for (let k = i * 6; k < i * 6 + 6; k += 3) {
      points[k] = at.x - base.x; points[k + 1] = 0; points[k + 2] = at.z - base.z;
      runs[k] = x; runs[k + 1] = 0; runs[k + 2] = forward;
    }
  }
  return base;
}

const additive = (name, scene, sources, uniforms) => {
  const material = new ShaderMaterial(name, scene, sources, {attributes: ['position', 'normal', 'uv'], uniforms, needAlphaBlending: true});
  material.alphaMode = Constants.ALPHA_ONEONE; material.disableDepthWrite = true; material.backFaceCulling = false; material.fogEnabled = false;
  return material;
};

export function createHyperBeam(scene) {
  const mesh = new Mesh('hyper beam', scene), points = new Float32Array(ROWS * 6), runs = new Float32Array(ROWS * 6);
  const material = additive('hyper beam', scene, {vertexSource: beamVertex, fragmentSource: beamFragment}, ['world', 'view', 'projection', 'ship', 'strength', 'time']);
  const uvs = [], indices = [];
  for (let i = 0; i < ROWS; i++) {
    uvs.push(-1, i * STEP, 1, i * STEP);
    if (i) { const a = i * 2 - 2; indices.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const data = new VertexData();
  data.positions = points; data.normals = runs; data.uvs = uvs; data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.material = material; mesh.doNotSyncBoundingInfo = true;
  material.setFloat('ship', 0).setFloat('strength', 0).setFloat('time', 0);
  let laidMap = null, from = 0;
  return {
    mesh,
    // map: the bend map; z: the ship's place on the lane in metres; the mesh hangs under the lane frame. The line is laid again only now and then.
    frame(map, z, {strength, seconds}) {
      if (map !== laidMap || z < from + 60 || z > from + 60 + AHEAD) {
        laidMap = map; from = z - 60 - AHEAD / 4;
        const base = layBeam(map, from, points, runs);
        mesh.position.set(base.x, 0, base.z);
        mesh.updateVerticesData('position', points); mesh.updateVerticesData('normal', runs);
      }
      material.setFloat('ship', z - from).setFloat('strength', strength).setFloat('time', seconds);
    },
  };
}

// --- orbs -----------------------------------------------------------------------------------------------------------------------------------
// The square lies flat to the picture, not turned to the camera, so an orb at the edge of the view is as round as one in the middle.
const HALO = 4.4; // the square's half side, in radii of the ball
const orbVertex = `precision highp float;
  attribute vec3 position;
  uniform mat4 world, view, projection;
  varying vec2 q;
  void main() {
    vec3 at = (view * world * vec4(0., 0., 0., 1.)).xyz;
    float radius = length(world[0].xyz);
    q = position.xy * ${HALO.toFixed(1)};
    gl_Position = projection * vec4(at + vec3(q * radius, 0.), 1.);
  }`;
const orbFragment = `precision highp float;
  varying vec2 q;
  uniform float ball, halo, time;
  float cell(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 4375.85); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    vec4 a = vec4(cell(i), cell(i + vec3(1., 0., 0.)), cell(i + vec3(0., 1., 0.)), cell(i + vec3(1., 1., 0.)));
    vec4 b = vec4(cell(i + vec3(0., 0., 1.)), cell(i + vec3(1., 0., 1.)), cell(i + vec3(0., 1., 1.)), cell(i + 1.));
    vec4 c = mix(a, b, f.z);
    vec2 e = mix(c.xy, c.zw, f.y);
    return mix(e.x, e.y, f.x);
  }
  void main() {
    float d = length(q), edge = fwidth(d);
    float inside = 1. - smoothstep(1. - edge, 1. + edge, d);
    vec3 light = vec3(0.);
    if (inside > 0. && ball > .003) {
      vec3 n = vec3(q, sqrt(max(0., 1. - d * d)));
      float c = cos(time * .11), s = sin(time * .11);
      vec3 p = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
      float cloud = noise(p * 2.7) * .65 + noise(p * 6.1 + 4.7) * .35;
      float rim = pow(1. - n.z, 2.4);
      light = (mix(vec3(.78, .27, .07), vec3(1., .74, .38), cloud) * (.62 + .30 * n.z) + vec3(1., .84, .58) * rim * .95) * inside * ball;
    }
    float out1 = max(0., d - 1.);
    float glow = (exp(-out1 * 4.2) * .80 + exp(-out1 * 1.15) * .42) * (1. - smoothstep(1.6, ${HALO.toFixed(1)}, d)) * mix(1., .30, inside);
    gl_FragColor = vec4(light + vec3(1., .47, .17) * glow * halo, 1.);
  }`;

export function createHyperOrb(scene, name) {
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]; data.indices = [0, 1, 2, 0, 2, 3];
  data.applyToMesh(mesh);
  const material = additive(name, scene, {vertexSource: orbVertex, fragmentSource: orbFragment}, ['world', 'view', 'projection', 'ball', 'halo', 'time']);
  mesh.material = material; mesh.doNotSyncBoundingInfo = true;
  mesh.onDisposeObservable.addOnce(() => material.dispose());
  return {
    mesh,
    // radius: of the ball, in metres. ball, halo: 0 to 1, how much of each is lit.
    frame({radius, ball, halo, seconds}) { mesh.scaling.setAll(radius); material.setFloat('ball', ball).setFloat('halo', halo).setFloat('time', seconds); },
  };
}
