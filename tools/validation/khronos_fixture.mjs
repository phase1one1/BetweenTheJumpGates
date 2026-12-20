// Khronos glTF Validator, independent of the fixture generator and our local
// structural checker. This does not substitute for in-engine visual review.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function validateWithKhronos(bytes, validator, uri = 'orientation_fixture.glb') {
  const report = await validator.validateBytes(new Uint8Array(bytes), {
    uri,
    format: 'glb',
    writeTimestamp: false,
    maxIssues: 0,
    externalResourceFunction: async (uri) => { throw new Error(`External resource forbidden: ${uri}`); }
  });
  if (!report?.issues || !Number.isInteger(report.issues.numErrors)) throw new Error('Validator returned an invalid report');
  return report;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const validator = await import('gltf-validator');
    const fixtures = [
      ['orientation_fixture.glb', '../../assets/fixtures/orientation_fixture.glb'],
      ['rotated_socket_fixture.glb', '../../assets/fixtures/rotated_socket_fixture.glb'],
      ['meridian_light_freighter.blockout.v001.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v001.glb'],
      ['meridian_light_freighter.blockout.v002.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v002.glb'],
      ['meridian_light_freighter.blockout.v003.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v003.glb'],
      ['meridian_light_freighter.blockout.v004.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v004.glb'],
      ['meridian_light_freighter.blockout.v005.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v005.glb'],
      ['meridian_light_freighter.blockout.v006.glb', '../../assets/runtime/human/meridian_light_freighter.blockout.v006.glb'],
      ['meridian_cockpit_interior.wip.v001.glb', '../../assets/runtime/human/meridian_cockpit_interior.wip.v001.glb'],
      ['light_pulse_cannon.blockout.v001.glb', '../../assets/runtime/human/light_pulse_cannon.blockout.v001.glb'],
      ['light_pulse_support.wip.v001.glb', '../../assets/runtime/human/light_pulse_support.wip.v001.glb'],
      ['drive_mk1.blockout.v001.glb', '../../assets/runtime/human/drive_mk1.blockout.v001.glb'],
      ['fusion_reactor_mk1.blockout.v001.glb', '../../assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb'],
      ['cargo_scanner.blockout.v001.glb', '../../assets/runtime/human/cargo_scanner.blockout.v001.glb'],
      ['cargo_scanner.blockout.v002.glb', '../../assets/runtime/human/cargo_scanner.blockout.v002.glb'],
    ];
    for (const [name, path] of fixtures) {
      const bytes = await readFile(new URL(path, import.meta.url));
      const report = await validateWithKhronos(bytes, validator, name);
      console.log(JSON.stringify({ asset: name, validatorVersion: validator.version(), issues: report.issues }, null, 2));
      if (report.issues.numErrors > 0) process.exitCode = 1;
    }
  } catch (error) {
    console.error(`glTF validation could not run: ${error.message}`);
    process.exitCode = 1;
  }
}
