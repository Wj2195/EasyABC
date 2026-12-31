"""Offline minute-activity and forward-accuracy tests. No external services."""
import unittest

import five_minute as five

NOW = 1_800_000_000


def provider(pair='EURUSD=X', currency='USD', step=.0001):
    ts = list(range(NOW - 1200, NOW, 60))
    prices = [1.1 + i * step for i in range(20)]
    return {'chart': {'result': [{
        'meta': {'symbol': pair, 'currency': currency, 'dataGranularity': '1m', 'instrumentType': 'CURRENCY'},
        'timestamp': ts, 'indicators': {'quote': [{k: list(prices) for k in ('open', 'high', 'low', 'close')}]}
    }]}}


class ActivityTests(unittest.TestCase):
    def test_only_complete_closed_minutes_and_no_bridging_gaps(self):
        payload = provider()
        data = payload['chart']['result'][0]
        bars = five.parse('EUR/USD', payload, NOW)
        self.assertEqual(five.activity('EUR/USD', bars, NOW + 90)['state'], 'active')
        for t in (NOW - 1, NOW + 90.01):
            self.assertEqual(five.activity('EUR/USD', bars, t)['state'], 'unavailable')
        data['indicators']['quote'][0]['high'][3] = .5
        bars = five.parse('EUR/USD', payload, NOW)
        self.assertEqual(five.activity('EUR/USD', bars, NOW)['state'], 'unavailable')
        for t in (NOW, NOW - 1):
            data['timestamp'][-1] = t
            self.assertEqual(len(five.parse('EUR/USD', payload, NOW)), 18)

    def test_bad_metadata_order_truncation_and_invalid_prices(self):
        for k, v in [('symbol','USDJPY=X'),('instrumentType','ETF'),('currency','EUR'),('dataGranularity','5m')]:
            payload = provider()
            payload['chart']['result'][0]['meta'][k] = v
            with self.assertRaises(ValueError):
                five.parse('EUR/USD', payload, NOW)
        for t in (NOW - 120, NOW - 180):
            payload = provider()
            payload['chart']['result'][0]['timestamp'][-1] = t
            with self.assertRaises(ValueError):
                five.parse('EUR/USD', payload, NOW)
        for bad in (None, True, float('inf'), float('nan'), 0, -1):
            payload = provider()
            q = payload['chart']['result'][0]['indicators']['quote'][0]
            q['open'][5] = bad
            self.assertEqual(len(five.parse('EUR/USD', payload, NOW)), 19)
            q['close'].pop()
            with self.assertRaises(ValueError):
                five.parse('EUR/USD', payload, NOW)

    def test_same_pip_threshold_for_yen_and_other_pairs(self):
        for pair, ticker, currency in [('EUR/USD','EURUSD=X','USD'), ('USD/JPY','JPY=X','JPY')]:
            for multiple, state in [(.5,'quiet'), (1,'active')]:
                raw = provider(ticker, currency, multiple * five.pip_size(pair))
                check = five.activity(pair, five.parse(pair, raw, NOW), NOW)
                self.assertAlmostEqual(check['median_range_pips'], 4 * multiple)
                self.assertEqual(check['state'], state)
                self.assertEqual(check['distinct_closes'], 5)

    def test_single_spike_and_repeated_quotes_dont_pass(self):
        x = five.parse('EUR/USD', provider(step=.00001), NOW)
        x[NOW-60]['h'] = 1.8
        self.assertEqual(five.activity('EUR/USD', x, NOW)['state'], 'quiet')
        x = five.parse('EUR/USD', provider(), NOW)
        for i in range(1, 6):
            x[NOW-60*i].update(c=1.1 + (i % 2)*.0001, l=1.1)
        check = five.activity('EUR/USD', x, NOW)
        self.assertGreater(check['median_range_pips'], 3)
        self.assertEqual(check['state'], 'quiet')

    def test_explicitly_active_is_required_but_never_enough(self):
        self.assertFalse(five.screened({'eligible': False}, {'state': 'active'})['eligible'])
        for state in ('unavailable', 'quiet', 'unknown'):
            vote = {'eligible': True, 'bias': 'SELL', 'agreement': 8, 'reason': '8/8.'}
            checked = five.screened(vote, {'state': state, 'reason': 'Hold'})
            self.assertFalse(checked['eligible'])
            self.assertEqual(checked['bias'], 'SELL')
            self.assertTrue(vote['eligible'])


class OutcomeTests(unittest.TestCase):
    def setUp(self):
        self.ledger = []
        self.bars = {NOW+i*60: {'o': 1.1, 'c': 1.1} for i in range(7)}
        self.bars[NOW]['o'] = self.bars[NOW+360]['c'] = 9.
        self.bars[NOW+300]['c'] = 1.1002
        five.observe(self.ledger, 'EUR/USD', 'BUY', 7, NOW, True, True)
        five.observe(self.ledger, 'EUR/USD', 'SELL', 8, NOW+59.9, False, True)

    def test_only_five_complete_minutes_after_decision_and_no_rescoring(self):
        for item in self.ledger:
            self.assertEqual(item['start'], NOW+60)
            five.measure(item, self.bars, NOW+359.99)
            self.assertEqual(item['state'], 'pending')
            five.measure(item, self.bars, NOW+360)
            five.measure(item, {t: {'o': 99., 'c': 100.} for t in self.bars}, NOW+9999)
            self.assertEqual((item['first_open'], item['fifth_close'], item['observed_at']),
                             (1.1, 1.1002, NOW+360))
        s = five.summary(self.ledger)
        self.assertEqual(s['sent']['correct'], 1)
        self.assertEqual(s['sent']['above_cost'], 1)
        self.assertEqual(s['sent']['mean_net_pips'], 1.)
        self.assertEqual(s['baseline']['measured'], 2)
        self.assertEqual(s['baseline']['mean_net_pips'], -1.)
        self.assertEqual(s['sent_7'], s['sent'])
        self.assertIsNone(s['sent_8']['mean_net_pips'])

    def test_missing_bar_retry_then_exclude_never_shift_window(self):
        del self.bars[NOW+180]
        five.measure(self.ledger[0], self.bars, NOW+360)
        self.assertEqual(self.ledger[0]['state'], 'pending')
        five.measure(self.ledger[0], self.bars, NOW+360+five.GRACE)
        self.assertEqual(self.ledger[0]['state'], 'missing')
        result = five.summary(self.ledger)['baseline']
        self.assertEqual((result['measured'],result['missing'],result['pending']), (0,1,1))

    def test_flat_and_exact_cost_are_not_wins_after_cost(self):
        self.bars[NOW+300]['c'] = 1.1001
        five.measure(self.ledger[0], self.bars, NOW+360)
        self.bars[NOW+300]['c'] = 1.1
        five.measure(self.ledger[1], self.bars, NOW+360)
        result = five.summary(self.ledger)['baseline']
        self.assertEqual((result['correct'],result['above_cost'],result['measured']), (1,0,2))

    def test_one_fetch_per_pair_and_bounded_history(self):
        calls = []
        def fetch(pair, requested, history):
            calls.append(pair)
            return self.bars
        five.settle(self.ledger, {}, ['EUR/USD'], lambda: NOW+360, fetch, [])
        self.assertEqual(calls, ['EUR/USD'])
        for n in range(five.LIMIT):
            five.observe(self.ledger,'USD/JPY','SELL',8,NOW+900*(n+1),True,False)
        self.assertEqual(len(self.ledger), five.LIMIT)
        self.assertEqual(five.summary(self.ledger)['baseline']['total'], 0)
