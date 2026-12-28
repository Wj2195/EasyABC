"""Windows desktop research app. Broker execution is not connected."""
import json
import os
import queue
import re
import threading
import time
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk
import webbrowser

from core import Journal, analyse, candidates, evaluate, fetch_snapshot, models, SnapshotNotReady
from codex_bridge import analyse_codex, check_codex, AnalysisCancelled, CodexError
from analysis_export import export_analysis
from chart_context import prepare_review
from accuracy import Accuracy, rate
from minute_feed import MinuteUnavailable, fetch_minutes
from short_term import (DEFAULT_COST, MAX_REVIEW_SECONDS, check_cost, fix_window,
                        recheck, screen, seed_reason, short_levels)

HOME = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "TradeLensAI"


class App:
    def __init__(self, root):
        self.root = root
        self.root.title("TradeLens AI Desk 0.5.1 — Five-minute research")
        self.root.geometry("1100x740")
        self.root.minsize(850, 680)
        self.events = queue.Queue()
        self.stop = threading.Event()
        self.stop.set()
        self.cancel_analysis = threading.Event()
        self.busy = False
        self.closing = False
        self.journal = Journal(HOME / "journal.sqlite")
        try:
            config = json.loads((HOME / "settings.json").read_text())
        except (OSError, ValueError):
            config = {}
        self.provider = tk.StringVar(value=config.get("provider", "Codex CLI"))
        self.model = tk.StringVar(value=config.get("model", "") if "provider" in config else "")
        self.codex_path = tk.StringVar(value=config.get("codex_path", ""))
        self.threshold = tk.StringVar(value=str(config.get("threshold", 85)))
        self.cost = tk.StringVar(value=str(config.get("cost_pips", DEFAULT_COST)))
        self.auto_paper = tk.BooleanVar(value=False)
        self.connection = tk.StringVar(value="Checking analysis connection…")
        self.status = tk.StringVar(value="Stopped. Check the signed-in Codex CLI connection, then start monitoring.")
        self.build()
        self.refresh_journal()
        self.root.protocol("WM_DELETE_WINDOW", self.close)
        self.root.after(150, self.drain)
        self.root.after(1000, self.schedule)
        self.check_models()

    def build(self):
        frame = ttk.Frame(self.root, padding=16)
        frame.pack(fill="both", expand=True)
        ttk.Label(frame, text="TradeLens AI Desk", font=("Segoe UI", 21, "bold")).pack(anchor="w")
        ttk.Label(frame, text="5-minute review   /   1m price action   /   28 forex pairs   /   Gold excluded",
                  font=("Segoe UI", 11)).pack(anchor="w", pady=(3, 12))
        ttk.Label(frame, text="Research only. XM is disconnected. Prices may be delayed and no orders are placed.",
                  foreground="#a23a12").pack(anchor="w", pady=5)
        options = ttk.LabelFrame(frame, text="Analysis connection", padding=12)
        options.pack(fill="x", pady=8)
        ttk.Label(options, text="Analysis provider").grid(row=0, column=0, sticky="w")
        provider_box = ttk.Combobox(options, textvariable=self.provider, values=["Codex CLI", "Ollama"], state="readonly", width=35)
        provider_box.grid(row=0, column=1, padx=8)
        provider_box.bind("<<ComboboxSelected>>", lambda _: self.switch_provider())
        ttk.Button(options, text="Check connection", command=self.check_models).grid(row=0, column=2)
        ttk.Label(options, text="Model (blank = Codex default)").grid(row=1, column=0, sticky="w", pady=5)
        self.model_box = ttk.Combobox(options, textvariable=self.model, width=35)
        self.model_box.grid(row=1, column=1, padx=8)
        ttk.Label(options, text="Codex executable (blank = auto)").grid(row=2, column=0, sticky="w", pady=5)
        ttk.Entry(options, textvariable=self.codex_path, width=48).grid(row=2, column=1, columnspan=2, sticky="w", padx=8)
        ttk.Button(options, text="Browse…", command=self.browse_codex).grid(row=2, column=3, padx=8)
        ttk.Label(options, text="Pass score (not win probability)").grid(row=3, column=0, sticky="w", pady=5)
        ttk.Entry(options, textvariable=self.threshold, width=8).grid(row=3, column=1, sticky="w", padx=8)
        charges = ttk.Frame(options)
        charges.grid(row=3, column=1, columnspan=3, sticky="w", padx=(95, 0))
        ttk.Label(charges, text="Assumed round-trip cost (pips)").pack(side="left")
        ttk.Entry(charges, textvariable=self.cost, width=7).pack(side="left", padx=8)
        ttk.Checkbutton(options, text="Optional simulated TP/SL touches within the five-minute window",
                        variable=self.auto_paper).grid(row=4, column=0, columnspan=3, sticky="w")
        actions = ttk.Frame(frame)
        actions.pack(fill="x", pady=8)
        for label, command in [("Start monitoring", self.start), ("Check now", self.check),
                               ("Stop", self.halt), ("5m results", self.show_accuracy), ("View chart", self.view_chart), ("Open TradeLens", lambda: webbrowser.open("https://wj2195.github.io/EasyABC/TradeLens/"))]:
            ttk.Button(actions, text=label, command=command).pack(side="left", padx=(0, 8))
        ttk.Label(frame, textvariable=self.status, wraplength=1000).pack(anchor="w", pady=5)
        ttk.Label(frame, text="Checks every 60 seconds while open. Five-minute tracking starts at the next full minute after each decision.",
                  foreground="#666666").pack(anchor="w", pady=(0, 8))
        body = ttk.Frame(frame)
        body.pack(fill="both", expand=True)
        body.columnconfigure(0, weight=1)
        body.rowconfigure(0, weight=1, minsize=50)
        body.rowconfigure(1, minsize=125)
        results = ttk.Frame(body)
        results.grid(row=0, column=0, sticky="nsew")
        results.rowconfigure(0, weight=1)
        results.columnconfigure(0, weight=1)
        columns = ("pair", "side", "status", "score", "net", "entry", "tp", "sl")
        self.table = ttk.Treeview(results, columns=columns, show="headings", height=4)
        for col in columns:
            self.table.heading(col, text={"side": "Direction", "score": "AI score",
                "net": "5m net pips", "entry": "Reference", "tp": "Sim. TP", "sl": "Sim. SL"}.get(col, col.title()))
            self.table.column(col, width=97, minwidth=77, stretch=True)
        self.table.grid(row=0, column=0, sticky="nsew")
        table_scroll = ttk.Scrollbar(results, orient="vertical", command=self.table.yview)
        table_scroll.grid(row=0, column=1, sticky="ns")
        self.table.configure(yscrollcommand=table_scroll.set)
        self.table.bind("<<TreeviewSelect>>", self.show_detail)
        logs = ttk.LabelFrame(body, text="Activity and error details", padding=4)
        logs.grid(row=1, column=0, sticky="nsew", pady=(6, 0))
        logs.columnconfigure(0, weight=1)
        logs.rowconfigure(1, weight=1)
        ttk.Label(logs, textvariable=self.connection).grid(row=0, column=0, sticky="w")
        ttk.Button(logs, text="Copy details", command=self.copy_details).grid(row=0, column=1, sticky="e")
        self.detail = tk.Text(logs, height=4, wrap="word", state="disabled", font=("Consolas", 10))
        self.detail.grid(row=1, column=0, sticky="nsew")
        log_scroll = ttk.Scrollbar(logs, orient="vertical", command=self.detail.yview)
        log_scroll.grid(row=1, column=1, sticky="ns")
        self.detail.configure(yscrollcommand=log_scroll.set)
        ttk.Label(frame, text="5m net pips include the assumed cost. WAIT rows show missed or avoided moves. All results are research only.",
                  wraplength=1000).pack(anchor="w", pady=8)

    def log(self, text):
        self.detail.configure(state="normal")
        self.detail.insert("end", time.strftime("%H:%M:%S") + " " + text + "\n")
        self.detail.see("end")
        self.detail.configure(state="disabled")

    def copy_details(self):
        self.root.clipboard_clear()
        self.root.clipboard_append(self.detail.get("1.0", "end-1c"))

    def browse_codex(self):
        path = filedialog.askopenfilename(title="Choose installed Codex CLI", filetypes=[("Codex executable", "*.exe *.cmd *.ps1"), ("All files", "*.*")])
        if path:
            self.codex_path.set(path)
            self.check_models()

    def switch_provider(self):
        self.model.set("")
        self.model_box["values"] = []
        self.check_models()

    def check_models(self):
        provider, executable = self.provider.get(), self.codex_path.get()
        self.connection.set("Checking " + provider + " connection…")
        def worker():
            try:
                if provider == "Codex CLI":
                    self.events.put(("connection", "Codex connection: " + check_codex(executable)))
                else:
                    self.events.put(("models", models()))
            except Exception as exc:
                self.events.put(("connection", "Connection check failed: " + str(exc)))
        threading.Thread(target=worker, daemon=True).start()

    def settings(self):
        score = float(self.threshold.get())
        cost = float(self.cost.get())
        check_cost(cost)
        if not 0 <= score <= 100 or self.provider.get() not in ("Codex CLI", "Ollama"):
            raise ValueError("Choose an analysis provider and a score from 0 to 100")
        if self.provider.get() == "Ollama" and not self.model.get().strip():
            raise ValueError("Choose an installed Ollama model")
        model = self.model.get().strip()
        HOME.mkdir(parents=True, exist_ok=True)
        (HOME / "settings.json").write_text(json.dumps({"provider": self.provider.get(), "model": model, "threshold": score, "cost_pips": cost, "codex_path": self.codex_path.get().strip()}, allow_nan=False), encoding="utf-8")
        return model, score, bool(self.auto_paper.get()), self.provider.get(), self.codex_path.get().strip(), cost

    def start(self):
        try:
            self.settings()
        except Exception as exc:
            messagebox.showerror("Settings", str(exc))
            return
        self.stop.clear()
        self.status.set("Monitoring TradeLens; paper mode only.")
        self.check()

    def halt(self):
        self.stop.set()
        self.cancel_analysis.set()
        self.status.set("Stopped. Cancelling any active Codex analysis; no new simulated entry can be created.")
        self.log("Monitoring stopped.")

    def check(self):
        if self.busy or self.closing:
            return
        try:
            settings = self.settings()
        except Exception as exc:
            messagebox.showerror("Settings", str(exc))
            return
        # Check now can analyse while stopped, but cannot auto-simulate.
        self.busy = True
        self.cancel_analysis.clear()
        self.status.set("Reading TradeLens and checking freshness…")
        threading.Thread(target=self.work, args=settings, daemon=True).start()

    def work(self, model, threshold, auto_paper, provider="Codex CLI", codex_path="", cost=DEFAULT_COST):
        try:
            check_cost(cost)
            tracker = Accuracy(self.journal)
            cancelled = lambda: self.closing or self.cancel_analysis.is_set()
            for line in tracker.settle(time.time(), fetch_minutes, cancelled):
                self.events.put(("log", line))
            if cancelled():
                return
            snapshot = fetch_snapshot()
            for line in self.journal.reconcile(snapshot, time.time()):
                self.events.put(("log", line))
            signals = candidates(snapshot, time.time())
            intraday = sum(s["scope"] == "intraday" for s in signals)
            self.events.put(("log", f"{len(signals) - intraday} full (≥10/12) and {intraday} intraday (≥7/8) "
                             "forex candidates, snapshot " + snapshot["updated_at"] + " via " +
                             snapshot.get("_feed_source", "feed")))
            count = blocked = 0
            last_wait = ""
            for signal in signals:
                if cancelled() or count >= 3:
                    break
                pair = signal["pair"]
                if self.journal.seen(signal["id"]) or self.journal.has_open(pair):
                    continue
                votes = {key: signal[key] for key in ("scope", "agreement", "total", "minimum_agreement")}
                scope = "Intraday · 15m + 1h · daily excluded" if signal["scope"] == "intraday" else "15m + 1h + daily"
                self.events.put(("log", f"{pair} · {signal['agreement']}/{signal['total']} · {scope}"))
                try:
                    why = seed_reason(snapshot, signal, time.time())
                    if why:
                        raise MinuteUnavailable(why)
                    self.events.put(("status", "Checking closed one-minute prices for " + pair))
                    bars = fetch_minutes(pair)
                    began = time.time()
                    why = seed_reason(snapshot, signal, began)
                    if why:
                        raise MinuteUnavailable(why)
                    plan, recent = screen(pair, signal["direction"], bars, began, cost)
                except MinuteUnavailable as exc:
                    last_wait = pair + " · " + str(exc)
                    self.events.put(("log", "WAIT · " + last_wait))
                    continue
                if cancelled():
                    break
                signal = {**signal, "short_term": plan, "minute_bars": recent}
                if not plan["passed"]:
                    last_wait = pair + " · " + plan["reason"]
                    blocked += 1
                    tracker.record(signal, "WAIT", {"watchlist": votes, "short_term": fix_window(plan, began),
                                    "reason": plan["reason"], "snapshot_at": signal["snapshot_at"]}, began)
                    self.events.put(("log", "WAIT · " + last_wait))
                    continue
                count += 1
                self.events.put(("status", "Reviewing the next five minutes for " + pair + " with " + provider))
                evidence = {}
                if provider == "Codex CLI":
                    review_signal, evidence = prepare_review(snapshot, signal, began, HOME)
                    self.events.put(("log", "1m chart + TradeLens context prepared: " + evidence["chart"]))
                    if cancelled():
                        raise AnalysisCancelled("Analysis cancelled after chart preparation.")
                    review = analyse_codex(review_signal, model, codex_path, self.cancel_analysis,
                                           image_paths=[evidence["chart"]])
                else:
                    review = analyse(signal, model)
                if cancelled():
                    raise AnalysisCancelled("Analysis cancelled. Result discarded.")
                now = time.time()
                passed, reason = evaluate(snapshot, signal, review, threshold, now)
                confirmation = None
                if passed:
                    if now - began > MAX_REVIEW_SECONDS:
                        passed, reason = False, "Five-minute review expired"
                    else:
                        self.events.put(("status", "Checking the latest scan, news and minute price for " + pair))
                        try:
                            latest = fetch_snapshot()
                            if cancelled():
                                return
                            final_bars = fetch_minutes(pair)
                            now = time.time()
                            passed, reason = evaluate(latest, signal, review, threshold, now)
                            if passed:
                                veto = recheck(snapshot, latest, signal, recent, final_bars, began, now, cost)
                                if veto:
                                    passed, reason = False, veto
                                else:
                                    confirmation, _ = screen(pair, signal["direction"], final_bars, now, cost)
                        except (ValueError, OSError, KeyError, TypeError, AttributeError) as exc:
                            now = time.time()
                            passed, reason = False, "Could not reconfirm live inputs: " + str(exc)
                if cancelled():
                    raise AnalysisCancelled("Analysis cancelled. Result discarded.")
                window = fix_window(plan, now)
                data = {"review": review, "watchlist": votes, "reason": reason, "snapshot_at": signal["snapshot_at"],
                        "provider": provider, "model": model, "threshold": threshold, "evidence": evidence,
                        "short_term": window}
                status = "WAIT"
                if passed and confirmation:
                    data["confirmation"] = confirmation
                    data["levels"] = short_levels(signal, fix_window(confirmation, now))
                    status = "SIMULATED" if auto_paper and not self.stop.is_set() and not self.closing else "READY"
                if tracker.record(signal, status, data, now):
                    saved = export_analysis(HOME, signal, data, status, provider, now)
                    self.events.put(("log", "Analysis saved: " + str(saved)))
                    self.events.put(("result", pair + " " + signal["direction"] + " · " + status +
                                     " · score " + str(review["score"]) + " · " + reason))
            message = str(count) + " five-minute AI reviews. " + str(blocked) + " blocked by the activity filter. "
            if count == 0:
                message = ("WAIT · " + last_wait + ". " if last_wait else "No new candidates for five-minute review. ")
            self.events.put(("status", message + ("Monitoring remains on." if not self.stop.is_set() else "Monitoring is stopped.")))
        except AnalysisCancelled as exc:
            self.events.put(("log", str(exc)))
            self.events.put(("status", "Analysis cancelled; monitoring stopped."))
        except SnapshotNotReady as exc:
            self.events.put(("log", str(exc)))
            self.events.put(("status", str(exc) + (" Retrying every 60 seconds." if not self.stop.is_set() else " Click Check now to retry.")))
        except CodexError as exc:
            self.stop.set()
            self.events.put(("log", str(exc)))
            self.events.put(("status", "Codex analysis failed; monitoring paused: " + str(exc)))
        except Exception as exc:
            self.events.put(("log", "No new simulated entries from this failure: " + str(exc)))
            self.events.put(("status", "Check failed: " + str(exc) + (" Retrying every 60 seconds." if not self.stop.is_set() else "" )))
        finally:
            self.events.put(("finished", None))

    def show_accuracy(self):
        try:
            cost = float(self.cost.get())
            check_cost(cost)
        except ValueError:
            messagebox.showerror("Accuracy", "Enter the assumed round-trip cost in pips first.")
            return
        stats = Accuracy(self.journal).summary(cost)
        win = tk.Toplevel(self.root)
        win.title("TradeLens · Five-minute results")
        win.resizable(True, True)
        box = ttk.Frame(win, padding=18)
        box.pack(fill="both", expand=True)
        ttk.Label(box, text="Five-minute results", font=("Segoe UI", 16, "bold")).pack(anchor="w")
        ttk.Label(box, text=f"Your PC  ·  {cost:g} pip round-trip assumption  ·  All recorded providers and thresholds",
                  foreground="#405976").pack(anchor="w", pady=(4, 14))
        grid = ttk.Frame(box)
        grid.pack(fill="x")
        titles = ("Stage", "Seen", "Direction correct", "Above cost", "Mean net pips", "Pending", "Missing")
        for c, label in enumerate(titles):
            ttk.Label(grid, text=label, font=("Segoe UI", 9, "bold")).grid(row=0, column=c, sticky="w", padx=8, pady=6)
        for i, row in enumerate(stats, 1):
            n = row["closed"]
            values = (row["group"], row["observed"], rate(row["direction"], n),
                      rate(row["after_cost"], n), f'{row["mean_net"]:+.2f}' if n else "—",
                      row["pending"], row["missing"])
            for c, value in enumerate(values):
                ttk.Label(grid, text=value).grid(row=i, column=c, sticky="w", padx=8, pady=6)
        ttk.Separator(box).pack(fill="x", pady=12)
        ttk.Label(box, text="Each result uses five full one-minute candles starting at the next minute after the decision. "
                  "A flat move misses. The cost test requires a move greater than your assumption. "
                  "Missing and pending windows stay outside both rates.", wraplength=740).pack(anchor="w")
        ttk.Label(box, text="The first row includes filter rejections and AI waits. The final row requires an AI pass "
                  "and fresh confirmation. Groups overlap. Small samples and related pairs can mislead. "
                  "These figures describe price direction, separate from TP/SL touches or broker fills.",
                  wraplength=740).pack(anchor="w", pady=8)
        ttk.Button(box, text="Close", command=win.destroy).pack(anchor="e")
        win.transient(self.root)

    def refresh_journal(self):
        self.table.delete(*self.table.get_children())
        self.records = {r["id"]: r for r in self.journal.records()}
        for key, record in self.records.items():
            data = record["data"]
            levels = data.get("levels", {})
            def price(name):
                value = levels.get(name)
                return "" if value is None else format(value, ".3f" if record["pair"].endswith("/JPY") else ".5f")
            actual = data.get("measurement", {})
            net = actual.get("net_pips")
            label = f"{net:+.2f}" if net is not None else "Missing" if actual.get("state") == "NO_DATA" else ""
            status = record["status"]
            if status == "READY":
                status = "AI PASS" if "short_term" in data else "OLD PASS"
            self.table.insert("", "end", iid=key, values=(record["pair"], record["direction"], status,
                data.get("review", {}).get("score", ""), label, price("entry"), price("tp"), price("sl")))

    def view_chart(self):
        selection = self.table.selection()
        if not selection or not re.fullmatch(r"[0-9a-f]{64}", selection[0]):
            messagebox.showinfo("View chart", "Select a review in the results table first.")
            return
        # Derive the path locally rather than opening a URL/path from journal data.
        chart = HOME / "review-context" / selection[0] / "chart.png"
        if not chart.is_file():
            messagebox.showinfo("View chart", "No chart for this row. Charts are saved for completed Codex reviews.")
            return
        if os.name == "nt":
            os.startfile(str(chart))
        else:
            webbrowser.open(chart.as_uri())

    def show_detail(self, _=None):
        selection = self.table.selection()
        if selection:
            self.log(json.dumps(self.records[selection[0]]["data"], indent=2))

    def drain(self):
        if self.closing:
            return
        try:
            while True:
                kind, data = self.events.get_nowait()
                if kind == "connection":
                    self.connection.set(data)
                    self.log(data)
                elif kind == "models":
                    self.connection.set("Ollama connected; " + str(len(data)) + " installed models")
                    self.model_box["values"] = data
                    self.log("Installed models: " + (", ".join(data) or "None. Download a model in Ollama first."))
                elif kind == "status":
                    self.status.set(data)
                elif kind in ("log", "result"):
                    self.log(data)
                    if kind == "result":
                        self.root.bell()
                elif kind == "finished":
                    self.busy = False
                    self.refresh_journal()
        except queue.Empty:
            pass
        self.root.after(150, self.drain)

    def schedule(self):
        if self.closing:
            return
        if not self.stop.is_set() and not self.busy:
            self.check()
        self.root.after(60000, self.schedule)

    def close(self):
        self.closing = True
        self.stop.set()
        self.cancel_analysis.set()
        self.root.destroy()


if __name__ == "__main__":
    window = tk.Tk()
    ttk.Style(window).theme_use("clam")
    App(window)
    window.mainloop()


