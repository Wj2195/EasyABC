"""Optional five-minute shortlist for existing intraday signals."""
import math

import direction_trial
import five_minute as five

RULE = 'shortlist_5m_dec2026_v1'
RELATED_RULE = 'related_pairs_5m_v1'

# Logistic regression for abs(fifth close - first open) > one pip, either
# direction. Fitted on 1–15 Dec UTC. Scaling folded in, no retraining at scan time.
INTERCEPT = 0.7303488031226396
WEIGHTS = (1.0324023371092577, 0.020654290362206024, 0.06673955223449746,
           -0.20503102040715518, 0.07804987484450272, 0.005398201637750021)


def grade(activity, strict, trial):
    """Use only a complete, synchronised pre-delivery grade. Never alter the votes."""
    if not all(isinstance(g, dict) for g in (activity, strict, trial)):
        return None
    end = activity.get('closed_at')
    if (activity.get('state') != 'active' or type(end) is not int or end <= 0 or end % 60
            or strict.get('closed_at') != end or trial.get('trial_close') != end
            or trial.get('trial_rule') != direction_trial.RULE
            or type(strict.get('passed')) is not bool or type(trial.get('trial_passed')) is not bool):
        return None
    try:
        width = activity['median_range_pips']
        pace, move, distinct = strict['mean_pips'], strict['signed_move_pips'], strict['distinct']
        if (not all(type(x) in (float, int) and math.isfinite(x) for x in (width, pace, move))
                or width < five.MIN_RANGE or pace <= 0 or type(distinct) is not int
                or not 3 <= activity['distinct_closes'] <= min(distinct, 5) or distinct > 20):
            return None
        angle = 2 * math.pi * (end % 86400) / 86400
        features = (max(-2, min(2, math.log(pace))), distinct - 17,
                    min(2, max(0, math.log(width / 3))), math.cos(angle), math.sin(angle),
                    max(-4, min(4, move / width)))
        logit = INTERCEPT + math.fsum(v*w for v, w in zip(features, WEIGHTS))
        if not math.isfinite(logit):
            return None
        # A negative logit puts the forecast below the fixed 0.50 cutoff.
        low = logit < 0
        return {'shortlist_rule': RULE, 'shortlist_close': end, 'low_move': low,
                'move_cutoff_met': logit >= math.log(2),  # logistic score >= 2/3
                'shortlist_passed': not low and (strict['passed'] or trial['trial_passed'])}
    except (KeyError, ValueError, TypeError, OverflowError):
        return None


def report(state, ledger, now):
    return five.grouped_report(state, ledger, now, key='shortlist', rule=RULE,
                               groups=('shortlisted', 'other', 'low'), low_flag='low_move',
                               counted='shortlist_counted')


def related_grade(pair, bias, choice, market):
    """Website experiment inside the existing shortlist. Exclude the target itself."""
    if (not choice or choice.get('shortlist_rule') != RULE or choice.get('low_move') is not False
            or choice.get('shortlist_passed') is not True or type(choice.get('move_cutoff_met')) is not bool
            or bias not in ('BUY', 'SELL') or pair not in market):
        return None
    base, quote = pair.split('/')
    side = 1 if bias == 'BUY' else -1
    legs = {base: set(), quote: set()}
    net = {'15m': 0, '1h': 0}
    for other, votes in market.items():
        left, right = other.split('/')
        common = set(legs).intersection((left, right))
        if len(common) != 1:
            continue
        currency = common.pop()
        third = right if currency == left else left
        if third in legs[currency]:
            return None
        legs[currency].add(third)
        # A rising EUR/GBP or GBP/USD supports a BUY on EUR/USD.
        sign = side if base == left or quote == right else -side
        for tf in net:
            net[tf] += sign * votes[tf]
    if len(legs[base]) != 6 or legs[base] != legs[quote]:
        return None
    strong_move = choice['move_cutoff_met']
    return {'related_rule': RELATED_RULE, 'related_close': choice['shortlist_close'],
            'related_bias': bias, 'related_net': net, 'below_cutoff': not strong_move,
            'related_passed': strong_move and min(net.values()) > 0}


def related_report(state, ledger, now):
    # Keep one denominator for all stages. Only complete grades from the
    # current shortlist at dispatch are eligible, even after a rule upgrade.
    graded = [r for r in ledger if r.get('shortlist_rule') == RULE and r.get('shortlist_passed') is True
              and r.get('low_move') is False and r.get('related_bias') in ('BUY', 'SELL')
              and r.get('related_bias') == r.get('bias') and type(r.get('related_close')) is int
              and r['related_close'] == r.get('shortlist_close')]
    return five.grouped_report(state, graded, now, key='related', rule=RELATED_RULE,
                               groups=('both', 'mixed', 'lower'), low_flag='below_cutoff',
                               counted='related_counted')
