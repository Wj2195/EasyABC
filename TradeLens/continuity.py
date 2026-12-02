"""Request the next scan without depending on another cron delivery."""
import json
import os
import time
from urllib.request import Request, urlopen

REPOSITORY = "Wj2195/EasyABC"
WORKFLOW = "tradelens-scan.yml"
DELAY_SECONDS = 300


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
        if response.status != 204:
            raise ValueError("Next scan was not accepted")


def continue_scan(environment=None, config_reader=read_config,
                  sender=dispatch, sleeper=time.sleep):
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
    # Send once. A network failure after acceptance is ambiguous, so retrying
    # the POST could create duplicate runs. Cron can restart a broken chain.
    sender(repository, token)
    print("Next scan accepted by GitHub. Shared concurrency prevents overlap.")
    return True


if __name__ == "__main__":
    continue_scan()
