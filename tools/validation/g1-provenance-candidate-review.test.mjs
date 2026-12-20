// Fixed local review paths, not a source registry, trusted reader or rights check.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const paths={candidate:'content/fixtures/g1-provenance/meridian-generator-source.draft.json',source:'assets/source/human/meridian/generate-blockout.mjs',manifest:'assets/manifests/meridian-wip-v003.draft.json'};
const [candidateBytes,source,manifestBytes]=await Promise.all(Object.values(paths).map(p=>readFile(new URL(p,root))));
const candidate=JSON.parse(candidateBytes),manifest=JSON.parse(manifestBytes);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function matches(c,m,bytes){
  return c.status==='draft_not_approved'&&c.id==='source.g1.meridian_blockout_generator_v003'&&c.kind==='local_generator_review_candidate'&&c.sourcePath===paths.source&&c.manifestPath===paths.manifest&&c.visualAssetId==='asset.ship.human.meridian'&&c.rightsReview==='unreviewed'&&c.sourceClaim==='local_artifact_only_not_lore_evidence'&&m.candidateAssetId===c.visualAssetId&&m.source?.path===paths.source&&m.source.sha256===c.sha256&&c.sha256===digest(bytes);
}
test('proposed generator source record matches local bytes and WIP visual manifest',()=>{
  assert.equal(matches(candidate,manifest,source),true);
});
test('altered bytes, manifest linkage or rights status cannot pass this review fixture',()=>{
  assert.equal(matches(candidate,manifest,Buffer.from('different')),false);
  const badManifest=structuredClone(manifest);badManifest.source.path='assets/source/other.mjs';assert.equal(matches(candidate,badManifest,source),false);
  const badCandidate=structuredClone(candidate);badCandidate.rightsReview='approved';assert.equal(matches(badCandidate,manifest,source),false);
});
