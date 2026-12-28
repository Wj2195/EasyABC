"""Five-minute research on closed 1m candles. No order handling."""
from datetime import datetime, timezone
import math
from statistics import median

from core import INTRADAY, active_timeframes, epoch, finite, intraday_reference, latest_interval, news_gate, paper_outcome
from minute_feed import MINUTE, MinuteUnavailable, recent_minutes, valid_bar

MINUTES = 5
DEFAULT_COST = 1.0
COST_MULTIPLE = 3
GRACE = 1800
MAX_REVIEW_SECONDS = 90


def stamp(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat()


def pip_size(pair):
    return .01 if pair.endswith("/JPY") else .0001


def check_cost(cost):
    if not finite(cost) or not 0 <= cost <= 100:
        raise ValueError("Enter a round-trip cost assumption between 0 and 100 pips.")


def seed_reason(snapshot, signal, now):
    """Revalidate the same evidence before requesting minutes and before review."""
    published = epoch(snapshot["updated_at"])
    if not 0 <= now - published <= 600:
        return "Need a scan within 10 minutes"
    frames = snapshot["rows"][signal["pair"]]["timeframes"]
    for tf in INTRADAY:
        problem = intraday_reference(frames.get(tf), tf, published, now)
        if problem:
            if not latest_interval(frames.get(tf), tf, published, now):
                return problem
            raise MinuteUnavailable(problem)
    if set(signal["forecasts"]) != set(active_timeframes(frames, now)):
        return "TradeLens coverage changed before review"
    return news_gate(snapshot, signal["pair"], now)[1]


def activity(pair, direction, recent, cost):
    """Four trailing non-overlapping blocks ending at the last completed minute."""
    check_cost(cost)
    pip = pip_size(pair)
    blocks = []
    for i in range(len(recent)-20, len(recent), 5):
        part = recent[i:i+5]
        blocks.append({"t": part[0]["t"], "o": part[0]["o"], "h": max(b["h"] for b in part),
                       "l": min(b["l"] for b in part), "c": part[-1]["c"]})
    typical = median((b["h"] - b["l"]) / pip for b in blocks)
    distinct = len({b["c"] for b in recent[-5:]})
    sign = 1 if direction == "BUY" else -1
    changes = {str(n): round(sign * (recent[-1]["c"] - recent[-n-1]["c"]) / pip, 6) for n in (1, 5, 10)}
    reason = ""
    if distinct < 3 or typical <= 0:
        reason = "Insufficient movement in the latest five minutes"
    elif typical < COST_MULTIPLE * cost:
        reason = "Typical five-minute range is below three times the assumed cost"
    return {"minutes": MINUTES, "cost_pips": cost, "reference_close": recent[-1]["c"],
            "last_close_utc": stamp(recent[-1]["t"] + MINUTE), "median_range_pips": typical,
            "minimum_range_pips": COST_MULTIPLE * cost, "distinct_recent_closes": distinct,
            "trailing_5m_blocks": blocks, "signed_moves_pips": changes,
            "passed": not reason, "reason": reason,
            "target": "Direction from next full minute open after final decision through five full minutes. A cost-adjusted hit must strictly exceed the round-trip assumption. No actual fills."}


def screen(pair, direction, bars, now, cost):
    recent = recent_minutes(bars, now)
    return activity(pair, direction, recent, cost), recent


def recheck(first, latest, signal, previous_bars, latest_bars, began, now, cost):
    pair = signal["pair"]
    if not 0 <= now - began <= MAX_REVIEW_SECONDS:
        return "Five-minute review expired before confirmation"
    if epoch(latest["updated_at"]) < epoch(first["updated_at"]):
        return "Confirmation snapshot went backwards"
    frames = latest.get("rows", {}).get(pair, {}).get("timeframes", {})
    if set(signal["forecasts"]) != set(active_timeframes(frames, now)):
        return "TradeLens coverage changed during review"
    for tf in signal["forecasts"]:
        old, new = first["rows"][pair]["timeframes"][tf], frames.get(tf) or {}
        if any(old.get(k) != new.get(k) for k in ("candle_epoch", "price", "candles", "forecasts", "validation")):
            return "TradeLens data changed during review"
    reason = seed_reason(latest, signal, now)
    if reason:
        return reason
    plan, recent = screen(pair, signal["direction"], latest_bars, now, cost)
    if not plan["passed"]:
        return plan["reason"]
    prices = {b["t"]: b for b in recent}
    if any(prices.get(b["t"]) != b for b in previous_bars[-10:]):
        return "Minute feed went backwards or revised recent candles"
    drift = abs(recent[-1]["c"] - previous_bars[-1]["c"]) / pip_size(pair)
    if drift >= .5 * signal["short_term"]["median_range_pips"]:
        return "Price moved too far while the AI was reviewing"
    return ""


def fix_window(plan, now):
    # No part of the minute containing the decision is used for scoring.
    start = (int(now) // MINUTE + 1) * MINUTE
    end = start + MINUTES * MINUTE
    return {**plan, "opens": start, "closes": end, "decision_utc": stamp(now),
            "measure_from_utc": stamp(start), "measure_until_utc": stamp(end)}


def short_levels(signal, plan):
    distance = plan["median_range_pips"] * pip_size(signal["pair"])
    price = plan["reference_close"]
    direction = 1 if signal["direction"] == "BUY" else -1
    tp, sl = price + direction * 1.5 * distance, price - direction * distance
    if not all(math.isfinite(v) and v > 0 for v in (price, tp, sl, distance)):
        raise ValueError("Invalid short-term reference levels")
    return {"entry": price, "tp": tp, "sl": sl, "entry_after": plan["opens"], "until": plan["closes"],
            "method": "Last confirmed 1m close. TP 1.5 and SL 1.0 times median range of four trailing five-minute blocks. Illustrative only."}


def measure(pair, direction, start, end, cost, bars, now):
    """Wait for the entire interval. Never bridge a missing bar or substitute a later one."""
    if now < end:
        return None
    expected = list(range(int(start), int(end), MINUTE))
    selected = [b for b in bars if isinstance(b, dict) and finite(b.get("t")) and start <= b["t"] < end]
    if (len(expected) != MINUTES or [b["t"] for b in selected] != expected
            or not all(valid_bar(b) for b in selected)):
        return None if now < end + GRACE else {"state": "NO_DATA"}
    first, last = selected[0]["o"], selected[-1]["c"]
    gross = round((last - first) * (1 if direction == "BUY" else -1) / pip_size(pair), 8)
    net = round(gross - cost, 8)
    return {"state": "CLOSED", "first_open": first, "last_close": last, "gross_pips": gross,
            "net_pips": net, "direction_correct": gross > 0, "cleared_cost": net > 0}


def timed_touch(direction, levels, bars):
    within = [b for b in bars if isinstance(b, dict) and finite(b.get("t"))
              and levels["entry_after"] <= b["t"] < levels["until"]]
    hit = paper_outcome({**levels, "direction": direction}, within)
    return hit or ("TIME_LIMIT", levels["until"])
