"""Finite specification models. Not game/server/database implementation tests."""
from collections import deque
import json


def explore(name, initial, actions, invariant, flawed=False):
    queue = deque([(initial, ())])
    seen = {initial}
    edges = 0
    while queue:
        state, trace = queue.popleft()
        if not invariant(state):
            return {"model": name, "valid": False, "states": len(seen),
                    "transitions": edges, "counterexample": list(trace)}
        for label, step in actions:
            nxt = step(state, flawed)
            if nxt is None or nxt == state:
                continue
            edges += 1
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, trace + (label,)))
        assert len(seen) <= 20000, "Model exceeded finite exploration budget"
    return {"model": name, "valid": True, "states": len(seen),
            "transitions": edges, "counterexample": []}


def patron_actions():
    # closed, V stage, S stage (0/accepted/sealed/claimed), choice owner,
    # current patron, live permission mask, historical permission mask
    out = []
    for patron in (1, 2):
        def reserve(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            stage = v if p == 1 else h
            if stage or closed or (not bug and (owner or active not in (0, p))):
                return None
            return (closed, 1 if p == 1 else v, 1 if p == 2 else h,
                    p, active, live, hist)
        def success(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            if (v if p == 1 else h) != 1:
                return None
            return (closed, 2 if p == 1 else v, 2 if p == 2 else h,
                    owner, active, live, hist)
        def claim(s, bug, p=patron):
            closed, v, h, owner, active, live, hist = s
            if (v if p == 1 else h) != 2:
                return None
            bit = 1 << (p - 1)
            if bug:
                active, live = p, live | bit
            elif owner == p and not closed:
                active, live = p, bit
            return (closed, 3 if p == 1 else v, 3 if p == 2 else h,
                    0 if owner == p else owner, active, live, hist | bit)
        out.extend([(f"reserve_{patron}", reserve),
                    (f"success_{patron}", success),
                    (f"land_claim_{patron}", claim)])
    def close(s, bug):
        c, v, h, owner, active, live, hist = s
        return (1, v, h, owner, 0, 0, hist)
    out.append(("finale_closes_sponsors", close))
    return out


def patron_ok(s):
    closed, v, h, owner, active, live, hist = s
    expected = 0 if active == 0 else 1 << (active - 1)
    return live == expected and not (closed and (active or live))


def landing_actions():
    # shared success, current dock mask, claim mask, valid proof mask, pay A, pay B
    out = []
    def success(s, bug):
        done, dock, claim, proof, a, b = s
        if done:
            return None
        return (1, dock, 3 if bug else claim, proof, 1 if bug else a, 1 if bug else b)
    out.append(("shared_success", success))
    for i in range(2):
        def dock(s, bug, i=i):
            d, mask, claim, proof, a, b = s
            return (d, mask | (1 << i), claim, proof, a, b)
        def undock(s, bug, i=i):
            d, mask, claim, proof, a, b = s
            return (d, mask & ~(1 << i), claim, proof, a, b)
        def claim(s, bug, i=i):
            d, mask, claims, proof, a, b = s
            bit = 1 << i
            if not d or not mask & bit or claims & bit:
                return None
            return (d, mask, claims | bit, proof | bit,
                    a + (i == 0), b + (i == 1))
        out.extend([(f"dock_{i}", dock), (f"undock_{i}", undock),
                    (f"claim_{i}", claim)])
    return out


def landing_ok(s):
    done, dock, claims, proof, a, b = s
    return a <= 1 and b <= 1 and claims & ~proof == 0 and (not (a or b) or done)


def phase_actions():
    # epoch, finished, live patron alignment
    def finish(s, bug):
        epoch, finished, aligned = s
        if finished:
            return None
        return (epoch, 1, 1 if bug or epoch == 0 else aligned)
    def cutover(s, bug):
        epoch, finished, aligned = s
        return (1, finished, 0)
    return [("old_run_success", finish), ("chapter_cutover", cutover)]


def cargo_actions():
    # owned units, sold units, delivered units, cached observation, success
    def inspect(s, bug):
        owned, sold, delivered, cached, done = s
        return (owned, sold, delivered, bool(owned), done)
    def sell(s, bug):
        owned, sold, delivered, cached, done = s
        if not owned:
            return None
        return (0, sold + 1, delivered, cached, done)
    def deliver(s, bug):
        owned, sold, delivered, cached, done = s
        if done or not (cached if bug else owned):
            return None
        return (0, sold, delivered + 1, cached, 1)
    return [("observe_cargo", inspect), ("sell_cargo", sell), ("deliver_cargo", deliver)]


def cargo_ok(s):
    owned, sold, delivered, cached, done = s
    return owned + sold + delivered == 1 and bool(done) == bool(delivered)


def objective_actions():
    # attempt generation, current count, valid unique entity mask
    out = []
    for event_gen in (0, 1):
        for entity in (0, 1):
            def notify(s, bug, g=event_gen, entity=entity):
                generation, count, seen = s
                # Generation 1 can emit only after its attempt exists.
                if g > generation or count >= 3:
                    return None
                bit = 1 << entity
                if not bug and (g != generation or seen & bit):
                    return None
                valid_seen = seen | bit if g == generation else seen
                return (generation, count + 1, valid_seen)
            out.append((f"notify_attempt{event_gen}_pod{entity}", notify))
    def retry(s, bug):
        generation, count, seen = s
        return None if generation else (1, 0, 0)
    out.append(("retry_new_attempt", retry))
    return out


def pity_actions():
    # miss counter, committed sequence, snapshot A/B (seq,miss), committed mask, rares
    out = []
    for i in (0, 1):
        def begin(s, bug, i=i):
            miss, seq, a, b, committed, rares = s
            snap = a if i == 0 else b
            if committed & (1 << i) or snap != (-1, -1):
                return None
            return (miss, seq, (seq, miss) if i == 0 else a,
                    (seq, miss) if i == 1 else b, committed, rares)
        def commit(s, bug, i=i):
            miss, seq, a, b, committed, rares = s
            snap = a if i == 0 else b
            if committed & (1 << i) or snap == (-1, -1):
                return None
            if not bug and snap[0] != seq:
                return (miss, seq, (-1, -1) if i == 0 else a,
                        (-1, -1) if i == 1 else b, committed, rares)
            # Fix the ordinary RNG to misses, isolating the guarantee mechanism.
            rare = snap[1] == 9
            return (0 if rare else snap[1] + 1, seq + 1, a, b,
                    committed | (1 << i), rares + rare)
        out.extend([(f"begin_{i}", begin), (f"commit_{i}", commit)])
    return out


def pity_ok(s):
    miss, seq, a, b, committed, rares = s
    return (seq == committed.bit_count() and
            (seq == 0 or (rares == 1 and miss == seq - 1)))


def run():
    suites = [
        ("patron_lifecycle", (0, 0, 0, 0, 0, 0, 0), patron_actions(), patron_ok),
        ("personal_landing", (0, 0, 0, 0, 0, 0), landing_actions(), landing_ok),
        ("chapter_world_epoch", (0, 0, 0), phase_actions(), lambda s: not (s[0] and s[2])),
        ("freight_conservation", (1, 0, 0, False, 0), cargo_actions(), cargo_ok),
        ("objective_generation", (0, 0, 0), objective_actions(),
         lambda s: s[1] == s[2].bit_count()),
        ("concurrent_pity", (9, 0, (-1, -1), (-1, -1), 0, 0), pity_actions(), pity_ok),
    ]
    corrected, regressions = [], []
    for name, initial, actions, invariant in suites:
        good = explore(name, initial, actions, invariant)
        bad = explore(name, initial, actions, invariant, flawed=True)
        assert good["valid"], good
        assert not bad["valid"], f"Regression variant not detected: {name}"
        corrected.append(good)
        regressions.append({"model": name, "caught_trace": bad["counterexample"]})
    report = {"scope": "Finite specification models; not game implementation tests",
              "corrected_models": corrected, "deliberate_regressions": regressions,
              "total_corrected_states": sum(x["states"] for x in corrected),
              "total_corrected_transitions": sum(x["transitions"] for x in corrected)}
    print(json.dumps(report, indent=2))
    return report


if __name__ == "__main__":
    run()
