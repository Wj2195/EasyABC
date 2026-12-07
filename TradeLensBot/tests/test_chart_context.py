import copy
import json
from pathlib import Path
import tempfile
import unittest

from chart_context import build_context, ema_series, indicators, prepare_review
from core import candidates
from test_core import NOW, snapshot


class ChartContextTests(unittest.TestCase):
    def test_context_contains_same_closed_candles_clock_and_news_window(self):
        data = snapshot()
        data["news"]["source"] = "Fixture calendar"
        data["news"]["events"] = [{"epoch": NOW + 7200, "pairs": ["EUR/USD"],
                                   "title": "Fixture release", "currency": "EUR", "impact": "High"}]
        original = copy.deepcopy(data)
        signal = candidates(data, NOW)[0]
        enriched = build_context(data, signal, NOW)
        context = enriched["market_context"]
        self.assertEqual(set(context["timeframes"]), {"15m", "1h", "1d"})
        self.assertEqual(context["snapshot_age_seconds"], 0)
        self.assertEqual(context["news"]["events"][0]["seconds_from_review"], 7200)
        self.assertEqual(context["news"]["restriction_window"]["future_seconds"], 3600)
        self.assertEqual(context["news"]["age_seconds"], 0)
        for tf, frame in context["timeframes"].items():
            self.assertEqual(frame["candles"], data["rows"]["EUR/USD"]["timeframes"][tf]["candles"])
            self.assertEqual(frame["seconds_since_last_close"], 0)
            self.assertAlmostEqual(frame["indicators"]["rsi14"], 50)
            self.assertAlmostEqual(frame["indicators"]["atr14"], .02)
        self.assertEqual(data, original)
        self.assertNotIn("market_context", signal)

    def test_indicator_reference_values_and_warmup(self):
        self.assertEqual(ema_series([1, 2, 3, 4], 3), [None, None, 2, 3])
        for rising in (True, False):
            prices = list(range(1, 61)) if rising else list(range(60, 0, -1))
            bars = [{"h": p + .5, "l": p - .5, "c": p} for p in prices]
            result = indicators(bars)
            self.assertAlmostEqual(result["rsi14"], 100 if rising else 0)
            self.assertAlmostEqual(result["atr14"], 1.5)
            self.assertAlmostEqual(result["ema20"], 50.5 if rising else 10.5)
            self.assertAlmostEqual(result["ema50"], 35.5 if rising else 25.5)
        self.assertIsNone(indicators(bars[:20])["ema50"])
        # 13 unit gains, one unit loss, then a two-unit loss: one Wilder update.
        mixed = list(range(1, 15)) + [13, 11]
        result = indicators([{"h": p + .5, "l": p - .5, "c": p} for p in mixed])
        self.assertAlmostEqual(result["rsi14"], 100 * 169 / 210)
        self.assertAlmostEqual(result["atr14"], 22 / 14)

    def test_bad_ohlc_duplicates_forming_and_mismatched_candles_are_rejected(self):
        for kind in ("ohlc", "duplicate", "forming", "mismatch", "nan", "few"):
            data = snapshot()
            signal = candidates(data, NOW)[0]
            frame = data["rows"]["EUR/USD"]["timeframes"]["15m"]
            if kind == "ohlc": frame["candles"][-1]["h"] = 1.0
            if kind == "duplicate": frame["candles"][-1]["t"] = frame["candles"][-2]["t"]
            if kind == "forming": frame["candles"][-1]["t"] = NOW
            if kind == "mismatch": frame["candle_epoch"] -= 900
            if kind == "nan": frame["candles"][-1]["o"] = float("nan")
            if kind == "few": frame["candles"] = frame["candles"][-10:]
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                build_context(data, signal, NOW)

    def test_expired_data_and_changed_news_block_preparation(self):
        data = snapshot(); signal = candidates(data, NOW)[0]
        with self.assertRaises(ValueError):
            build_context(data, signal, NOW + 1801)
        data["news"]["usable"] = False
        with self.assertRaises(ValueError):
            build_context(data, signal, NOW)

    def test_archive_png_and_json_match_payload_and_reject_path_escape(self):
        data = snapshot(); signal = candidates(data, NOW)[0]
        with tempfile.TemporaryDirectory() as tmp:
            enriched, evidence = prepare_review(data, signal, NOW, tmp)
            chart = Path(evidence["chart"])
            self.assertEqual(chart.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
            self.assertGreater(chart.stat().st_size, 10_000)
            self.assertEqual(json.loads(Path(evidence["context"]).read_text()), enriched)
            self.assertEqual(len(evidence["chart_sha256"]), 64)
            self.assertEqual(list(chart.parent.glob("*.tmp*")), [])
            with self.assertRaises(ValueError):
                prepare_review(data, {**signal, "id": "../escape"}, NOW, tmp)
