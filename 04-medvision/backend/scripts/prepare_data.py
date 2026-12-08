"""Download the public datasets (no auth) and build local caches.

* MedMNIST+ (Zenodo record 10519652): PneumoniaMNIST 224, DermaMNIST 128, BloodMNIST 128
* Brain Tumor MRI (Nickparvar, CC BY 4.0) via a public Hugging Face dataset mirror

Downloads are resumable (HTTP Range) and retried, because Zenodo often drops long transfers.
Usage: ``uv run scripts/prepare_data.py [--only pneumonia,brain,...]``
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import RAW_DIR  # noqa: E402
from medvision.data import (  # noqa: E402
    BRAIN_CACHE,
    BRAIN_DIR,
    BRAIN_HF_REPO,
    MEDMNIST_FILES,
    MEDMNIST_URL,
    build_brain_cache,
)

EXPECTED_MB = {"pneumonia": 214, "derma": 373, "blood": 569}


def download(url: str, dest: Path, attempts: int = 30) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    for attempt in range(1, attempts + 1):
        have = part.stat().st_size if part.exists() else 0
        headers = {"Range": f"bytes={have}-"} if have else {}
        try:
            with httpx.stream("GET", url, headers=headers, follow_redirects=True, timeout=60) as r:
                if r.status_code == 416:  # already complete
                    break
                r.raise_for_status()
                total = int(r.headers.get("content-length", 0)) + (have if r.status_code == 206 else 0)
                mode = "ab" if r.status_code == 206 else "wb"
                done = have if r.status_code == 206 else 0
                t0, last = time.time(), 0.0
                with part.open(mode) as f:
                    for chunk in r.iter_bytes(1 << 20):
                        f.write(chunk)
                        done += len(chunk)
                        if time.time() - last > 2:
                            last = time.time()
                            rate = (done - have) / max(time.time() - t0, 1e-3) / 1e6
                            pct = f"{done / total * 100:5.1f}%" if total else ""
                            print(
                                f"\r  {dest.name}: {done / 1e6:7.1f} MB {pct} · {rate:4.1f} MB/s",
                                end="",
                                flush=True,
                            )
            if total and part.stat().st_size >= total:
                break
        except (httpx.HTTPError, OSError) as exc:
            print(f"\n  retry {attempt}/{attempts} after {type(exc).__name__}: {exc}")
            time.sleep(min(2 * attempt, 15))
    else:
        raise SystemExit(f"download failed: {url}")
    part.rename(dest)
    print(f"\r  {dest.name}: {dest.stat().st_size / 1e6:.1f} MB ✓" + " " * 30)


def prepare_medmnist(task: str) -> None:
    name = MEDMNIST_FILES[task]
    dest = RAW_DIR / "medmnist" / name
    if dest.exists() and dest.stat().st_size > EXPECTED_MB[task] * 0.95e6:
        print(f"[{task}] {name} present")
        return
    print(f"[{task}] downloading {name} (~{EXPECTED_MB[task]} MB) from Zenodo")
    download(MEDMNIST_URL.format(name=name), dest)


def prepare_brain() -> None:
    if not (BRAIN_DIR / "Testing").exists():
        from huggingface_hub import snapshot_download

        print(f"[brain] downloading {BRAIN_HF_REPO} (~150 MB) from Hugging Face")
        snapshot_download(BRAIN_HF_REPO, repo_type="dataset", local_dir=BRAIN_DIR)
    else:
        print("[brain] image folder present")
    if not BRAIN_CACHE.exists():
        print("[brain] building 224×224 cache (pad-to-square, stratified val split)…")
        build_brain_cache()
    print(f"[brain] cache {BRAIN_CACHE.name} ready")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="pneumonia,brain,derma,blood")
    keys = [k.strip() for k in ap.parse_args().only.split(",") if k.strip()]
    for k in keys:
        if k == "brain":
            prepare_brain()
        elif k in MEDMNIST_FILES:
            prepare_medmnist(k)
        else:
            raise SystemExit(f"unknown dataset {k}")


if __name__ == "__main__":
    main()
