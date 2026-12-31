import json
import unittest
from unittest.mock import Mock, call, patch
from urllib.error import HTTPError

import continuity


class ContinuityTests(unittest.TestCase):
    def setUp(self):
        self.env = {"GITHUB_REPOSITORY": "Wj2195/EasyABC",
                    "GITHUB_REF": "refs/heads/main", "GITHUB_EVENT_NAME": "workflow_dispatch",
                    "GITHUB_TOKEN": "fixture-token", "GITHUB_RUN_ID": "81"}

    def test_enabled_chain_waits_and_rechecks_before_one_dispatch(self):
        reader = Mock(return_value={"continuous_scans": True})
        sender, sleep = Mock(), Mock()
        self.assertTrue(continuity.continue_scan(self.env, reader, sender, sleep))
        sleep.assert_called_once_with(300)
        self.assertEqual(reader.call_count, 2)
        sender.assert_called_once_with("Wj2195/EasyABC", "fixture-token")

    def test_disabled_missing_or_truthy_string_does_not_start_chain(self):
        for value in ({}, {"continuous_scans": False}, {"continuous_scans": "true"}):
            sender, sleep = Mock(), Mock()
            self.assertFalse(continuity.continue_scan(self.env, Mock(return_value=value), sender, sleep))
            sender.assert_not_called()
            sleep.assert_not_called()

    def test_disable_during_wait_stops_chain(self):
        reader = Mock(side_effect=[{"continuous_scans": True}, {"continuous_scans": False}])
        sender = Mock()
        self.assertFalse(continuity.continue_scan(self.env, reader, sender, Mock()))
        sender.assert_not_called()

    def test_nonproduction_contexts_cannot_dispatch(self):
        for change in ({"GITHUB_REF": "refs/heads/fix"}, {"GITHUB_REPOSITORY": "fork/EasyABC"},
                       {"GITHUB_EVENT_NAME": "pull_request"}):
            reader, sender = Mock(), Mock()
            self.assertFalse(continuity.continue_scan({**self.env, **change}, reader, sender, Mock()))
            reader.assert_not_called()
            sender.assert_not_called()

    def test_missing_token_fails_before_sleep_or_request(self):
        with self.assertRaisesRegex(ValueError, "Missing workflow token"):
            continuity.continue_scan({**self.env, "GITHUB_TOKEN": ""}, Mock(), Mock(), Mock())

    def test_ambiguous_dispatch_failure_is_not_retried(self):
        sender = Mock(side_effect=OSError("fixture network failure"))
        with self.assertRaises(OSError):
            continuity.continue_scan(self.env, Mock(return_value={"continuous_scans": True}), sender, Mock())
        self.assertEqual(sender.call_count, 1)

    @staticmethod
    def error(code):
        return HTTPError("https://api.github.com/", code, "test", {}, None)

    def test_transient_error_gets_one_guarded_retry(self):
        for code in (500, 502, 503, 504):
            with self.subTest(code=code):
                reader = Mock(return_value={"continuous_scans": True})
                sender = Mock(side_effect=[self.error(code), None])
                check, sleep = Mock(return_value=False), Mock()
                self.assertTrue(continuity.continue_scan(self.env, reader, sender, sleep, check))
                self.assertEqual(reader.call_count, 3)
                self.assertEqual(sleep.call_args_list, [call(300), call(20)])
                check.assert_called_once_with("Wj2195/EasyABC", "fixture-token", "81")
                self.assertEqual(sender.call_count, 2)

    def test_server_error_after_acceptance_or_while_disabled_never_dispatches_twice(self):
        for enabled in (True, False):
            reader = Mock(side_effect=[{"continuous_scans": True}]*2 + [{"continuous_scans": enabled}])
            sender, check = Mock(side_effect=self.error(500)), Mock(return_value=True)
            self.assertFalse(continuity.continue_scan(self.env, reader, sender, Mock(), check))
            self.assertEqual(check.call_count, int(enabled))
            self.assertEqual(sender.call_count, 1)

    def test_unverified_retry_rejected_and_second_error_propagates(self):
        for code, run_id, pending, expected in (
                (403, "81", False, 1), (429, "81", False, 1), (500, "", False, 1),
                (500, "81", OSError("queue unavailable"), 1), (500, "81", False, 2)):
            sender = Mock(side_effect=self.error(code))
            with self.assertRaises(OSError):
                continuity.continue_scan({**self.env, "GITHUB_RUN_ID": run_id},
                    Mock(return_value={"continuous_scans": True}), sender, Mock(), Mock(side_effect=[pending]))
            self.assertEqual(sender.call_count, expected)

    @patch.object(continuity, "urlopen")
    def test_check_queue_requires_current_and_detects_other_runs(self, open_url):
        current = {"id": 81, "head_branch": "main", "status": "in_progress"}
        response = open_url.return_value.__enter__.return_value
        def check(*rows):
            response.read.return_value = json.dumps({"workflow_runs": list(rows)}).encode()
            return continuity.another_run_active("Wj2195/EasyABC", "fixture-token", "81")
        self.assertFalse(check(current, dict(current, id=80, status="completed")))
        request = open_url.call_args.args[0]
        self.assertEqual(request.get_method(), "GET")
        self.assertTrue(request.full_url.endswith("/actions/workflows/tradelens-scan.yml/runs?branch=main&per_page=10"))
        for status in ("pending", "queued", "in_progress", "waiting", "requested"):
            self.assertTrue(check(current, dict(current, id=82, status=status)))
        for rows in ([], [dict(current, id=80)], [dict(current, status="completed")],
                     [current, {}], [current, dict(current, head_branch="other")]):
            with self.assertRaises(ValueError):
                check(*rows)

    @patch.object(continuity, "urlopen")
    def test_dispatch_targets_only_the_expected_workflow_and_main(self, open_url):
        for status in (200, 204):
            open_url.return_value.__enter__.return_value.status = status
            continuity.dispatch("Wj2195/EasyABC", "fixture-token")
        request = open_url.call_args.args[0]
        self.assertEqual(request.method, "POST")
        self.assertEqual(request.full_url, "https://api.github.com/repos/Wj2195/EasyABC/actions/workflows/tradelens-scan.yml/dispatches")
        self.assertEqual(json.loads(request.data), {"ref": "main"})
        self.assertEqual(request.get_header("Authorization"), "Bearer fixture-token")

    @patch.object(continuity, "urlopen")
    def test_current_config_is_read_from_main_with_a_bounded_response(self, open_url):
        response = open_url.return_value.__enter__.return_value
        response.read.return_value = b'{"continuous_scans":true}'
        self.assertTrue(continuity.read_config("Wj2195/EasyABC", "fixture-token")["continuous_scans"])
        self.assertTrue(open_url.call_args.args[0].full_url.endswith("config.json?ref=main"))
        response.read.assert_called_once_with(65_537)
        response.read.return_value = b"x" * 65_537
        with self.assertRaisesRegex(ValueError, "too large"):
            continuity.read_config("Wj2195/EasyABC", "fixture-token")
