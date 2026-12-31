"""Offline tests for experimental scoring and the short market context label."""
from copy import deepcopy
import unittest

import direction_trial as trial
import five_minute as five
import scan
import strict_filter
from test_alignment import make_timeframes


NOW = 1_800_000_000


class DirectionTests(unittest.TestCase):
    def setUp(self):
        self.frames = make_timeframes('BUY', 8)
        for tf in scan.TIMEFRAMES:
            for f in self.frames[tf]['forecasts'].values():
                f.update(top_outcome='SIDEWAYS', direction_leads=False)
        self.vote = scan.vote_alignment(self.frames)
        self.activity = dict(state='active', closed_at=NOW, distinct_closes=4, median_range_pips=5.)
        self.strict = dict(bias='BUY', passed=False, distinct=17, mean_pips=1.2,
                           signed_move_pips=-15., closed_at=NOW)

    def test_sideways_is_independent_of_agreement_and_daily_data(self):
        self.assertEqual(self.vote['sideways_count'], 8)
        self.assertEqual(self.vote['agreement'], 8)
        self.assertTrue(self.vote['eligible'])
        del self.frames['1d']
        self.frames['15m']['forecasts']['1'].update(top_outcome='SELL', bias='SELL', direction_leads=True)
        result = scan.vote_alignment(self.frames)
        self.assertEqual((result['agreement'], result['sideways_count'], result['direction_leads_count']), (7,7,0))
        del self.frames['15m']['forecasts']['1']['top_outcome']
        self.assertIsNone(scan.vote_alignment(self.frames)['sideways_count'])

    def test_compact_per_pair_marker_can_coexist_with_strict(self):
        pairs = [('EUR/USD','BUY',7), ('GBP/JPY','SELL',8)]
        message = scan.telegram_alert_summary(pairs, {'EUR/USD'}, {'EUR/USD':5,'GBP/JPY':8})
        self.assertEqual(message.splitlines(), [
            'EURUSD - BUY (7/8) · INTRADAY 15m + 1h · ✓ STRICT · SIDEWAYS 5/8',
            'GBPJPY - SELL (8/8) · INTRADAY 15m + 1h · SIDEWAYS 8/8'])
        for invalid in (-1, 9, False, '7', None):
            self.assertNotIn('SIDEWAYS', scan.telegram_alert_summary(pairs, (), {'EUR/USD':invalid}))

    def test_frozen_classifier_is_independent_of_strict_flag(self):
        def grade():
            return trial.grade(self.vote, self.frames, self.activity, self.strict)
        a = grade()
        self.assertTrue(a['trial_passed'])
        self.assertEqual(a['trial_inputs'][:6], [8,0,0,1,17,4])
        self.strict.update(passed=True)
        self.assertEqual(a, grade())
        self.strict.update(signed_move_pips=50.)
        self.assertFalse(grade()['trial_passed'])
        self.assertEqual(grade()['trial_inputs'][8], 4.)

    def test_invalid_or_out_of_sync_features_never_score(self):
        for changes in (dict(mean_pips=float('inf')), dict(signed_move_pips=float('nan')),
                        dict(bias='SELL'), dict(closed_at=NOW-60), dict(mean_pips=0), dict(distinct=21)):
            self.assertIsNone(trial.grade(self.vote, self.frames, self.activity, {**self.strict, **changes}))
        self.assertIsNone(trial.grade(self.vote, self.frames, {'state':'quiet'}, self.strict))
        self.assertIsNone(trial.grade(dict(self.vote,eligible=False), self.frames, self.activity, self.strict))

    def test_tracking_is_independent_of_old_markers_and_simulations(self):
        base = dict(trial_rule=trial.RULE, sent=True, trial_passed=True, strict_rule=strict_filter.RULE,
                    strict_passed=False, start=NOW, state='measured', gross_pips=1.)
        ledger = [base,dict(base,trial_passed=False,gross_pips=2.),dict(base,sent=False),
                  dict(base,state='pending'),dict(base,state='missing'),dict(base,trial_rule='old')]
        state = {}
        old = strict_filter.report(state, ledger, NOW)
        got = trial.report(state, ledger, NOW)
        self.assertEqual(got['matched'],dict(total=3,measured=1,correct=1,above_cost=0,
                                             mean_net_pips=0.,pending=1,missing=1))
        self.assertEqual(got['other']['above_cost'], 1)
        self.assertEqual(old['unmarked']['total'], 5)
        self.assertEqual(old, strict_filter.report(state, ledger, NOW+1))
        self.assertEqual(got, trial.report(deepcopy(state),deepcopy(ledger), NOW+1))
        ledger[3].update(state='measured',gross_pips=-1.)
        self.assertEqual(trial.report(state,ledger,NOW+900)['matched']['mean_net_pips'],-1)
        self.assertEqual(trial.report(state,[],NOW+30*86400)['matched']['total'], 0)

    def test_sparse_minute_feed_stays_on_hold_and_point_prices_are_flagged(self):
        bars = {t:{'o':t,'h':t,'l':t,'c':t} for t in range(NOW-1200,NOW,60)}
        self.assertTrue(five.activity('EUR/USD',bars,NOW)['point_quotes'])
        alt = {k:b for i,(k,b) in enumerate(bars.items()) if i%2}
        for offset in (10,110):
            a = five.activity('AUD/USD',alt,NOW+offset)
            self.assertEqual(a['state'],'unavailable')
            self.assertEqual(a['minutes_present'],10)
            self.assertIn('Every other minute',a['reason'])
