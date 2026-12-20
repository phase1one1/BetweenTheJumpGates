# G1 civilian-license placeholder — draft shape

The existing `license.civilian_pilot` candidate has a character subject scope but deliberately unresolved grant and revocation policy. This strict, unapproved schema checks that actual placeholder's basic shape and prevents it from silently claiming approved or resolved behavior. It is not a general license schema. Run `node --test packages/content-schema/g1-license-candidate.test.mjs` with the prepared AJV environment.

Passing validates only a review shape. It does not grant a license or establish eligibility, ownership, provenance/rights, idempotency, purchase rules, live/historical policy or authorization. The generic ID pattern does not prove category/namespace or reference resolution. The candidate lacks the proposed shared versioned authoring envelope. Replacing unresolved constants with invented rules is not an approval path; an accepted policy and versioned schema must be separately reviewed before use.
