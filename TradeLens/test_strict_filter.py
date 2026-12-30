"""Marker isolation, signal integrity and the forward report."""
import unittest
from unittest.mock import Mock

import five_minute as five
import scan
import strict_filter as strict

NOW = 1_800_000_000


def prices(pair, direction=1, distinct=20, step=2.0):
    unit = five.pip_size(pair)
    # A zigzag with small net displacement and no artificial precision bias.
    values = [1 + direction * ((i // 2) + 10 * (i % 2)) * step * unit for i in range(20)]
    values = values[:distinct] + values[:20-distinct]
    return {NOW-1200+60*i: {'o': c, 'h': c + unit, 'l': c - unit, 'c': c}
            for i, c in enumerate(values)}


class MarkerTests(unittest.TestCase):
    def test_only_matching_pair_is_marked_in_group(self):
        lines = scan.telegram_alert_summary([('EUR/USD','BUY',7), ('USD/JPY','SELL',8)], {'USD/JPY'})
        self.assertEqual(lines, 'EURUSD - BUY (7/8) · INTRADAY 15m + 1h\nUSDJPY - SELL (8/8) · INTRADAY 15m + 1h · ✓ STRICT')

    def test_contrary_movement_is_treated_symmetrically_and_pip_units_match(self):
        for p in ('USD/JPY', 'EUR/USD'):
            for d, sign in [('BUY',1),('SELL',-1)]:
                bars = prices(p, sign)
                a = five.activity(p, bars, NOW)
                result = strict.check(p, d, bars, a)
                self.assertFalse(result['passed'])
                self.assertAlmostEqual(result['signed_move_pips'], 38)
                self.assertIn('already moved', result['reason'])
                other = strict.check(p, 'BUY' if d == 'SELL' else 'SELL', bars, a)
                self.assertTrue(other['passed'])
                self.assertAlmostEqual(other['mean_pips'], (10*20 + 9*18)/19)
                self.assertAlmostEqual(other['signed_move_pips'], -38)

    def test_distinct_and_average_changes(self):
        for count in (17,18):
            b = prices('EUR/USD', -1, distinct=count)
            r = strict.check('EUR/USD','BUY',b,five.activity('EUR/USD',b,NOW))
            self.assertEqual(r['distinct'],count)
            self.assertEqual(r['passed'],count==18)
        b = prices('EUR/USD', -1, step=.07)
        for bar in b.values():
            bar['h'] += .001
        r = strict.check('EUR/USD','BUY',b,five.activity('EUR/USD',b,NOW))
        self.assertFalse(r['passed'])
        self.assertIn('one pip',r['reason'])

    def test_one_full_range_is_already_extended(self):
        b = prices('USD/JPY')
        a = five.activity('USD/JPY',b,NOW)
        a['median_range_pips'] = strict.check('USD/JPY','BUY',b,a)['signed_move_pips']
        self.assertFalse(strict.check('USD/JPY','BUY',b,a)['passed'])

    def test_minute_data_cannot_override_an_ineligible_signal(self):
        b = prices('EUR/USD')
        for d, state in [('WAIT','active'),('BUY','quiet'),('SELL','unavailable')]:
            self.assertIsNone(strict.check('EUR/USD',d,b,{'state':state}))
        a = five.activity('EUR/USD',b,NOW)
        del b[NOW-120]
        self.assertIsNone(strict.check('EUR/USD','BUY',b,a))

    def test_report_counts_only_graded_successes_once_across_restarts(self):
        old = {'state':'measured', 'gross_pips':3, 'sent':True, 'start':NOW}
        event = {**old, 'strict_rule':strict.RULE, 'strict_passed':True}
        ledger = [old,event,dict(event,sent=False),dict(event,strict_rule='other'),
                  dict(event,strict_passed=False,gross_pips=1),dict(event,state='missing'),
                  dict(event,state='pending',strict_passed=False)]
        state = {}
        first = strict.report(state,ledger,NOW)
        self.assertEqual(first,strict.report(state,ledger,NOW+60))
        self.assertEqual(first['marked'],dict(total=2,measured=1,missing=1,pending=0,correct=1,
                                               above_cost=1,mean_net_pips=2))
        self.assertEqual(first['unmarked']['pending'],1)
        self.assertEqual(first['unmarked']['above_cost'],0)
        ledger[-1].update(state='measured',gross_pips=-2)
        second = strict.report(state,ledger,NOW+360)
        self.assertEqual(second['unmarked']['mean_net_pips'],-1.5)
        self.assertEqual(second['unmarked']['measured'],2)
        self.assertEqual(strict.report(state,[],NOW+29*86400)['marked']['total'],2)
        expired = strict.report(state,ledger,NOW+30*86400)
        self.assertEqual(expired['marked']['total'],0)
        self.assertEqual(expired['unmarked']['total'],0)
        self.assertIsNone(expired['marked']['mean_net_pips'])


class MarketDataTests(unittest.TestCase):
    def feed(self, tf='15m'):
        self.session = Mock()
        self.series = {'meta': {'symbol':'EURUSD=X','dataGranularity':tf,'currency':'USD','instrumentType':'CURRENCY'},
                       'timestamp':[NOW-scan.SECS[tf]*n for n in range(400,0,-1)],
                       'indicators':{'quote':[{k:[v]*400 for k,v in
                                              [('open',1.),('high',1.2),('low',.9),('close',1.)]}]}}
        self.session.get.return_value.json.return_value = {'chart':{'result':[self.series]}}

    def test_voting_intervals_require_correct_currency_and_granularity(self):
        for key,bad in [('currency','CAD'),('instrumentType','ETF'),('dataGranularity','1d'),('symbol','GBPUSD=X')]:
            self.feed()
            self.series['meta'][key] = bad
            with self.assertRaises(ValueError):
                scan.fetch_bars('EUR/USD','15m',self.session,NOW)
        self.feed('1h')
        self.series['meta']['dataGranularity'] = '60m'
        self.assertEqual(len(scan.fetch_bars('EUR/USD','1h',self.session,NOW)),400)

    def test_conflicting_duplicates_or_array_gaps_cannot_overwrite_the_last_price(self):
        self.feed()
        self.series['timestamp'][-2] = self.series['timestamp'][-1]
        self.assertEqual(len(scan.fetch_bars('EUR/USD','15m',self.session,NOW)),399)
        q = self.series['indicators']['quote'][0]
        q['close'][-1] = 1.05
        with self.assertRaises(ValueError):
            scan.fetch_bars('EUR/USD','15m',self.session,NOW)
        q['close'].pop()
        with self.assertRaises(ValueError):
            scan.fetch_bars('EUR/USD','15m',self.session,NOW)
