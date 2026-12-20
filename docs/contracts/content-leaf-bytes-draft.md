# Compiled content leaf digest — narrow byte-domain decision

Status: **accepted for the digest semantics of an already-authorized immutable in-memory byte sequence only**, not accepted as a file acquisition or content compiler contract. Sources: spec v1.3 §§5.3, 14.1–14.6, 26.2, 31.4(H), 35 and Appendix A; `content-compiler-v1.md` and `content-id-v1.md`. Coordinator: Codex integration agent; independent review and Python/Node known-answer evidence: `docs/reviews/leaf-digest-evidence.md`. This narrow decision does not approve a complete pack hash, filesystem path policy, source rights or gameplay.

## Narrow decision

For a versioned `sha256-bytes-v1` **leaf digest**, input is the exact finite sequence of octets supplied by an authorized compiler stage; output is the SHA-256 digest of exactly those octets, rendered as exactly 64 lowercase ASCII hexadecimal characters. The empty octet sequence is a valid hash input, though a particular file/schema may forbid an empty asset. Chunk boundaries, filesystem metadata, path strings and timestamps are not part of this leaf digest. A zero byte is data, not a terminator. Do not silently decode, normalize Unicode, change line endings, trim whitespace, add a newline or convert encoding before computing this digest.

This proposal makes no claim that SHA-256 is already mandated as the full pack algorithm or that raw authoring JSON must be the final compiled output. If the compiler deliberately canonicalizes a validated document, its exact canonicalization and output bytes must be versioned and independently approved; the leaf digest then hashes those exact resulting bytes. Different source files may legitimately compile to identical canonical output, or similar-looking files may yield different bytes; such behavior must be specified before clients rely on a pack hash. A digest proves byte identity only, not correct semantics, trusted provenance, rights, safety or visual quality.

For an already-authorized in-memory byte sequence, the following independently reproducible expected outputs are proposed test vectors:

| Input bytes (hex) | SHA-256 lowercase hex |
|---|---|
| empty | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `616263` (`abc`) | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `6162630a` (`abc` + LF) | `edeaaff3f1774ad2888673770c6d64097e391bc362d7d6fb34982ddf0efd18cb` |
| `6162630d0a` (`abc` + CRLF) | `552bab6864c7a7b69a502ed1854b9245c0e1a30f008aaa0b281da62585fdb025` |
| `c3a9` | `4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c` |
| `65cc81` | `bf12767b0f2a56b2190075bae8169f656e3ce8d6357d4aff184bc6c7ea48f9f6` |
| `000aff` | `a0956176ad28cadf4a54b314f9fcd6143d7007957454286ff24580445304b558` |

The two encodings that can display as “é” are distinct byte sequences and have different digests; this is not a decision that both are legal path names. LF and CRLF likewise differ. `tools/reference/leaf-digest-reference.test.mjs` is a test-only byte fixture using those fixed values, checks streaming chunk boundaries and buffer slice boundaries, and rejects accidental string-to-byte coercion in the illustrative helper. Independent Ubuntu Python `hashlib.sha256` was used to check the table. It is not a production implementation or proof of filesystem safety.

## Path, identity and pack-hash boundaries still open

- A leaf digest does **not** say how files are selected. Compiler discovery needs an approved pack root, relative-path grammar, Unicode/case/separator policy, Windows reserved-name/trailing-dot handling, duplicate normalized-path and prefix conflicts, traversal/absolute-path rejection, symlink/junction/hard-link policy, case-insensitive filesystem behavior, file-count/byte limits and clear errors. Existing `tools/reference/pack-inventory-v0.mjs` is a deliberately restrictive candidate over *declared* paths and hashes; it does not read or authorize file paths and is not the pack hash.
- A path must never be trusted merely because its lexical text appears inside a workspace root. Explicitly resolve access by an approved race-resistant method and address symlink/junction replacement and file mutation while hashing; reject or safely retry unstable files. Decide whether to allow symlinks rather than assuming the current bounded reader enforces path authorization.
- Source authoring IDs, output asset paths, server entity IDs and content hash are separate identities. Accepted `content-id-v1.md` defines syntax only. Registry type/uniqueness, references, asset-to-socket/proxy dependency coverage, schema/sim/registry versions and migration remain separate. Files with a valid digest may still be malformed, unauthorized, an LFS pointer, or missing dependencies.
- A complete pack hash needs a reviewed deterministic sorted inventory, domain separation, unambiguous framing/lengths, duplicate/path collision behavior, included compiled assets and transforms, versioned compiler/schema/registry identity, and exclusion of self-referential hash/timestamps/host absolute paths. Canonical JSON numeric/string behavior and version upgrade policy remain open. Test reproducibility across supported Windows/WSL environments, insertion order, byte changes, case/path conflicts and unauthorized links. Do not present any one leaf hash as `contentHash` for matchmaking.

## Evidence still required for implementation and pack approval

`packages/content-schema/leaf-digest.mjs` provides a tested in-memory helper for this narrow decision. It rejects shared-memory-backed views, including views with a shadowed `buffer` property, and currently accepts only same-realm `Uint8Array` views. Before production use, decide whether cross-realm views are required, verify actual byte acquisition and mismatch behavior, and run stream/read-failure and mutation/path negative tests on supported platforms. Separately approve canonical output, inventory framing, secure discovery and pack/version negotiation. Passing this reference does not establish the broader W0, asset-fidelity, network or campaign gates.
