"""Validated snapshot candles, numeric indicators and a matching chart image."""
import copy
from datetime import datetime, timezone
import hashlib
import json
import re
from pathlib import Path

from core import TF, INTRADAY, active_timeframes, epoch, finite, fresh, intraday_reference, news_gate
from minute_feed import recent_minutes


def stamp(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat()


def ema_series(values, period):
    output = [None] * len(values)
    if len(values) >= period:
        value = sum(values[:period]) / period
        output[period - 1] = value
        for i in range(period, len(values)):
            value += 2 / (period + 1) * (values[i] - value)
            output[i] = value
    return output


def indicators(bars):
    closes = [b["c"] for b in bars]
    changes = [b - a for a, b in zip(closes, closes[1:])]
    gains, losses = sum(max(v, 0) for v in changes[:14]) / 14, sum(max(-v, 0) for v in changes[:14]) / 14
    ranges = [max(b["h"] - b["l"], abs(b["h"] - a["c"]), abs(b["l"] - a["c"]))
              for a, b in zip(bars, bars[1:])]
    atr = sum(ranges[:14]) / 14
    for change, true_range in zip(changes[14:], ranges[14:]):
        gains = (gains * 13 + max(change, 0)) / 14
        losses = (losses * 13 + max(-change, 0)) / 14
        atr = (atr * 13 + true_range) / 14
    rsi = 50 if gains == losses == 0 else 100 if losses == 0 else 100 - 100 / (1 + gains / losses)
    return {"ema20": ema_series(closes, 20)[-1], "ema50": ema_series(closes, 50)[-1],
            "rsi14": rsi, "atr14": atr}


def build_context(snapshot, signal, now):
    age = now - epoch(snapshot.get("updated_at"))
    if not -60 <= age <= 1800:
        raise ValueError("Snapshot expired before chart preparation")
    allowed, reason = news_gate(snapshot, signal["pair"], now)
    if not allowed:
        raise ValueError("Chart review blocked: " + reason)
    result = copy.deepcopy(signal)
    context = {"review_at": stamp(now), "snapshot_age_seconds": age,
               "source": "TradeLens snapshot candles; not XM live quotes",
               "time_semantics": "t is UTC candle-open epoch; candle close is t plus timeframe seconds",
               "indicator_method": "Last 60 closed bars only. EMA seeds with the first period SMA; RSI14 and ATR14 use Wilder smoothing. EMA50 is null below 50 bars. Indicators share the same data and are not independent confirmations.",
               "timeframes": {}}
    if "short_term" in result:
        minutes = recent_minutes(result.pop("minute_bars"), now)
        last_close = minutes[-1]["t"] + 60
        plan = result["short_term"]
        if stamp(last_close) != plan["last_close_utc"] or minutes[-1]["c"] != plan["reference_close"]:
            raise ValueError("Minute chart does not match review")
        context["timeframes"]["1m"] = {"candles": minutes, "closed_at": stamp(last_close),
            "seconds_since_last_close": now - last_close, "freshness_checked": True,
            "indicators": indicators(minutes), "source": "Yahoo Finance FX 1m, may contain single-price samples"}
        context["source"] = "Yahoo Finance 1m and TradeLens snapshot candles. No broker quotes."
    frames = snapshot["rows"][signal["pair"]]["timeframes"]
    active = active_timeframes(frames, now)
    if set(signal["forecasts"]) != set(active):
        raise ValueError("TradeLens coverage changed before chart preparation")
    for tf in active:
        seconds, frame = TF[tf], frames.get(tf, {})
        if tf in INTRADAY:
            problem = intraday_reference(frame, tf, epoch(snapshot["updated_at"]), now)
            if problem:
                raise ValueError(problem)
        if frame.get("status") != "Updated" or not fresh(frame.get("candle_epoch"), tf, now):
            raise ValueError(tf + " candles expired before chart preparation")
        bars = frame.get("candles", [])[-60:]
        if len(bars) < 20:
            raise ValueError("At least 20 closed candles required for " + tf + " chart")
        clean, previous = [], 0
        for bar in bars:
            if not all(finite(bar.get(k)) and bar[k] > 0 for k in ("t", "o", "h", "l", "c")):
                raise ValueError("Invalid OHLC/timestamp in " + tf + " chart")
            if not bar["l"] <= min(bar["o"], bar["c"]) <= max(bar["o"], bar["c"]) <= bar["h"]:
                raise ValueError("Inconsistent OHLC in " + tf + " chart")
            if bar["t"] <= previous or bar["t"] + seconds > now:
                raise ValueError("Unsorted, duplicate or unfinished candles in " + tf + " chart")
            previous = bar["t"]
            clean.append({k: bar[k] for k in ("t", "o", "h", "l", "c")})
        if clean[-1]["t"] != frame["candle_epoch"]:
            raise ValueError("Chart latest candle does not match forecast for " + tf)
        context["timeframes"][tf] = {"candles": clean, "closed_at": stamp(previous + seconds),
            "seconds_since_last_close": now - previous - seconds, "freshness_checked": True,
            "indicators": indicators(clean)}
    news = snapshot.get("news", {})
    events = []
    for event in news.get("events", []):
        when = event.get("epoch")
        if finite(when) and signal["pair"] in event.get("pairs", []) and -1800 <= when - now <= 86400:
            events.append({"at": stamp(when), "seconds_from_review": when - now,
                           **{k: str(event.get(k, ""))[:300] for k in ("title", "currency", "impact", "forecast", "previous")}})
    context["news"] = {"usable": news.get("usable") is True, "checked_at": news.get("checked_at"),
        "age_seconds": now - epoch(news["checked_at"]), "source": str(news.get("source", ""))[:300],
        "gate_clear": allowed, "restriction_window": {"past_seconds": 1800, "future_seconds": 3600},
        "event_scope": "Relevant pair events from 30 minutes before to 24 hours after review; at most 50 events. Not a complete live news service.",
        "event_count": len(events), "events_truncated": len(events) > 50,
        "events": sorted(events, key=lambda e: e["seconds_from_review"])[:50]}
    result["market_context"] = context
    return result


def render_chart(context_signal, destination):
    # Use the noninteractive backend: safe in the monitoring thread and a
    # PyInstaller executable, with no GUI or browser required to make charts.
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib.figure import Figure
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.patches import Rectangle

    context = context_signal["market_context"]
    panels = len(context["timeframes"])
    figure = Figure(figsize=(14, 14 if panels == 4 else 11), dpi=120, facecolor="#0e1726")
    FigureCanvasAgg(figure)
    axes = figure.subplots(panels, 1)
    for ax, (tf, frame) in zip(axes, context["timeframes"].items()):
        bars = frame["candles"]
        ax.set_facecolor("#152337")
        for i, bar in enumerate(bars):
            color = "#49d6ac" if bar["c"] >= bar["o"] else "#ff7b8a"
            ax.vlines(i, bar["l"], bar["h"], color=color, linewidth=1)
            bottom, height = min(bar["o"], bar["c"]), abs(bar["c"] - bar["o"])
            if height:
                ax.add_patch(Rectangle((i - .3, bottom), .6, height, color=color))
            else:
                ax.hlines(bottom, i - .3, i + .3, color=color, linewidth=1)
        closes = [b["c"] for b in bars]
        if tf == "1m" and sum(b["h"] == b["l"] for b in bars) >= len(bars) / 2:
            ax.plot(closes, color="#bbd8f0", linewidth=0.9, label="Sampled close")
        for period, color in ((20, "#ffcc66"), (50, "#75aaff")):
            if len(closes) < period:
                continue
            ax.plot(ema_series(closes, period), color=color, linewidth=1.2, label="EMA " + str(period))
        points = sorted(set([0, len(bars)//4, len(bars)//2, 3*len(bars)//4, len(bars)-1]))
        ax.set_xticks(points, [datetime.fromtimestamp(bars[i]["t"], timezone.utc).strftime("%d %b %H:%M") for i in points])
        values = frame["indicators"]
        ax.set_title(tf + " | " + str(len(bars)) + " closed bars | RSI14 " + format(values["rsi14"], ".1f")
                     + " | ATR14 " + format(values["atr14"], ".6g") + " | last close " + frame["closed_at"],
                     color="white", loc="left", fontsize=10, pad=9)
        ax.tick_params(colors="#c8d7ea", labelsize=8)
        ax.ticklabel_format(axis="y", style="plain", useOffset=False)
        ax.set_ylabel("Price", color="#c8d7ea")
        ax.grid(alpha=.14)
        for spine in ax.spines.values():
            spine.set_color("#40516a")
        ax.legend(loc="lower right", bbox_to_anchor=(1, 1.01), ncol=2, frameon=False, labelcolor="#c8d7ea", fontsize=8)
        ax.set_xlim(-1, len(bars))
    label = "Five-minute review" if "short_term" in context_signal else "Snapshot candles"
    votes = f"{context_signal['agreement']}/{context_signal['total']}"
    scope = "intraday" if context_signal["scope"] == "intraday" else "full"
    figure.suptitle(f"{context_signal['pair']} | {context_signal['direction']} candidate | {votes} {scope} | {label}",
                    color="white", fontsize=17, y=.982)
    figure.text(.06, .946, "Snapshot " + context_signal["snapshot_at"] + " | Prepared " + context["review_at"] + " | All chart times UTC",
                color="#c8d7ea", fontsize=9)
    figure.text(.06, .015, "Same OHLC data as the review payload. Candle spacing is by bar; weekend gaps are compressed. Not live XM quotes.", color="#c8d7ea", fontsize=9)
    figure.subplots_adjust(top=.90, bottom=.06, hspace=.40, left=.08, right=.98)
    target = Path(destination)
    temporary = target.with_suffix(".tmp.png")
    try:
        figure.savefig(temporary, format="png", facecolor=figure.get_facecolor())
        temporary.replace(target)
    finally:
        figure.clear()
        temporary.unlink(missing_ok=True)


def prepare_review(snapshot, signal, now, home):
    if not re.fullmatch(r"[0-9a-f]{64}", signal["id"]):
        raise ValueError("Invalid signal identity for chart archive")
    enriched = build_context(snapshot, signal, now)
    directory = Path(home) / "review-context" / signal["id"]
    directory.mkdir(parents=True, exist_ok=True)
    chart = directory / "chart.png"
    render_chart(enriched, chart)
    evidence = {"chart": str(chart), "chart_sha256": hashlib.sha256(chart.read_bytes()).hexdigest(),
                "context": str(directory / "context.json"), "review_at": enriched["market_context"]["review_at"]}
    content = json.dumps(enriched, indent=2, allow_nan=False)
    temporary = directory / "context.tmp"
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(directory / "context.json")
    return enriched, evidence
