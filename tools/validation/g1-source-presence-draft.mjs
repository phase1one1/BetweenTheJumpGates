// Fixed-input review report. It does not resolve untrusted paths or approve assets.
import {readFile,lstat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const expected=[
  ['asset.ship.human.meridian','assets/runtime/human/meridian_light_freighter.blockout.v003.glb','assets/manifests/meridian-wip-v003.draft.json','assets/source/human/meridian/generate-blockout.mjs'],
  ['asset.outfit.human.reactor_mk1','assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb','assets/source/human/reactor-mk1/README.md','assets/source/human/reactor-mk1/generate.mjs'],
  ['asset.outfit.human.drive_mk1','assets/runtime/human/drive_mk1.blockout.v001.glb','assets/source/human/drive-mk1/README.md','assets/source/human/drive-mk1/generate.mjs'],
  ['asset.outfit.human.cargo_scanner','assets/runtime/human/cargo_scanner.blockout.v002.glb','assets/source/human/cargo-scanner/v002-review.md','assets/source/human/cargo-scanner/generate-v002.mjs'],
  ['asset.outfit.human.light_pulse_cannon','assets/runtime/human/light_pulse_cannon.blockout.v001.glb','assets/source/human/light-pulse/README.md','assets/source/human/light-pulse/generate.mjs']
];
// Inputs must be bounded ordinary JSON from the two specific draft wrappers.
// inspect is deliberately called only for the fixed paths above.
export async function reportG1Sources(wrappers,inspect){
  const records=wrappers.flatMap(w=>w.records),assets=[];
  for(const [id,runtime,provenance,source] of expected){
    const found=records.filter(r=>r.id===id);
    const record=found.length===1?found[0]:null;
    assets.push({id,recordStatus:found.length===0?'missing':found.length>1?'duplicate':record.kind!=='visual_asset'?'wrong_kind':record.candidateRuntimePath!==runtime||record.provenanceRecord!==provenance?'path_mismatch':'matched',
      runtime:{path:runtime,status:await inspect(runtime)},provenance:{path:provenance,status:await inspect(provenance)},generator:{path:source,status:await inspect(source)}});
  }
  return {scope:'g1_fixed_visual_source_presence_draft',assets,
    sourceRecordIds:'unresolved_no_source_id_registry_or_original_hull_provenance',
    rights:'unreviewed',approval:'not_approved'};
}
// Checks consistency with the untrusted draft manifest, not trust or approval.
export function reviewHullManifest(manifest,sourceSha256,runtimeSha256){
  if(!manifest)return {status:'missing_manifest'};
  if(manifest.candidateAssetId!==expected[0][0]||manifest.source?.path!==expected[0][3]||manifest.runtime?.path!==expected[0][1])return {status:'identity_or_path_mismatch'};
  if(!sourceSha256||!runtimeSha256)return {status:'missing_source_or_runtime'};
  if(manifest.source.sha256!==sourceSha256||manifest.runtime.sha256!==runtimeSha256)return {status:'hash_mismatch',sourceSha256,runtimeSha256};
  return {status:'manifest_hashes_match',sourceSha256,runtimeSha256};
}
async function inspect(path){try{const entry=await lstat(new URL(path,root));return entry.isSymbolicLink()?'symlink':entry.isFile()?'present_file':'not_file';}catch(e){if(e.code==='ENOENT')return 'missing';throw e;}}
async function fixedBytes(path){try{return await readFile(new URL(path,root));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
const hash=bytes=>bytes===null?null:createHash('sha256').update(bytes).digest('hex');
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const files=['content/fixtures/g1-candidates/records.draft.json','content/fixtures/g1-candidates/transitive-records.draft.json'];
  const wrappers=await Promise.all(files.map(async path=>JSON.parse(await readFile(new URL(path,root),'utf8'))));
  const report=await reportG1Sources(wrappers,inspect);
  const [manifestBytes,sourceBytes,runtimeBytes]=await Promise.all([expected[0][2],expected[0][3],expected[0][1]].map(fixedBytes));
  report.hullDraftManifest=reviewHullManifest(manifestBytes===null?null:JSON.parse(manifestBytes),hash(sourceBytes),hash(runtimeBytes));
  process.stdout.write(`${JSON.stringify(report,null,2)}\n`);
}
