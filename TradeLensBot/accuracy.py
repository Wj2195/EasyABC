"""Forward measurements in the same local journal as the five-minute reviews."""
import json

from minute_feed import MinuteUnavailable
from short_term import GRACE, measure, timed_touch

SCHEMA = """CREATE TABLE IF NOT EXISTS observations_5m (
    id TEXT PRIMARY KEY, pair TEXT NOT NULL, direction TEXT NOT NULL,
    cost REAL NOT NULL, opens INTEGER NOT NULL, closes INTEGER NOT NULL,
    screened INTEGER NOT NULL, ai_passed INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'PENDING', gross REAL, net REAL)"""


class Accuracy:
    def __init__(self, journal):
        self.journal = journal
        with journal.connect() as db:
            db.execute(SCHEMA)
            db.execute("CREATE INDEX IF NOT EXISTS pending_5m ON observations_5m(state,closes)")

    def record(self, signal, status, data, now):
        """Commit selection and the predeclared window together, before any future price is known."""
        plan = data["short_term"]
        passed = status in ("READY", "SIMULATED")
        if (not now < plan["opens"] <= now + 60 or plan["opens"] % 60
                or plan["closes"] - plan["opens"] != 300 or (passed and not plan["passed"])):
            raise ValueError("Invalid observation window or status")
        key, pair, side = signal["id"], signal["pair"], signal["direction"]
        with self.journal.connect() as db:
            saved = db.execute("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?)",
                               (key, pair, side, status, now, json.dumps(data, allow_nan=False)))
            if not saved.rowcount:
                return False
            db.execute("""INSERT INTO observations_5m
                (id,pair,direction,cost,opens,closes,screened,ai_passed) VALUES (?,?,?,?,?,?,?,?)""",
                       (key, pair, side, plan["cost_pips"], plan["opens"], plan["closes"],
                        int(plan["passed"]), int(passed)))
        return True

    def settle(self, now, fetch, cancelled=lambda: False):
        """Look up exact expired windows once per pair. A delayed scanner never supplies labels."""
        changed = []
        with self.journal.connect() as db:
            rows = db.execute("""SELECT o.id,o.pair,o.direction,o.opens,o.closes,o.cost,e.status,e.data
                FROM observations_5m o JOIN events e ON o.id=e.id
                WHERE o.state='PENDING' AND o.closes<=? ORDER BY o.pair,o.opens""", (now,)).fetchall()
        cache = {}
        for key, pair, side, start, end, cost, status, raw in rows:
            if cancelled():
                break
            if pair not in cache:
                try:
                    cache[pair] = fetch(pair, history=True)
                except MinuteUnavailable as exc:
                    changed.append(pair + " measurement delayed: " + str(exc))
                    cache[pair] = []
            bars = cache[pair]
            result = measure(pair, side, start, end, cost, bars, now)
            if result is None:
                continue
            data = json.loads(raw)
            data["measurement"] = result
            if status == "SIMULATED":
                if result["state"] == "NO_DATA":
                    status = "NO_DATA"
                else:
                    status, data["outcome_at"] = timed_touch(side, data["levels"], bars)
                changed.append(pair + " " + status)
            elif status == "READY":
                status = "REVIEWED" if result["state"] == "CLOSED" else "NO_DATA"
            with self.journal.connect() as db:
                saved = db.execute("""UPDATE observations_5m SET state=?,gross=?,net=?
                    WHERE id=? AND state='PENDING'""", (result["state"], result.get("gross_pips"),
                                                          result.get("net_pips"), key))
                if saved.rowcount:
                    db.execute("UPDATE events SET status=?,data=? WHERE id=?",
                               (status, json.dumps(data, allow_nan=False), key))
            if result["state"] == "NO_DATA":
                changed.append(pair + " incomplete 5m window excluded from accuracy")
        return changed

    def summary(self, cost):
        # The GUI history has a display limit. Totals cover all recorded windows at this cost.
        with self.journal.connect() as db:
            rows = db.execute("""SELECT screened,ai_passed,state,gross,net
                              FROM observations_5m WHERE cost=?""", (cost,)).fetchall()
        groups = (("All measured candidates", rows),
                  ("Activity filter", [r for r in rows if r[0]]),
                  ("AI passed", [r for r in rows if r[1]]))
        result = []
        for label, group in groups:
            closed = [r for r in group if r[2] == "CLOSED"]
            n = len(closed)
            result.append({"group": label, "observed": len(group), "closed": n,
                           "pending": sum(r[2] == "PENDING" for r in group),
                           "missing": sum(r[2] == "NO_DATA" for r in group),
                           "direction": sum(r[3] > 0 for r in closed),
                           "after_cost": sum(r[4] > 0 for r in closed),
                           "mean_net": sum(r[4] for r in closed) / n if n else None})
        return result


def rate(hits, total):
    return f"{hits}/{total} ({100*hits/total:.1f}%)" if total else "No results"
