"""Request the next scan without depending on another cron delivery."""
import json
import os
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

REPOSITORY = "Wj2195/EasyABC"
WORKFLOW = "tradelens-scan.yml"
DELAY_SECONDS = 300
RECOVERY_SECONDS = 20
TRANSIENT_HTTP = (500, 502, 503, 504)


def read_config(repository, token):
    request = Request(
        f"https://api.github.com/repos/{repository}/contents/TradeLens/config.json?ref=main",
        headers={"Authorization": "Bearer " + token,
                 "Accept": "application/vnd.github.raw+json",
                 "User-Agent": "TradeLens-continuity"})
    with urlopen(request, timeout=20) as response:
        body = response.read(65_537)
    if len(body) > 65_536:
        raise ValueError("Scanner configuration too large")
    value = json.loads(body)
    if not isinstance(value, dict):
        raise ValueError("Invalid scanner configuration")
    return value


def dispatch(repository, token):
    request = Request(
        f"https://api.github.com/repos/{repository}/actions/workflows/{WORKFLOW}/dispatches",
        data=json.dumps({"ref": "main"}).encode("utf-8"),
        headers={"Authorization": "Bearer " + token,
                 "Accept": "application/vnd.github+json",
                 "Content-Type": "application/json",
                 "User-Agent": "TradeLens-continuity"}, method="POST")
    with urlopen(request, timeout=20) as response:
        if response.status not in (200, 204):
            raise ValueError("Next scan was not accepted")


def another_run_active(repository, token, run_id):
    """Check the same workflow on main after a server error. Fail closed on uncertainty."""
    request = Request(
        f"https://api.github.com/repos/{repository}/actions/workflows/{WORKFLOW}/runs"
        "?branch=main&per_page=10",
        headers={"Authorization": "Bearer " + token,
                 "Accept": "application/vnd.github+json",
                 "Cache-Control": "no-cache",
                 "User-Agent": "TradeLens-continuity"})
    with urlopen(request, timeout=20) as response:
        body = response.read(1_000_001)
    if len(body) > 1_000_000:
        raise ValueError("Workflow list too large")
    runs = json.loads(body)["workflow_runs"]
    if (not isinstance(runs, list) or not runs or
            any(not isinstance(r, dict) or type(r.get("id")) is not int
                or r.get("head_branch") != "main" or not r.get("status") for r in runs)):
        raise ValueError("Cannot verify the pending scan queue")
    current = [r for r in runs if str(r["id"]) == run_id]
    if len(current) != 1 or current[0]["status"] != "in_progress":
        raise ValueError("Cannot verify the current scan is active")
    return any(str(r["id"]) != run_id and r["status"] != "completed" for r in runs)


def continue_scan(environment=None, config_reader=read_config,
                  sender=dispatch, sleeper=time.sleep, queue_check=another_run_active):
    environment = os.environ if environment is None else environment
    repository = environment.get("GITHUB_REPOSITORY", "")
    if (repository.casefold() != REPOSITORY.casefold()
            or environment.get("GITHUB_REF") != "refs/heads/main"
            or environment.get("GITHUB_EVENT_NAME") not in ("push", "schedule", "workflow_dispatch")):
        print("Continuation skipped outside the production scanner.")
        return False
    token = environment.get("GITHUB_TOKEN", "")
    if not token:
        raise ValueError("Missing workflow token; backup schedule remains enabled")
    if config_reader(repository, token).get("continuous_scans") is not True:
        print("Continuous scans disabled in the current main configuration.")
        return False
    print("Waiting five minutes before requesting the next scan.", flush=True)
    sleeper(DELAY_SECONDS)
    # Re-read main after waiting so disabling continuity takes effect even
    # while an older run is still waiting. Never reschedule cancelled jobs.
    if config_reader(repository, token).get("continuous_scans") is not True:
        print("Continuous scans disabled during the wait; stopping.")
        return False
    try:
        sender(repository, token)
    except HTTPError as exc:
        # GitHub can create a run even when its response fails. Allow time
        # for it to appear, then require positive verification before retry.
        run_id = environment.get("GITHUB_RUN_ID", "")
        if exc.code not in TRANSIENT_HTTP or not run_id.isdecimal():
            raise
        print(f"GitHub returned HTTP {exc.code}. Checking for a queued scan after a pause.", flush=True)
        sleeper(RECOVERY_SECONDS)
        if config_reader(repository, token).get("continuous_scans") is not True:
            print("Continuous scans disabled during recovery.")
            return False
        if queue_check(repository, token, run_id):
            print("Another scan is already queued or active. No retry needed.")
            return False
        sender(repository, token)  # At most one retry. Cron remains the fallback.
    print("Next scan accepted by GitHub. Shared concurrency prevents overlap.")
    return True


if __name__ == "__main__":
    continue_scan()
