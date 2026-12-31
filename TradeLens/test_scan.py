import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import scan
from test_news import NOW, feed


def minutes(pair, timestamp, history):
    end = int(timestamp // 60) * 60
    return {t: {'o': 1., 'h': 1.1, 'l': .9, 'c': 1 + (t // 60 % 5) * .001}
            for t in range(end - 3600, end, 60)}


class DummySession:
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        scan.save(self.base/'config.json', {'watchlist': ['EUR/USD'], 'batch_size': 28,
                                          'request_delay_seconds': 0})
        scan.save(self.base/'state/state.json', {'last_alerts_12of12': {'EUR/USD': 'BUY'},
            'history': [{'pair': 'EUR/USD', 'bias': 'BUY', 'rule': '12/12', 'at': scan.iso(NOW)}]})
        self.messages = []

    def tearDown(self):
        self.tmp.cleanup()

    def state(self):
        return json.loads((self.base/'state/state.json').read_text())

    def run_scan(self, success=True, direction='BUY', agreement=8, broken=False, stale=False,
                 now=NOW, news=False, pairs=None, clock=None, after_send=None, credentials=True,
                 news_payload=None, news_fetch_hook=None, stale_daily=False, expert_fetch_hook=None, missing_daily=False,
                 minute_fetch=minutes, sideways=None, bar_hook=None):
        calls = 0
        def fetch(pair, tf, session, timestamp):
            if broken or (missing_daily and tf == '1d'):
                raise ValueError('Unavailable test data')
            t = (int(timestamp) // scan.SECS[tf] - 1) * scan.SECS[tf]
            if bar_hook:
                t = bar_hook(pair, tf, timestamp, t)
            if stale and tf == '15m':
                t -= 2700
            if stale_daily and tf == '1d':
                t -= 86400
            return [{'t': t, 'c': 1., 'o': 1., 'h': 1.1, 'l': .9}]
        def send(session, token, chat, message):
            self.messages.append(message)
            if after_send:
                after_send()
            return success
        def prediction(*args, **kwargs):
            nonlocal calls
            bias = direction if calls % 12 < agreement else ('SELL' if direction == 'BUY' else 'BUY')
            index = calls % 12
            calls += 1
            result = {'bias': bias, 'signal': 40., 'gap': 10., 'direction_leads': True}
            if sideways is not None:
                top = 'SIDEWAYS' if index < sideways or index >= 8 else bias
                result.update(top_outcome=top, direction_leads=top == bias)
            return result
        def fetch_news(_):
            if news_fetch_hook:
                news_fetch_hook()
            if news_payload is not None:
                return news_payload
            return feed() if news else feed('Low')
        with patch.dict(os.environ, {'TELEGRAM_BOT_TOKEN': 'test' if credentials else '',
                                     'TELEGRAM_CHAT_ID': 'test' if credentials else ''}), \
             patch.object(scan, 'PAIRS', pairs or ['EUR/USD']), \
             patch.object(scan, 'model_features', return_value=None), \
             patch.object(scan, 'forecast', side_effect=prediction), \
             patch.object(scan, 'walk_forward', return_value={'samples': 0}):
            return scan.scan(base=self.base, session_factory=DummySession, fetch=fetch, send=send,
                             now=None if clock else now, clock=clock or (lambda: now), sleep=lambda _: None,
                             news_fetch=fetch_news, minute_fetch=minute_fetch,
                             expert_fetch=expert_fetch_hook or (lambda *_: '<html>Unavailable</html>'))

    def test_persisted_timer_repeats_every_fifteen_minutes(self):
        for elapsed in (60, 899, 900, 901, 1799, 1800):
            self.run_scan(now=NOW+elapsed, agreement=7)
        self.assertEqual(self.messages, ['EURUSD - BUY (7/8) · INTRADAY 15m + 1h'] * 2)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW+1800)
        self.assertEqual(self.state()['history'][-1]['rule'], scan.INTRADAY_RULE)

    def test_below_seven_stops_reminders_and_fresh_seven_resumes(self):
        self.run_scan(now=NOW+900, agreement=6)
        self.assertEqual(self.messages, [])
        self.run_scan(now=NOW+1800, agreement=7)
        self.assertEqual(self.messages, ['EURUSD - BUY (7/8) · INTRADAY 15m + 1h'])

    def test_stale_or_failed_fetch_does_not_resend_cached_qualification(self):
        self.run_scan(now=NOW, agreement=8)
        self.run_scan(now=NOW+900, broken=True)
        self.run_scan(now=NOW+1800, stale=True)
        self.assertEqual(self.messages, [])
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)

    def test_failed_reminder_retries_without_resetting_cooldown(self):
        self.run_scan(now=NOW+900, success=False)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        self.run_scan(now=NOW+960)
        self.run_scan(now=NOW+1000)
        self.assertEqual(self.messages, ['EURUSD - BUY (8/8) · INTRADAY 15m + 1h'] * 2)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW+960)

    def test_news_sends_even_when_all_market_data_unavailable(self):
        output = self.run_scan(broken=True, news=True)
        self.assertEqual(output['status']['news_alerts_sent'], 1)
        self.assertEqual(output['status']['alerts_sent'], 0)
        self.assertIn('NEWS - HIGH IMPACT EXPECTED', self.messages[0])
        self.run_scan(broken=True, now=NOW+60, news=True)
        self.assertEqual(len(self.messages), 1)

    def test_medium_and_high_news_send_once_even_without_technical_data(self):
        payload = feed() + [{**feed('Medium')[0], 'title': 'Medium Example Release'}] + feed('Low')
        output = self.run_scan(broken=True, news_payload=payload)
        self.assertEqual(output['status']['news_alerts_sent'], 2)
        self.assertEqual(output['settings']['news_impact_levels'], ['Medium', 'High'])
        self.assertEqual(output['status']['alerts_sent'], 0)
        self.assertTrue(any(m.startswith('NEWS - MEDIUM') for m in self.messages))
        self.assertTrue(any(m.startswith('NEWS - HIGH') for m in self.messages))
        self.run_scan(broken=True, news_payload=payload, now=NOW+900)
        self.assertEqual(len(self.messages), 2)

    def test_event_that_releases_during_fetch_is_not_sent_late(self):
        current = [NOW]
        def delay():
            current[0] = NOW+1801
        output = self.run_scan(broken=True, news_payload=feed('Medium'),
                               clock=lambda: current[0], news_fetch_hook=delay)
        self.assertEqual(output['status']['news_alerts_sent'], 0)
        self.assertEqual(self.messages, [])
        self.assertEqual(self.state()['news_delivered'], {})

    def test_news_failure_retries_without_touching_trade_delivery_time(self):
        self.run_scan(success=False, news=True)
        self.assertEqual(self.state()['news_delivered'], {})
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        self.run_scan(now=NOW+60, news=True)
        self.assertEqual(len(self.messages), 2)
        self.assertTrue(all(m.startswith('NEWS') for m in self.messages))

    def test_failed_opposite_signal_retries_then_waits_for_fifteen_minutes(self):
        self.run_scan(success=False, direction='SELL')
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['bias'], 'BUY')
        self.run_scan(direction='SELL', now=NOW+60)
        self.run_scan(direction='SELL', now=NOW+120)
        self.assertEqual(self.messages, ['EURUSD - SELL (8/8) · INTRADAY 15m + 1h'] * 2)

    def test_news_stays_once_per_event_while_signal_repeats(self):
        self.run_scan(direction='SELL', news=True)
        self.run_scan(direction='SELL', now=NOW+900, news=True)
        self.assertEqual(sum(m.startswith('NEWS') for m in self.messages), 1)
        self.assertEqual(self.messages.count('EURUSD - SELL (8/8) · INTRADAY 15m + 1h'), 2)

    def test_all_twenty_eight_pairs_are_rechecked_and_grouped(self):
        output = self.run_scan(now=NOW+900, pairs=scan.PAIRS)
        self.assertEqual(output['status']['pairs_checked_this_run'], 28)
        self.assertEqual(len(self.messages), 1)
        self.assertEqual(len(self.messages[0].splitlines()), 28)
        self.run_scan(now=NOW+1800, pairs=scan.PAIRS)
        self.assertEqual(len(self.messages), 2)
        self.assertEqual(len(self.messages[1].splitlines()), 28)

    def test_cooldown_uses_actual_success_time_after_network_delay(self):
        current = [NOW+900]
        def delay():
            current[0] += 90
        self.run_scan(clock=lambda: current[0], after_send=delay)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW+990)
        self.run_scan(now=NOW+1800)
        self.assertEqual(len(self.messages), 1)
        self.run_scan(now=NOW+1890)
        self.assertEqual(len(self.messages), 2)

    def test_absent_credentials_do_not_consume_delivery_timer(self):
        self.run_scan(now=NOW+900, credentials=False)
        self.assertEqual(self.messages, [])
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        self.run_scan(now=NOW+960)
        self.assertEqual(len(self.messages), 1)

    def test_gap_and_missed_news_persist_without_late_delivery_or_duplicates(self):
        self.run_scan(now=NOW, news=True, credentials=False)
        output = self.run_scan(now=NOW+7200, news=True)
        self.assertTrue(output['status']['schedule_delayed'])
        self.assertEqual(output['status']['previous_scan_gap_seconds'], 7200)
        self.assertEqual(len(output['news']['missed_warnings']), 1)
        self.assertFalse(any(m.startswith('NEWS') for m in self.messages))
        output = self.run_scan(now=NOW+7260, news=True)
        self.assertFalse(output['status']['schedule_delayed'])
        self.assertEqual(len(output['news']['missed_warnings']), 1)
        self.assertEqual(len(self.state()['news_missed']), 1)

    def test_stale_daily_recovery_preserves_intraday_timer(self):
        output = self.run_scan(direction='SELL', stale_daily=True, now=NOW+1)
        self.assertEqual(self.messages, ['EURUSD - SELL (8/8) · INTRADAY 15m + 1h'])
        self.assertEqual(output['status']['fresh_pairs'], 1)
        self.assertEqual(output['status']['intraday_pairs'], 1)
        self.assertEqual(output['status']['stale_timeframes'], 1)
        row = output['rows']['EUR/USD']
        self.assertNotIn('full_alignment', row)
        self.assertTrue(row['ready'])
        self.assertEqual(row['alert_alignment']['scope'], 'intraday')
        self.assertTrue(row['alignments']['3']['aligned'])
        self.assertEqual(output['history'][-1]['rule'], scan.INTRADAY_RULE)
        self.assertEqual(output['history'][-1]['total'], 8)
        self.assertEqual(scan.alert_memory({'history': output['history']})['EUR/USD']['bias'], 'SELL')
        output = self.run_scan(direction='SELL', now=NOW+60)
        self.assertEqual(len(self.messages), 1)
        self.assertEqual(output['status']['fresh_pairs'], 1)
        self.assertEqual(output['rows']['EUR/USD']['alert_alignment']['total'], 8)
        self.run_scan(direction='SELL', now=NOW+901)
        self.assertEqual(self.messages[-1], 'EURUSD - SELL (8/8) · INTRADAY 15m + 1h')

    def test_missing_daily_requires_seven_and_failed_send_is_retried(self):
        self.run_scan(missing_daily=True, agreement=6, now=NOW+900)
        self.assertEqual(self.messages, [])
        self.run_scan(missing_daily=True, agreement=7, now=NOW+960, success=False)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        self.run_scan(missing_daily=True, agreement=7, now=NOW+990)
        self.run_scan(missing_daily=True, agreement=8, now=NOW+1000)
        self.assertEqual(self.messages, ['EURUSD - BUY (7/8) · INTRADAY 15m + 1h'] * 2)

    def test_current_daily_opposition_is_excluded_from_signal_and_selected_horizon(self):
        # The first eight votes are BUY, then all four daily votes are SELL.
        result = self.run_scan(agreement=8, now=NOW+900)
        row = result['rows']['EUR/USD']
        self.assertEqual(row['timeframes']['1d']['forecasts']['1']['bias'], 'SELL')
        self.assertEqual(row['alert_alignment']['total'], 8)
        self.assertEqual(row['alert_alignment']['agreement'], 8)
        self.assertTrue(all(a['bias'] == 'BUY' for a in row['alignments'].values()))
        self.assertEqual(result['settings']['alert_rule'], 'intraday_7_of_8')
        self.assertEqual(result['settings']['alert_timeframes'], ['15m', '1h'])
        self.assertEqual(result['settings']['minimum_agreement'], 7)
        self.assertEqual(self.messages, ['EURUSD - BUY (8/8) · INTRADAY 15m + 1h'])

    def test_expert_watch_is_read_only_and_does_not_change_signal_delivery(self):
        from test_experts import ranking, profile, trade
        from experts import LEADERBOARD
        def public_page(_, url):
            return ranking() if url == LEADERBOARD else profile(rows=trade()+trade('XAUUSD', identity='124'))
        output = self.run_scan(now=NOW+900, expert_fetch_hook=public_page)
        self.assertEqual(self.messages, ['EURUSD - BUY (8/8) · INTRADAY 15m + 1h'])
        self.assertEqual(len(output['experts']['accounts']), 3)
        self.assertTrue(all(len(a['positions']) == 1 for a in output['experts']['accounts']))
        self.assertTrue(all(a['positions'][0]['pair'] == 'EUR/USD' for a in output['experts']['accounts']))
        self.assertIn('expert_watch', self.state())

    def test_quiet_alerts_preserve_real_timer_and_track_independent_comparison(self):
        def flat(*args):
            return {t: dict.fromkeys('ohlc', 1.) for t in minutes(*args)}
        result = self.run_scan(now=NOW+900, minute_fetch=flat)
        self.assertEqual(self.messages, [])
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        self.assertEqual(result['rows']['EUR/USD']['activity']['state'], 'quiet')
        self.assertEqual(result['status']['activity_checks']['quiet'], 1)
        self.assertFalse(result['rows']['EUR/USD']['alert_alignment']['eligible'])
        self.assertEqual(result['five_minute']['sent']['total'], 0)
        self.assertEqual(result['five_minute']['baseline']['total'], 1)
        self.run_scan(now=NOW+960)
        self.assertEqual(len(self.messages), 1)
        s = self.run_scan(now=NOW+1500)['five_minute']
        self.assertEqual((s['sent']['measured'], s['baseline']['measured']), (1, 1))
        self.assertEqual(s['sent_8']['total'], 1)
        self.assertEqual(s['sent_7']['total'], 0)

    def test_rolling_market_pass_only_recomputes_expired_intervals(self):
        for elapsed, refreshed in [(900, ['15m']), (3600, ['15m', '1h'])]:
            current = [NOW + elapsed - 1]
            calls = []
            def cross(pair, tf, timestamp, t):
                calls.append((pair, tf))
                if tf == '1d':
                    current[0] = NOW + elapsed + 1
                return t
            out = self.run_scan(clock=lambda: current[0], bar_hook=cross, pairs=['EUR/USD', 'USD/JPY'])
            first = [(p, tf) for p in ('EUR/USD', 'USD/JPY') for tf in scan.TIMEFRAMES]
            self.assertEqual(calls, first + [('EUR/USD', tf) for tf in refreshed])
            self.assertEqual(out['status']['rollover_rechecks'], len(refreshed))
            self.assertEqual(out['status']['rollover_current'], len(refreshed))
            self.assertEqual(out['status']['fresh_pairs'], 2)
            self.assertEqual(len(self.messages), 1 if elapsed == 900 else 2)
            self.assertEqual(self.messages[-1].count('INTRADAY'), 2)

    def test_lagging_or_failed_refetch_cannot_reuse_old_votes(self):
        for error in (False, True):
            current = [NOW + 899]
            def lag(pair, tf, timestamp, t):
                if tf == '1d':
                    current[0] = NOW + 901
                if tf == '15m' and timestamp > NOW + 900:
                    if error:
                        raise ValueError('still waiting')
                    return t - 900
                return t
            out = self.run_scan(clock=lambda: current[0], bar_hook=lag)
            self.assertEqual(out['status']['rollover_rechecks'], 1)
            self.assertEqual(out['status']['rollover_current'], 0)
            self.assertFalse(out['rows']['EUR/USD']['alert_alignment']['eligible'])
            self.assertEqual(self.messages, [])

    def test_rollover_refresh_budget_limits_extra_reads(self):
        current = [NOW + 3599]
        def delay(pair, tf, timestamp, t):
            if tf == '1d':
                current[0] = NOW + 3601
            if timestamp > NOW + 3600:
                current[0] += scan.ROLLOVER_BUDGET
            return t
        out = self.run_scan(clock=lambda: current[0], bar_hook=delay)
        self.assertEqual(out['status']['rollover_rechecks'], 1)
        self.assertEqual(out['status']['fresh_pairs'], 0)
        self.assertEqual(self.messages, [])

    def test_minute_outage_is_pair_local_and_no_send_if_hour_rolls(self):
        def mixed(pair, timestamp, history):
            if pair == 'EUR/USD':
                raise ValueError('Missing series')
            return minutes(pair, timestamp, history)
        result = self.run_scan(now=NOW+900, pairs=['EUR/USD', 'USD/JPY'], minute_fetch=mixed)
        self.assertEqual(self.messages, ['USDJPY - BUY (8/8) · INTRADAY 15m + 1h'])
        self.assertEqual(result['status']['activity_checks']['unavailable'], 1)
        self.assertEqual(result['five_minute']['sent']['pending'], 1)
        self.assertEqual(result['five_minute']['baseline']['pending'], 2)
        self.assertEqual(result['status']['fresh_pairs'], 2)
        current = [NOW+3599]
        def rollover(*args):
            current[0] += 2
            return minutes(*args)
        self.run_scan(clock=lambda: current[0], minute_fetch=rollover)
        self.assertEqual(len(self.messages), 1)

    def test_failed_send_never_counts_as_delivered_or_restarts_timer(self):
        result = self.run_scan(now=NOW+900, success=False)
        self.assertEqual(result['five_minute']['sent']['total'], 0)
        self.assertEqual(result['five_minute']['baseline']['total'], 1)
        self.assertEqual(self.state()['last_signal_deliveries']['EUR/USD']['sent_at'], NOW)
        result = self.run_scan(now=NOW+1020)
        self.assertEqual(result['five_minute']['sent']['total'], 1)
        self.assertEqual(result['five_minute']['baseline']['total'], 1)

    def test_no_minute_calls_for_ineligible_pair_without_prior_observations(self):
        def unexpected(*_):
            self.fail('Unnecessary minute request')
        self.run_scan(agreement=6, minute_fetch=unexpected)
        self.run_scan(stale=True, minute_fetch=unexpected)
        self.assertEqual(self.messages, [])

    def test_strict_label_never_suppresses_or_reschedules_other_alerts(self):
        def mixed(pair, timestamp, history):
            bars = minutes(pair, timestamp, history)
            if pair == 'EUR/USD':
                for i, t in enumerate(sorted(bars)):
                    bars[t]['c'] = 1.02 - i*.0002
            return bars
        pairs = ['EUR/USD','GBP/USD']
        first = self.run_scan(now=NOW+900, pairs=pairs, minute_fetch=mixed)
        self.assertEqual(self.messages, ['EURUSD - BUY (8/8) · INTRADAY 15m + 1h · ✓ STRICT\n'
                                         'GBPUSD - BUY (8/8) · INTRADAY 15m + 1h'])
        self.assertTrue(first['rows']['EUR/USD']['strict_check']['passed'])
        self.assertFalse(first['rows']['GBP/USD']['strict_check']['passed'])
        self.assertEqual([event['strict_passed'] for event in first['history'][-2:]], [True,False])
        for name in ('marked','unmarked'):
            self.assertEqual(first['strict_results'][name]['pending'],1)
        second = self.run_scan(now=NOW+1500, pairs=pairs)
        self.assertEqual(len(self.messages),1)
        self.assertEqual(second['strict_results']['marked']['measured'],1)
        self.assertEqual(second['strict_results']['unmarked']['measured'],1)
        self.run_scan(now=NOW+1800, pairs=pairs)
        self.assertEqual(len(self.messages),2)
        self.assertNotIn('STRICT',self.messages[-1])
        result = self.run_scan(now=NOW+2700, pairs=pairs, minute_fetch=mixed, success=False)
        self.assertEqual(result['strict_results']['marked']['total'],1)
        self.assertEqual(result['strict_results']['unmarked']['total'],3)

    def test_side_count_and_five_minute_trial_are_fixed_before_delivery(self):
        first_due = NOW + scan.REPEAT_SECONDS
        first = self.run_scan(now=first_due, agreement=7, sideways=6)
        self.assertEqual(self.messages, ['EURUSD - BUY (7/8) · INTRADAY 15m + 1h · SIDEWAYS 6/8'])
        self.assertEqual(first['history'][-1]['sideways_count'], 6)
        self.assertEqual(first['rows']['EUR/USD']['alert_alignment']['sideways_count'], 6)
        grade = first['rows']['EUR/USD']['direction_trial']
        self.assertIs(type(grade['trial_passed']), bool)
        group = 'matched' if grade['trial_passed'] else 'other'
        saved = self.state()['five_minute_windows'][-1]
        self.assertEqual(saved['sideways_count'], 6)
        self.assertEqual(saved['trial_close'], first_due)
        self.assertEqual(len(saved['trial_inputs']), 11)
        self.assertNotIn('trial_inputs', grade)
        self.assertEqual(first['trial_results'][group]['pending'], 1)
        repeat = self.run_scan(now=first_due+600, agreement=8, sideways=0)
        self.assertEqual(len(self.messages), 1)
        self.assertEqual(repeat['trial_results'][group]['measured'], 1)
        self.assertEqual(repeat['strict_results']['unmarked']['measured'], 1)
        self.assertEqual(repeat['history'][-1]['sideways_count'], 6)
        self.assertEqual(self.state()['five_minute_windows'][-1]['trial_inputs'], saved['trial_inputs'])
        self.run_scan(now=first_due+900, agreement=8, sideways=8, stale_daily=True)
        self.assertEqual(self.messages[-1], 'EURUSD - BUY (8/8) · INTRADAY 15m + 1h · SIDEWAYS 8/8')
        self.run_scan(now=first_due+970, direction='SELL', agreement=7, sideways=0, missing_daily=True)
        self.assertEqual(self.messages[-1], 'EURUSD - SELL (7/8) · INTRADAY 15m + 1h · SIDEWAYS 0/8')

    def test_failed_send_does_not_enter_trial_or_change_reminder(self):
        failed = self.run_scan(now=NOW+900, success=False, sideways=8)
        self.assertEqual(failed['trial_results']['matched']['total'] + failed['trial_results']['other']['total'], 0)
        self.assertNotIn('sideways_count', failed['history'][-1])
        ok = self.run_scan(now=NOW+905, sideways=3)
        self.assertEqual(len(self.messages), 2)
        self.assertEqual(ok['history'][-1]['sideways_count'], 3)
        self.assertEqual(ok['trial_results']['matched']['total'] + ok['trial_results']['other']['total'], 1)

    def test_shortlist_history_and_grades_survive_retry_expiry_and_repeat(self):
        def mixed(pair, timestamp, history):
            bars = minutes(pair, timestamp, history)
            for i, t in enumerate(sorted(bars)):
                bars[t]['c'] = 1.02 - i*(.0002 if pair == 'EUR/USD' else .00001)
            return bars
        opts = dict(pairs=['EUR/USD','GBP/USD'], minute_fetch=mixed, sideways=8)
        first = NOW + 900
        failed = self.run_scan(now=first, success=False, **opts)
        self.assertEqual(failed['shortlist_results']['shortlisted']['total'],0)
        self.assertNotIn('shortlist_rule',failed['history'][-1])
        def send_slowly():
            clock[0] += 93
        clock = [first+60]
        ok = self.run_scan(clock=lambda:clock[0], after_send=send_slowly, **opts)
        self.assertEqual(self.messages[0],self.messages[1])
        self.assertEqual(self.messages[1].splitlines(),[
            'EURUSD - BUY (8/8) · INTRADAY 15m + 1h · ✓ STRICT · SIDEWAYS 8/8 · 5m trial',
            'GBPUSD - BUY (8/8) · INTRADAY 15m + 1h · SIDEWAYS 8/8'])
        self.assertNotIn('shortlist',ok['rows']['EUR/USD'])
        self.assertTrue(ok['history'][-2]['shortlist_passed'])
        self.assertTrue(ok['history'][-1]['low_move'])
        self.assertEqual(ok['shortlist_results']['shortlisted']['pending'],1)
        self.assertEqual(ok['shortlist_results']['low']['pending'],1)
        check = self.run_scan(now=clock[0]+899,**opts)
        self.assertEqual(len(self.messages),2)
        self.assertTrue(check['rows']['EUR/USD']['shortlist']['shortlist_passed'])
        self.assertEqual(check['shortlist_results']['shortlisted']['measured'],1)
        self.assertEqual(check['shortlist_results']['low']['measured'],1)
        self.run_scan(now=clock[0]+900,**opts)
        self.assertEqual(len(self.messages),3)
        self.assertEqual(self.messages[1],self.messages[2])

    def test_no_shortlist_on_missing_model_inputs_or_expired_prices(self):
        out = self.run_scan(now=NOW+900)
        self.assertNotIn('shortlist',out['rows']['EUR/USD'])
        self.assertNotIn('shortlist_rule',out['history'][-1])
        self.assertNotIn('5m trial',self.messages[-1])
        out = self.run_scan(now=NOW+1800,sideways=5,stale=True)
        self.assertNotIn('shortlist',out['rows']['EUR/USD'])
        self.assertEqual(len(self.messages),1)

    def test_extra_check_is_not_required_for_delivery(self):
        result = self.run_scan(now=NOW+900)
        self.assertEqual(result['status']['alerts_sent'], 1)
        self.assertNotIn('SIDEWAYS', self.messages[0])
        self.assertNotIn('direction_trial', result['rows']['EUR/USD'])
        self.assertEqual(result['trial_results']['matched']['total'] + result['trial_results']['other']['total'], 0)

    def test_related_pair_comparison_is_frozen_only_on_shortlisted_delivery(self):
        def active(pair, timestamp, history):
            bars = minutes(pair, timestamp, history)
            for i, t in enumerate(sorted(bars)):
                bars[t]['c'] = (1.02 - i*.0002) * (100 if pair.endswith('/JPY') else 1)
            return bars
        opts = dict(pairs=scan.PAIRS, minute_fetch=active, sideways=8)
        current = [NOW+900]
        failed = self.run_scan(now=current[0], success=False, **opts)
        self.assertEqual(failed['related_results']['both']['total'], 0)
        def slow_send():
            current[0] += 95
        done = self.run_scan(clock=lambda: current[0], after_send=slow_send, **opts)
        self.assertCountEqual(self.messages[0].splitlines(), self.messages[1].splitlines())
        self.assertEqual(self.messages[1].count('5m trial'), 28)
        self.assertNotIn('related', self.messages[1])
        self.assertNotIn('related', done['rows']['EUR/USD'])
        windows = self.state()['five_minute_windows']
        records = [item for item in windows if item['sent']]
        self.assertEqual(len(records), 28)
        self.assertTrue(all('related_close' not in item for item in windows if not item['sent']))
        self.assertTrue(all(item['related_close'] == NOW+900 for item in records))
        self.assertEqual(done['related_results']['both']['pending'] + done['related_results']['mixed']['pending'], 28)
        self.assertEqual(records[0]['related_net'], {'15m': 24, '1h': 24})
        follow = self.run_scan(now=NOW+1500, **opts)
        self.assertEqual(len(self.messages), 2)
        self.assertTrue(follow['rows']['EUR/USD']['related']['related_passed'])
        self.assertEqual(follow['related_results']['both']['measured'], done['related_results']['both']['pending'])

    def test_performance_view_only_tracks_confirmed_sends_without_affecting_text_or_timer(self):
        with patch.object(scan.performance,'evaluate',return_value={'active':'strict'}):
            first = self.run_scan(now=NOW+900,success=False)
            self.assertEqual(first['performance_results']['other']['total'],0)
            ok = self.run_scan(now=NOW+920)
            self.assertEqual(ok['performance_results']['other']['pending'],1)
            self.run_scan(now=NOW+920+899)
            self.assertEqual(len(self.messages),2)
            self.run_scan(now=NOW+920+900)
            self.assertEqual(self.messages,['EURUSD - BUY (8/8) · INTRADAY 15m + 1h']*3)
        out = self.run_scan(now=NOW+920+1500)
        self.assertIsNone(out['performance']['active'])
        self.assertEqual(out['performance_results']['other']['measured'],2)
        self.assertEqual(len(self.messages),3)
