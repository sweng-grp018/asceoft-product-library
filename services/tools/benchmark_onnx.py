"""Measure inference HTTP round trips, model timings and concurrent response status."""

import argparse
import json
import os
import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import median
from threading import Event, Thread
from time import monotonic, time

import httpx
import jwt


def milliseconds(values):
    if not values:
        return None
    ordered = sorted(values)
    return {
        "p50": round(median(ordered), 1),
        "p95": round(ordered[(len(ordered) * 95 - 1) // 100], 1),
        "max": round(ordered[-1], 1),
    }


def summarize(requests):
    successes = [r for r in requests if r["status"] == 200]
    return {
        "status_counts": dict(Counter(r["status"] for r in requests)),
        "full_request_ms": milliseconds([r["full_request_ms"] for r in successes]),
        "inference_ms": milliseconds([r["inference_ms"] for r in successes if "inference_ms" in r]),
        "s3_ms": milliseconds([r["s3_ms"] for r in successes if "s3_ms" in r]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("object_key")
    parser.add_argument("--route", choices=["/detect", "/embed"], default="/detect")
    parser.add_argument("--content-type", default="image/jpeg")
    parser.add_argument("--warm", type=int, default=10)
    parser.add_argument("--concurrency", type=int, nargs="+", default=[2, 4, 8])
    parser.add_argument("--pid", type=int, help="Sample local service RSS with optional psutil")
    parser.add_argument(
        "--bundle", type=Path, help="Vercel .func directory to size, including dependencies"
    )
    args = parser.parse_args()
    if args.warm < 1 or any(count < 1 for count in args.concurrency):
        parser.error("Request counts must be positive")
    secret = os.environ["AI_SERVICE_SECRET"]
    remote = httpx.URL(args.url)
    if remote.scheme != "https" and remote.host not in {"localhost", "127.0.0.1", "::1"}:
        parser.error("Use HTTPS for a remote inference service")
    reference = {"objectKey": args.object_key, "contentType": args.content_type}
    rss = []
    stop = Event()

    def sample_memory():
        import psutil

        process = psutil.Process(args.pid)
        while not stop.is_set():
            memory = process.memory_info()
            rss.append(max(memory.rss, getattr(memory, "peak_wset", 0)))
            stop.wait(0.01)

    def run(client):
        now = int(time())
        token = jwt.encode(
            {
                "iss": "lensistry-api",
                "aud": "lensistry-onnx",
                "sub": args.object_key,
                "route": args.route,
                "contentType": args.content_type,
                "iat": now,
                "exp": now + 60,
            },
            secret,
            algorithm="HS256",
        )
        start = monotonic()
        response = client.post(
            args.route, json=reference, headers={"Authorization": f"Bearer {token}"}
        )
        elapsed = (monotonic() - start) * 1000
        timing = response.headers.get("server-timing", "")
        measured = {"status": response.status_code, "full_request_ms": round(elapsed, 1)}
        for name, duration in re.findall(r"(s3|inference);dur=([\d.]+)", timing):
            measured[f"{name}_ms"] = float(duration)
        if "model_cache" in timing:
            measured["model_cache"] = "cold" if 'desc="cold"' in timing else "warm"
        if response.is_success and args.route == "/detect":
            measured["detections"] = len(response.json()["detections"])
        return measured

    monitor = Thread(target=sample_memory) if args.pid else None
    if monitor:
        monitor.start()
    bypass = os.environ.get("VERCEL_AUTOMATION_BYPASS_SECRET")
    default_headers = {"x-vercel-protection-bypass": bypass} if bypass else None
    try:
        with httpx.Client(base_url=args.url, timeout=125, headers=default_headers) as client:
            first = run(client)
            warm = [run(client) for _ in range(args.warm)]
            concurrent = {}
            for count in args.concurrency:
                start = monotonic()
                with ThreadPoolExecutor(max_workers=count) as pool:
                    outcomes = list(pool.map(run, [client] * count))
                concurrent[count] = {
                    **summarize(outcomes),
                    "elapsed_ms": round((monotonic() - start) * 1000, 1),
                }
    finally:
        stop.set()
        if monitor:
            monitor.join()
    report = {"first": first, "warm": summarize(warm), "concurrency": concurrent}
    if rss:
        report["rss_peak_mib"] = round(max(rss) / 1024**2, 1)
    if args.bundle:
        report["bundle_bytes"] = sum(
            path.stat().st_size for path in args.bundle.rglob("*") if path.is_file()
        )
    print(json.dumps(report, indent=2))
    if first["status"] != 200 or not any(r["status"] == 200 for r in warm):
        raise SystemExit("Inference benchmark received no successful baseline")


if __name__ == "__main__":
    main()
