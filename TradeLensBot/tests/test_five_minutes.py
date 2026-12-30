import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from accuracy import Accuracy, rate
from chart_context import build_context
from core import Journal, candidates
from minute_feed import fetch_minutes, parse_minutes, recent_minutes, symbol, MinuteUnavailable
from short_term import (check_cost, fix_window, measure, recheck, screen, seed_reason,
                        short_levels, timed_touch)
from test_core import NOW, snapshot, stamp


def minutes(end=NOW, n=60, step=.00015):
    result = []
    for i in range(n):
        start = 1.1 + i * step
        result.append({"t": end - (n - i)*60, "o": start, "h": start + step + .0001,
                       "l": start - .0001, "c": start + step})
    return result


def payload(bars):
    quote = {key: [b[key[0]] for b in bars] for key in ("open", "high", "low", "close")}
    series = {"meta": {"symbol": "EURUSD=X", "dataGranularity": "1m", "currency": "USD",
                       "instrumentType": "CURRENCY"}, "timestamp": [b["t"] for b in bars],
              "indicators": {"quote": [quote]}}
    return {"chart": {"result": [series], "error": None}}


def eligible():
    data = snapshot()
    signal = candidates(data, NOW)[0]
    plan, bars = screen(signal["pair"], signal["direction"], minutes(), NOW, 1)
    return data, {**signal, "short_term": plan, "minute_bars": bars}, fix_window(plan, NOW)


class FeedTests(unittest.TestCase):
    def test_bad_asset_is_rejected_before_http(self):
        with patch("minute_feed.urlopen") as call:
            for pair in ("XAU/USD", "Gold", "BTC/USD", "../A"):
                with self.assertRaises(MinuteUnavailable):
                    fetch_minutes(pair)
            call.assert_not_called()
        self.assertEqual(symbol("USD/JPY"), "USDJPY=X")

    def test_real_adapter_checks_time_at_request_not_at_response(self):
        bars = minutes(NOW+60)
        with patch("minute_feed.time.time", return_value=NOW), patch("minute_feed.urlopen") as op:
            op.return_value.__enter__.return_value.read.return_value = json.dumps(payload(bars)).encode()
            actual = fetch_minutes("EUR/USD")
            self.assertEqual(actual, bars[:-1])
            self.assertIn("interval=1m&range=1d", op.call_args.args[0].full_url)

    def test_partial_bar_and_off_grid_tick_are_excluded(self):
        bars = minutes()
        bars += [{**bars[-1], "t": NOW - 45}, {**bars[-1], "t": NOW}]
        self.assertEqual(parse_minutes("EUR/USD", payload(bars), NOW+20), minutes())

    def test_wrong_instrument_interval_or_arrays_fail(self):
        for changes in ({"currency":"CAD"}, {"instrumentType":"CRYPTOCURRENCY"},
                        {"dataGranularity":"5m"}, {"symbol":"USDEUR=X"}):
            source = payload(minutes())
            source["chart"]["result"][0]["meta"].update(changes)
            with self.assertRaises(MinuteUnavailable):
                parse_minutes("EUR/USD", source, NOW)
        source = payload(minutes())
        source["chart"]["result"][0]["indicators"]["quote"][0]["open"].pop()
        with self.assertRaises(MinuteUnavailable):
            parse_minutes("EUR/USD", source, NOW)

    def test_invalid_minute_creates_a_gap_and_duplicates_block(self):
        for value in (None, float("nan"), -1, 200, True):
            bars = minutes()
            bars[-5]["c"] = value
            with self.assertRaises(MinuteUnavailable):
                recent_minutes(parse_minutes("EUR/USD", payload(bars), NOW), NOW)
        bars = minutes()
        bars[-2]["t"] = bars[-3]["t"]
        with self.assertRaises(MinuteUnavailable):
            parse_minutes("EUR/USD", payload(bars), NOW)

    def test_stale_or_short_series_rejected(self):
        for bars in (minutes(NOW-120), minutes(NOW+60), minutes(n=19)):
            with self.assertRaises(MinuteUnavailable):
                recent_minutes(bars, NOW)
        self.assertEqual(len(recent_minutes(minutes(n=20), NOW)), 20)

    def test_candles_are_cut_at_an_older_gap(self):
        bars = minutes()
        bars.pop(-27)
        self.assertEqual(recent_minutes(bars, NOW), bars[-26:])


class ScreenTests(unittest.TestCase):
    def test_trailing_blocks_signed_moves_and_cost(self):
        _, signal, plan = eligible()
        self.assertTrue(plan["passed"])
        self.assertAlmostEqual(plan["median_range_pips"], 9.5)
        self.assertEqual(plan["signed_moves_pips"]["5"], 7.5)
        self.assertEqual(len(plan["trailing_5m_blocks"]), 4)
        self.assertEqual(plan["trailing_5m_blocks"][-1]["t"], NOW-300)
        blocked, _ = screen(signal["pair"], "SELL", minutes(), NOW, 4)
        self.assertFalse(blocked["passed"])
        self.assertLess(blocked["signed_moves_pips"]["5"], 0)
        self.assertFalse(screen("EUR/USD", "BUY", minutes(step=0), NOW, 0)[0]["passed"])
        for cost in (-1, float("nan"), True, float("inf")):
            with self.assertRaises(ValueError):
                check_cost(cost)

    def test_clock_news_and_15m_tick(self):
        data, sig, _ = eligible()
        self.assertTrue(seed_reason(data, sig, NOW+601))
        data["updated_at"] = stamp(NOW+900)
        self.assertTrue(seed_reason(data, sig, NOW+900))
        data = snapshot()
        data["news"]["events"] = [{"epoch": None, "pairs": ["EUR/USD"]}]
        self.assertTrue(seed_reason(data, sig, NOW))
        frame = data["rows"]["EUR/USD"]["timeframes"]["15m"]
        frame["candles"][-1]["t"] -= 1
        with self.assertRaises(MinuteUnavailable):
            seed_reason(data, sig, NOW)

    def test_5m_chart_has_newest_1m_prices_and_longer_context(self):
        data, sig, plan = eligible()
        result = build_context(data, sig, NOW)
        self.assertEqual(list(result["market_context"]["timeframes"]), ["1m", "15m", "1h"])
        self.assertNotIn("minute_bars", result)
        self.assertEqual(result["market_context"]["timeframes"]["1m"]["candles"], minutes())
        sig["short_term"]["reference_close"] = .01
        with self.assertRaises(ValueError):
            build_context(data, sig, NOW)

    def test_expired_review_revised_history_and_adverse_move(self):
        data, sig, _ = eligible()
        old = sig["minute_bars"]
        self.assertFalse(recheck(data, data, sig, old, old, NOW, NOW+10, 1))
        self.assertIn("expired", recheck(data, data, sig, old, old, NOW, NOW+91, 1))
        revised = copy.deepcopy(old)
        revised[-2]["h"] += .00001
        self.assertIn("revised", recheck(data, data, sig, old, revised, NOW, NOW+5, 1))
        moved = old + [{"t": NOW, "o": 1.109, "h": 1.109, "l": 1.100, "c": 1.100}]
        self.assertIn("moved", recheck(data, data, sig, old, moved, NOW, NOW+60, 1))
        fresh = copy.deepcopy(data)
        fresh["rows"]["EUR/USD"]["timeframes"]["1d"]["price"] += .02
        self.assertFalse(recheck(data, fresh, sig, old, old, NOW, NOW+5, 1))
        fresh["rows"]["EUR/USD"]["timeframes"]["1h"]["price"] += .02
        self.assertIn("changed", recheck(data, fresh, sig, old, old, NOW, NOW+5, 1))

    def test_intraday_ignores_excluded_daily_revisions_but_requires_same_hourly_data(self):
        data = snapshot()
        data["rows"]["EUR/USD"]["timeframes"]["1d"]["status"] = "Old / closed"
        plan, recent = screen("EUR/USD", "BUY", minutes(), NOW, 1)
        sig = {**candidates(data, NOW)[0], "short_term": plan, "minute_bars": recent}
        updated = copy.deepcopy(data)
        frames = updated["rows"]["EUR/USD"]["timeframes"]
        frames["1d"]["price"] += .4
        self.assertFalse(recheck(data, updated, sig, recent, recent, NOW, NOW+10, 1))
        del frames["1d"]
        self.assertFalse(recheck(data, updated, sig, recent, recent, NOW, NOW+10, 1))
        frames["1h"]["candles"][-2]["h"] += .001
        self.assertIn("changed", recheck(data, updated, sig, recent, recent, NOW, NOW+10, 1))
        frames["1h"]["candles"][-1]["t"] -= 1
        with self.assertRaises(MinuteUnavailable):
            seed_reason(updated, sig, NOW)
        with self.assertRaises(ValueError):
            build_context(updated, sig, NOW)
        self.assertFalse(recheck(data, snapshot(), sig, recent, recent, NOW, NOW+10, 1))

    def test_hold_starts_at_next_minute_and_always_requires_five_closed_minutes(self):
        plan = fix_window({}, NOW+59.9)
        start, end = plan["opens"], plan["closes"]
        self.assertEqual((start, end), (NOW+60, NOW+360))
        bars = minutes(end+60, 7)
        self.assertIsNone(measure("EUR/USD", "BUY", start, end, 1, bars, end-1))
        r = measure("EUR/USD", "BUY", start, end, 1, bars, end)
        self.assertEqual(r["gross_pips"], 7.5)
        self.assertEqual(r["net_pips"], 6.5)
        self.assertEqual(r["first_open"], bars[1]["o"])
        self.assertEqual(r["last_close"], bars[5]["c"])
        self.assertTrue(r["cleared_cost"])
        for missing in (bars[2:], bars[:3]+bars[4:], bars[:-2], bars[:3]+bars[2:]):
            self.assertIsNone(measure("EUR/USD", "BUY", start, end, 1, missing, end))
            self.assertEqual(measure("EUR/USD", "BUY", start, end, 1, missing, end+1800), {"state":"NO_DATA"})

    def test_flat_break_even_and_jpy_sell(self):
        bars = minutes(NOW+360, 5, step=0)
        def outcome():
            return measure("GBP/JPY", "SELL", NOW+60, NOW+360, 1, bars, NOW+360)
        self.assertFalse(outcome()["direction_correct"])
        bars[-1].update(l=1.08, c=1.09)
        self.assertTrue(outcome()["direction_correct"])
        self.assertFalse(outcome()["cleared_cost"])
        bars[-1]["c"] = 1.08
        self.assertEqual(outcome()["net_pips"], 1)
        self.assertTrue(outcome()["cleared_cost"])

    def test_touch_window_boundaries_and_ambiguity(self):
        _, sig, plan = eligible()
        levels = short_levels(sig, plan)
        self.assertAlmostEqual(levels["tp"]-levels["entry"], .00095*1.5)
        self.assertAlmostEqual(levels["entry"]-levels["sl"], .00095)
        both = {"h": 2, "l": .1}
        outside = [{**both, "t": NOW}, {**both, "t": NOW+360}]
        self.assertEqual(timed_touch("BUY", levels, outside), ("TIME_LIMIT", NOW+360))
        self.assertEqual(timed_touch("BUY", levels, [{**both, "t": NOW+60}])[0], "AMBIGUOUS")


class TrackingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.journal = Journal(Path(self.temp.name) / "test.sqlite")
        self.tracker = Accuracy(self.journal)

    def test_baseline_vs_filtered_vs_ai_passes(self):
        _, sig, plan = eligible()
        for i, (screened, status) in enumerate(((False,"WAIT"), (True,"WAIT"), (True,"READY"))):
            s = {**sig, "id":str(i)}
            data = {"short_term":{**plan, "passed":screened}}
            self.assertTrue(self.tracker.record(s,status,data,NOW))
            self.assertFalse(self.tracker.record(s,status,data,NOW))
        self.assertEqual(self.tracker.summary(1)[0]["pending"],3)
        self.tracker.settle(NOW+359, lambda *_: self.fail("unfinished"))
        calls = []
        def lookup(pair, history):
            calls.append(pair)
            return minutes(NOW+360,5)
        restarted = Accuracy(self.journal)
        restarted.settle(NOW+360, lookup)
        restarted.settle(NOW+400, lookup)
        self.assertEqual(calls, ["EUR/USD"])
        self.assertEqual([r["after_cost"] for r in restarted.summary(1)], [3,2,1])
        self.assertEqual(restarted.summary(2)[0]["closed"],0)
        self.assertEqual(rate(0,0), "No results")
        self.assertIn("1/3", rate(1,3))

    def test_gaps_do_not_score_and_old_15m_path_cannot_settle_new_paper(self):
        data, sig, plan = eligible()
        self.tracker.record(sig, "SIMULATED", {"short_term":plan,"levels":short_levels(sig, plan)}, NOW)
        data["updated_at"] = stamp(NOW+1800)
        data["rows"]["EUR/USD"]["timeframes"]["15m"]["candles"] = [{"t": NOW+900, "h":2, "l":0}]
        self.assertEqual(self.journal.reconcile(data, NOW+1800), [])
        self.assertTrue(self.journal.has_open(sig["pair"]))
        self.tracker.settle(NOW+360, lambda *a,**k: [])
        self.assertEqual(self.tracker.summary(1)[2]["pending"], 1)
        self.tracker.settle(NOW+2160, lambda *a,**k: [])
        self.assertEqual(self.tracker.summary(1)[2]["missing"], 1)
        self.assertEqual(self.tracker.summary(1)[2]["closed"], 0)
        self.assertFalse(self.journal.has_open(sig["pair"]))
