# G1 Earth faction placeholder — draft shape

The existing `faction.earth` candidate is explicitly identity-only, unapproved, and leaves standing and vendor policies unresolved. This narrow draft JSON Schema checks that actual placeholder's basic shape; it rejects missing fields, unknown fields and changes that present its unresolved status as approved. Run `node --test packages/content-schema/g1-faction-candidate.test.mjs` with the prepared AJV environment.

This is not a general faction schema, standing model, vendor policy or authoritative registry. A generic syntactically valid ID does not establish a faction namespace, provenance/rights, identity ownership or reference resolution. The candidate lacks the proposed shared versioned authoring envelope. Its identity is a review placeholder and does not unlock markets or gameplay. An approved content and authorization contract must define real faction semantics separately.
