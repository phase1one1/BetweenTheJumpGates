# Loot rarity tail arithmetic review

Specification §31.4(A) requires Rare+, Epic+ and Relic probability tails to be nondecreasing for each legal one-step difficulty/depth increase, with Rare+ strictly increasing. The existing draft-fixture test checked row sums and only Rare+ nondecrease. This separate arithmetic check covers all three tails across all 25 integer index pairs and both axes. Its negative table preserves row sum and Rare+ total at a changed intermediate row while lowering Epic+, demonstrating a defect the narrower check could miss. Run `node --test tools/validation/loot-tail-invariants-review.test.mjs tools/validation/loot-odds-fixture.test.mjs`.

These are provisional static table invariants, not random draws, independent player seeds, pity, item pool/fallback validation, reward persistence, claim behavior or gameplay acceptance. The separate reference-oracle test checks actual baseline row values; monotonic tails alone cannot establish the exact specification table.
