import json
from pathlib import Path
import queue
import tempfile
import threading
import unittest
from unittest.mock import patch

try:
    import app
except ImportError:
    app = None

from core import Journal
from codex_bridge import CodexError
from test_core import NOW, snapshot
from test_five_minutes import minutes
from minute_feed import MinuteUnavailable


@unittest.skipIf(app is None, "tkinter unavailable on this platform")
class AppTriggerTests(unittest.TestCase):
    def setUp(self):
        fast = patch.object(app, "fetch_minutes", return_value=minutes())
        self.feed = fast.start()
        self.addCleanup(fast.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.desk = app.App.__new__(app.App)
        self.desk.stop = threading.Event()
        self.desk.stop.clear()
        self.desk.cancel_analysis = threading.Event()
        self.desk.events = queue.Queue()
        self.desk.closing = False
        self.desk.journal = Journal(self.home / "journal.sqlite")

    def tearDown(self):
        self.tmp.cleanup()

    def test_new_signal_triggers_codex_once_and_exports_analysis_without_orders(self):
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex", return_value={"decision":"PASS","score":90,"reason":"Fixture only"}) as codex, \
             patch.object(app, "analyse") as ollama:
            self.desk.work("", 85, False, "Codex CLI", "")
            self.desk.work("", 85, False, "Codex CLI", "")
            self.assertEqual(codex.call_count, 1)
            ollama.assert_not_called()
            context = codex.call_args.args[0]["market_context"]
            self.assertEqual(len(context["timeframes"]["15m"]["candles"]), 60)
            self.assertEqual(context["timeframes"]["1m"]["candles"], minutes())
            self.assertEqual(self.feed.call_count, 2)
            self.assertTrue(Path(codex.call_args.kwargs["image_paths"][0]).is_file())
        records = self.desk.journal.records()
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["status"], "READY")
        exports = list((self.home / "analysis-outbox").glob("*.json"))
        self.assertEqual(len(exports), 1)
        self.assertFalse(json.loads(exports[0].read_text())["execution_authorized"])

    def test_expiry_during_codex_review_is_saved_as_wait(self):
        now = [NOW]
        def review(*_, **__):
            now[0] += 1801
            return {"decision":"PASS","score":99,"reason":"Fixture only"}
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", side_effect=lambda:now[0]), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), patch.object(app, "analyse_codex", side_effect=review):
            self.desk.work("", 85, False)
        self.assertEqual(self.desk.journal.records()[0]["status"], "WAIT")

    def test_cli_error_pauses_monitoring_without_an_ollama_fallback(self):
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex", side_effect=CodexError("Fixture usage limit")), \
             patch.object(app, "analyse") as ollama:
            self.desk.work("", 85, False)
            ollama.assert_not_called()
        self.assertTrue(self.desk.stop.is_set())
        self.assertEqual(self.desk.journal.records(), [])


    def test_old_feed_waits_without_calling_codex_and_keeps_monitoring(self):
        with patch.object(app.time, "time", return_value=NOW + 7 * 3600), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, False)
            codex.assert_not_called()
        messages = list(self.desk.events.queue)
        status = [v for k, v in messages if k == "status"][-1]
        self.assertIn("Waiting for fresh TradeLens data", status)
        self.assertIn("420 min old", status)
        self.assertIn("Retrying every 60 seconds", status)
        self.assertFalse(self.desk.stop.is_set())
        self.assertEqual(self.desk.journal.records(), [])

    def test_fetch_failure_is_visible_in_status(self):
        with patch.object(app, "fetch_snapshot", side_effect=OSError("Network connection timed out")):
            self.desk.work("", 85, False)
        status = [v for k, v in self.desk.events.queue if k == "status"][-1]
        self.assertIn("Network connection timed out", status)
        self.assertFalse(self.desk.stop.is_set())

    def test_clock_ahead_feed_explains_pc_time_check(self):
        with patch.object(app.time, "time", return_value=NOW - 3600), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, False)
            codex.assert_not_called()
        status = [v for k, v in self.desk.events.queue if k == "status"][-1]
        self.assertIn("Check the PC date/time", status)


    def test_invalid_chart_data_never_reaches_codex(self):
        broken = snapshot()
        broken["rows"]["EUR/USD"]["timeframes"]["15m"]["candles"][-1]["o"] = 0
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=broken), patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, False)
            codex.assert_not_called()
        self.assertEqual(self.desk.journal.records(), [])

    def test_unavailable_1m_never_falls_back_to_15m(self):
        self.feed.side_effect = MinuteUnavailable("no minute prices")
        with patch.object(app.time, "time", return_value=NOW), patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, False)
            codex.assert_not_called()
        self.assertFalse(self.desk.journal.records())
        self.assertTrue(any("no minute prices" in line for key, line in self.desk.events.queue))

    def test_quiet_minutes_block_even_before_ai(self):
        self.feed.return_value = minutes(step=0)
        with patch.object(app.time, "time", return_value=NOW), patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, True)
            codex.assert_not_called()
        self.assertEqual(self.desk.journal.records()[0]["status"],"WAIT")
        self.assertEqual(app.Accuracy(self.desk.journal).summary(1)[1]["observed"], 0)

    def test_score_100_cannot_override_news_appearing_during_review(self):
        latest = snapshot()
        latest["news"]["events"] = [{"epoch": NOW+300, "pairs": ["EUR/USD"]}]
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", side_effect=[snapshot(), latest]), \
             patch.object(app,"analyse",return_value={"decision":"PASS","score":100,"reason":"Fixture"}):
            self.desk.work("local",85,True,"Ollama")
        self.assertEqual(self.desk.journal.records()[0]["status"],"WAIT")
        self.assertEqual(app.Accuracy(self.desk.journal).summary(1)[2]["observed"], 0)

    def test_simulation_expires_and_direction_is_measured_separately(self):
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse",return_value={"decision":"PASS","score":96,"reason":"Fixture"}):
            self.desk.work("local",85,True,"Ollama")
        row = self.desk.journal.records()[0]
        self.assertEqual(row["status"], "SIMULATED")
        price = row["data"]["levels"]["entry"]
        bars = [{"t":NOW+60*i, "o":price,"h":price+.0002,"l":price-.0002, "c":price+.0002} for i in range(1,6)]
        tracker = app.Accuracy(self.desk.journal)
        tracker.settle(NOW+360,lambda *a,**k:bars)
        row = self.desk.journal.records()[0]
        self.assertEqual(row["status"], "TIME_LIMIT")
        self.assertEqual(row["data"]["measurement"]["net_pips"],1)
        self.assertEqual(tracker.summary(1)[2]["after_cost"],1)
        self.assertFalse(self.desk.journal.has_open("EUR/USD"))

    def test_missing_reconfirmation_blocks_pass(self):
        self.feed.side_effect = [minutes(),MinuteUnavailable("no new quote")]
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse",return_value={"decision":"PASS","score":100,"reason":"Fixture"}):
            self.desk.work("local",85,True,"Ollama")
        row = self.desk.journal.records()[0]
        self.assertEqual(row["status"], "WAIT")
        self.assertIn("no new quote",row["data"]["reason"])

    def test_stopping_during_confirmation_never_creates_an_entry(self):
        def changed(*args):
            self.desk.cancel_analysis.set()
            return minutes()
        self.feed.side_effect = lambda pair: minutes() if self.feed.call_count == 1 else changed()
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=snapshot()), \
             patch.object(app, "analyse",return_value={"decision":"PASS","score":100,"reason":"Fixture"}):
            self.desk.work("local",85,True,"Ollama")
        self.assertFalse(self.desk.journal.records())

    def test_intraday_review_rechecks_without_daily_data_and_exports_scope(self):
        data = snapshot()
        frames = data["rows"]["EUR/USD"]["timeframes"]
        del frames["1d"]
        frames["15m"]["forecasts"]["12"].update(bias="SELL", up=20, down=60)
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", return_value=data), \
             patch.object(app, "analyse_codex", return_value={"decision":"PASS","score":88,"reason":"Fixture"}) as codex:
            self.desk.work("", 85, False)
            self.desk.work("", 85, False)
        self.assertEqual(codex.call_count, 1)
        self.assertEqual(self.feed.call_count, 2)
        signal = codex.call_args.args[0]
        self.assertEqual(list(signal["market_context"]["timeframes"]), ["1m", "15m", "1h"])
        self.assertEqual(list(signal["forecasts"]), ["15m", "1h"])
        self.assertTrue(any("7/8" in line and "daily excluded" in line for _, line in self.desk.events.queue))
        saved = json.loads(next((self.home / "analysis-outbox").glob("*.json")).read_text())
        self.assertEqual(saved["status"], "READY")
        self.assertEqual(saved["analysis"]["watchlist"],
                         {"scope": "intraday", "agreement": 7, "total": 8, "minimum_agreement": 7})
        self.assertFalse(saved["execution_authorized"])

    def test_intraday_still_blocks_news_and_quiet_minutes(self):
        data = snapshot()
        data["rows"]["EUR/USD"]["timeframes"]["1d"]["status"] = "Old / closed"
        data["news"]["events"] = [{"epoch": NOW+180, "pairs": ["EUR/USD"]}]
        with patch.object(app.time, "time", return_value=NOW), patch.object(app, "fetch_snapshot", return_value=data), \
             patch.object(app, "analyse_codex") as codex:
            self.desk.work("", 85, False)
            self.feed.assert_not_called()
            data["news"]["events"] = []
            self.feed.return_value = minutes(step=0)
            self.desk.work("", 85, False)
            codex.assert_not_called()
        self.assertEqual(self.desk.journal.records()[0]["status"], "WAIT")

    def test_daily_recovery_during_review_does_not_cancel_intraday_confirmation(self):
        data = snapshot()
        del data["rows"]["EUR/USD"]["timeframes"]["1d"]
        with patch.object(app, "HOME", self.home), patch.object(app.time, "time", return_value=NOW), \
             patch.object(app, "fetch_snapshot", side_effect=[data, snapshot()]), \
             patch.object(app, "analyse", return_value={"decision":"PASS","score":100,"reason":"Fixture"}):
            self.desk.work("local", 85, True, "Ollama")
        self.assertEqual(self.desk.journal.records()[0]["status"], "SIMULATED")
