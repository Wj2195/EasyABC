"""TradeLens online multi-timeframe scanner. Technical-only, non-execution alerts.

All alerts require at least seven of eight forecasts across the latest
completed 15m and 1h bars. The daily series is for chart reference only.
One Telegram message per scan lists qualifying pairs. An unchanged direction
can repeat after 15 minutes since its last successful delivery, provided a new
scan still qualifies. A newly confirmed opposite direction can alert immediately.
One-minute activity can block delivery but never votes on direction.
Scheduled medium/high-impact news warnings are sent before release, independently of alignment.
"""
import json
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import requests

from news import load_calendar, fetch_calendar, upcoming_events, pending_news, news_message, missed_news, IMPACT_LEVELS
from freshness import SECS, SNAPSHOT_MAX_AGE, is_fresh
from experts import load_experts, with_estimates, get_page as fetch_expert_page, unavailable as experts_unavailable
from validation import walk_forward
import five_minute as five
import strict_filter
import direction_trial
import shortlist
import performance

ROOT = Path(__file__).resolve().parent
PAIRS = 'EUR/USD GBP/USD AUD/USD NZD/USD USD/JPY USD/CHF USD/CAD EUR/GBP EUR/JPY EUR/CHF EUR/AUD EUR/CAD EUR/NZD GBP/JPY GBP/CHF GBP/AUD GBP/CAD GBP/NZD AUD/JPY AUD/CHF AUD/CAD AUD/NZD NZD/JPY NZD/CHF NZD/CAD CAD/JPY CAD/CHF CHF/JPY'.split()
INTRADAY = ('15m', '1h')
TIMEFRAMES = INTRADAY + ('1d',)
HORIZONS = (1, 3, 6, 12)
VOTE_TOTAL = len(INTRADAY) * len(HORIZONS)
INTRADAY_MIN = 7
INTRADAY_RULE = 'intraday_7_of_8'
REPEAT_SECONDS = 15 * 60
ROLLOVER_BUDGET = 30  # Stop starting extra market requests after this many seconds.


def iso(epoch=None):
    return datetime.fromtimestamp(time.time() if epoch is None else epoch, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def get_json(path, fallback):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else fallback


def save(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(payload, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    tmp.replace(path)


def symbol(pair):
    a, b = pair.split('/')
    return (b if a == 'USD' else a + b) + '=X'


def fetch_bars(pair, tf, session, now):
    url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + symbol(pair)
    limit = {'15m': '1mo', '1h': '3mo', '1d': '5y'}[tf]
    response = session.get(url, params={'interval': tf, 'range': limit},
                           headers={'User-Agent': 'Mozilla/5.0'}, timeout=20)
    response.raise_for_status()
    chart = response.json().get('chart') or {}
    data = chart.get('result') or []
    if chart.get('error') or len(data) != 1:
        raise ValueError('No market candles returned')
    quote = data[0]
    meta = quote.get('meta') or {}
    returned = str(meta.get('symbol', '')).upper()
    if returned not in (symbol(pair).upper(), pair.replace('/', '') + '=X'):
        raise ValueError('Market symbol mismatch')
    if tf in INTRADAY and (meta.get('instrumentType') != 'CURRENCY'
            or meta.get('currency') != pair[-3:]
            or meta.get('dataGranularity') not in (('1h', '60m') if tf == '1h' else ('15m',))):
        raise ValueError('Wrong instrument, quote currency or voting interval')
    prices = quote['indicators']['quote'][0]
    timestamps = quote.get('timestamp', [])
    if tf in INTRADAY and any(len(prices[k]) != len(timestamps) for k in ('open', 'high', 'low', 'close')):
        raise ValueError('Inconsistent intraday candle arrays')
    points = {}
    for i, timestamp in enumerate(timestamps):
        try:
            o, h, l, c = (float(prices[k][i]) for k in ('open', 'high', 'low', 'close'))
            if not all(math.isfinite(v) for v in (o, h, l, c)) or o <= 0 or l <= 0:
                continue
            if h < max(o, c) or l > min(o, c):
                continue
            t = int(timestamp)
            if tf in INTRADAY and (t != timestamp or t % SECS[tf]):
                continue  # The provider may append a single off-grid quote.
        except (KeyError, IndexError, ValueError, TypeError, OverflowError):
            continue
        if t + SECS[tf] <= now:
            bar = {'t': t, 'o': o, 'h': h, 'l': l, 'c': c}
            if tf in INTRADAY and t in points and points[t] != bar:
                raise ValueError('Conflicting candles for the same intraday interval')
            points[t] = bar
    candles = [points[k] for k in sorted(points)]
    if len(candles) < 370:
        raise ValueError(f'Insufficient completed {tf} candles: {len(candles)}')
    return candles[-1500:]


def ema(values, size):
    out = np.empty_like(values)
    out[0] = values[0]
    alpha = 2 / (size + 1)
    for i in range(1, len(values)):
        out[i] = out[i-1] + alpha * (values[i] - out[i-1])
    return out


def model_features(candles):
    n = len(candles)
    close = np.array([x['c'] for x in candles])
    high = np.array([x['h'] for x in candles])
    low = np.array([x['l'] for x in candles])
    e20, e50 = ema(close, 20), ema(close, 50)
    s200 = np.convolve(close, np.ones(200)/200, 'full')[:n]
    s20 = np.convolve(close, np.ones(20)/20, 'full')[:n]
    macd = ema(close, 12) - ema(close, 26)
    histogram = macd - ema(macd, 9)
    tr = np.maximum(high-low, np.maximum(abs(high-np.r_[close[0], close[:-1]]),
                                          abs(low-np.r_[close[0], close[:-1]])))
    atr = np.maximum(ema(tr, 27), close*1e-8)
    change = np.diff(close, prepend=close[0])
    up = ema(np.maximum(change, 0), 27)
    down = ema(np.maximum(-change, 0), 27)
    rsi = 100 - 100/(1 + up/np.maximum(down, 1e-12))
    roc = (close - np.r_[close[:10], close[:-10]])/atr
    features = np.empty((n, 9))
    features[:, 0] = np.clip((e20-e50)/atr/3, -1, 1)
    features[:, 1] = np.clip((close-s200)/atr/6, -1, 1)
    features[:, 2] = rsi/50-1
    features[:, 3] = np.clip(histogram/atr, -1, 1)
    for i in range(n):
        std = np.std(close[max(0, i-19):i+1])
        lower = np.min(low[max(0, i-50):i+1])
        upper = np.max(high[max(0, i-50):i+1])
        features[i, 4] = np.clip(abs(e20[i]-e50[i])/atr[i]/3, 0, 1)
        features[i, 5] = np.clip((close[i]-s20[i])/max(std, 1e-12)/4, -1, 1)
        features[i, 6] = np.clip(roc[i]/5, -1, 1)
        features[i, 7] = np.clip(atr[i]/close[i]*20, 0, 1)
        features[i, 8] = np.clip(2*(close[i]-lower)/max(upper-lower, 1e-12)-1, -1, 1)
    return close, atr, features


def forecast(model, horizon, origin=None):
    close, atr, features = model
    last = len(close) - 1 if origin is None else origin
    indices = np.arange(last-horizon-1, 198, -horizon)
    if len(indices) < 45:
        raise ValueError('Insufficient historical analogs')
    moves = (close[indices+horizon]-close[indices])/atr[indices]
    boundary = .35*math.sqrt(horizon)
    labels = np.where(moves > boundary, 2, np.where(moves < -boundary, 0, 1))
    counts = np.bincount(labels, minlength=3)
    distances = np.sum((features[last]-features[indices])**2, axis=1)
    k = min(50, max(20, math.isqrt(len(indices))*3))
    near = labels[np.lexsort((labels, distances))[:k]]
    probs = 8*(counts+1)/(len(indices)+3) + np.bincount(near, minlength=3)
    down, side, up = [100*x/(k+8) for x in probs]
    bias = 'BUY' if up > down else 'SELL' if down > up else 'TIE'
    return {
        'up': round(up, 3), 'down': round(down, 3),
        'sideways': round(side, 3), 'bias': bias,
        'signal': round(max(up, down), 3), 'gap': round(abs(up-down), 3),
        'direction_leads': bool(max(up, down) > side and up != down),
        'top_outcome': 'BUY' if up > max(down, side) else 'SELL' if down > max(up, side) else 'SIDEWAYS',
        'price': round(float(close[last]), 6),
        'historical_samples': len(indices), 'nearest_analogs': k
    }


def alignment(timeframes, horizon, min_signal, min_gap):
    forecasts = []
    for tf in INTRADAY:
        entry = timeframes.get(tf, {})
        f = entry.get('forecasts', {}).get(str(horizon))
        if entry.get('status') != 'Updated' or not isinstance(f, dict) or not f.get('bias'):
            return {'bias': 'WAIT', 'aligned': False, 'eligible': False,
                    'reason': f'{tf}: {entry.get("status", "missing")}'}
        forecasts.append(f)
    biases = [f['bias'] for f in forecasts]
    if biases[0] not in ('BUY', 'SELL') or len(set(biases)) != 1:
        return {'bias': 'MIXED', 'aligned': False, 'eligible': False,
                'reason': 'Timeframes disagree'}
    strong = all(f.get('direction_leads') and f.get('signal', 0) >= min_signal
                 and f.get('gap', 0) >= min_gap for f in forecasts)
    return {'bias': biases[0], 'aligned': True, 'eligible': True, 'strong': strong,
            'reason': 'Both intraday timeframes agree with stronger technical confirmation' if strong
                      else 'Both intraday timeframes agree with low strength or sideways risk',
            'minimum_signal': round(min(f['signal'] for f in forecasts), 3),
            'minimum_gap': round(min(f['gap'] for f in forecasts), 3)}



def vote_alignment(timeframes):
    """Count every configured horizon exactly once, with ties in the denominator."""
    forecasts = []
    for tf in INTRADAY:
        entry = timeframes.get(tf, {})
        if entry.get('status') != 'Updated':
            return {'bias': 'WAIT', 'aligned': False, 'eligible': False,
                    'reason': f'{tf} missing, stale or unavailable'}
        for horizon in HORIZONS:
            f = entry.get('forecasts', {}).get(str(horizon))
            if not isinstance(f, dict) or f.get('bias') not in ('BUY', 'SELL', 'TIE'):
                return {'bias': 'WAIT', 'aligned': False, 'eligible': False,
                        'reason': f'No valid {tf} / {horizon}-bar forecast'}
            forecasts.append(f)
    biases = [f['bias'] for f in forecasts]
    total = len(biases)
    counts = {b: biases.count(b) for b in ('BUY', 'SELL')}
    direction = max(counts, key=counts.get)
    agreement = counts[direction]
    eligible = agreement >= INTRADAY_MIN
    leads = sum(bool(f.get('direction_leads')) for f in forecasts if f['bias'] == direction)
    # This is the matrix's top outcome, independent of the up vs down vote.
    tops = [f.get('top_outcome') for f in forecasts]
    sideways = tops.count('SIDEWAYS') if all(t in ('BUY', 'SELL', 'SIDEWAYS') for t in tops) else None
    return {'bias': direction if eligible else 'MIXED', 'aligned': eligible,
            'eligible': eligible, 'agreement': agreement, 'total': total,
            'scope': 'intraday',
            'buy_count': counts['BUY'], 'sell_count': counts['SELL'],
            'tie_count': biases.count('TIE'), 'minimum_agreement': INTRADAY_MIN,
            'direction_leads_count': leads, 'low_strength': leads < agreement,
            'sideways_count': sideways,
            'reason': (f'{agreement}/{total} agree {direction}' if counts['BUY'] != counts['SELL']
                       else 'BUY and SELL votes are tied') + f'. {INTRADAY_MIN}/{total} required.' +
                      (' Sideways leads or ties in some forecasts.' if leads < agreement else '')}


def latest_intraday(frame, tf, now):
    """The most recently completed UTC interval must have a matching real candle."""
    step = SECS[tf]
    start = int(now // step - 1) * step
    bars = frame.get('candles')
    if (frame.get('status') != 'Updated' or frame.get('candle_epoch') != start
            or type(frame.get('price')) not in (int, float)
            or not isinstance(bars, list) or not bars or not isinstance(bars[-1], dict)):
        return False
    bar = bars[-1]
    return (bar.get('t') == start and frame.get('price') == bar.get('c')
            and all(type(bar.get(k)) in (int, float) and math.isfinite(bar[k]) and bar[k] > 0
                    for k in ('o', 'h', 'l', 'c'))
            and bar['l'] <= min(bar['o'], bar['c']) <= max(bar['o'], bar['c']) <= bar['h'])


def alert_alignment(timeframes, now):
    """Use the two latest closed intraday bars regardless of daily availability."""
    for tf in INTRADAY:
        if not latest_intraday(timeframes.get(tf, {}), tf, now):
            return {'bias': 'WAIT', 'aligned': False, 'eligible': False,
                    'reason': f'Waiting for the latest completed {tf} candle'}
    return vote_alignment(timeframes)


def expire_frames(timeframes, now):
    for tf in TIMEFRAMES:
        entry = timeframes.get(tf, {})
        if entry.get('status') != 'Updated':
            continue
        if not (latest_intraday(entry, tf, now) if tf in INTRADAY
                else is_fresh(entry.get('candle_epoch'), tf, now)):
            entry['status'] = 'Old / closed'


def market_votes(rows, targets, now):
    """Signed votes from complete intraday forecasts fetched in this scan only."""
    values = {'BUY': 1, 'SELL': -1, 'TIE': 0}
    market = {}
    for pair in targets:
        frames = rows[pair]['timeframes']
        if alert_alignment(frames, now).get('total') == VOTE_TOTAL:
            market[pair] = {tf: sum(values[frames[tf]['forecasts'][str(h)]['bias']] for h in HORIZONS)
                            for tf in INTRADAY}
    return market


def should_notify(last_delivered, pair, result, now):
    """Allow only intraday votes. The delivery timer survives rule upgrades."""
    if (result.get('scope') != 'intraday' or result.get('total') != VOTE_TOTAL
            or result.get('eligible') is not True or result.get('bias') not in ('BUY', 'SELL')
            or result.get('agreement') not in range(INTRADAY_MIN, VOTE_TOTAL + 1)):
        return False
    previous = last_delivered.get(pair)
    return (previous is None or previous['bias'] != result['bias']
            or now - previous['sent_at'] >= REPEAT_SECONDS)


def telegram_alert_summary(alerts, strict_pairs=(), sideways_counts=None, shortlisted=()):
    """One message, one concise line per qualifying pair."""
    lines = []
    for pair, direction, agreement in alerts:
        if direction not in ('BUY', 'SELL') or agreement not in range(INTRADAY_MIN, VOTE_TOTAL + 1):
            raise ValueError('Invalid intraday alert')
        suffix = ' · ✓ STRICT' if pair in strict_pairs else ''
        count = (sideways_counts or {}).get(pair)
        if type(count) is int and 0 <= count <= VOTE_TOTAL:
            suffix += f' · SIDEWAYS {count}/{VOTE_TOTAL}'
        if pair in shortlisted:
            suffix += ' · 5m trial'
        lines.append(f'{pair.replace("/", "")} - {direction} ({agreement}/{VOTE_TOTAL}) · INTRADAY 15m + 1h{suffix}')
    return '\n'.join(lines)


def alert_memory(state):
    """Migrate recorded delivery times; legacy direction latches cannot block repeats."""
    memory = state.setdefault('last_signal_deliveries', {})
    for event in state.get('history', []):
        if event.get('rule') not in ('12/12', 'above_10_of_12', 'at_least_10_of_12', INTRADAY_RULE) or event.get('bias') not in ('BUY', 'SELL'):
            continue
        try:
            when = datetime.fromisoformat(event['at'].replace('Z', '+00:00'))
            if when.tzinfo is None:
                continue
            epoch = when.timestamp()
            pair = event['pair']
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
        if pair not in memory or epoch > memory[pair]['sent_at']:
            memory[pair] = {'bias': event['bias'], 'sent_at': epoch}
    return memory


def send_telegram(session, token, chat, message):
    try:
        response = session.post('https://api.telegram.org/bot'+token+'/sendMessage',
                                json={'chat_id': chat, 'text': message, 'disable_web_page_preview': True},
                                timeout=15)
        response.raise_for_status()
        return bool(response.json().get('ok'))
    except (requests.RequestException, ValueError):
        return False


def scan(base=ROOT, session_factory=requests.Session, fetch=fetch_bars, send=send_telegram,
         now=None, sleep=time.sleep, news_fetch=fetch_calendar, clock=time.time,
         expert_fetch=fetch_expert_page, minute_fetch=five.fetch_minutes):
    if now is None:
        now = clock()
    else:
        clock = lambda: now  # deterministic injected time for offline tests
    cfg = get_json(base/'config.json', {})
    watch = [p for p in cfg.get('watchlist', []) if p in PAIRS]
    state = get_json(base/'state/state.json', {'run_index': 0, 'last_alerts': {}, 'history': []})
    snap = get_json(base/'data/snapshot.json', {'rows': {}})
    try:
        previous_run = datetime.fromisoformat(
            state.get('last_run', snap.get('updated_at', '')).replace('Z', '+00:00')).timestamp()
    except (ValueError, TypeError, AttributeError):
        previous_run = None
    scan_gap = max(0, round(now - previous_run)) if previous_run is not None else None
    rows = {p: snap.get('rows', {}).get(p, {'pair': p, 'ready': False, 'status': 'Pending'}) for p in PAIRS}
    run_index = int(state.get('run_index', 0))
    others = [p for p in PAIRS if p not in watch]
    batch = max(1, min(len(PAIRS), int(cfg.get('batch_size', 7))))
    rotating = [others[(run_index*batch+i) % len(others)] for i in range(min(batch, len(others)))] if others else []
    targets = list(dict.fromkeys(watch + rotating))
    min_signal = float(cfg.get('min_signal', 35))
    min_gap = float(cfg.get('min_gap', 7))
    token = os.getenv('TELEGRAM_BOT_TOKEN', '')
    chat = os.getenv('TELEGRAM_CHAT_ID', '')
    last_alerts = state.setdefault('last_alerts', {})
    # Migrate v1.2 horizon-based deduplication so previously notified pairs
    # do not immediately get a duplicate notification after this upgrade.
    for pair in PAIRS:
        pair_key = f'pair:{pair}'
        legacy_directions = {last_alerts.get(f'{pair}|{h}') for h in HORIZONS}
        legacy_directions.discard(None)
        if pair_key not in last_alerts and len(legacy_directions) == 1:
            last_alerts[pair_key] = next(iter(legacy_directions))
        for h in HORIZONS:
            last_alerts.pop(f'{pair}|{h}', None)
    history = state.setdefault('history', [])
    errors = []
    sent = 0
    pending_alerts = []
    deliveries = alert_memory(state)
    # A second timer tracks what the vote-only rule would have selected.
    # Only the real delivery timer controls Telegram.
    baseline = state.setdefault('vote_only_timers', deliveries.copy())
    ledger = state.setdefault('five_minute_windows', [])
    strict_pairs = set()
    sideways_counts = {}
    trials = {}
    selections = {}
    enabled = bool(token and chat and cfg.get('enable_telegram', True))
    news_sent = 0
    with session_factory() as session:
        calendar = load_calendar(session, state, now, fetch=news_fetch)
        events = upcoming_events(calendar, PAIRS, now)
        news_ledger = state.setdefault('news_delivered', {})
        news_history = state.setdefault('news_history', [])
        lead = max(15, min(1440, int(cfg.get('news_alert_lead_minutes', 60))))
        if not calendar['usable'] or calendar.get('error') or calendar.get('skipped_events'):
            errors.append('News calendar: ' + calendar['status'])
        if token and chat and cfg.get('enable_telegram', True) and cfg.get('enable_news_alerts', True):
            for event in pending_news(events, news_ledger, now, lead):
                if event['epoch'] <= clock():
                    continue  # Fetching the feed or earlier deliveries may take time.
                if send(session, token, chat, news_message(event)):
                    delivered_at = clock()
                    news_ledger[event['id']] = delivered_at
                    news_history.append({**event, 'sent_at': iso(delivered_at)})
                    news_sent += 1
                else:
                    errors.append('Telegram news delivery failed')
        state['news_delivered'] = {k: v for k, v in news_ledger.items() if now-v < 30*86400}
        state['news_history'] = news_history[-100:]

        def read_frame(pair, tf, checked_at):
            try:
                candles = fetch(pair, tf, session, checked_at)
                model = model_features(candles)
                fcs = {str(h): forecast(model, h) for h in HORIZONS}
                validation = {str(h): walk_forward(model, candles, h, forecast) for h in HORIZONS}
                epoch = candles[-1]['t']
                fresh = is_fresh(epoch, tf, checked_at)
                return {'status': 'Updated' if fresh else 'Old / closed',
                        'candle_epoch': epoch, 'candle_time': iso(epoch),
                        'price': candles[-1]['c'],
                        'candles': candles[-60:], 'forecasts': fcs, 'validation': validation}
            except (requests.RequestException, ValueError, KeyError, TypeError, IndexError,
                    AttributeError, OverflowError) as exc:
                errors.append(f'{pair} {tf}: {type(exc).__name__}: {str(exc)[:90]}')
                return {'status': 'Unavailable', 'error': str(exc)[:130]}

        checked = {}
        delay = float(cfg.get('request_delay_seconds', .5))
        for position, pair in enumerate(targets):
            if position:
                sleep(delay)
            checked[pair] = clock()
            rows[pair] = {'pair': pair, 'checked_at': iso(checked[pair]),
                          'timeframes': {tf: read_frame(pair, tf, checked[pair]) for tf in TIMEFRAMES}}

        # A sequential scan can straddle a quarter hour. Recompute only intervals
        # that were current when fetched and closed again during this pass.
        rollover_at = clock()
        rechecks = []
        for pair in targets:
            frames = rows[pair]['timeframes']
            rolled = [tf for tf in INTRADAY
                      if checked[pair] // SECS[tf] < rollover_at // SECS[tf]
                      and latest_intraday(frames[tf], tf, checked[pair])]
            if not rolled:
                continue
            if clock() - rollover_at >= ROLLOVER_BUDGET:
                break
            sleep(delay)
            for tf in rolled:
                rechecked = clock()
                if rechecked - rollover_at >= ROLLOVER_BUDGET:
                    break
                frames[tf] = read_frame(pair, tf, rechecked)
                rechecks.append((pair, tf))
        # Only aligned pairs need activity data before delivery. Read outcomes later.
        before_minutes = clock()
        candidates = [p for p in targets if alert_alignment(rows[p]['timeframes'], before_minutes)['eligible']]
        previous_day = {r['pair'] for r in ledger if r['state'] == 'pending'
                        and r['start'] // 86400 < before_minutes // 86400}
        quotes = five.read_pairs(candidates, clock, minute_fetch, errors, previous_day)
        # Recheck both voting intervals and the minute data after network I/O.
        decision_at = clock()
        assessment = performance.evaluate(state, ledger, decision_at)
        market = market_votes(rows, targets, decision_at)
        related = {}
        virtual = {}
        for pair in targets:
            timeframes = rows[pair]['timeframes']
            expire_frames(timeframes, decision_at)
            result = alert_alignment(timeframes, decision_at)
            if not result['eligible']:
                continue
            if enabled and should_notify(baseline, pair, result, decision_at):
                virtual[pair] = (result['bias'], result['agreement'])
            check = five.activity(pair, quotes.get(pair), decision_at)
            result = five.screened(result, check)
            if should_notify(deliveries, pair, result, decision_at):
                strict = strict_filter.check(pair, result['bias'], quotes.get(pair), check)
                if strict and strict['passed']:
                    strict_pairs.add(pair)
                sideways_counts[pair] = result['sideways_count']
                trials[pair] = direction_trial.grade(result, timeframes, check, strict)
                choice = shortlist.grade(check, strict, trials[pair])
                if choice is not None:
                    selections[pair] = choice
                    related[pair] = shortlist.related_grade(pair, result['bias'], choice, market)
                pending_alerts.append((pair, result['bias'], result['agreement']))
        # One concise message for all due pairs, including unchanged reminders.
        delivered = set()
        if pending_alerts and enabled:
            tagged = {pair for pair, choice in selections.items() if choice['shortlist_passed']}
            message = telegram_alert_summary(pending_alerts, strict_pairs, sideways_counts, tagged)
            if send(session, token, chat, message):
                sent = 1
                delivered_at = clock()
                for pair, direction, agreement in pending_alerts:
                    delivered.add(pair)
                    deliveries[pair] = {'bias': direction, 'sent_at': delivered_at}
                    # Keep the grade actually sent, even if candles expire before publication.
                    grade = {'strict_rule': strict_filter.RULE, 'strict_passed': pair in strict_pairs}
                    grade.update(selections.get(pair, {}))
                    if sideways_counts[pair] is not None:
                        grade['sideways_count'] = sideways_counts[pair]
                    five.observe(ledger, pair, direction, agreement, delivered_at, True, pair in virtual)
                    if trials[pair] is not None:
                        # Log the decision and inputs from before sending. Never
                        # recompute them from historical quotes after delivery.
                        ledger[-1].update(trials[pair])
                    ledger[-1].update(grade)
                    if related.get(pair):
                        ledger[-1].update(related[pair])
                    performance.record(ledger[-1], assessment['active'])
                    history.append({**grade,
                        'pair': pair, 'bias': direction,
                        'rule': INTRADAY_RULE,
                        'activity_rule': five.RULE,
                        'agreement': agreement, 'total': VOTE_TOTAL,
                        'horizons': list(HORIZONS), 'at': iso(delivered_at),
                    })
            else:
                errors.append('Telegram summary delivery failed')
        for pair, (direction, agreement) in virtual.items():
            when = delivered_at if pair in delivered else decision_at
            baseline[pair] = {'bias': direction, 'sent_at': when}
            if pair not in delivered:
                five.observe(ledger, pair, direction, agreement, when, False, True)
        five.settle(ledger, quotes, PAIRS, clock, minute_fetch, errors)
        # Public expert data is independent of our forecasts and Telegram.
        # Fetch after deliveries so a slow public profile cannot delay an alert.
        experts = (load_experts(session, state, clock(), PAIRS, fetch=expert_fetch)
                   if cfg.get('enable_expert_watch', True)
                   else experts_unavailable(clock(), 'Expert watch disabled'))
    # Re-evaluate cached rows against current time. Rotating pairs must never
    # retain an old "eligible" flag after their candles have expired.
    finished_at = clock()
    missed = state.setdefault('news_missed', [])
    known_missed = {e['id'] for e in missed}
    if token and chat and cfg.get('enable_telegram', True) and cfg.get('enable_news_alerts', True):
        for event in missed_news(calendar, PAIRS, news_ledger, previous_run, finished_at):
            if event['id'] not in known_missed:
                missed.append({**event, 'detected_at': iso(finished_at)})
                known_missed.add(event['id'])
    state['news_missed'] = missed[-100:]
    market = market_votes(rows, targets, finished_at)
    for row in rows.values():
        timeframes = row.get('timeframes', {})
        expire_frames(timeframes, finished_at)
        row.pop('full_alignment', None)  # Discard any pre-upgrade cached 12-vote result.
        result = alert_alignment(timeframes, finished_at)
        row.pop('activity', None)
        row.pop('strict_check', None)
        row.pop('direction_trial', None)
        row.pop('shortlist', None)
        row.pop('related', None)
        if result['eligible']:
            check = row['activity'] = five.activity(row['pair'], quotes.get(row['pair']), finished_at)
            row['strict_check'] = strict_filter.check(row['pair'], result['bias'], quotes.get(row['pair']), check)
            result = five.screened(result, check)
            trial = direction_trial.grade(result, timeframes, check, row['strict_check'])
            if trial is not None:
                row['direction_trial'] = {k: trial[k] for k in ('trial_rule', 'trial_passed', 'trial_close')}
                choice = shortlist.grade(check, row['strict_check'], trial)
                if choice is not None:
                    row['shortlist'] = choice
                    comparison = shortlist.related_grade(row['pair'], result['bias'], choice, market)
                    if comparison:
                        row['related'] = comparison
        row['alert_alignment'] = result
        row['alignments'] = {str(h): alignment(timeframes, h, min_signal, min_gap) for h in HORIZONS}
        row['news_events'] = [e for e in events if row.get('pair') in e['pairs']]
        row['ready'] = result.get('total') == VOTE_TOTAL
        row['status'] = 'Intraday only' if row['ready'] else 'Incomplete / old'
    state['run_index'] = run_index + 1
    state['history'] = history[-150:]
    state['last_run'] = iso(finished_at)
    output = {'app': 'TradeLens Online', 'version': '1.14.0', 'updated_at': iso(finished_at),
        'model': '9-feature technical analog; walk-forward diagnostics; separate scheduled news warnings',
        'provider': 'Unofficial Yahoo Finance',
        'settings': {**cfg, 'alert_rule': INTRADAY_RULE, 'minimum_agreement': INTRADAY_MIN,
                     'trial_rule': direction_trial.RULE,
                     'shortlist_rule': shortlist.RULE,
                     'related_rule': shortlist.RELATED_RULE,
                     'performance_rule': performance.RULE,
                     'strict_rule': strict_filter.RULE, 'strict_min_distinct': strict_filter.MIN_DISTINCT,
                     'strict_min_mean_pips': strict_filter.MIN_MEAN_PIPS,
                     'activity_rule': five.RULE, 'minimum_range_pips': five.MIN_RANGE,
                     'minute_max_age_seconds': five.MAX_AGE,
                     'alert_timeframes': list(INTRADAY), 'alert_total': VOTE_TOTAL,
                     'intraday_rule': INTRADAY_RULE, 'intraday_minimum_agreement': INTRADAY_MIN,
                     'repeat_alert_minutes': REPEAT_SECONDS // 60,
                     'snapshot_max_age_seconds': SNAPSHOT_MAX_AGE,
                     'news_alert_lead_minutes': lead, 'news_impact_levels': list(IMPACT_LEVELS),
                     'alert_horizons': list(HORIZONS),
                     'timeframes': list(TIMEFRAMES), 'horizons': list(HORIZONS)},
        'status': {'pairs_checked_this_run': len(targets), 'checked_pairs': targets,
                   'rollover_rechecks': len(rechecks),
                   'rollover_current': sum(latest_intraday(rows[p]['timeframes'][tf], tf, finished_at)
                                           for p, tf in rechecks),
                   'errors': errors[:45], 'alerts_sent': sent, 'news_alerts_sent': news_sent,
                   'previous_scan_gap_seconds': scan_gap,
                   'schedule_delayed': scan_gap is not None and scan_gap > SNAPSHOT_MAX_AGE,
                   'fresh_pairs': sum(r['ready'] for r in rows.values()),
                   'intraday_pairs': sum(r['ready'] for r in rows.values()),
                   'activity_checks': {k: sum(r.get('activity', {}).get('state') == k
                                        for r in rows.values()) for k in ('active', 'quiet', 'unavailable')},
                   'stale_timeframes': sum(t.get('status') != 'Updated'
                       for r in rows.values() for t in r.get('timeframes', {}).values()),
                   'telegram_configured': bool(token and chat)},
        'news': {**calendar, 'events': events, 'history': state['news_history'][-20:],
                 'missed_warnings': state['news_missed'][-20:]},
        'experts': with_estimates(experts, rows, finished_at),
        'five_minute': five.summary(ledger),
        'strict_results': strict_filter.report(state, ledger, finished_at),
        'trial_results': direction_trial.report(state, ledger, finished_at),
        'shortlist_results': shortlist.report(state, ledger, finished_at),
        'related_results': shortlist.related_report(state, ledger, finished_at),
        'performance': assessment,
        'performance_results': performance.report(state, ledger, finished_at),
        'history': history[-50:], 'rows': rows}
    save(base/'state/state.json', state)
    save(base/'data/snapshot.json', output)
    print(f'TradeLens: scanned {len(targets)} pairs, {len(errors)} errors, {sent} signal messages, {news_sent} news messages')
    return output


if __name__ == '__main__':
    scan()
