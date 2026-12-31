"""Frozen five-minute direction model. No trading, notification or timer decisions."""
import math

from five_minute import grouped_report

RULE = 'direction_5m_dec2026_v1'

# Logistic regression on the next five full minutes, fitted to 18,518 eligible
# five-minute observations on Dec 1–15 UTC. Standardization is folded into
# these coefficients. See README for labels, training and evaluation.
INTERCEPT = -0.05424557293640353
WEIGHTS = (
    0.01136933554207633,    # matching votes
    0.008046538542694125,   # matching forecasts ranking direction first
    -0.14207176804424723,   # nearest 15m direction also leads sideways
    -0.013414424440355757,  # nearest 15m matches the vote
    0.008711679590524503,   # distinct closes in last 20 minutes
    -0.039645655277075545,  # distinct closes in last 5 minutes
    0.009160299365421046,   # log mean absolute step in pips
    -0.011177728408175778,  # log median 5m range in pips
    -0.05034943440512818,   # signed net step relative to range
    -0.025211925897778004,  # UTC time of last completed minute, cosine
    0.006729107561412162,   # UTC time of last completed minute, sine
)


def grade(vote, frames, activity, strict):
    """Evaluate once before dispatch. Omit unavailable inputs without changing the alert."""
    if (not vote.get('eligible') or vote.get('bias') not in ('BUY', 'SELL')
            or activity.get('state') != 'active' or not strict
            or strict.get('bias') != vote['bias'] or vote.get('sideways_count') is None):
        return None
    try:
        end = activity['closed_at']
        nearest = frames['15m']['forecasts']['1']
        if (end != strict['closed_at'] or type(end) is not int or end % 60
                or type(nearest.get('direction_leads')) is not bool
                or vote['agreement'] not in (7, 8) or vote['total'] != 8
                or not 0 <= vote['direction_leads_count'] <= vote['agreement']
                or not 3 <= activity['distinct_closes'] <= 5
                or not activity['distinct_closes'] <= strict['distinct'] <= 20):
            return None
        width, step, signed = activity['median_range_pips'], strict['mean_pips'], strict['signed_move_pips']
        if not all(math.isfinite(v) for v in (width, step, signed)) or width <= 0 or step <= 0:
            return None
        same = nearest['bias'] == vote['bias']
        phase = 2 * math.pi * (end // 60 % 1440) / 1440
        inputs = [vote['agreement'], vote['direction_leads_count'],
                  int(same and nearest['direction_leads']), int(same), strict['distinct'],
                  activity['distinct_closes'], math.log(step), math.log(width),
                  max(-4, min(4, signed / width)), math.cos(phase), math.sin(phase)]
        # Logistic score >= 0.5 is equivalent to a nonnegative logit.
        logit = INTERCEPT + math.fsum(v * w for v, w in zip(inputs, WEIGHTS))
        if not math.isfinite(logit):
            return None
        return {'trial_rule': RULE, 'trial_passed': logit >= 0, 'trial_close': end,
                'trial_inputs': inputs}
    except (KeyError, ValueError, TypeError, OverflowError, AttributeError):
        return None


def report(state, ledger, now):
    return grouped_report(state, ledger, now, key='trial', rule=RULE,
                          groups=('matched', 'other'), counted='trial_counted')
