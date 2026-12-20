# Compact scenes (`compact-vorlon`, `compact-vorlon-break`, `compact-shadow`, `compact-shadow-break`)

Design note, not a flown card: the four definitions are `kind:'compact'` conversations (owner presentation decision 2026-11-29: no briefing, no Journal entry, no fork pull, decision 7). Each has one choice node, so there is no `json experience` block; the storyboard will report "no design card", which is correct for these.

| | |
|---|---|
| Canon | Kosh on Babylon 5 after the station has seen him outside his suit (*The Fall of Night*, 2259); Morden recruiting at the Zócalo bar (*Signs and Portents*, *The Coming of Shadows*) |
| Gate | 2.3 resolved, 2259-2260, no compact held, not broken, `canon.ancientsDeparted` not set, and pull 12 on the side or (from 2260) the pull lead |
| Brokers | Kosh (Blue Sector), Morden (Zócalo bar). Registry: both 2258-2260 |
| Versions | `compact-vorlon` and `compact-shadow` 5 (2026-12-02); the two break scenes 4 |

## Player fantasy
After a year of choices, two old powers ask for you by name. Morden asks what you want, as he did in 2258. Kosh does not ask a question at all; he says you have kept your word, and tells you to answer with your hands.

## Intent vs current build

1. **Fixed 2026-12-02 (v5 each), with 2.3 option A.** Kosh's voice now keys on `smuggled`: "You carried what was needed past those who forbade it. Good." Morden has the matching `declared` voice: paying the occupation its duty was sensible, and his associates appreciate people who understand how things work now. Idea 3 below is done.
2. **Kosh after his death.** `signGate` lets Kosh broker until the end of 2260. In canon Kosh is killed in *Interludes and Examinations*, between *Ship of Tears* (3.2) and *Shadow Dancing* (3.3). A player who reaches 12 pull late in 2260 meets a dead Kosh. The file's own todo says Neris Quill takes over after Kosh's death; that scene does not exist yet, and 3.3's Route V already speaks as if the player knows Quill ("a voice you know from Valens Passage").
3. **The Vorlon question is never asked.** The ◇ side's UI name is "Who are you?" (decision 10: UI text, not a quotation). Kosh's scene asks nothing. Morden's question has been asked since 2258 and is repeated here. The counterpart should be present, in Kosh's own words, without quoting an unlisted line.
4. The compact `remember` effects are positive for the broker on sign and negative on break; fine, and compacts carry no pull.

## Threads

```json threads
{
  "missionId": "compact-vorlon",
  "memorableMoment": "The Blue Sector corridor empties, and the Vorlon ambassador, whom the station has just seen as an angel, tells you that you have kept your word.",
  "plants": [
    {"flag": "canon.koshDead", "meaning": "(proposed) set when ch3-ship-of-tears resolves; Kosh no longer brokers, Neris Quill does", "payoff": "ch3-shadow-dancing quill (Quill names Kosh's death) | compact-vorlon signGate (proposed `not` canon.koshDead)"}
  ],
  "payoffs": [
    {"flag": "ch2.clinicCargo", "from": "ch2-twilight", "how": "Kosh voice on 'smuggled' (re-keyed with option A); Morden voice on 'declared' in compact-shadow"},
    {"flag": "ch1.mordenAnswer", "from": "ch1-chrysalis", "how": "(proposed) Kosh voice when the flag is set: he knows another has asked what you want; he does not care what you want"},
    {"flag": "canon.vorlonsRevealed", "from": "ch2-twilight", "how": "the offer opens only after the garden scene"}
  ],
  "secret": null
}
```

## Excitement opportunities

| # | Idea | Lever | Size | Serves |
|---|---|---|---|---|
| 1 | **The Vorlon question, in Kosh's words.** A voice on `offer` when `ch1.mordenAnswer` is set: Kosh says the other one asked what you want, and that the question is small. Then the existing "Answer with your hands." The player hears the two questions set against each other without a quoted line. | voice with `when` | writing | Vorlon counterpart to Morden |
| 2 | **Quill after Kosh.** Add `canon.koshDead` (set on 3.2 success or failure) and a `compact-vorlon-quill` definition at Valens Passage with the same gate plus that flag; Kosh's gate gains `not` that flag. The speaker registry already has an `untilFlag` field (null for Kosh today), so Kosh's registry entry can end on the same flag. | new compact definition; flag; registry `untilFlag` | content + writing | canon; fixes 3.3 Route V's "voice you know" |
| 3 | **Morden remembers the crates.** A `compact-shadow` voice on `ch2.clinicCargo='declared'` (after option A): paying the occupation its duty was sensible; his associates like sensible. | voice with `when` | writing | option A follow-on |

## Decisions for the owner

- **D1 (needed with option A):** re-key Kosh's 2.3 voice and add Morden's.
- **D2:** add `canon.koshDead` and the Neris Quill compact scene (Chapter 3 needs it for Route V).
