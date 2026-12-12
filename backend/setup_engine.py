"""Auto-download and configure a compatible local Stockfish binary."""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parent / "engines"
GITHUB_LATEST_API = "https://api.github.com/repos/official-stockfish/Stockfish/releases/latest"
FALLBACK_WINDOWS_URL = (
    "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/"
    "stockfish-windows-x86-64-universal.zip"
)


def find_existing_stockfish() -> Path | None:
    """Locate an already-installed Stockfish binary in local or system paths."""
    env_path = os.environ.get("STOCKFISH_PATH")
    if env_path:
        p = Path(env_path)
        if p.is_file():
            return p

    candidates = [
        ENGINE_DIR / "stockfish.exe",
        ENGINE_DIR / "stockfish",
    ]
    if ENGINE_DIR.exists():
        for exe in ENGINE_DIR.rglob("stockfish*.exe"):
            if exe.is_file():
                candidates.append(exe)

    for c in candidates:
        if c.is_file():
            return c

    which_sf = shutil.which("stockfish") or shutil.which("stockfish.exe")
    if which_sf:
        return Path(which_sf)

    return None


def _select_windows_asset_url() -> str:
    machine = platform.machine().lower()
    is_arm = "arm" in machine or "aarch64" in machine
    try:
        req = urllib.request.Request(
            GITHUB_LATEST_API,
            headers={"User-Agent": "Chesslyzer-Setup/1.0"},
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        assets = data.get("assets", [])
        for asset in assets:
            name = asset.get("name", "").lower()
            if "windows" not in name or not name.endswith(".zip"):
                continue
            if is_arm and "arm64" in name:
                return asset["browser_download_url"]
            if not is_arm and ("x86-64-avx2" in name or "x86-64-universal" in name):
                return asset["browser_download_url"]
        for asset in assets:
            name = asset.get("name", "").lower()
            if "windows" in name and name.endswith(".zip"):
                return asset["browser_download_url"]
    except Exception as exc:
        print(f"[setup_engine] GitHub API lookup failed ({exc}), using fallback URL.")
    return FALLBACK_WINDOWS_URL


def download_stockfish(force: bool = False) -> Path:
    """Ensure a working Stockfish binary exists under backend/engines/."""
    existing = find_existing_stockfish()
    if existing and not force:
        return existing

    system = platform.system().lower()
    if system != "windows":
        raise RuntimeError(
            f"Automatic download currently targets Windows; please install Stockfish "
            f"via your package manager or set STOCKFISH_PATH on {platform.system()}."
        )

    ENGINE_DIR.mkdir(parents=True, exist_ok=True)
    url = _select_windows_asset_url()
    zip_path = ENGINE_DIR / "stockfish_download.zip"

    print(f"[setup_engine] Downloading Stockfish from {url} ...")
    curl_bin = shutil.which("curl.exe") or shutil.which("curl")
    downloaded = False
    if curl_bin:
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        res = subprocess.run(
            [curl_bin, "-4", "-fL", "--connect-timeout", "20", "--max-time", "300", "-o", str(zip_path), url],
            capture_output=False,
            text=True,
            creationflags=creationflags,
        )
        downloaded = res.returncode == 0 and zip_path.exists() and zip_path.stat().st_size > 100_000
    if not downloaded:
        req = urllib.request.Request(url, headers={"User-Agent": "Chesslyzer-Setup/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp, open(zip_path, "wb") as out:
            shutil.copyfileobj(resp, out)

    print("[setup_engine] Extracting Stockfish binary ...")
    target_exe = ENGINE_DIR / "stockfish.exe"
    extracted_exe: Path | None = None
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.namelist():
            if member.lower().endswith(".exe") and "stockfish" in Path(member).name.lower():
                with zf.open(member) as src, open(target_exe, "wb") as dst:
                    shutil.copyfileobj(src, dst)
                extracted_exe = target_exe
                break

    zip_path.unlink(missing_ok=True)
    if not extracted_exe or not extracted_exe.is_file():
        raise RuntimeError("Downloaded archive did not contain a Stockfish .exe binary.")

    print(f"[setup_engine] Stockfish installed at {extracted_exe}")
    return extracted_exe


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    path = download_stockfish(force=force_flag)
    print(f"Ready: {path}")
