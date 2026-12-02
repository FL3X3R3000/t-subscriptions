import argparse
import json
from pathlib import Path
from time import monotonic, sleep
from urllib.request import Request, urlopen
from uuid import uuid4


def demo(base: str, examples: Path | None) -> None:
    token = ""

    def request(method: str, path: str, body: dict | None = None) -> dict | list:
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if method == "POST":
            headers["Idempotency-Key"] = str(uuid4())
        payload = None
        if body is not None:
            payload = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        with urlopen(
            Request(base + path, data=payload, headers=headers, method=method), timeout=5
        ) as response:
            return json.load(response)

    def completed(run_id: str) -> dict:
        until = monotonic() + 30
        while monotonic() < until:
            run = request("GET", f"/runs/{run_id}")
            if run["status"] == "succeeded":
                return run
            if run["status"] in {"failed", "partial"}:
                raise RuntimeError(run["error"])
            sleep(0.4)
        raise TimeoutError(f"Worker did not complete {run_id} in 30 seconds.")

    assert request("GET", "/health/db")["status"] == "ok"
    token = request("POST", "/demo-sessions")["access_token"]
    sync = completed(request("POST", "/sync-runs")["run_id"])
    analysis = completed(sync["analysis_run_id"])
    initial_subscriptions = request("GET", "/subscriptions?view=main")
    seeded = next(item for item in initial_subscriptions if item["merchant_name"] == "KION")
    december = request("GET", "/calendar?month=2026-12")
    assert any(
        event["subscription_id"] == seeded["id"] and event["kind"] == "charge"
        and event["date"] == "2026-12-01" and event["amount_minor"] == 24_900
        for event in december["events"]
    )
    findings = request("GET", "/findings")
    if {item["period"] for item in findings} != {"weekly", "biweekly", "monthly"}:
        raise RuntimeError(f"Unexpected periods: {findings}")
    music = next(item for item in findings if item["merchant_name"] == "VK Музыка")
    early = next(item for item in findings if item["classification"] == "early")
    action = {"action": "confirm", "version": music["version"]}
    accepted = request("POST", f"/subscriptions/{music['id']}/actions", action)
    month = accepted["history"][0]["date"][:7]
    calendar = request("GET", f"/calendar?month={month}")
    assert accepted["decision"] == "confirmed"
    assert sum(
        event["amount_minor"] for event in calendar["events"]
        if event["subscription_id"] == music["id"] and event["kind"] == "charge"
    ) == 22_900
    assert len(request("GET", "/subscriptions?view=main")) == len(initial_subscriptions) + 1
    print(f"Импорт и анализ завершились. Версия входа {analysis['input_version']}.")
    print(f"Находок {len(findings)}, включая недельные, двухнедельные и месячные.")
    print(f"VK Музыка подтверждена. Факт за {month}: 229 ₽.")
    if examples:
        examples.mkdir(parents=True, exist_ok=True)
        fixtures = {
            "finding.json": early,
            "action.json": {"request": action, "response": accepted},
            "calendar.json": calendar,
        }
        for filename, value in fixtures.items():
            (examples / filename).write_text(
                json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument(
        "--write-examples",
        type=Path,
        help="Optional directory for synthetic HTTP response examples.",
    )
    cli = parser.parse_args()
    demo(cli.base_url.rstrip("/"), cli.write_examples)
