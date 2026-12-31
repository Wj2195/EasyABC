"""Contract tests for observational tags and the scored Telegram comparison."""
import unittest
from copy import deepcopy

import direction_trial
import scan
import shortlist

NOW = 1_800_000_000


class ShortlistTests(unittest.TestCase):
    def setUp(self):
        self.activity = dict(state='active', closed_at=NOW, distinct_closes=5, median_range_pips=5.)
        self.strict = dict(passed=False, closed_at=NOW, distinct=17, mean_pips=1.2, signed_move_pips=-2.)
        self.trial = dict(trial_rule=direction_trial.RULE, trial_close=NOW, trial_passed=True)

    def test_either_check_can_qualify_but_does_not_override_low_movement(self):
        for strict in (True, False):
            for trial in (True, False):
                self.strict.update(passed=strict, distinct=18 if strict else 17)
                self.trial.update(trial_passed=trial)
                result = shortlist.grade(self.activity, self.strict, self.trial)
                self.assertFalse(result['low_move'])
                self.assertEqual(result['shortlist_passed'], strict or trial)
        self.trial.update(trial_passed=True)
        self.strict.update(mean_pips=.18)
        result = shortlist.grade(self.activity, self.strict, self.trial)
        self.assertTrue(result['low_move'])
        self.assertFalse(result['shortlist_passed'])

    def test_no_grade_on_missing_or_out_of_sync_prerequisites(self):
        for idx,changes in [
                (0, {'state':'quiet'}), (0, {'median_range_pips':2.99}),
                (1, {'distinct':21}), (1, {'signed_move_pips':float('nan')}),
                (1, {'mean_pips':0}), (1, {'mean_pips':float('inf')}),
                (1, {'closed_at':NOW-60}), (2, {'trial_rule':'old'}),
                (2, {'trial_passed':1}), (2, {'trial_close':NOW+60})]:
            args = deepcopy([self.activity, self.strict, self.trial])
            args[idx].update(changes)
            self.assertIsNone(shortlist.grade(*args))
            args[idx] = None
            self.assertIsNone(shortlist.grade(*args))

    def test_tag_appended_once_to_matching_pair_no_other_changes(self):
        alerts = [('EUR/USD','SELL',7), ('GBP/JPY','BUY',8), ('USD/CAD','BUY',7)]
        args = (alerts, {'EUR/USD'}, {'EUR/USD':6, 'GBP/JPY':8, 'USD/CAD':7})
        old = scan.telegram_alert_summary(*args).splitlines()
        new = scan.telegram_alert_summary(*args, shortlisted={'EUR/USD','USD/CAD'}).splitlines()
        self.assertEqual(new, [old[0]+' · 5m trial', old[1], old[2]+' · 5m trial'])
        self.assertTrue(new[0].endswith('✓ STRICT · SIDEWAYS 6/8 · 5m trial'))

    def test_only_scored_successes_count_in_disjoint_groups_once(self):
        example = dict(shortlist_rule=shortlist.RULE, shortlist_passed=False, low_move=False,
                       start=NOW, sent=True, state='measured', gross_pips=-2)
        items = [example, dict(example,shortlist_passed=True,gross_pips=2.5),
                 dict(example,low_move=True,gross_pips=-1),dict(example,low_move=True,gross_pips=1),
                 dict(example,low_move=True,gross_pips=0),dict(example,low_move=True,state='missing'),
                 dict(example,shortlist_passed=True,state='pending'),dict(example,sent=False),
                 dict(example,shortlist_rule='old'),dict(example,shortlist_passed=True,low_move=True),
                 dict(example,low_move=None), dict(example,shortlist_passed=None)]
        state = {}
        r = shortlist.report(state, items, NOW+3600)
        self.assertEqual(r['shortlisted'], dict(total=2,measured=1,above_cost=1,within_cost=0,
            pending=1,missing=0,correct=1,mean_net_pips=1.5))
        self.assertEqual(r['low'],dict(total=4,measured=3,above_cost=0,within_cost=3,
            pending=0,missing=1,correct=1,mean_net_pips=-1.))
        self.assertEqual(r['other']['total'],1)
        self.assertEqual(r,shortlist.report(deepcopy(state),deepcopy(items),NOW+3660))
        items[6].update(state='measured',gross_pips=-1)
        self.assertEqual(shortlist.report(state,items,NOW+4200)['shortlisted']['within_cost'],1)
        self.assertEqual(shortlist.report(state,items,NOW+30*86400)['shortlisted']['total'],0)

    def test_related_pairs_exclude_target_and_reverse_inverted_quotes(self):
        choice = shortlist.grade(self.activity, self.strict, self.trial)
        self.assertTrue(choice['move_cutoff_met'])
        market = {p: {tf: (4 if p.startswith('EUR/') or p.endswith('/USD') else -4)
                      for tf in scan.INTRADAY} for p in scan.PAIRS}
        market['EUR/USD'] = {'15m': -4, '1h': -4}
        def check(direction='BUY'):
            return shortlist.related_grade('EUR/USD', direction, choice, market)
        self.assertTrue(check()['related_passed'])
        self.assertEqual(check()['related_net'], {'15m': 48, '1h': 48})
        self.assertEqual(check('SELL')['related_net'], {'15m': -48, '1h': -48})
        self.assertFalse(check('SELL')['related_passed'])
        # Each timeframe has to clear zero separately. The target cannot break a tie.
        for pair in market:
            market[pair]['1h'] = 0
        self.assertFalse(check()['related_passed'])
        market['GBP/USD']['1h'] = 1
        self.assertTrue(check()['related_passed'])
        choice['move_cutoff_met'] = False
        self.assertFalse(check()['related_passed'])
        self.assertTrue(check()['below_cutoff'])
        choice['shortlist_passed'] = False
        self.assertIsNone(check())

    def test_support_uses_only_checked_fresh_related_frames_without_daily_or_activity(self):
        def frame(step):
            t = NOW - step
            return {'status': 'Updated', 'candle_epoch': t, 'price': 1,
                    'candles': [dict(t=t, o=1, c=1, l=1, h=1)],
                    'forecasts': {str(h): {'bias': 'TIE'} for h in scan.HORIZONS}}
        rows = {p: {'timeframes': {tf: frame(scan.SECS[tf]) for tf in scan.INTRADAY}} for p in scan.PAIRS}
        choice = shortlist.grade(self.activity, self.strict, self.trial)
        def check(skip=None):
            market = scan.market_votes(rows, [p for p in rows if p != skip], NOW)
            return shortlist.related_grade('EUR/USD', 'BUY', choice, market)
        self.assertIsNone(check('GBP/USD'))
        self.assertEqual(check('GBP/JPY')['related_net'], {'15m': 0, '1h': 0})
        rows['GBP/USD']['timeframes']['15m']['candle_epoch'] -= 900
        self.assertIsNone(check())
        rows['GBP/USD']['timeframes']['15m'] = frame(900)
        del rows['EUR/JPY']['timeframes']['1h']['forecasts']['3']
        self.assertIsNone(check())

    def test_higher_move_cutoff_does_not_change_existing_tag(self):
        strong = shortlist.grade(self.activity, self.strict, self.trial)
        ordinary = shortlist.grade(self.activity, dict(self.strict, mean_pips=.7), self.trial)
        self.assertTrue(strong['shortlist_passed'] and ordinary['shortlist_passed'])
        self.assertTrue(strong['move_cutoff_met'])
        self.assertFalse(ordinary['move_cutoff_met'])

    def test_comparison_only_counts_current_delivered_trial_once(self):
        record = dict(related_rule=shortlist.RELATED_RULE, related_bias='BUY', bias='BUY',
                      related_passed=True, below_cutoff=False, low_move=False, related_close=NOW, shortlist_close=NOW,
                      sent=True, start=NOW+60, shortlist_rule=shortlist.RULE, shortlist_passed=True,
                      state='measured', gross_pips=2.)
        items = [record, dict(record, related_passed=False, gross_pips=0),
                 dict(record, related_passed=False, below_cutoff=True, state='missing'),
                 dict(record, state='pending'), dict(record, sent=False), dict(record, bias='SELL'),
                 dict(record, shortlist_passed=False), dict(record, related_close=NOW-60),
                 dict(record, related_rule='old'), dict(record, shortlist_rule='old')]
        state = {}
        r = shortlist.related_report(state, items, NOW+600)
        self.assertEqual(r['both']['pending'], 1)
        self.assertEqual(r['both']['measured'], 1)
        self.assertEqual(r['both']['correct'], 1)
        self.assertEqual(r['mixed']['measured'], 1)
        self.assertEqual(r['mixed']['correct'], 0)
        self.assertEqual(r['lower']['missing'], 1)
        self.assertEqual(shortlist.related_report(state, items, NOW+610), r)
        items[3].update(state='measured', gross_pips=-1.)
        self.assertEqual(shortlist.related_report(state, items, NOW+900)['both']['measured'], 2)
        self.assertEqual(shortlist.related_report(state, items, NOW+30*86400)['both']['total'], 0)
