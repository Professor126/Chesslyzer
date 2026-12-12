"""Standalone native desktop application entry point for Chesslyzer."""

from __future__ import annotations

import ctypes
import os
import sys
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIST = ROOT / "frontend" / "dist"
APP_DATA_DIR = ROOT / ".app_data"
ICON_PATH = ROOT / "assets" / "chesslyzer.ico"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import uvicorn
import webview

from engine import engine_manager
from main import app
from setup_engine import download_stockfish
from tunnel import tunnel_manager


def _is_server_ready(url: str = "http://127.0.0.1:8000/api/health") -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1.2) as resp:
            return resp.status == 200
    except Exception:
        return False


def _wait_for_server(timeout_sec: float = 20.0) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        if _is_server_ready():
            return True
        time.sleep(0.2)
    return False


def main() -> None:
    if not (FRONTEND_DIST / "index.html").is_file():
        raise RuntimeError(
            f"Frontend build missing at {FRONTEND_DIST}. Run 'npm run build' in frontend/ first."
        )

    download_stockfish(force=False)
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)

    # Clear WebView2 HTTP cache on launch so updated UI builds always appear immediately
    # while keeping Local Storage (themes, sound, player name, room tokens) intact.
    import shutil

    for cache_dir in (
        APP_DATA_DIR / "EBWebView" / "Default" / "Cache",
        APP_DATA_DIR / "EBWebView" / "Default" / "Code Cache",
    ):
        if cache_dir.is_dir():
            shutil.rmtree(cache_dir, ignore_errors=True)

    if os.name == "nt":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
                "Chesslyzer.Studio.App"
            )
        except Exception:
            pass

    embedded_server: uvicorn.Server | None = None
    server_thread: threading.Thread | None = None

    if not _is_server_ready():
        config = uvicorn.Config(
            app,
            host="0.0.0.0",
            port=8000,
            log_level="warning",
            access_log=False,
        )
        embedded_server = uvicorn.Server(config)
        # Uvicorn normally installs signal handlers only on main thread
        embedded_server.install_signal_handlers = lambda: None  # type: ignore[method-assign]
        server_thread = threading.Thread(target=embedded_server.run, daemon=True)
        server_thread.start()
        _wait_for_server(timeout_sec=20.0)

    webview.create_window(
        title="Chesslyzer — Analyze the Blunders",
        url=f"http://localhost:8000/?v={int(time.time())}",
        width=1420,
        height=900,
        min_size=(1024, 700),
        background_color="#262421",
        text_select=True,
    )

    try:
        webview.start(
            private_mode=False,
            storage_path=str(APP_DATA_DIR),
            icon=str(ICON_PATH) if ICON_PATH.is_file() else None,
        )
    finally:
        if embedded_server is not None:
            embedded_server.should_exit = True
        tunnel_manager.stop()
        engine_manager.shutdown()
        if server_thread is not None:
            server_thread.join(timeout=3.0)


if __name__ == "__main__":
    main()
