import {build} from 'vite';
import {fileURLToPath} from 'node:url';
const project=path=>fileURLToPath(new URL(path,import.meta.url));
await build({root:project('../../apps/client/'),logLevel:'error',plugins:[{
  name:'route-test-camera',enforce:'pre',resolveId(id,importer){
    if(id==='./scene.js' && importer?.endsWith('/apps/client/main.js'))return project('./mission-instrument-scene.mjs');
  },
}],build:{outDir:project('../../.toolchain/mission-instrument-dist/')}});
