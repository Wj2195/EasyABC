"""Consensus thresholds, repeat timing and upgrade migration."""
import unittest
from scan import alert_alignment, SECS, latest_intraday
from scan import HORIZONS, TIMEFRAMES, vote_alignment, telegram_alert_summary, should_notify, alert_memory, iso

NOW = 1793271600


def make_timeframes(direction='BUY', agreement=8):
    output = {tf: {'status': 'Updated', 'forecasts': {str(h): {'bias': direction}
              for h in HORIZONS}} for tf in TIMEFRAMES}
    for tf, h in [(tf, h) for tf in TIMEFRAMES for h in HORIZONS][:8-agreement]:
        output[tf]['forecasts'][str(h)]['bias'] = 'SELL' if direction == 'BUY' else 'BUY'
    return output


class VoteTests(unittest.TestCase):
    def test_seven_or_eight_qualify_for_either_direction(self):
        for direction in ('BUY', 'SELL'):
            for agreement in (7, 8):
                with self.subTest(direction=direction, agreement=agreement):
                    result = vote_alignment(make_timeframes(direction, agreement))
                    self.assertTrue(result['eligible'])
                    self.assertEqual(result['agreement'], agreement)
                    self.assertEqual(result['bias'], direction)

    def test_six_or_fewer_matching_votes_do_not_qualify(self):
        for agreement in (4, 5, 6):
            result = vote_alignment(make_timeframes(agreement=agreement))
            self.assertFalse(result['eligible'])
            self.assertEqual(result['agreement'], agreement)

    def test_missing_forecast_never_reduces_denominator(self):
        x = make_timeframes(agreement=7)
        del x['1h']['forecasts']['6']
        self.assertFalse(vote_alignment(x)['eligible'])

    def test_ties_are_non_votes_and_do_not_reduce_denominator(self):
        x = make_timeframes()
        x['15m']['forecasts']['1']['bias'] = 'TIE'
        self.assertTrue(vote_alignment(x)['eligible'])
        self.assertEqual(vote_alignment(x)['agreement'], 7)
        x['15m']['forecasts']['3']['bias'] = 'TIE'
        self.assertFalse(vote_alignment(x)['eligible'])

    def test_stale_hourly_blocks_even_with_unanimous_votes(self):
        x = make_timeframes()
        x['1h']['status'] = 'Old / closed'
        self.assertFalse(vote_alignment(x)['eligible'])
        self.assertFalse(vote_alignment({})['eligible'])

    def test_message_format(self):
        self.assertEqual(telegram_alert_summary([
            ('USD/JPY', 'BUY', 7), ('GBP/JPY', 'SELL', 8)]),
            'USDJPY - BUY (7/8) · INTRADAY 15m + 1h\nGBPJPY - SELL (8/8) · INTRADAY 15m + 1h')

    def test_twelve_vote_results_cannot_be_sent(self):
        result = dict(vote_alignment(make_timeframes()), total=12, agreement=10, scope='full')
        self.assertFalse(should_notify({}, 'EUR/USD', result, NOW))
        with self.assertRaises(ValueError):
            telegram_alert_summary([('EUR/USD', 'BUY', 10)])


class IntradayTests(unittest.TestCase):
    def frames(self):
        frames = make_timeframes()
        del frames['1d']
        for tf, frame in frames.items():
            t = NOW - SECS[tf]
            frame.update(candle_epoch=t, price=1.0,
                         candles=[{'t': t, 'o': 1, 'h': 1.1, 'l': .9, 'c': 1}])
        return frames

    def test_ties_count_and_incomplete_votes_do_not_reduce_denominator(self):
        x = self.frames()
        x['15m']['forecasts']['1']['bias'] = 'TIE'
        result = alert_alignment(x, NOW)
        self.assertEqual((result['agreement'], result['total'], result['eligible']), (7, 8, True))
        x['1h']['forecasts']['3']['bias'] = 'TIE'
        self.assertFalse(alert_alignment(x, NOW)['eligible'])
        del x['1h']['forecasts']['3']
        self.assertFalse(alert_alignment(x, NOW)['eligible'])

    def test_both_intervals_require_latest_completed_slot_and_real_ohlc(self):
        for tf in ('15m', '1h'):
            frame = self.frames()[tf]
            self.assertTrue(latest_intraday(frame, tf, NOW+SECS[tf]-0.01))
            self.assertFalse(latest_intraday(frame, tf, NOW+SECS[tf]))
            for offset in (-SECS[tf], -1, 1, SECS[tf]):
                x = self.frames()
                x[tf]['candle_epoch'] += offset
                x[tf]['candles'][-1]['t'] += offset
                self.assertFalse(alert_alignment(x, NOW)['eligible'])
            for bad in ({'h': .98}, {'l': 0}, {'c': 1.01}, {'o': float('nan')}, {'t': NOW}):
                x = self.frames()
                x[tf]['candles'][-1].update(bad)
                self.assertFalse(alert_alignment(x, NOW)['eligible'])
            x = self.frames()
            del x[tf]
            self.assertFalse(alert_alignment(x, NOW)['eligible'])

    def test_stale_daily_is_excluded_from_strength_and_vote_count(self):
        x = self.frames()
        x['1d'] = {**x['1h'], 'candle_epoch': NOW-4*86400,
                   'forecasts': {str(h): {'bias': 'BUY', 'direction_leads': True} for h in HORIZONS}}
        result = alert_alignment(x, NOW)
        self.assertEqual((result['total'], result['direction_leads_count']), (8, 0))
        x['1d']['candle_epoch'] = NOW-86400
        self.assertEqual(alert_alignment(x, NOW), result)
        del x['1d']['forecasts']['1']
        self.assertEqual(alert_alignment(x, NOW), result)
        del x['1d']
        self.assertEqual(alert_alignment(x, NOW), result)


class ReminderTests(unittest.TestCase):
    def setUp(self):
        self.ledger = {'EUR/USD': {'bias': 'BUY', 'sent_at': NOW}}
        self.buy = vote_alignment(make_timeframes())

    def test_first_signal_and_exact_fifteen_minute_boundary(self):
        self.assertTrue(should_notify({}, 'EUR/USD', self.buy, NOW))
        for offset in (0, 60, 899, 899.999):
            self.assertFalse(should_notify(self.ledger, 'EUR/USD', self.buy, NOW+offset))
        for offset in (900, 901, 1800):
            self.assertTrue(should_notify(self.ledger, 'EUR/USD', self.buy, NOW+offset))

    def test_score_changes_do_not_reset_or_bypass_timer(self):
        for agreement in (7, 8):
            result = vote_alignment(make_timeframes(agreement=agreement))
            self.assertFalse(should_notify(self.ledger, 'EUR/USD', result, NOW+899))
            self.assertTrue(should_notify(self.ledger, 'EUR/USD', result, NOW+900))

    def test_mixed_then_qualifying_uses_original_delivery_time(self):
        mixed = vote_alignment(make_timeframes(agreement=6))
        self.assertFalse(should_notify(self.ledger, 'EUR/USD', mixed, NOW+900))
        self.assertTrue(should_notify(self.ledger, 'EUR/USD', self.buy, NOW+1800))
        self.assertEqual(self.ledger['EUR/USD']['sent_at'], NOW)

    def test_missing_and_stale_never_repeat(self):
        self.assertFalse(should_notify(self.ledger, 'EUR/USD', vote_alignment({}), NOW+900))
        stale = make_timeframes()
        stale['15m']['status'] = 'Old / closed'
        self.assertFalse(should_notify(self.ledger, 'EUR/USD', vote_alignment(stale), NOW+900))

    def test_opposite_confirmed_direction_is_immediate(self):
        sell = vote_alignment(make_timeframes('SELL', 7))
        self.assertTrue(should_notify(self.ledger, 'EUR/USD', sell, NOW+60))

    def test_cooldown_is_independent_for_each_pair(self):
        self.ledger['USD/JPY'] = {'bias': 'BUY', 'sent_at': NOW-900}
        self.assertFalse(should_notify(self.ledger, 'EUR/USD', self.buy, NOW))
        self.assertTrue(should_notify(self.ledger, 'USD/JPY', self.buy, NOW))


class MigrationTests(unittest.TestCase):
    def test_pre_upgrade_twelve_vote_timer_survives(self):
        ledger = alert_memory({'history': [
            {'pair': 'EUR/USD', 'bias': 'BUY', 'rule': 'at_least_10_of_12', 'at': iso(NOW)}]})
        buy = vote_alignment(make_timeframes())
        self.assertFalse(should_notify(ledger, 'EUR/USD', buy, NOW+899))
        self.assertTrue(should_notify(ledger, 'EUR/USD', buy, NOW+900))

    def test_recent_legacy_history_obeys_remaining_cooldown(self):
        state = {'last_alerts_12of12': {'EUR/USD': 'BUY'}, 'history': [
            {'pair': 'EUR/USD', 'bias': 'BUY', 'rule': '12/12', 'at': iso(NOW-60)}]}
        ledger = alert_memory(state)
        buy = vote_alignment(make_timeframes(agreement=7))
        self.assertFalse(should_notify(ledger, 'EUR/USD', buy, NOW))
        self.assertTrue(should_notify(ledger, 'EUR/USD', buy, NOW+840))

    def test_undated_legacy_latch_cannot_block_reminders_forever(self):
        ledger = alert_memory({'last_alerts_12of12': {'EUR/USD': 'BUY'}})
        self.assertTrue(should_notify(ledger, 'EUR/USD', vote_alignment(make_timeframes()), NOW))

    def test_history_never_overwrites_newer_delivery(self):
        state = {'last_signal_deliveries': {'EUR/USD': {'bias': 'SELL', 'sent_at': NOW}},
                 'history': [{'pair': 'EUR/USD', 'bias': 'BUY', 'rule': 'above_10_of_12',
                              'at': iso(NOW-900)}]}
        self.assertEqual(alert_memory(state)['EUR/USD'], {'bias': 'SELL', 'sent_at': NOW})

    def test_older_three_of_three_history_is_not_imported(self):
        state = {'history': [{'pair': 'EUR/USD', 'bias': 'BUY', 'rule': '3/3', 'at': iso(NOW)}]}
        self.assertEqual(alert_memory(state), {})


if __name__ == '__main__':
    unittest.main()
