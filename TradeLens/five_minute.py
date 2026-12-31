"""Check activity before dispatch and settle fixed five-minute windows afterwards."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
import math
from statistics import median

import requests

RULE = 'minute_activity_v1'
COST = 1.0  # illustrative round-trip pips, matching AI Desk's default
MIN_RANGE = 3 * COST
MAX_AGE = 90
GRACE = 1800
LIMIT = 500


def pip_size(pair):
    return .01 if pair.endswith('/JPY') else .0001


def positive(value):
    return type(value) in (int, float) and math.isfinite(value) and value > 0


def parse(pair, payload, requested_at):
    """Return validated minute candles indexed by UTC open. Discard the forming minute."""
    chart = payload['chart']
    if chart.get('error') or len(chart['result']) != 1:
        raise ValueError('Missing minute series')
    series = chart['result'][0]
    meta = series['meta']
    expected = {pair.replace('/', '') + '=X'}
    if pair.startswith('USD/'):
        expected.add(pair[-3:] + '=X')
    if (meta.get('symbol') not in expected or meta.get('dataGranularity') != '1m'
            or meta.get('currency') != pair[-3:] or meta.get('instrumentType') != 'CURRENCY'):
        raise ValueError('Wrong FX pair, currency or minute interval')
    times = series['timestamp']
    q = series['indicators']['quote'][0]
    fields = ('open', 'high', 'low', 'close')
    if (not isinstance(times, list) or len(times) > 10000
            or any(not isinstance(q[k], list) or len(q[k]) != len(times) for k in fields)):
        raise ValueError('Inconsistent minute arrays')
    bars = {}
    previous = 0
    for i, t in enumerate(times):
        if not positive(t) or t % 60 or t + 60 > requested_at:
            continue
        if t <= previous:
            raise ValueError('Duplicate or unsorted minute timestamps')
        previous = t
        o, h, low, c = (q[k][i] for k in fields)
        if (all(map(positive, (o, h, low, c))) and low <= min(o, c) <= max(o, c) <= h):
            bars[int(t)] = {'o': o, 'h': h, 'l': low, 'c': c}
    if not bars:
        raise ValueError('No completed one-minute data')
    return bars


def fetch_minutes(pair, requested_at, history):
    response = requests.get('https://query1.finance.yahoo.com/v8/finance/chart/' + pair.replace('/', '') + '=X',
                            params={'interval': '1m', 'range': '5d' if history else '1d'},
                            headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'},
                            timeout=8)
    response.raise_for_status()
    if len(response.content) > 2_000_000:
        raise ValueError('Minute response too large')
    return parse(pair, response.json(), requested_at)


def read_pairs(pairs, clock, fetch, errors, history_pairs=()):
    """Isolate provider failures by pair. Request time bounds closed bars even over a rollover."""
    if not pairs:
        return {}

    def read(pair):
        requested = clock()
        try:
            # A 1d response starts at UTC midnight. Keep enough prior bars for the screen.
            bars = fetch(pair, requested, pair in history_pairs or requested % 86400 < 3600)
            return bars, None
        except (requests.RequestException, ValueError, TypeError, AttributeError, IndexError,
                KeyError, OverflowError, OSError) as exc:
            return {}, f'{pair} 1m: {type(exc).__name__}'

    result = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for pair, (bars, error) in zip(pairs, pool.map(read, pairs)):
            result[pair] = bars
            if error:
                errors.append(error)
    return result


def activity(pair, bars, now):
    """Match the Windows app's default movement check without changing direction."""
    if not bars:
        return {'state': 'unavailable', 'reason': 'One-minute feed unavailable'}
    end = max(bars) + 60
    # Count observed slots before describing the delay. Some 1m feeds
    # consistently return a null quote for every other minute.
    slots = [t in bars for t in range(end-1200, end, 60)]
    alternating = slots == [False, True] * 10
    if alternating and 0 <= now - end <= MAX_AGE + 60:
        return {'state': 'unavailable', 'closed_at': end, 'minutes_present': 10,
                'reason': 'Only 10/20 minutes available. Every other minute is missing.'}
    if not 0 <= now - end <= MAX_AGE:
        return {'state': 'unavailable', 'reason': 'Latest closed minute delayed', 'closed_at': end}
    times = range(end - 1200, end, 60)
    if not all(t in bars for t in times):
        return {'state': 'unavailable', 'reason': 'Need 20 consecutive closed minutes',
                'closed_at': end, 'minutes_present': sum(slots)}
    recent = [bars[t] for t in times]
    blocks = [recent[i:i+5] for i in range(0, 20, 5)]
    typical = median((max(b['h'] for b in part) - min(b['l'] for b in part)) / pip_size(pair)
                     for part in blocks)
    distinct = len({b['c'] for b in recent[-5:]})
    reason = ''
    if distinct < 3:
        reason = 'Fewer than three distinct closes in five minutes'
    elif typical < MIN_RANGE:
        reason = 'Median five-minute range below three pips'
    return {'state': 'quiet' if reason else 'active', 'reason': reason or 'Activity check passed',
            'closed_at': end, 'distinct_closes': distinct, 'median_range_pips': typical,
            'point_quotes': all(b['h'] == b['l'] for b in recent)}


def screened(vote, check):
    """The eight votes set direction. Minute activity may veto but can never add votes."""
    if not vote.get('eligible'):
        return vote
    return {**vote, 'eligible': check['state'] == 'active', 'reason': vote['reason'] + ' ' + check['reason'] + '.'}


def observe(ledger, pair, bias, agreement, when, sent, baseline):
    # Define the window at selection, before any future prices can be read.
    start = (int(when) // 60 + 1) * 60
    ledger.append({'pair': pair, 'bias': bias, 'agreement': agreement, 'start': start,
                   'sent': sent, 'baseline': baseline, 'state': 'pending'})
    del ledger[:-LIMIT]


def measure(item, bars, now):
    start = item['start']
    end = start + 300
    if item['state'] != 'pending' or now < end:
        return
    if any(t not in bars for t in range(start, end, 60)):
        if now >= end + GRACE:
            item['state'] = 'missing'
        return
    sign = 1 if item['bias'] == 'BUY' else -1
    # Retain the observed prices for audits even if the provider revises a bar later.
    first, last = bars[start]['o'], bars[end - 60]['c']
    move = (last - first) * sign / pip_size(item['pair'])
    item.update(state='measured', gross_pips=round(move, 8),
                first_open=first, fifth_close=last, observed_at=int(now))


def settle(ledger, quotes, allowed, clock, fetch, errors):
    """Never delay dispatch for outcome data. Reuse intraday requests when possible."""
    now = clock()
    due = {r['pair'] for r in ledger if r['state'] == 'pending' and r['start'] + 300 <= now}
    missing = [p for p in allowed if p in due and p not in quotes]
    previous_day = {r['pair'] for r in ledger if r['state'] == 'pending'
                    and r['start'] // 86400 < now // 86400}
    quotes.update(read_pairs(missing, clock, fetch, errors, previous_day))
    for item in ledger:
        measure(item, quotes.get(item['pair'], {}), now)


def summary(ledger):
    def group(items):
        moves = [r['gross_pips'] for r in items if r['state'] == 'measured']
        return {'total': len(items), 'measured': len(moves),
                'pending': sum(r['state'] == 'pending' for r in items),
                'missing': sum(r['state'] == 'missing' for r in items),
                'correct': sum(x > 0 for x in moves), 'above_cost': sum(x > COST for x in moves),
                'mean_net_pips': round(sum(x - COST for x in moves) / len(moves), 3) if moves else None}

    sent = [r for r in ledger if r['sent']]
    return {'limit': LIMIT, 'cost_pips': COST, 'first_start': ledger[0]['start'] if ledger else None,
            'sent': group(sent), 'baseline': group([r for r in ledger if r['baseline']]),
            'sent_7': group([r for r in sent if r['agreement'] == 7]),
            'sent_8': group([r for r in sent if r['agreement'] == 8])}


DAYS = 30
MYT = timezone(timedelta(hours=8))


def _date(t):
    return datetime.fromtimestamp(t, MYT).date()


def _counts(track_range=False):
    values = dict(measured=0, missing=0, pending=0, correct=0, above_cost=0, gross=0.0)
    if track_range:
        values['within_cost'] = 0
    return values


def grouped_report(state, ledger, now, *, key, rule, groups, counted, low_flag=None):
    """Only compare real deliveries graded at dispatch. Persist each settled result once."""
    stats = state.setdefault(key + '_results', {}).setdefault(rule, {'since': int(now), 'daily': {}})
    first_day = _date(now) - timedelta(days=DAYS-1)
    daily = stats['daily']
    pending = dict.fromkeys(groups, 0)
    rule_key, flag = key + '_rule', key + '_passed'
    for item in ledger:
        if (not item.get('sent') or item.get(rule_key) != rule
                or type(item.get(flag)) is not bool or item.get(counted)):
            continue
        group = groups[0] if item[flag] else groups[1]
        if low_flag is not None:
            # Keep low-movement forecasts disjoint from the two other groups.
            if type(item.get(low_flag)) is not bool or (item[low_flag] and item[flag]):
                continue
            if item[low_flag]:
                group = groups[2]
        if item['state'] == 'pending':
            pending[group] += 1
            continue
        day = daily.setdefault(str(_date(item['start'])), {})
        g = day.setdefault(group, _counts(low_flag is not None))
        if item['state'] == 'missing':
            g['missing'] += 1
        elif item['state'] == 'measured':
            move = item['gross_pips']
            g['measured'] += 1
            g['correct'] += int(move > 0)
            g['above_cost'] += int(move > COST)
            g['gross'] += move
            if low_flag is not None:
                g['within_cost'] += int(abs(move) <= COST)
        else:
            continue
        item[counted] = True
    stats['daily'] = {k: v for k, v in daily.items() if k >= str(first_day)}
    result = {'rule': rule, 'cost_pips': COST, 'days': DAYS,
              'since': max(stats['since'], int(datetime.combine(first_day, datetime.min.time(), MYT).timestamp()))}
    for name in pending:
        g = _counts(low_flag is not None)
        for day in stats['daily'].values():
            for key, n in day.get(name, {}).items():
                g[key] += n
        g['pending'] = pending[name]
        g['total'] = g['measured'] + g['pending'] + g['missing']
        gross = g.pop('gross')
        g['mean_net_pips'] = round(gross / g['measured'] - COST, 3) if g['measured'] else None
        result[name] = g
    return result
