"""Label qualifying intraday alerts and compare actual five-minute results."""
from datetime import datetime, timezone, timedelta
import math

from five_minute import COST, pip_size

RULE = 'steady_minutes_v1'
MIN_DISTINCT = 18
MIN_MEAN_PIPS = 1.0
DAYS = 30
MYT = timezone(timedelta(hours=8))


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


def _date(t):
    return datetime.fromtimestamp(t, MYT).date()


def _counts():
    return dict(measured=0, missing=0, pending=0, correct=0, above_cost=0, gross=0.0)


def report(state, ledger, now):
    """Only compare real deliveries graded at dispatch. Persist each settled result once."""
    stats = state.setdefault('strict_results', {}).setdefault(RULE, {'since': int(now), 'daily': {}})
    first_day = _date(now) - timedelta(days=DAYS-1)
    daily = stats['daily']
    pending = {'marked': 0, 'unmarked': 0}
    for item in ledger:
        if (not item.get('sent') or item.get('strict_rule') != RULE
                or type(item.get('strict_passed')) is not bool or item.get('counted')):
            continue
        group = 'marked' if item['strict_passed'] else 'unmarked'
        if item['state'] == 'pending':
            pending[group] += 1
            continue
        day = daily.setdefault(str(_date(item['start'])), {})
        g = day.setdefault(group, _counts())
        if item['state'] == 'missing':
            g['missing'] += 1
        elif item['state'] == 'measured':
            move = item['gross_pips']
            g['measured'] += 1
            g['correct'] += int(move > 0)
            g['above_cost'] += int(move > COST)
            g['gross'] += move
        else:
            continue
        item['counted'] = True
    stats['daily'] = {k: v for k, v in daily.items() if k >= str(first_day)}
    result = {'rule': RULE, 'cost_pips': COST, 'days': DAYS,
              'since': max(stats['since'], int(datetime.combine(first_day, datetime.min.time(), MYT).timestamp()))}
    for name in pending:
        g = _counts()
        for day in stats['daily'].values():
            for key, n in day.get(name, {}).items():
                g[key] += n
        g['pending'] = pending[name]
        g['total'] = g['measured'] + g['pending'] + g['missing']
        gross = g.pop('gross')
        g['mean_net_pips'] = round(gross / g['measured'] - COST, 3) if g['measured'] else None
        result[name] = g
    return result
