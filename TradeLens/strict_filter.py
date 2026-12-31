"""Label qualifying intraday alerts and compare actual five-minute results."""
import math

from five_minute import grouped_report, pip_size

RULE = 'steady_minutes_v1'
MIN_DISTINCT = 18
MIN_MEAN_PIPS = 1.0


def check(pair, direction, bars, activity):
    """Only screen current, complete signals. The proposal never casts a direction vote."""
    if direction not in ('BUY', 'SELL') or activity.get('state') != 'active':
        return None
    end = activity['closed_at']
    times = range(end - 20 * 60, end, 60)
    if not all(t in bars for t in times):
        return None
    closes = [bars[t]['c'] for t in times]
    unit = pip_size(pair)
    mean = math.fsum(abs(b-a) for a, b in zip(closes, closes[1:])) / (19 * unit)
    move = (closes[-1] - closes[0]) * (1 if direction == 'BUY' else -1) / unit
    typical = activity['median_range_pips']
    distinct = len(set(closes))
    if not all(map(math.isfinite, (move, mean, typical))) or typical <= 0:
        return None
    reason = ''
    if distinct < MIN_DISTINCT:
        reason = 'Fewer than 18 distinct closes in 20 minutes'
    elif mean < MIN_MEAN_PIPS:
        reason = 'Average one-minute movement below one pip'
    elif move >= typical:
        reason = 'Price already moved a typical five-minute range in this direction'
    return {'passed': not reason, 'reason': reason, 'bias': direction, 'closed_at': end,
            'distinct': distinct, 'mean_pips': mean, 'signed_move_pips': move}


def report(state, ledger, now):
    return grouped_report(state, ledger, now, key='strict', rule=RULE,
                          groups=('marked', 'unmarked'), counted='counted')
