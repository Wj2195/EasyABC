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
