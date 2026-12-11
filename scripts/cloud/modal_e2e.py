"""
LoadCraft 3D — Modal GPU Offload Runner (Headless Chromium WebGL E2E, 3D Snapshots & Video Capture)

Run from repo root using existing ~/.modal.toml auth (zero global install needed):
  uvx --from modal modal run scripts/cloud/modal_e2e.py

What this offloads off your local Mac:
  1. Production build + full Playwright Chromium E2E test suite with GPU/EGL WebGL.
  2. High-resolution 3D WebGL visual QA screenshots (40ft HC, Bridgestone cross-laced tyres,
     India 32ft SXL/MXL, mobile warehouse viewer) saved back to logs/artifacts/modal-e2e/.
  3. Generated Warehouse Loading Plan PDFs returned locally for visual & binary audit.
"""

from __future__ import annotations

import json
import os
import subprocess
import time
from pathlib import Path

import modal

APP_NAME = "loadcraft-3d-gpu-qa"
app = modal.App(APP_NAME)

_parents = Path(__file__).resolve().parents
LOCAL_ROOT = _parents[2] if len(_parents) > 2 else Path("/workspace")  # container re-import has no repo
IGNORE_PATTERNS = [
    ".git",
    "**/._*",
    "logs",
    "node_modules",
    "**/node_modules",
    "**/dist",
    "**/.wrangler",
    "**/playwright-report",
    "**/test-results",
]

# Cached base image with Node 22, pnpm, and Playwright Chromium + Vulkan/EGL GPU libs
base_image = (
    modal.Image.from_registry("mcr.microsoft.com/playwright:v1.52.0-noble", add_python="3.12")
    .run_commands(
        "npm install -g pnpm@11",
        "apt-get update && apt-get install -y --no-install-recommends libvulkan1 mesa-vulkan-drivers libegl1 libgl1 && rm -rf /var/lib/apt/lists/*",
    )
    .add_local_dir(
        str(LOCAL_ROOT),
        remote_path="/workspace",
        ignore=IGNORE_PATTERNS,
    )
)


@app.function(
    image=base_image,
    gpu="T4",
    cpu=4,
    memory=8192,
    timeout=900,
)
def run_gpu_e2e_and_capture(cmd: str = "pnpm test:e2e") -> dict:
    """Execute build + Playwright WebGL E2E on Modal T4 GPU and return logs + artifacts."""
    t0 = time.time()
    env = {
        **os.environ,
        "CI": "1",
        "VITE_ENABLE_TEST_UNLOCK": "true",
        "PW_GPU_MODE": "1",
    }

    steps = [
        ("install", "pnpm install --no-frozen-lockfile"),
        ("build", "pnpm build"),
        ("e2e", cmd),
    ]
    step_logs: list[dict] = []
    final_rc = 0

    for name, shell_cmd in steps:
        proc = subprocess.run(
            ["bash", "-lc", shell_cmd],
            cwd="/workspace",
            env=env,
            capture_output=True,
            text=True,
        )
        step_logs.append(
            {
                "step": name,
                "cmd": shell_cmd,
                "returncode": proc.returncode,
                "stdout": proc.stdout[-12000:],
                "stderr": proc.stderr[-8000:],
            }
        )
        if proc.returncode != 0:
            final_rc = proc.returncode
            break

    # Collect screenshots & PDFs emitted by Playwright into apps/web/e2e-artifacts or test-results
    artifacts: dict[str, bytes] = {}
    for rel_dir in ("apps/web/e2e-artifacts", "apps/web/test-results"):
        art_dir = Path("/workspace") / rel_dir
        if art_dir.exists():
            for fp in art_dir.rglob("*"):
                if "preview" in fp.relative_to(art_dir).parts:
                    continue  # skip the built preview bundle Playwright serves
                if fp.is_file() and fp.suffix.lower() in {".png", ".jpg", ".jpeg", ".pdf", ".json"}:
                    if fp.stat().st_size <= 5 * 1024 * 1024 and sum(map(len, artifacts.values())) < 24 * 1024 * 1024:
                        rel_name = str(fp.relative_to(art_dir)).replace("/", "__")
                        artifacts[rel_name] = fp.read_bytes()

    return {
        "ok": final_rc == 0,
        "returncode": final_rc,
        "duration_sec": round(time.time() - t0, 1),
        "steps": step_logs,
        "artifacts": artifacts,
    }


@app.local_entrypoint()
def main(cmd: str = "pnpm test:e2e", wave: str = "4", task_id: str = "W4-modal-gpu-e2e"):
    print(f"[modal] Offloading GPU WebGL E2E ({cmd}) to Modal T4...")
    started_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    res = run_gpu_e2e_and_capture.remote(cmd=cmd)
    finished_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    out_dir = LOCAL_ROOT / "logs" / "artifacts" / "modal-e2e"
    out_dir.mkdir(parents=True, exist_ok=True)

    saved_files = []
    for name, data in res.get("artifacts", {}).items():
        target = out_dir / name
        target.write_bytes(data)
        saved_files.append(str(target.relative_to(LOCAL_ROOT)))

    for step in res.get("steps", []):
        print(f"\n--- Modal Step [{step['step']}] rc={step['returncode']} ---")
        if step["stdout"]:
            print(step["stdout"][-3000:])
        if step["stderr"]:
            print(step["stderr"][-1500:])

    # Approximate Modal T4 GPU compute cost (~$0.59/hr = $0.000164/sec)
    duration = float(res.get("duration_sec", 0))
    est_usd = round(duration * 0.000164, 4)

    # Record compute usage in logs/usage.jsonl via dashboard helper
    usage_row = {
        "taskId": task_id,
        "wave": str(wave),
        "provider": "modal",
        "model": "modal-T4-gpu",
        "effort": "remote-gpu",
        "owner": "apps/web/e2e",
        "status": "done" if res["ok"] else "failed",
        "exitCode": res["returncode"],
        "startedAt": started_at,
        "finishedAt": finished_at,
        "durationSec": duration,
        "inputTokens": 0,
        "cachedInputTokens": 0,
        "outputTokens": 0,
        "totalTokens": 0,
        "equivUsd": est_usd,
        "costSource": "modal_gpu_est",
        "artifacts": saved_files,
    }
    logs_dir = LOCAL_ROOT / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    with (logs_dir / "usage.jsonl").open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(usage_row) + "\n")

    # Refresh dashboard markdown tables
    subprocess.run(["node", str(LOCAL_ROOT / "scripts" / "dashboard.mjs"), "--once"], check=False)

    print(
        f"\n[modal] Finished ok={res['ok']} in {duration}s (~${est_usd:.4f}) | Saved {len(saved_files)} artifacts to logs/artifacts/modal-e2e/"
    )
    if not res["ok"]:
        raise SystemExit(res["returncode"])
