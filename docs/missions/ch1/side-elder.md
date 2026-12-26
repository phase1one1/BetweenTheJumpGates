# What an elder owes (`side-elder`)

| | |
|---|---|
| Canon event | Narn-Centauri tension on Babylon 5 after the Ragesh raid, with G'Kar as Narn ambassador (*Midnight on the Firing Line*, S1) |
| Year, place | 2258 (no upper year limit); Tau Ceti (Cutter Anchorage) to Babylon 5 Blue Sector |
| Contact | Kessa Dorn, cutter dispatcher (`wayfarer/wayfarer-port`, approach `person`), for Ta'Ren (renamed from Jessa Kade on 2026-12-02; display text only) |
| Directors | G'Kar (one voice line, conditional); originals Ta'Ren and Ves'Tara |
| Kind, version | arc (side story), `version: 14`; gate: 1.1 resolved and Blue Sector access |

## Player fantasy
You are trusted with something sacred to a people at war, and you decide what a custom is worth against three tired workers who want to get home. The moment to remember: Ta'Ren's "It lives. So do we, a little longer."

## Beat sheet

| Node | Player does | Sees and hears | Feeling | Threat, owner | Can fail by | Duration |
|---|---|---|---|---|---|---|
| `passage` | **Fork**: carry the plant alone by Narn custom, or sell passage to three unpaid Narn workers | Kessa Dorn explains the custom; Ves'Tara offers 60 cr for their seats | a kind ◆ against a respectful ◇ | none | — | 1-2 min |
| `home` | Fly two jumps to Babylon 5 and dock with the plant | At undock in Tau Ceti the fork answers: Kessa Dorn says the hold is sealed (◇), or a worker promises to keep quiet around the plant (◆). On arrival in Epsilon traffic warns of an unregistered ship shadowing small cargo; once it is destroyed or disabled Londo Mollari offers six credits and half a bottle for the plant (to 2260), and a pilot who outruns it does not hear him; on the ◆ path a worker asks, as the opportunist closes to 900 m, whether it wants the plant or them | wary | one Salt Jackal "Opportunist" near the station lane; **player** (fight or outrun) | ship destroyed (the plant is lost) | 3-5 min |
| `rite` | Continue | Ta'Ren, who gives you a place beside him (if custom); Ves'Tara's line about the three names (if passage); G'Kar's jab if you sold the log to Londo in 1.1 | warmth | none | — | 30-60 s |
| `lost` | Continue | An empty pot; Ta'Ren tells everyone why | shame | none | — | 30 s |

## Forks

| Option | Mark | Why | Sets | Pays off |
|---|---|---|---|---|
| `custom` Carry the offering by Narn custom | ◇ | custom, the rules; no canon camp | `side.elder='custom'`; Narn +4; Ta'Ren + | Ta'Ren's trust in the 2.2 scene; who Ves'Tara trusts |
| `passage` Sell passage on the same run | ◆ | own interest (60 cr), and kind | `side.elder='passage'`; +60 cr; civilian +4; Ves'Tara + | Ves'Tara's voice in `rite`; same later readers |

This is the plan's "◆ can be kind" case, and a good one. No canon camp is touched; G'Kar only speaks.

## Rewards

| Outcome | Credits | Other |
|---|---|---|
| Success | 130 (+60 passage) | Narn purchase licence level 2; Narn +2, and the fork’s standing; pull +2; Ta'Ren or Ves'Tara remembers |
| Failure (plant lost) | 0 (+60 if passage) | pull +1 to each side |

## Experience

```json experience
{
  "missionId": "side-elder",
  "nodes": {
    "passage": {"playerJob": "choice", "maxSeconds": 120},
    "home": {"playerJob": "deliver", "withoutPlayer": "any", "withPlayer": "success", "firstContactSeconds": [30, 150], "maxDeadAirSeconds": 120, "maxSeconds": 360, "threatOwner": "shared"},
    "rite": {"playerJob": "dialogue", "maxSeconds": 60},
    "lost": {"playerJob": "dialogue", "maxSeconds": 60}
  }
}
```

`home` node time starts at Cutter Anchorage, so first contact includes two jumps (about 35 s as now flown). `withoutPlayer` is `any` because outrunning the opportunist is a valid play, so `threatOwner` is `shared` (corrected 2026-12-02, proposal 13).

```json threads
{
  "missionId": "side-elder",
  "memorableMoment": "Ta'Ren lifts the living G'Quan Eth from your hold: \"It lives. So do we, a little longer.\"",
  "plants": [
    {"flag": "side.elder", "meaning": "custom: the plant flew alone by Narn custom; passage: three unpaid Narn workers rode home beside it for Ves'Tara's 60 cr", "payoff": "in-mission Tau Ceti and Epsilon hails and the rite voice; planned ch2: Ta'Ren's trust, or Ves'Tara's, in a Narn scene"}
  ],
  "payoffs": [
    {"flag": "ch1.raiderLog", "from": "ch1-firing-line", "how": "G'Kar voice line in rite when the log was sold to Londo (2258-2259 only)"}
  ],
  "secret": null
}
```

## Intent vs current build

1. **Fixed (v5): two Jessas.** The dispatcher is now Kessa Dorn (contact, offer, premise, scene text and the Cutter Anchorage venue resident). Internal ids are unchanged; no save stores the name.
2. **Fixed (v5): the fork is felt in flight.** A `when`-gated presence hail at Tau Ceti for each option, and on the ◆ path a worker's proximity hail as the opportunist closes (900 m, so it lands a few seconds after the traffic warning rather than with it).
3. **Suspicion: the threat has no stake beyond the player's own hull.** The plant is lost only if the ship dies, and a Salt Jackal is unlikely to kill a Meridian. The tension is mostly the warning hail. That is acceptable for a side story; noted so the storyboard reports it.
4. **Partly fixed (v5): dead air on the two-jump leg.** The Tau Ceti undock now has a hail; the jump itself (about 52 s) is the only quiet stretch, and the storyboard counts it as dead air (tool limit, proposal 14b).
5. The G'Kar voice is gated on the year and the Narn surrender flag, so a late player doesn't hear a 2258 jab. Fine.
6. `rite` and `lost` have no `at`, so they follow the delivery directly. Fine.

## Decisions for the owner

- **D1 (recommended):** rename Jessa Kade (for example "Kessa Dorn"). This is a content-only change, but the contact id and existing saves need care, so it goes to the coordinator.
- **D2 (recommended):** add one hail from the workers, or from Ves'Tara, when the opportunist is close (existing proximity trigger), so Fork ◆ shows up in flight.
