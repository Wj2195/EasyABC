# TradeLens 1.14.0

TradeLens always uses **intraday alerts**. A direction needs **7/8 or 8/8**
matching votes. Every scan checks the latest completed 15-minute and hourly
candles. Each timeframe supplies four horizons (1, 3, 6 and 12 bars). A tie
adds no directional vote. Incomplete votes, a missing intraday candle or an
unfinished bar cannot qualify. The daily chart is for reference only. Daily
data can agree, disagree, change or disappear without affecting a signal.

Telegram groups all due pairs into one message. A line looks like
`USDJPY - BUY (7/8) · INTRADAY 15m + 1h · SIDEWAYS 6/8`. A continuing direction may repeat
after **15 minutes** from the last successful delivery if it still qualifies.
An opposite direction may alert immediately. A failed send leaves the timer
unchanged. Quiet or unavailable minute data also leaves this timer untouched.
The Windows app continues to check one-minute data at its own review time.

## Five-minute performance check

Select **Show → 5m performance check** to use the optional website view.
If none of the four filters passes, the list is empty and the chart is
labelled **Reference only**. All eligible intraday alerts, reminders, tags
and scheduled news still go to Telegram. The original views remain available.

The performance table shows actual five-minute outcomes through the latest
scan, including today, for up to 30 Malaysian calendar days. Matches and
Others show correct directions out of measured deliveries. Mean net pips
subtract the same illustrative one-pip cost from each match. Each row has a
different starting date and compares only alerts evaluated by that rule.

| Filter in fixed priority order | Matches | Others |
| --- | --- | --- |
| 5m trial | Shortlisted | Other and low movement |
| ✓ STRICT | Marked | Unmarked |
| Direction model | Model matches | No match |
| Related pairs | Both checks pass | Remaining 5m trial pairs with complete related data |

The scanner evaluates these rules before sending or settling the current
scan. It reads existing daily counts for the same rule version. It uses
the latest ten prior MYT dates with results inside the 30-day window.
A date is eligible after midnight plus 35 minutes for the five-minute
window and the missing-price allowance. Pending outcomes on those dates
block the check. The latest date must be at most four calendar days old.

Each block of five dates must meet all of the following conditions.

- Both groups have measured outcomes on every date, at least 50 measured
  deliveries each in the block, and at most 5% missing in either group.
- The matched group gets over half of directions right, beats the other
  group on pooled direction accuracy and wins on accuracy on at least
  three of the five dates. A tie does not count as a win.
- Mean net movement for matches is positive and exceeds that of the
  comparison group. The test uses unrounded aggregate values.

These thresholds are conservative operating choices. They do not test
statistical significance. Correlated alerts, changing markets and broker costs can affect results.
The first passing filter in table order is applied to fresh, eligible
pairs only. Its identity and the pre-delivery decision are frozen for
confirmed sends. The forward table compares new graded deliveries while
a filter was active. Standby scans and older alerts never enter that table.
The results ledger retains the first open, fifth close and observation
time for newly measured windows so a later data revision can be audited.

### Why the extra check

The 60.5% hit rate below came from an exploratory replay. From 15:46
through the 22:52 MYT snapshot on 31 Dec 2026, 24 of 60 delivered
alerts meeting both related-pair checks got the direction right. The
other 68 comparable trial alerts got 36 right. Across all 208 measured
deliveries over the same period, 101 were correct. Only 18 of the 60
cleared one pip. No sustained gain has been established.

## Reading the two counts

The first count compares BUY and SELL for each forecast. The SIDEWAYS count
reports how many of the same eight forecasts display SIDEWAYS as the top
outcome in the matrix. The model uses that category when neither BUY nor
SELL wins outright, including ties. A BUY vote and a SIDEWAYS top outcome
can occur together. For example, 30% up, 20% down and 50% sideways adds one
BUY vote and one SIDEWAYS result. The two counts need not add to eight.

Telegram and the website use all eight outcomes regardless of the selected
chart horizon. The website keeps the original delivery count in history.
Older alerts with no saved count stay unlabelled. The count has no effect
on delivery timing, direction or the STRICT marker.

## Five-minute shortlist (experimental)

A line can now read
`EURJPY - BUY (7/8) · INTRADAY 15m + 1h · ✓ STRICT · SIDEWAYS 8/8 · 5m trial`.
The tag is optional on each line. No existing alert, cooldown, news warning or
vote changes. Opposite directions remain immediately eligible. There are no orders.

**Show → 5m shortlist · trial** displays fresh shortlisted pairs. Pick a pair
to see why it qualified. Under **Five-minute results**, the shortlist table
compares only new Telegram deliveries evaluated at dispatch. The three groups
below All scored are disjoint.

- **5m trial** requires ✓ STRICT or a five-minute direction model match, plus
  a forecast of at least 0.50 for a move larger than one pip in either direction.
- **Other** passes that movement check but has neither of the two markers.
- **Low movement** falls below the movement cutoff. It can still match the
  direction model. This warning is website-only and is independent of the
  eight SIDEWAYS outcomes.
- Missing or inconsistent inputs leave the pair unscored. History keeps the
  original tag, even after expiry. Failed sends never enter the comparison.
  A reminder is a new observation. Complete, pending and missing results are
  tracked separately for up to 30 Malaysian calendar days.

The movement model in `shortlist.py` uses the 20 one-minute bars already used
for the activity check. Its six inputs are log mean absolute step in pips
(clipped to ±2), distinct closes minus 17, log median range relative to
three pips (clipped to 0–2), cosine and sine of the closing minute in UTC,
and the signed net move divided by the median range (clipped to ±4).
The model was fitted on the same 18,518 chronological observations and
with the same logistic regression settings as the direction trial. Its
target is the **absolute** change from the next full minute's open to
the fifth full minute's close exceeding one pip. The model can flag
larger moves in either direction, including adverse moves.

A retrospective check of the 690 completed pair alerts from 30 Dec at
10:21 to 31 Dec at 13:27 MYT found 126/239 directions correct on the
shortlist (52.7%) versus 341/690 overall (49.4%). Two missing outcomes
were excluded. Net means after an illustrative one pip were −0.59 and
−0.88 pips respectively. The gain varied across samples and the rule
was explored using these data. It has not established profitability
or a reliable increase in accuracy. The live table starts from zero.

## Related pairs experiment

Choose **Show → 5m trial + related pairs** to narrow the website view.
This filter leaves the intraday votes, Telegram text, existing trial tag,
reminders and the Windows app unchanged. It does not place orders.

1. Start with a fresh 5m trial pair. Require complete forecasts from this
   scan for the 12 other pairs containing either currency. The target never
   contributes to its own support score. An unavailable cross leaves the
   comparison unscored. A daily candle or a minute quote for a related pair
   is unnecessary.
2. Require a movement model score of at least ⅔ (logit ≥ ln 2). This is a
   higher cutoff on the same model for an absolute move above one pip.
   It says nothing about which direction a larger move would take.
3. For each of 15m and 1h, sum the four votes on each of those 12 pairs.
   A vote for the base currency or against the quote currency supports a
   BUY. Reverse the signs for SELL. For example, EUR/GBP BUY and GBP/USD BUY
   both support EUR/USD BUY. Supporting votes add one, opposing votes
   subtract one and ties add zero. Both sums must be strictly positive.
   The 48 votes per interval share inputs and are correlated.

Under **Five-minute results**, expand **5m trial + related pairs**. Its
three rows are nested. Each uses the same starting pool of confirmed
trial deliveries with complete related data. The scanner saves the
classification before delivery and counts each settled window once.
Results start with new alerts only. The panel includes pending and missing
counts and mean net pips with a one-pip illustrative cost.

The rule was explored on these December 2026 replays. The 30–31 Dec sample
reuses the 690 measured Telegram alerts above. Trial tags are reconstructed.
Five of 239 trials lacked a full set of related pairs. The earlier sample
simulates timed deliveries and omits eight of 1,710 trials for the same
reason. The table compares like-for-like subsets.

| Sample | Trials with data | Higher movement | Both checks | Both over one pip | Both mean net |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier simulation, 16–30 Dec MYT | 842/1,702 (49.5%) | 718/1,443 (49.8%) | 383/771 (49.7%) | 306/771 (39.7%) | −0.86 pips |
| Delivered, 30–31 Dec MYT | 125/234 (53.4%) | 103/184 (56.0%) | 52/86 (60.5%) | 39/86 (45.3%) | −0.11 pips |

The recent subset covers just 65 delivery times. Resampling by hour
gave a wide range for the change in hit rate compared with trials with
data. Both samples are consistent with no improvement. The filter is
experimental and neither sample covered the assumed cost on average.

## Five-minute direction test

The website has an optional **5m model match · trial** filter. A frozen
logistic model checks whether the chosen bias may hold over the next five
full minutes. A model match can contribute to the 5m trial tag. It never changes the direction or schedule. Its 0.50 score threshold
is experimental. The score has not been validated as a win probability.

The direction model was trained on 18,518 eligible pair observations from
1–15 December 2026 UTC on a five-minute grid with the existing intraday vote
and activity rules. Each label uses only the next five full minutes. A hit
means the signed movement from first open to fifth close is positive.
Training used scikit-learn logistic regression with L2 regularization and
C = 0.01 on standardised features. The centring and scaling are folded into
the coefficients in `direction_trial.py`. Inputs use the vote counts,
the nearest 15m forecast, distinct closes, typical ranges, change sizes,
relative directional movement and minute of day. The scan needs no training
dependency or extra network call.

At dispatch the scanner freezes inputs before sending and retains the
classification only for confirmed deliveries. The results table compares
matches and other scored alerts from the same period, up to 30 MYT calendar
days. Missing features leave the alert unscored. Failed sends, simulations
and pre-upgrade deliveries never enter the test. The original STRICT totals
continue separately. Change the trial rule ID if the model changes.

A retrospective check on 447 additional completed deliveries from 30–31
December found 64 correct out of 123 matches against 226 out of 447 overall.
Mean movement after an illustrative one-pip cost was −0.14 pips on matches
and −0.66 overall. The sample is small and clustered. The live comparison
starts from new deliveries only. No broker orders or fills are involved.

## Optional ✓ STRICT marker

An alert can read `USDJPY - BUY (7/8) · INTRADAY 15m + 1h · ✓ STRICT · SIDEWAYS 6/8`.
Each pair is checked independently after it qualifies. An unmarked alert
arrives on the same schedule as before. Gaining or losing the mark never
restarts a timer, triggers a send or suppresses a pair.

The marker uses 20 consecutive closed one-minute bars. It requires all three
conditions below.

- At least 18 distinct closing prices.
- The average absolute change across the 19 steps between closes is at
  least one pip.
- The net move from the first close to the last in the alert direction is
  below the median range of the four five-minute blocks. A move against
  the alert direction is negative and passes this last test.

This experimental marker describes recent price movement. Replay results
were mixed. It does not establish a higher probability of success.

The website filter shows current matches. Delivery history preserves the mark
from the actual message, even after prices change. The five-minute results
section compares confirmed marked and unmarked deliveries for up to 30 MYT
calendar days. Each pair on a message counts once. Earlier ungraded alerts,
failed sends and simulations are excluded. Pending and missing outcomes are
shown separately. Direction requires a positive signed move. Clearing the
assumed one-pip cost requires a move strictly above one pip. Mean net pips
deduct this same cost. The groups use the same five full minutes described
below. The comparison starts when tagging is enabled.

## Five-minute activity and outcomes

Once the intraday vote qualifies, the scanner checks one-minute activity before
sending. These quotes never vote or change BUY to SELL. The check matches AI
Desk 0.5.2 at its default one-pip round-trip cost assumption.

- Require 20 consecutive closed minutes. The latest close must be at most 90
  seconds old at the decision. Check the currency, symbol, interval, timestamps
  and OHLC. Discard forming and off-grid prices.
- Show a specific warning when alternating minutes are missing. Keep
  incomplete series on hold without creating synthetic prices. Flag bars
  that contain only one price throughout each of the last 20 minutes.
- Require at least three different closing prices in the last five minutes.
- Split the 20 minutes into four consecutive five-minute blocks. The median
  high-to-low range must reach three pips. A pip is 0.01 for JPY quotes and
  0.0001 otherwise. This tests activity only.
- If a candle closes during the market scan, refresh only the intraday
  intervals that were current when fetched and have just rolled over.
  Make at most one extra pass before minute requests. Stop starting
  extra requests after 30 seconds. Snapshot status records the number of
  intervals rechecked and how many remained current at publication.
- Recheck 15m and 1h at dispatch. Hold a pair if a candle rolls again, the
  market is too quiet or the provider cannot supply enough recent bars.
  The next scan may retry. News notifications remain independent.

The five-minute report compares confirmed Telegram deliveries with a simulated
vote-only rule. The simulation runs on the same completed scans with a separate
15-minute timer seeded from actual delivery times at upgrade. One decision
can count in both groups. The comparison can include votes that a failed
delivery, a quiet period or a missing minute quote kept out of Telegram.
The simulation never sends messages or changes live timers.

The state retains up to 500 recent pair decisions across both groups, including
reminders. For a sent pair, measure from the next whole minute after successful
delivery to the end of the fifth full minute. Simulation-only decisions use the
scan decision time. Score direction using the first open and final close.
A flat move is a miss. The net result deducts an illustrative one pip. A move
of exactly one pip does not clear that cost. If any minute is missing, retry on
later scans and mark incomplete after a 30-minute grace period. No interpolation
or shifted windows. Only complete windows enter the rates. These observations
do not represent actual fills, fees, slippage, stops, targets or profitability.

`rows[pair].alert_alignment.aligned` represents the vote threshold.
`eligible` also requires `rows[pair].activity.state` to be `active`.
The browser expires activity separately from the underlying intraday candles.
`five_minute` reports results for sent alerts (including 7/8 and 8/8 subgroups)
and the simulation. The `ready`
flag and `status.fresh_pairs` refer to complete, current intraday data.
The selected horizon compares 15m and 1h. The `timeframes` collection retains
daily reference data, while `settings.alert_timeframes` lists the two voting
timeframes. New snapshots omit the former `full_alignment` field. Historical
deliveries retain their original counts.

The delivery ledger persists the direction and successful-send timestamp for
each pair across runs. Previous 12/12 and consensus delivery timestamps are
imported from history; older permanent direction latches no longer suppress
reminders. All 28 pairs are scanned each cycle, replacing rotating batches so
qualifying pairs can be rechecked each run. Reminders occur on the first
successful qualifying scan after the 15-minute interval, not at a guaranteed
exact clock time. Missed intervals never cause a burst of catch-up messages.

## Scheduled news

The [Forex Factory calendar](https://www.forexfactory.com/calendar) links its
[weekly JSON export](https://nfs.faireconomy.media/ff_calendar_thisweek.json).
The scanner checks this feed at most hourly, validates offset-bearing times,
converts display times to Asia/Kuala_Lumpur, and maps Medium and High impact events to
every supported pair containing that currency (or all pairs for ALL).

One warning per event is sent on the first successful scan in the 60 minutes
before its scheduled time. Each warning is labelled MEDIUM or HIGH and shows
the release time in Malaysia and affected pairs. Low-impact events are excluded.
At or after release, the event is skipped, including when feed retrieval delays
the scan. News alerts do not repeat every 15 minutes. Existing high-impact
delivery records survive this upgrade; the calendar refreshes immediately to
include medium-impact events. This is independent of technical alignment and the
technical market-data scan. Rescheduled times form a new event identity.
Failures retain a visibly labelled cache for at most three hours; an expired,
invalid or previous-week feed means unknown news risk, not no risk. Invalid
medium/high-impact records are skipped and reported. Cancelled/removed events are
removed on the next successful feed refresh. Feed times and impact labels are
provider estimates; tentative times cannot reliably be identified in this feed.
Warnings do not claim a BUY/SELL effect, actual release outcome, or guaranteed
large move. Indirect effects on other currencies and surprise breaking news are
not covered. The feed covers only the current provider week, not a full rolling
seven-day calendar. At a week boundary, next-week events become available only
when the provider updates its feed.

The GitHub workflow requests a scan every five minutes, away from the top of
the hour, increasing recovery opportunities after a dropped invocation. The
15-minute successful-delivery cooldown is unchanged. Changing the cron also
re-registers its schedule actor. Runs can still be
[delayed or dropped](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
No exact advance-warning time or continuous news coverage is guaranteed. Strict
timing requires an independent scheduler/always-on worker; a cron change alone
cannot guarantee it. The scanner publishes its previous scan gap and current
coverage. A gap over 30 minutes is reported even after data recovers.

When the current calendar still contains an event whose release passed since
the previous scan without a recorded delivery, it is stored in a separate
missed-warning audit (when Telegram/news alerts are enabled and configured).
This audit never sends an overdue warning or consumes a delivery timer.
Cancelled/removed events, expired feeds, and prior-week events cannot be
reliably reconstructed, so this is a record of known gaps, not proof of full coverage.

## Analysis quality

The nine-feature analog model is unchanged mathematically. Vectorization makes
its historical checks practical. Alerts require the most recent completed 15m and
1h UTC intervals with valid OHLC and matching timestamps and closes. An
unfinished bar, off-grid quote or skipped interval cannot replace one. Daily freshness
requires the latest completed weekday bar, with a two-hour publication grace
after UTC midnight and a one-hour provider/DST timestamp tolerance. Friday's
bar remains valid over the weekend and on Monday; Thursday's bar cannot pass
as Friday's. Holiday gaps are treated as unavailable rather than guessed.
The scanner rechecks rows before notification and the browser uses the same policy.

The dashboard expires a snapshot after 30 minutes, hides expired forecast
scores, labels historical charts, and shows current pair coverage and refresh
failures. A 30-second render timer expires data even if a request stalls; fetches
time out after 15 seconds. Forecast matrices show the highest-scoring outcome,
including SIDEWAYS; low-strength consensus has a visible label. These diagnostics
leave the directional agreement rules unchanged.

Each scanned timeframe/horizon includes up to 40 historical walk-forward tests.
Every training label ends strictly before the test forecast origin. Outcomes
do not overlap within that timeframe/horizon. Features are causal. Directional
hits, significant-move hits (0.35 × sqrt(horizon) × ATR), and a causal momentum
baseline are reported with sample counts. Ties are excluded from forecast tests
and count as misses for the momentum baseline. These individual diagnostics
do not control delivery.

These small samples diagnose **individual forecasts**. There is no validated win rate and no deduction for spread,
slippage or fees, nor any stop-loss/take-profit simulation. The forecast outputs are
correlated. Agreement is not confidence or a measured probability of profit.
The five-minute report above evaluates a different horizon.
A small historical difference cannot establish a future advantage. [Time-series evaluation reference](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html).

Run tests: `PYTHONPATH=TradeLens python -m unittest discover -s TradeLens -p 'test_*.py'`

Dashboard checks: `node --test TradeLens/test_dashboard.cjs`

## Expert trade watch (read only, Gold excluded)

The scanner reads [Myfxbook's public real-account leaderboard](https://www.myfxbook.com/systems/1)
and watches its top three distinct account owners by **reported total gain**.
Sponsored rows and duplicate owners are excluded; the leaderboard must be
gain-sorted and filtered to real accounts or the adapter fails closed. This is
a ranking within the provider's public list, not a worldwide ranking or a
risk-adjusted recommendation. Account gains are full-account statistics and
may include Gold or other assets; filtering positions cannot reconstruct
forex-only returns. Drawdown and source links are shown alongside gain.

Only the public `Open Trades` table is read. Positions require both track-record
and trading-privileges verification plus a real account. Private, missing or
unverified positions are labelled and never reconstructed from history or
forecasts. [Myfxbook verification](https://www.myfxbook.com/help/knowledge-base/verification/)
confirms reported history/privileges, not future performance or professional
qualifications. Their API is for personal account information, so this feature
does not ask for credentials or pretend it grants access to others' private trades.

Source requests are throttled to once per 15 minutes, with 15-second request
timeouts. HTTP and broker publication timestamps are separate. Public snapshots
expire after 30 minutes; relative provider update times are approximate, and
unrecognised dates fail closed. A failed refresh suppresses cached positions.
Privacy changes clear previously visible positions on the next successful
refresh. HTML/layout changes or access blocks produce an unavailable state;
there is no paywall/login workaround. The underlying site can delay publication,
so even a current public position is not a streaming broker feed.

The forex allowlist is the existing 28 pairs. Gold/XAU (including broker suffixes),
other metals, indices and crypto cannot be displayed. Pending orders are not
mislabelled as executed positions. Expert TP/SL use explicit price spans only:
pips, profit values, zeroes and undisclosed values are never substituted.

The separate **illustrative TP/SL** column uses fresh completed 1h candles and
Wilder ATR(14): TP is 3 ATR from the latest close and SL is 1.5 ATR in the opposite
direction. These are TradeLens-generated reference levels, not expert orders or
profit forecasts. They use the current candle close rather than the expert's
historical entry, ignore spread/costs, and expire with the price data. Published
expert levels are retained unchanged. [ATR definition](https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/atr).

Expert data is stored in the snapshot under `experts`; refresh state is under
`expert_watch`. Fetching occurs after existing Telegram delivery decisions.
It does not change technical consensus, send expert-trade notifications or
execute/copy orders. Set `enable_expert_watch: false` in `config.json` to disable it.



## Continuous scanner recovery

The scanner workflow requests its next run five minutes after the current scan and Pages deployment finish (or fail). This uses a repository-scoped temporary GITHUB_TOKEN with actions:write only in the continuation job. The existing cron remains a recovery fallback. It avoids relying on cron for every update, but GitHub service outages and queued runners can still delay either route. No strict execution-time guarantee is implied.

The workflow concurrency group permits one active scan workflow and one pending workflow. A Pages artifact includes the run ID and attempt so rerunning a scan cannot cause an ambiguous duplicate artifact name. A failed scan/publish still reaches continuation; cancelling a workflow skips it.

If GitHub returns HTTP 500, 502, 503 or 504 when scheduling the next
scan, the job waits 20 seconds, checks the main configuration again and
reads the latest runs for this workflow on main. It retries once only
if the current job is still active and no other run is pending or active.
An ambiguous timeout, an unverifiable queue or a permissions error
does not trigger another request. This retry never repeats the current
scan or resends its message.

To stop continuous requests, set `continuous_scans` to `false` in `TradeLens/config.json` on main. The job checks that setting both before and after its five-minute wait. The backup cron still scans independently. Disable the TradeLens Forex scanner workflow in GitHub Actions to stop all scans. Run the workflow once manually, or push a scanner/config/workflow change to main, to restart after re-enabling continuity. No personal access token or new third-party scheduler is needed. Existing freshness and news checks are unchanged.
