"""Optional five-minute shortlist for existing intraday signals."""
import math

import direction_trial
import five_minute as five

RULE = 'shortlist_5m_dec2026_v1'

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
                'shortlist_passed': not low and (strict['passed'] or trial['trial_passed'])}
    except (KeyError, ValueError, TypeError, OverflowError):
        return None


def report(state, ledger, now):
    return five.grouped_report(state, ledger, now, key='shortlist', rule=RULE,
                               groups=('shortlisted', 'other', 'low'), low_flag='low_move',
                               counted='shortlist_counted')
