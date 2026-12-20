# Room publication of external events v1

Status: **accepted only for this narrow sequencing invariant**, based on specification §§26.3 and 31.4(F) and the independent review in `docs/reviews/journal-publication-sequence-review.md`. This does not accept a journal implementation, SQL transaction protocol, outbox routing, authorization or the W0 bundle.

For a committed campaign event addressed to a room, a room-originated dependent result or projection may be published as committed only after that room durably commits a tick batch containing the event identity, campaign sequence, applied room tick and intra-tick order together with the corresponding projection change. Campaign commit alone is insufficient for that room publication.

After a crash before mapping commit, retry uses the existing campaign result without creating another ledger mutation. After mapping commit but before publication, recovery uses the same recorded tick and order rather than assigning a new one. Different destination rooms retain their own mappings. This does not prevent unrelated flight updates or separately authorized direct reads of committed ledger data for offline recipients.

Delivery identity, multiple effects, frontiers, ownership and generation fences, durable storage, exact ordering, implementation recovery and network semantics remain open. Reference tests are not evidence that a real server satisfies this rule.
