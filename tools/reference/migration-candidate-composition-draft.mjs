// Test-only composition; no database client, transport, file I/O or CLI.
// ID and byte view are untrusted claims until separately authorized.
import {prepareMigrationInputDraft} from './migration-prepare-input-draft.mjs';
import {migrationIdentityDigestDraft} from './migration-identity-framing-draft.mjs';

export function prepareMigrationCandidateDraft(id,sourceBytes){
  const prepared=prepareMigrationInputDraft(sourceBytes);
  const record=Object.freeze({id,sourceDigest:prepared.sourceDigest,planDigest:prepared.planDigest,compiler:'migration-plan-draft-v1'});
  const identityDigest=migrationIdentityDigestDraft(record);
  // The history model accepts the four-field record only; the framed digest is
  // separate metadata and is not yet an approved persisted-history format.
  return Object.freeze({record,identityDigest,statements:prepared.statements});
}
