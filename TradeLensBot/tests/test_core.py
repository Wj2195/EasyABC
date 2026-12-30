import copy
import json
from pathlib import Path
import tempfile
import unittest
from datetime import datetime, timezone

from core import (Journal, analyse, candidates, evaluate, fresh, news_gate,
                  paper_levels, paper_outcome, validate_review)

NOW = datetime(2026, 11, 25, 12, tzinfo=timezone.utc).timestamp()


def stamp(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat()


def snapshot(pair="EUR/USD"):
    frames = {}
    for tf, length in (("15m", 900), ("1h", 3600), ("1d", 86400)):
        start = NOW-length
        frames[tf] = {"status": "Updated", "candle_epoch": start, "candle_time": stamp(start),
                      "price": 1.1, "candles": [{"t": start - (59-i)*length, "o": 1.1, "h": 1.11, "l": 1.09, "c": 1.1} for i in range(60)],
                      "forecasts": {str(h): {"bias": "BUY", "up": 60, "down": 20, "sideways": 20}
                                    for h in (1, 3, 6, 12)}}
    return {"updated_at": stamp(NOW), "rows": {pair: {"timeframes": frames}},
            "news": {"usable": True, "checked_at": stamp(NOW), "events": []}}


class CoreTests(unittest.TestCase):
    def test_signal_is_recomputed_not_taken_from_eligibility_flag(self):
        data = snapshot()
        signal = candidates(data, NOW)[0]
        self.assertEqual((signal["agreement"], signal["total"], signal["scope"]), (8, 8, "intraday"))
        self.assertEqual(signal["direction"], "BUY")
        data["rows"]["EUR/USD"]["timeframes"]["1h"]["forecasts"].pop("12")
        self.assertEqual(candidates(data, NOW), [])

    def test_gold_and_other_assets_are_never_candidates(self):
        for pair in ("XAU/USD", "GOLD", "XAUUSD.m", "BTC/USD"):
            self.assertEqual(candidates(snapshot(pair), NOW), [])

    def test_stale_snapshot_and_stale_intraday_candles_are_blocked(self):
        data = snapshot()
        with self.assertRaises(ValueError):
            candidates(data, NOW+1801)
        for tf in ("15m", "1h"):
            old = copy.deepcopy(data)
            old["rows"]["EUR/USD"]["timeframes"][tf]["candle_epoch"] -= 86400 * 5
            self.assertEqual(candidates(old, NOW), [])

    def test_missing_and_old_daily_frames_are_excluded_without_changing_intraday_id(self):
        data = snapshot()
        full = candidates(data, NOW)[0]
        frames = data["rows"]["EUR/USD"]["timeframes"]
        frames["1d"]["candle_epoch"] -= 5 * 86400
        signal = candidates(data, NOW)[0]
        self.assertEqual((signal["scope"], signal["total"], signal["minimum_agreement"]), ("intraday", 8, 7))
        self.assertEqual(list(signal["forecasts"]), ["15m", "1h"])
        self.assertEqual(signal, full)
        del frames["1d"]
        self.assertEqual(candidates(data, NOW+30)[0]["id"], signal["id"])
        frames["1d"] = {"status": "Unavailable"}
        self.assertEqual(candidates(data, NOW)[0]["id"], signal["id"])

    def test_seven_of_eight_with_ties_and_opposing_daily(self):
        data = snapshot()
        frames = data["rows"]["EUR/USD"]["timeframes"]
        for fc in frames["1d"]["forecasts"].values():
            fc.update(bias="SELL", up=20, down=60)
        baseline = candidates(data, NOW)[0]
        self.assertEqual(baseline["agreement"], 8)
        frames["1d"]["status"] = "Old / closed"
        self.assertEqual(candidates(data, NOW)[0], baseline)
        votes = frames["1h"]["forecasts"]
        votes["1"].update(bias="TIE", up=40, down=40)
        self.assertEqual(candidates(data, NOW)[0]["agreement"], 7)
        votes["3"].update(bias="SELL", up=20, down=60)
        self.assertEqual(candidates(data, NOW), [])
        del votes["3"]
        self.assertEqual(candidates(data, NOW), [])

    def test_six_intraday_votes_cannot_be_rescued_by_four_daily_votes(self):
        data = snapshot()
        row = data["rows"]["EUR/USD"]
        row["full_alignment"] = {"agreement": 10, "total": 12, "eligible": True, "bias": "BUY"}
        for h in ("1", "3"):
            row["timeframes"]["15m"]["forecasts"][h].update(bias="SELL", up=20, down=60)
        self.assertEqual(candidates(data, NOW), [])

    def test_intraday_requires_valid_latest_hourly_and_quarter_hour_data(self):
        for tf, step in (("1h", 3600), ("15m", 900)):
            for offset in (-step, -1, 1, step):
                data = snapshot()
                frames = data["rows"]["EUR/USD"]["timeframes"]
                del frames["1d"]
                f = frames[tf]
                f["candle_epoch"] += offset
                f["candles"][-1]["t"] += offset
                self.assertEqual(candidates(data, NOW), [])
            for change in ({"l": 0}, {"h": 1.0}, {"t": NOW}, {"c": 1.101}, {"o": float("inf")}):
                data = snapshot()
                data["rows"]["EUR/USD"]["timeframes"][tf]["candles"][-1].update(change)
                self.assertEqual(candidates(data, NOW), [])
        data = snapshot()
        data["updated_at"] = stamp(NOW-10)
        self.assertEqual(candidates(data, NOW), [])

    def test_inconsistent_probabilities_or_bias_fail_closed(self):
        for change in ({"up": 500}, {"bias": "SELL"}, {"up": float("nan")}):
            data = snapshot()
            data["rows"]["EUR/USD"]["timeframes"]["1h"]["forecasts"]["1"].update(change)
            self.assertEqual(candidates(data, NOW), [])

    def test_signal_id_is_stable_until_candle_or_direction_changes(self):
        data = snapshot()
        first = candidates(data, NOW)[0]["id"]
        self.assertEqual(first, candidates(data, NOW+60)[0]["id"])
        frame = data["rows"]["EUR/USD"]["timeframes"]["15m"]
        frame["candle_epoch"] += 900
        frame["candles"][-1]["t"] += 900
        frame["candle_time"] = stamp(NOW)
        data["updated_at"] = stamp(NOW+900)
        self.assertNotEqual(first, candidates(data, NOW+900)[0]["id"])

    def test_unknown_news_and_nearby_releases_block_paper_entry(self):
        data = snapshot()
        signal = candidates(data, NOW)[0]
        review = {"decision": "PASS", "score": 99, "reason": "Research only"}
        data["news"]["usable"] = False
        self.assertFalse(evaluate(data, signal, review, 85, NOW)[0])
        data = snapshot()
        data["news"]["events"] = [{"epoch": NOW+600, "pairs": ["EUR/USD"]}]
        self.assertFalse(evaluate(data, signal, review, 85, NOW)[0])

    def test_score_alone_is_not_sufficient_and_expiry_is_rechecked(self):
        data = snapshot()
        signal = candidates(data, NOW)[0]
        self.assertFalse(evaluate(data, signal, {"decision": "WAIT", "score": 99, "reason": "Sideways"}, 85, NOW)[0])
        self.assertFalse(evaluate(data, signal, {"decision": "PASS", "score": 84, "reason": "Weak"}, 85, NOW)[0])
        self.assertTrue(evaluate(data, signal, {"decision": "PASS", "score": 85, "reason": "Research only"}, 85, NOW)[0])
        self.assertFalse(evaluate(data, signal, {"decision": "PASS", "score": 99, "reason": "Old"}, 85, NOW+1801)[0])

    def test_malformed_ai_results_cannot_pass(self):
        for result in ({}, {"decision": "PASS", "score": True, "reason": "Bad"},
                       {"decision": "PASS", "score": float("nan"), "reason": "Bad"},
                       {"decision": "PASS", "score": 101, "reason": "Bad"},
                       {"decision": "BUY", "score": 90, "reason": "Bad"}):
            with self.assertRaises(ValueError):
                validate_review(result)

    def test_ai_only_receives_schema_and_data_and_never_tools(self):
        signal = candidates(snapshot(), NOW)[0]
        def request(url, payload, **kwargs):
            self.assertEqual(url, "http://127.0.0.1:11434/api/chat")
            self.assertFalse(payload["stream"])
            self.assertNotIn("tools", payload)
            return {"done": True, "message": {"content": json.dumps({"decision": "PASS", "score": 90, "reason": "Research only"})}}
        self.assertEqual(analyse(signal, "local-model", request)["score"], 90)

    def test_illustrative_levels_and_intrabar_ambiguity(self):
        data = snapshot()
        signal = candidates(data, NOW)[0]
        levels = paper_levels(data, signal, NOW)
        self.assertAlmostEqual(levels["tp"], 1.16)
        self.assertAlmostEqual(levels["sl"], 1.07)
        position = {**levels, "direction": "BUY"}
        self.assertIsNone(paper_outcome(position, [{"t": NOW-900, "h": 2, "l": .5}]))
        self.assertEqual(paper_outcome(position, [{"t": NOW+900, "h": 2, "l": .5}])[0], "AMBIGUOUS")
        self.assertEqual(paper_outcome(position, [{"t": NOW+900, "h": 1.2, "l": 1.09}])[0], "TP_TOUCHED")

    def test_journal_survives_restart_and_wait_is_not_an_open_position(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"journal.sqlite"
            signal = candidates(snapshot(), NOW)[0]
            journal = Journal(path)
            journal.save(signal, "WAIT", {"reason": "News"}, NOW)
            restarted = Journal(path)
            self.assertTrue(restarted.seen(signal["id"]))
            self.assertFalse(restarted.has_open("EUR/USD"))
            restarted.save(signal, "SIMULATED", {"levels": paper_levels(snapshot(), signal, NOW)}, NOW)
            self.assertTrue(Journal(path).has_open("EUR/USD"))

    def test_reconcile_ignores_forming_candles_and_records_completed_touch(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = snapshot()
            signal = candidates(data, NOW)[0]
            journal = Journal(Path(tmp)/"journal.sqlite")
            journal.save(signal, "SIMULATED", {"levels": paper_levels(data, signal, NOW)}, NOW)
            data["rows"]["EUR/USD"]["timeframes"]["15m"]["candles"] = [{"t": NOW, "h": 2, "l": .5}]
            data["updated_at"] = stamp(NOW+600)
            self.assertEqual(journal.reconcile(data, NOW+600), [])
            data["updated_at"] = stamp(NOW+900)
            self.assertEqual(journal.reconcile(data, NOW+900), ["EUR/USD AMBIGUOUS"])
            self.assertFalse(journal.has_open("EUR/USD"))


if __name__ == "__main__":
    unittest.main()



class FeedFallbackTests(unittest.TestCase):
    def test_stale_pages_uses_fresh_repo_without_changing_timestamp(self):
        import core
        from unittest.mock import patch
        stale = snapshot(); stale["updated_at"] = "2020-01-01T00:00:00Z"
        fresh = snapshot()
        with patch.object(core, "read_json", side_effect=[stale, fresh]) as read, \
             patch.object(core.time, "time", return_value=NOW):
            actual = core.fetch_snapshot()
        self.assertEqual(actual["updated_at"], fresh["updated_at"])
        self.assertEqual(actual["_feed_source"], "repository fallback")
        self.assertEqual(read.call_args_list[1].args[0], core.RAW_FEED)

    def test_pages_from_previous_interval_checks_for_newly_closed_candle(self):
        import core
        from unittest.mock import patch
        stale = snapshot()
        stale["updated_at"] = stamp(NOW-60)
        for tf, seconds in (("15m", 900), ("1h", 3600)):
            frame = stale["rows"]["EUR/USD"]["timeframes"][tf]
            frame["candle_epoch"] -= seconds
            frame["candles"][-1]["t"] -= seconds
        with patch.object(core, "read_json", side_effect=[stale, snapshot()]), patch.object(core.time, "time", return_value=NOW):
            result = core.fetch_snapshot()
            self.assertEqual(result["_feed_source"], "repository fallback")
            self.assertTrue(candidates(result, NOW))

    def test_fresh_pages_does_not_request_fallback(self):
        import core
        from unittest.mock import patch
        with patch.object(core, "read_json", return_value=snapshot()) as read, \
             patch.object(core.time, "time", return_value=NOW):
            self.assertEqual(core.fetch_snapshot()["_feed_source"], "website")
        self.assertEqual(read.call_count, 1)

    def test_both_stale_never_become_fresh(self):
        import core
        from unittest.mock import patch
        with patch.object(core, "read_json", side_effect=[snapshot(), snapshot()]), \
             patch.object(core.time, "time", return_value=NOW + 7200):
            result = core.fetch_snapshot()
            with self.assertRaises(core.SnapshotNotReady):
                core.candidates(result, NOW + 7200)

    def test_pages_network_failure_can_use_fresh_repository(self):
        import core
        from unittest.mock import patch
        with patch.object(core, "read_json", side_effect=[OSError("network fixture"), snapshot()]), \
             patch.object(core.time, "time", return_value=NOW):
            self.assertEqual(core.fetch_snapshot()["_feed_source"], "repository fallback")

