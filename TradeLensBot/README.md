# TradeLens AI Desk 0.5.1 for Windows

This edition studies **five-minute price moves**. It uses your signed-in Codex CLI and public market data. Gold and other metals are excluded. XM is disconnected. The app never requests broker credentials or places real or demo orders.

## Start on your PC

1. Close the previous version. Extract the whole ZIP and open `dist/TradeLensAI.exe`. The executable is unsigned.
2. Leave **Codex CLI** selected, then click **Check connection**. A blank model uses the CLI default. If Windows cannot find the CLI, use **Browse** to select your installed codex.exe or npm codex.cmd. The selected model needs image support.
3. Set **Assumed round-trip cost (pips)**. The default of 1 pip is an example applied to every pair. Replace it with your own estimate of the total spread, commissions and slippage expressed in pips. Set 0 for a gross-only comparison.
4. Click **Start monitoring**. Leave the app open. **Check now** makes one check. **Stop** prevents new reviews and simulated entries. An active Codex process is cancelled. The next check can recover completed measurements if the candles are still available.
5. Select a row for the reasons and timing. Use **View chart** for a saved Codex chart. **5m results** opens your local results for the selected cost. Reopen the panel to refresh it.

Old settings and journal entries remain in `%LOCALAPPDATA%\TradeLensAI`. Five-minute results from v0.5 remain available. Earlier reviews without one-minute measurements are excluded. The paper checkbox is off at each startup. Measurement runs even with the checkbox off. The checkbox adds a separate simulated TP/SL observation while monitoring.

## How a signal is checked

- The desktop polls TradeLens about once a minute. When all three timeframes are current, 10 of 12 forecasts must agree. If the daily candle is missing or stale, at least 7 of 8 across the latest completed 15m and 1h candles must agree. All four horizons per active timeframe are required. A current daily candle always counts, including when its forecasts oppose the intraday direction.
- The activity log distinguishes full and intraday candidates. Telegram uses the same watchlist rule and its own delivery schedule. A Telegram alert can arrive even when the desktop records WAIT. The next steps run on your PC.
- Both modes require a scan no more than ten minutes old, matching recent 15m and 1h closes and usable calendar coverage. A listed event for the pair within the past 30 or next 60 minutes blocks the review. Calendar coverage may be incomplete.
- The PC requests Yahoo Finance 1m FX prices for each new candidate. At least 20 consecutive completed minutes are required, with the most recent close at most 90 seconds old. Missing, off-grid, delayed or forming data cannot substitute for a valid minute. The provider is unofficial and may throttle requests. Forex minute bars can be single-price samples.
- The activity filter requires three distinct closes in the last five minutes and a positive median high-low range across four consecutive five-minute blocks ending at the latest close. The median must be at least three times the cost assumption. This checks recent movement only. It does not predict the direction or guarantee an edge.
- For up to three reviews per check, Codex receives a chart showing 1m, 15m and 1h, plus daily only when current. The review includes matching candles, trailing five-minute blocks, recent signed changes, EMA20/50, RSI14, ATR14 and news context. A positive signed move supports the proposed direction. EMA50 needs 50 bars. The other panels provide background. Ollama remains a text-only alternative and receives the one-minute prices.
- A review requires both PASS and your chosen minimum score (default 85). A score of 100 still cannot guarantee accuracy. The program refreshes both feeds after a potential pass. New restricted news, a changed source signal or timeframe set, revised prices, missing confirmation, a review over 90 seconds or a price change of at least half the earlier median range forces WAIT.
- One review is recorded per TradeLens signal ID. An unavailable minute feed is retried while the signal is current. Polling more often cannot make a stale upstream signal current.

## Reading five-minute results

The reference starts at the next whole minute after the recorded decision. For example, a decision at 10:20:35 uses the open at 10:21 and the closing price at 10:26. This is a five-minute window with no partially observed minute. BUY uses close minus open. SELL uses open minus close. One pip is 0.01 on JPY-quoted pairs and 0.0001 otherwise.

| Result | Interpretation |
| --- | --- |
| All measured candidates | Eligible observations with a valid minute history, including filter rejections and AI waits |
| Activity filter | The subset admitted for AI review |
| AI passed | The subset that also passed the score and final confirmation checks |
| Direction correct | Signed price move strictly above zero divided by completed windows |
| Above cost | Signed move strictly above your assumed round-trip cost divided by completed windows |
| Mean net pips | Average signed move after the assumed cost, including losses |
| Pending or missing | Excluded from both denominators. A missing candle is retried for up to 30 minutes after the window ends. |

The groups overlap. Rows with WAIT show hypothetical price changes for comparison only. They cannot count as AI passes. Data failures before a complete input window, missed scans, cancellations and failed AI calls are outside the comparison. Full and intraday candidates, thresholds and providers are pooled at the chosen cost. Signal times can differ because AI review takes time. Related pairs, time clusters and small samples can distort rates. A positive hit rate can coexist with negative average pips.

With simulated touches enabled, levels are fixed from the last confirmed one-minute close. TP is 1.5 times the median recent five-minute range away and SL is one range away. Only the five following full bars are checked. TP_TOUCHED, SL_TOUCHED, AMBIGUOUS (both within the same first hit candle), TIME_LIMIT and NO_DATA are separate from the direction test. The price path between samples is unknown. There are no fills, position sizes or account P&L.

## Privacy, storage and troubleshooting

The app contacts the TradeLens website, its GitHub feed as a fallback, and Yahoo Finance. Codex CLI uses the existing sign-in and sends market data and the chart for review. Account usage limits apply. The bridge starts a separate read-only, ephemeral CLI job with tools disabled. The CLI connection test checks installation, flags and login without calling the model. The optional Ollama provider requires an installed model at 127.0.0.1:11434.

- The `review-context` folder holds charts and JSON inputs. The `analysis-outbox` folder holds decisions with `execution_authorized` set to false. Later measurements are in `journal.sqlite` and the results panel.
- If monitoring pauses, check the activity log, CLI sign-in, image support and plan limits. If the app says WAIT due to minute prices, check the PC clock and market hours. A feed outage or delayed prices can prevent any review.
- Never share passwords, authentication files or tokens when reporting an error.

## Build and test from the repository root

Python 3.11+ with tkinter is required for development. The Windows executable includes the chart renderer.

```powershell
$env:PYTHONPATH = "TradeLensBot"
python -m pip install -r TradeLensBot/requirements.txt
python -m unittest discover -s TradeLensBot/tests -v
python -m pip install "pyinstaller>=6,<7"
python -m PyInstaller --noconfirm --clean --onefile --windowed --name TradeLensAI --paths TradeLensBot TradeLensBot/app.py
```

The offline suite uses fixture responses for Codex, Ollama and the minute feed. Passing software tests does not establish trading performance.
