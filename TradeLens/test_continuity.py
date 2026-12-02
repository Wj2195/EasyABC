import json
import unittest
from unittest.mock import Mock, patch

import continuity


class ContinuityTests(unittest.TestCase):
    def setUp(self):
        self.env = {"GITHUB_REPOSITORY": "Wj2195/EasyABC",
                    "GITHUB_REF": "refs/heads/main", "GITHUB_EVENT_NAME": "workflow_dispatch",
                    "GITHUB_TOKEN": "fixture-token"}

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

    @patch.object(continuity, "urlopen")
    def test_dispatch_targets_only_the_expected_workflow_and_main(self, open_url):
        open_url.return_value.__enter__.return_value.status = 204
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
