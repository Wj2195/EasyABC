"""The performance view must never change an alert or inspect its outcome early."""
import copy
from datetime import datetime, timedelta
import unittest

import five_minute as five
import performance as perf
import shortlist

TODAY = datetime(2026, 12, 31, 12, tzinfo=five.MYT)
NOW = TODAY.timestamp()


def day(i):
    return str((TODAY - timedelta(days=i)).date())


def results(n=10, hits=6, move=14, missing=0):
    return dict(measured=n, correct=hits, gross=move, missing=missing, above_cost=0, pending=0)


def history(key='shortlist'):
    rule, yes, other = perf.SOURCES[key]
    daily = {day(i): {yes: results(), other[0]: results(hits=4, move=5)} for i in range(1, 11)}
    return {key+'_results': {rule: {'since': int(NOW-11*86400), 'daily': daily}}}


class PerformanceTests(unittest.TestCase):
    def setUp(self):
        self.state = history()
        self.days = self.state['shortlist_results'][shortlist.RULE]['daily']

    def evaluate(self, ledger=(), now=NOW):
        return perf.evaluate(self.state, ledger, now)

    def test_two_nonoverlapping_periods_and_fixed_order(self):
        for key in ('strict','trial','related'):
            self.state.update(history(key))
        original = copy.deepcopy(self.state)
        check = self.evaluate()
        self.assertEqual(self.state, original)
        self.assertEqual(check['active'], 'shortlist')
        for c in check['checks'].values():
            self.assertEqual(c['status'], 'pass')
            early, late = c['periods']
            self.assertEqual([early['from'], early['through'], late['from'], late['through']],
                             [day(10), day(6), day(5), day(1)])
            self.assertEqual(early['matches']['measured'], 50)
            self.assertEqual(late['days_ahead'], 5)
        del self.days[day(1)]
        self.assertEqual(self.evaluate()['active'], 'strict')

    def test_new_today_future_obsolete_and_unfinished_records_cannot_complete_history(self):
        del self.days[day(10)]
        self.days[day(0)] = self.days[day(-1)] = self.days[day(30)] = self.days[day(1)]
        self.assertIsNone(self.evaluate()['active'])
        self.assertEqual(self.evaluate()['checks']['shortlist']['days'], 9)
        self.days[day(10)] = self.days[day(1)]
        midnight = TODAY.replace(hour=0).timestamp()
        self.assertIsNone(self.evaluate(now=midnight+2099)['active'])
        self.assertEqual(self.evaluate(now=midnight+2100)['active'], 'shortlist')
        pending = dict(sent=True, state='pending', start=midnight-60, shortlist_rule=shortlist.RULE)
        self.assertIsNone(self.evaluate([pending])['active'])
        self.assertEqual(self.evaluate([dict(pending,sent=False)])['active'], 'shortlist')
        self.assertEqual(self.evaluate([dict(pending,start=midnight)])['active'], 'shortlist')

    def test_one_bad_period_prevents_promotion_even_if_pooled_result_wins(self):
        for period in (range(1,6),range(6,11)):
            for failure in (results(hits=5), results(move=10), results(move=9),
                            results(n=9), results(missing=1), results(n=0,hits=0,move=0)):
                for i in period:
                    self.days[day(i)]['shortlisted'] = failure
                self.assertIsNone(self.evaluate()['active'])
            for i in period:
                self.days[day(i)]['shortlisted'] = results()

    def test_outlier_and_better_comparison_results_block_selection(self):
        for i in (1,2,3):
            self.days[day(i)]['shortlisted'] = results(hits=4)
        self.days[day(4)]['shortlisted'] = results(n=90,hits=90,move=310)
        self.assertIsNone(self.evaluate()['active'])
        for i in range(1,6):
            self.days[day(i)] = {'shortlisted': results(), 'other': results(hits=3,move=5),
                                 'low': results(hits=10,move=1)}
        self.assertIsNone(self.evaluate()['active'])
        for i in range(1,6):
            self.days[day(i)]['low'] = results(hits=1,move=33)
        self.assertIsNone(self.evaluate()['active'])

    def test_inactive_dates_corrupt_data_or_unknown_versions_fail_closed(self):
        self.assertIsNone(self.evaluate(now=NOW+4*86400)['active'])
        for change in [dict(gross=float('nan')),dict(correct=11),dict(correct=True),dict(missing=-1)]:
            self.days[day(7)]['shortlisted'] = dict(results(), **change)
            self.assertIsNone(self.evaluate()['active'])
        self.assertIsNone(perf.evaluate({'strict_results':{'unknown':{}}}, [], NOW)['active'])
        self.assertIsNone(perf.evaluate({}, [], NOW)['active'])

    def test_frozen_forward_comparison_contains_only_active_scored_deliveries(self):
        items = [dict(sent=True, start=NOW, state='measured', gross_pips=2,
                      shortlist_rule=shortlist.RULE, shortlist_passed=(i==0)) for i in range(6)]
        items[2]['sent'] = False
        items[3]['shortlist_passed'] = None
        items[4]['shortlist_rule'] = 'old'
        for i, item in enumerate(items):
            perf.record(item, 'shortlist' if i < 5 else None)
        state = {}
        audit = perf.report(state, items, NOW+600)
        self.assertEqual(audit['selected']['measured'], 1)
        self.assertEqual(audit['other']['measured'], 1)
        self.assertEqual(audit, perf.report(state, items, NOW+700))
        self.assertEqual(perf.report(state, items, NOW+30*86400)['selected']['total'], 0)
