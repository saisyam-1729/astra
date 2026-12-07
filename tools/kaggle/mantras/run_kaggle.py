"""Helper that loads Kaggle credentials from repo `.env` and runs push / status / output.

Supports both:
  - New Kaggle Bearer API tokens (`KGAT_...` in `KAGGLE_API_TOKEN` or `KAGGLE_KEY`)
  - Legacy `kaggle.json` hex keys via `kaggle` CLI (`KAGGLE_USERNAME` + `KAGGLE_KEY`)
"""

import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MANTRA_DIR = Path(__file__).resolve().parent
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


def bearer_push(token: str) -> None:
    meta = json.loads((MANTRA_DIR / "kernel-metadata.json").read_text(encoding="utf-8"))
    code = (MANTRA_DIR / meta["code_file"]).read_text(encoding="utf-8")
    payload = {
        "slug": meta["id"],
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
    res = api_request(token, "/kernels/push", payload)
    print(json.dumps(res, indent=2))


def bearer_status(token: str, slug: str) -> None:
    q = urllib.parse.urlencode({"userName": slug.split("/")[0], "kernelSlug": slug.split("/")[1]})
    res = api_request(token, f"/kernels/status?{q}")
    print(json.dumps(res, indent=2))


def bearer_output(token: str, slug: str) -> None:
    out = MANTRA_DIR / "out"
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
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            dest.write_bytes(resp.read())
        print(f"  downloaded {rel} ({dest.stat().st_size} bytes)")


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "push"
    env = load_env()
    meta = json.loads((MANTRA_DIR / "kernel-metadata.json").read_text(encoding="utf-8"))
    slug = meta["id"]
    token = env.get("KAGGLE_API_TOKEN") or env.get("KAGGLE_KEY") or ""

    if token.startswith("KGAT_"):
        if cmd == "push":
            bearer_push(token)
        elif cmd == "status":
            bearer_status(token, slug)
        elif cmd == "output":
            bearer_output(token, slug)
        else:
            raise SystemExit(f"Unknown command: {cmd} (use push | status | output)")
        return

    if cmd == "push":
        args = ["kaggle", "kernels", "push", "-p", str(MANTRA_DIR)]
    elif cmd == "status":
        args = ["kaggle", "kernels", "status", slug]
    elif cmd == "output":
        out = MANTRA_DIR / "out"
        out.mkdir(parents=True, exist_ok=True)
        args = ["kaggle", "kernels", "output", slug, "-p", str(out)]
    else:
        raise SystemExit(f"Unknown command: {cmd} (use push | status | output)")
    raise SystemExit(subprocess.call(args, env=env))


if __name__ == "__main__":
    main()
