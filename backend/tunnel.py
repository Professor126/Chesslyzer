"""Automatic Cloudflare Quick Tunnel manager for zero-config worldwide multiplayer."""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path
from typing import Any

TRYCLOUDFLARE_RE = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")


def find_cloudflared() -> Path | None:
    env_bin = os.environ.get("CLOUDFLARED_PATH")
    if env_bin and Path(env_bin).is_file():
        return Path(env_bin)

    which_bin = shutil.which("cloudflared") or shutil.which("cloudflared.exe")
    if which_bin:
        return Path(which_bin)

    candidates = [
        Path(r"C:\Program Files (x86)\cloudflared\cloudflared.exe"),
        Path(r"C:\Program Files\cloudflared\cloudflared.exe"),
        Path(__file__).resolve().parent / "engines" / "cloudflared.exe",
    ]
    for c in candidates:
        if c.is_file():
            return c
    return None


class TunnelManager:
    """Manages an optional background cloudflared quick tunnel to port 8000."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._proc: subprocess.Popen[str] | None = None
        self._public_url: str | None = None
        self._error: str | None = None
        self._reader_thread: threading.Thread | None = None

    def get_status(self) -> dict[str, Any]:
        with self._lock:
            binary = find_cloudflared()
            running = self._proc is not None and self._proc.poll() is None
            if not running and self._proc is not None:
                self._proc = None
                self._public_url = None
            return {
                "installed": binary is not None,
                "binary_path": str(binary) if binary else None,
                "running": running,
                "public_url": self._public_url if running else None,
                "error": self._error,
            }

    def _read_output(self, proc: subprocess.Popen[str]) -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            match = TRYCLOUDFLARE_RE.search(line)
            if match:
                with self._lock:
                    if self._proc is proc:
                        self._public_url = match.group(0)
                        self._error = None
            if proc.poll() is not None:
                break

    def _start_sync(self, port: int = 8000, timeout_sec: float = 18.0) -> dict[str, Any]:
        with self._lock:
            if self._proc is not None and self._proc.poll() is None:
                # Already running
                proc = self._proc
            else:
                binary = find_cloudflared()
                if not binary:
                    self._error = (
                        "cloudflared is not installed. Run 'winget install Cloudflare.cloudflared'."
                    )
                    return self.get_status()

                self._public_url = None
                self._error = None
                creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
                proc = subprocess.Popen(
                    [
                        str(binary),
                        "tunnel",
                        "--metrics",
                        "127.0.0.1:0",
                        "--url",
                        f"http://127.0.0.1:{port}",
                    ],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    creationflags=creationflags,
                )
                self._proc = proc
                self._reader_thread = threading.Thread(
                    target=self._read_output, args=(proc,), daemon=True
                )
                self._reader_thread.start()

        deadline = time.monotonic() + timeout_sec
        while time.monotonic() < deadline:
            with self._lock:
                if self._public_url:
                    break
                if proc.poll() is not None:
                    self._error = "Cloudflare tunnel exited unexpectedly."
                    break
            time.sleep(0.25)

        with self._lock:
            if not self._public_url and not self._error and proc.poll() is None:
                self._error = "Timed out waiting for public URL; try again."
        return self.get_status()

    def stop(self) -> dict[str, Any]:
        with self._lock:
            if self._proc is not None and self._proc.poll() is None:
                try:
                    self._proc.terminate()
                    self._proc.wait(timeout=3)
                except Exception:
                    try:
                        self._proc.kill()
                    except Exception:
                        pass
            self._proc = None
            self._public_url = None
            self._error = None
        return self.get_status()

    async def start(self, port: int = 8000) -> dict[str, Any]:
        return await asyncio.to_thread(self._start_sync, port)


tunnel_manager = TunnelManager()
