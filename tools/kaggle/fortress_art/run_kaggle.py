"""Helper that loads Kaggle credentials from repo `.env` and runs push / status / output."""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
ENV_FILE = ROOT / ".env"
API_BASE = "https://www.kaggle.com/api/v1"


def load_env() -> dict[str, str]:
    env = os.environ.copy()
    if ENV_FILE.exists():
        for raw in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    token = env.get("KAGGLE_API_TOKEN") or env.get("KAGGLE_KEY") or ""
    if not token:
        raise SystemExit("Missing KAGGLE_KEY or KAGGLE_API_TOKEN in .env")
    return env


def api_request(token: str, path: str, payload: dict | None = None) -> dict:
    url = f"{API_BASE}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Authorization": f"Bearer {token}"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise SystemExit(f"Kaggle API {e.code}: {body}") from e


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] not in {"push", "status", "output", "log"}:
        raise SystemExit("Usage: python run_kaggle.py [push|status|output|log]")
    cmd = sys.argv[1]
    env = load_env()
    token = env.get("KAGGLE_API_TOKEN") or env.get("KAGGLE_KEY") or ""
    meta = json.loads((HERE / "kernel-metadata.json").read_text(encoding="utf-8"))
    slug = meta["id"]

    if cmd == "push":
        code = (HERE / meta["code_file"]).read_text(encoding="utf-8")
        payload = {
            "slug": slug,
            "newTitle": meta["title"],
            "text": code,
            "language": meta["language"],
            "kernelType": meta["kernel_type"],
            "isPrivate": str(meta.get("is_private", "true")).lower() == "true",
            "enableGpu": str(meta.get("enable_gpu", "true")).lower() == "true",
            "enableTpu": str(meta.get("enable_tpu", "false")).lower() == "true",
            "enableInternet": str(meta.get("enable_internet", "true")).lower() == "true",
            "datasetDataSources": meta.get("dataset_sources", []),
            "competitionDataSources": meta.get("competition_sources", []),
            "kernelDataSources": meta.get("kernel_sources", []),
            "modelDataSources": meta.get("model_sources", []),
            "categoryIds": [],
        }
        print(json.dumps(api_request(token, "/kernels/push", payload), indent=2))
    elif cmd == "status":
        q = urllib.parse.urlencode({"userName": slug.split("/")[0], "kernelSlug": slug.split("/")[1]})
        print(json.dumps(api_request(token, f"/kernels/status?{q}"), indent=2))
    elif cmd == "log":
        q = urllib.parse.urlencode({"userName": slug.split("/")[0], "kernelSlug": slug.split("/")[1]})
        res = api_request(token, f"/kernels/output?{q}")
        print((res.get("log") or "")[-3000:])
    elif cmd == "output":
        out = HERE / "out"
        out.mkdir(parents=True, exist_ok=True)
        q = urllib.parse.urlencode({"userName": slug.split("/")[0], "kernelSlug": slug.split("/")[1]})
        res = api_request(token, f"/kernels/output?{q}")
        files = res.get("files", [])
        print(f"Found {len(files)} output file(s)")
        for f in files:
            rel = f.get("fileName") or ""
            url = f.get("url")
            if not rel or not url:
                continue
            dest = out / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            host = (urllib.parse.urlparse(url).hostname or "").lower()
            headers = {"Authorization": f"Bearer {token}"} if host == "kaggle.com" or host.endswith(".kaggle.com") else {}
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=120) as resp:
                dest.write_bytes(resp.read())
            print(f"  downloaded {rel} ({dest.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
