"""Optional five-minute website filter using only settled, pre-existing live grades."""
from datetime import date, datetime, timedelta
import math

import direction_trial
import five_minute as five
import shortlist
import strict_filter

RULE = 'performance_5m_v1'
# Fixed priority. Never select the biggest recent percentage after seeing outcomes.
SOURCES = {
    'shortlist': (shortlist.RULE, 'shortlisted', ('other', 'low')),
    'strict': (strict_filter.RULE, 'marked', ('unmarked',)),
    'trial': (direction_trial.RULE, 'matched', ('other',)),
    'related': (shortlist.RELATED_RULE, 'both', ('mixed', 'lower')),
}
BLOCK_DAYS = 5
MIN_GROUP = 50


def _totals(day, groups):
    measured = correct = missing = 0
    gross = 0.
    for group in groups:
        if group not in day:
            continue
        entry = day[group]
        n, hits, lost, move = (entry[k] for k in ('measured', 'correct', 'missing', 'gross'))
        if (any(type(x) is not int or x < 0 for x in (n, hits, lost)) or hits > n
                or type(move) not in (int, float) or not math.isfinite(move)
                or (not n and move != 0)):
            raise ValueError('Invalid daily results')
        measured += n
        correct += hits
        missing += lost
        gross += move
    return measured, correct, missing, gross


def _block(rows):
    # Use the same five dates for each group. One large day cannot win on its own.
    def pool(index):
        n, hits, missing, gross = map(sum, zip(*(r[index] for r in rows)))
        return {'measured': n, 'correct': hits, 'missing': missing,
                'mean_net_pips': gross / n - five.COST if n else None}
    a, b = pool(1), pool(2)
    wins = sum(x[1]*y[0] > x[0]*y[1] for _, x, y in rows)
    status = 'below'
    if (any(not x[0] or not y[0] for _, x, y in rows)
            or any(g['measured'] < MIN_GROUP for g in (a, b))):
        status = 'small'
    elif any(19*g['missing'] > g['measured'] for g in (a, b)):
        status = 'missing'
    elif (wins >= 3 and 2*a['correct'] > a['measured']
            and a['correct']*b['measured'] > b['correct']*a['measured']
            and a['mean_net_pips'] > max(0, b['mean_net_pips'])):
        status = 'pass'
    return {'from': str(rows[0][0]), 'through': str(rows[-1][0]), 'status': status,
            'days_ahead': wins, 'matches': a, 'others': b}


def _evaluate(state, ledger, key, now):
    rule, marked, rest = SOURCES[key]
    day = datetime.fromtimestamp(now, five.MYT).date()
    start = day - timedelta(days=five.DAYS - 1)
    # Even a window starting at 23:59 needs five minutes and the missing-data grace.
    cutoff = datetime.fromtimestamp(now - 300 - five.GRACE, five.MYT).date()
    daily = state.get(key + '_results', {}).get(rule, {}).get('daily', {})
    rows = []
    for label in sorted(daily):
        when = date.fromisoformat(label)
        if not start <= when < cutoff:
            continue
        obs = daily[label]
        if not isinstance(obs, dict) or not set(obs).issubset((marked, *rest)):
            raise ValueError('Unrecognised comparison group')
        a, b = _totals(obs, (marked,)), _totals(obs, rest)
        if a[0] + b[0] + a[2] + b[2]:
            rows.append((when, a, b))
    rows = rows[-2*BLOCK_DAYS:]
    result = {'rule': rule, 'days': len(rows), 'status': 'building', 'periods': []}
    if len(rows) < 2*BLOCK_DAYS:
        return result
    if (day - rows[-1][0]).days > 4:
        return dict(result, status='stale')
    for r in ledger:
        if (r.get('sent') and r.get(key + '_rule') == rule and r.get('state') == 'pending'
                and rows[0][0] <= datetime.fromtimestamp(r['start'], five.MYT).date() < cutoff):
            return dict(result, status='pending')
    blocks = [_block(rows[:BLOCK_DAYS]), _block(rows[BLOCK_DAYS:])]
    status = next((b['status'] for b in blocks if b['status'] != 'pass'), 'pass')
    return dict(result, status=status, periods=blocks)


def evaluate(state, ledger, now):
    """Read the previous scan's ledger before sending or settling this scan."""
    checks = {}
    for key, (rule, *_) in SOURCES.items():
        try:
            checks[key] = _evaluate(state, ledger, key, now)
        except (ValueError, TypeError, AttributeError, KeyError, OverflowError, OSError):
            checks[key] = {'rule': rule, 'days': 0, 'status': 'unavailable', 'periods': []}
    active = next((key for key, check in checks.items() if check['status'] == 'pass'), None)
    return {'rule': RULE, 'as_of': int(now), 'cost_pips': five.COST, 'active': active, 'checks': checks}


def record(item, active):
    """Copy the frozen decision for successful, fully graded deliveries only."""
    if not item.get('sent') or active not in SOURCES:
        return
    match = item.get(active + '_passed')
    if item.get(active + '_rule') == SOURCES[active][0] and type(match) is bool:
        item.update(performance_rule=RULE, performance_source=active, performance_passed=match)


def report(state, ledger, now):
    return five.grouped_report(state, ledger, now, key='performance', rule=RULE,
                               groups=('selected', 'other'), counted='performance_counted')
