"""One-minute public FX candles for research. Never resample a longer timeframe."""
import json
import time
from urllib.request import Request, urlopen

from core import PAIRS, finite

MINUTE = 60
MAX_AGE = 90


class MinuteUnavailable(ValueError):
    """Missing or unusable market data is retryable. It must never produce a PASS."""


def symbol(pair):
    if pair not in PAIRS:
        raise MinuteUnavailable("Pair outside the FX allowlist")
    return pair.replace("/", "") + "=X"


def valid_bar(b):
    return (isinstance(b, dict) and all(finite(b.get(k)) and b[k] > 0 for k in ("t", "o", "h", "l", "c"))
            and b["t"] % MINUTE == 0
            and b["l"] <= min(b["o"], b["c"]) <= max(b["o"], b["c"]) <= b["h"])


def parse_minutes(pair, payload, now):
    expected = {symbol(pair)}
    if pair.startswith("USD/"):
        expected.add(pair[-3:] + "=X")
    try:
        chart = payload["chart"]
        if chart.get("error") or len(chart["result"]) != 1:
            raise MinuteUnavailable("Missing minute series")
        series = chart["result"][0]
        meta = series["meta"]
        if (meta.get("symbol") not in expected or meta.get("dataGranularity") != "1m"
                or meta.get("currency") != pair[-3:] or meta.get("instrumentType") != "CURRENCY"):
            raise MinuteUnavailable("Wrong FX pair, currency or minute interval")
        ts = series["timestamp"]
        q = series["indicators"]["quote"][0]
        fields = ("open", "high", "low", "close")
        if not isinstance(ts, list) or len(ts) > 10000 or any(not isinstance(q[k], list) or len(q[k]) != len(ts) for k in fields):
            raise MinuteUnavailable("Inconsistent minute arrays")
        bars = []
        previous = 0
        for i, t in enumerate(ts):
            # Yahoo can append a single off-grid indicative tick. Never call it a candle.
            if not finite(t) or t % MINUTE or t + MINUTE > now:
                continue
            if t <= previous:
                raise MinuteUnavailable("Duplicate or unsorted minute series")
            previous = t
            bar = {"t": int(t), **{k[0]: q[k][i] for k in fields}}
            if valid_bar(bar):
                bars.append(bar)
        if not bars:
            raise MinuteUnavailable("No closed one-minute data")
        return bars
    except (KeyError, IndexError, TypeError, AttributeError, OverflowError) as exc:
        raise MinuteUnavailable("Invalid minute feed response") from exc


def fetch_minutes(pair, history=False):
    span = "5d" if history else "1d"
    url = "https://query1.finance.yahoo.com/v8/finance/chart/" + symbol(pair) + "?interval=1m&range=" + span
    request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; TradeLensAI/0.5.2)",
                                    "Cache-Control": "no-cache", "Accept": "application/json"})
    # Capture before I/O so a forming bar cannot become final in transit.
    requested_at = time.time()
    try:
        with urlopen(request, timeout=12) as response:
            raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise MinuteUnavailable("Minute response too large")
        return parse_minutes(pair, json.loads(raw), requested_at)
    except MinuteUnavailable:
        raise
    except (OSError, ValueError, TimeoutError) as exc:
        raise MinuteUnavailable("Cannot read 1m feed for " + pair + " (" + str(exc)[:100] + ")") from exc


def recent_minutes(bars, now):
    if not bars or not valid_bar(bars[-1]):
        raise MinuteUnavailable("Missing latest closed minute")
    age = now - bars[-1]["t"] - MINUTE
    if not 0 <= age <= MAX_AGE:
        raise MinuteUnavailable("Latest closed 1m candle is stale or ahead of this PC")
    # Cut at the most recent gap. Do not interpolate, including across a weekend.
    recent = []
    for b in reversed(bars[-60:]):
        if not valid_bar(b) or (recent and recent[-1]["t"] - b["t"] != MINUTE):
            break
        recent.append(b)
    if len(recent) < 20:
        raise MinuteUnavailable("Need 20 consecutive closed 1m candles")
    return list(reversed(recent))
