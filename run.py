"""Single-command launcher for Chesslyzer desktop app & local/multiplayer server."""

from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
VENV_PYTHON = (
    BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    if os.name == "nt"
    else BACKEND_DIR / ".venv" / "bin" / "python"
)


def ensure_backend_ready() -> Path:
    if not VENV_PYTHON.is_file():
        print("[run.py] Creating Python virtual environment...")
        subprocess.run([sys.executable, "-m", "venv", str(BACKEND_DIR / ".venv")], check=True)
        subprocess.run(
            [str(VENV_PYTHON), "-m", "pip", "install", "-r", str(BACKEND_DIR / "requirements.txt")],
            check=True,
        )

    print("[run.py] Checking local AI engine binary...")
    subprocess.run([str(VENV_PYTHON), str(BACKEND_DIR / "setup_engine.py")], check=True)
    return VENV_PYTHON


def ensure_frontend_ready(dev_mode: bool) -> str | None:
    if not dev_mode and (FRONTEND_DIR / "dist" / "index.html").is_file():
        return None
    npm_bin = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_bin:
        raise RuntimeError("npm was not found on PATH. Please install Node.js 18+.")
    if not (FRONTEND_DIR / "node_modules").is_dir():
        print("[run.py] Installing frontend dependencies...")
        subprocess.run([npm_bin, "install"], cwd=str(FRONTEND_DIR), check=True)
    if not dev_mode:
        print("[run.py] Building frontend bundle...")
        subprocess.run([npm_bin, "run", "build"], cwd=str(FRONTEND_DIR), check=True)
    return npm_bin


def is_http_ready(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


def wait_for_http(url: str, timeout_sec: float = 25.0) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        if is_http_ready(url):
            return True
        time.sleep(0.35)
    return False


def open_app_window(url: str, app_mode: bool) -> subprocess.Popen[bytes] | None:
    if app_mode and os.name == "nt":
        candidates = [
            shutil.which("msedge"),
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            shutil.which("chrome"),
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        ]
        for exe in candidates:
            if exe and Path(exe).is_file():
                return subprocess.Popen([exe, f"--app={url}"])
    webbrowser.open(url)
    return None


def main() -> None:
    dev_mode = "--dev" in sys.argv
    browser_mode = "--browser" in sys.argv or dev_mode

    py_bin = ensure_backend_ready()
    npm_bin = ensure_frontend_ready(dev_mode=dev_mode)

    if not browser_mode:
        print("[run.py] Launching Chesslyzer native desktop application...")
        subprocess.run([str(py_bin), str(ROOT / "desktop_app.py")], check=True)
        return

    procs: list[subprocess.Popen[bytes]] = []
    try:
        already_running = not dev_mode and is_http_ready("http://127.0.0.1:8000/api/health")
        if not already_running:
            print("[run.py] Starting Chesslyzer server on http://0.0.0.0:8000 ...")
            backend_proc = subprocess.Popen(
                [
                    str(py_bin),
                    "-m",
                    "uvicorn",
                    "main:app",
                    "--host",
                    "0.0.0.0",
                    "--port",
                    "8000",
                ],
                cwd=str(BACKEND_DIR),
            )
            procs.append(backend_proc)
        else:
            print("[run.py] Chesslyzer server is already running on port 8000.")

        target_url = "http://localhost:8000"
        if dev_mode and npm_bin:
            print("[run.py] Starting Vite dev server on http://0.0.0.0:5173 ...")
            frontend_proc = subprocess.Popen([npm_bin, "run", "dev"], cwd=str(FRONTEND_DIR))
            procs.append(frontend_proc)
            target_url = "http://localhost:5173"

        if wait_for_http("http://127.0.0.1:8000/api/health", timeout_sec=20) and wait_for_http(
            target_url, timeout_sec=20
        ):
            print(f"[run.py] Chesslyzer is live at {target_url}")
            webbrowser.open(target_url)
        else:
            print(f"[run.py] Server started; open {target_url}")

        if not procs:
            return

        print("[run.py] Keep this window open while playing (Ctrl+C to stop).")
        while True:
            for p in procs:
                if p.poll() is not None:
                    raise SystemExit(p.returncode or 0)
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\n[run.py] Shutting down...")
    finally:
        for p in procs:
            if p.poll() is None:
                if os.name == "nt":
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(p.pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                else:
                    p.send_signal(signal.SIGTERM)


if __name__ == "__main__":
    main()
