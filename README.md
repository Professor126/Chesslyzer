# Chesslyzer — Analyze the Blunders

**Chesslyzer** is a locally hosted, standalone chess desktop application and web studio built with **FastAPI + WebSockets + `python-chess`** on the backend and **React + Vite + Tailwind CSS + `chess.js` + `react-chessboard`** on the frontend.

It runs completely on your own machine—no accounts, no subscriptions, no ads, and no move-review limits—while still letting you host live multiplayer games for friends on your Wi-Fi or anywhere in the world.

---

## Why Use Chesslyzer?

- **Dual-Side Tactical Analysis (Both Turns at Once):** Unlike standard analyzers that only show the active player's best move, Chesslyzer runs a two-pass engine scan on every position (including a flipped-turn threat pass) to reveal the **Best**, **Predictable**, and **Worst (Blunder)** moves for **both White and Black** simultaneously.
- **Realistic Calibrated AI (800 to 3100+ Elo):** Lower ratings (`800–1499`) use multi-move probabilistic sampling so beginners actually face human-like inaccuracies and blunders, while higher ratings (`1500–3100+`) scale cleanly up to full engine strength.
- **Zero-Config Worldwide Multiplayer:** Host real-time games directly from your PC. With built-in Cloudflare Quick Tunnel integration, you can generate a public HTTPS invite link with a single click—no router port forwarding required.
- **Automatic Post-Match Game Review:** As soon as a multiplayer game ends (win, loss, timeout, or draw), Chesslyzer replays the match move-by-move with accuracy percentages, an interactive advantage graph, blunder explanations, and alternative best moves.
- **Native Desktop App Experience:** Launches inside its own dedicated Windows desktop window (`pywebview`) with custom board themes and synthesized offline Web Audio sounds—or runs in any browser when preferred.

---

## What It Provides (Modes & Features)

### 1. Analyzer (`Analyze the Blunders`)
- **Two Play Styles:** Switch between **1v1 Self** (control both sides) or **Play vs. AI** (play against adjustable `800–3100+` Elo while still receiving live coaching arrows).
- **Centered 3-Column Studio:**
  - **Left Panel:** Your playing side's Best, Predictable, and Worst move cards, candidate continuations, and full ranked legal moves.
  - **Center Board:** Evaluation bar, thin modern SVG suggestion arrows, top/bottom player clocks (`Stopwatch`, `3+2`, `5+0`, `10+0` with manual **Start / Pause**), and live **Blunder Roasts**.
  - **Right Panel:** Opponent's Best, Predictable, and Worst threats.
- **Hover Line Preview:** Hover or click **Preview** on any recommendation to render numbered sequence arrows directly on the board.

### 2. Play vs. AI
- Dedicated pre-match setup screen to choose AI Elo (`800–3100+`), time control (`1+0`, `3+2`, `5+0`, `10+0`, or `∞`), and your color (`White`, `Random`, or `Black`).
- Active match corner display showing your chosen settings, live clocks, rematch, and resignation controls.

### 3. Multiplayer & Post-Match Recap
- Authoritative server-side move validation, turn enforcement, increment clocks, draw offers, resignations, rematches, and read-only **Spectator** support.
- Automatic **Post-Match Recap** on game completion showing both players' accuracy scores, mistake/blunder breakdowns, best moves, alternative moves, and one-click **Open in Analyzer**.

### 4. Sandbox & Board Editor
- **Free Sandbox:** Play moves for both sides, step backward/forward through history, flip the board, and import/export **FEN** and **PGN**.
- **Board Editor:** Drag pieces from the spare-piece palette onto squares (or drag pieces off the board to delete), set side-to-move and castling rights (`K Q k q`), and validate custom puzzles or endgames.

### 5. Themes & Offline Audio
- **4 Built-in Board Themes:** `Green`, `Wood`, `Slate`, and `Blue`.
- **Synthesized Chess Sounds:** Zero-dependency Web Audio wooden move, capture, castle, check, promotion, game-end, and blunder alert sounds with a quick mute toggle.

---

## Quick Start & Normal (Offline) Usage

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** (for initial frontend setup/build)
- **Windows 10/11** (for the native `.bat` desktop launcher; `run.py --dev` also works cross-platform in a browser)

### Launching the App
1. **First-time or automated setup & launch:**
   Double-click **`Chesslyzer App.bat`** (or **`start.bat`**), or run from a terminal:
   ```bat
   python run.py
   ```
   On first run, `run.py` automatically creates `backend/.venv`, installs Python dependencies, downloads the local Stockfish binary into `backend/engines/`, installs frontend packages, builds `frontend/dist/`, and launches the standalone **Chesslyzer** desktop window.
2. **Browser / Developer Mode (optional):**
   ```bat
   start.bat --web
   ```
   *(Or `python run.py --dev` to run FastAPI on `:8000` and Vite HMR on `:5173`.)*

---

## How to Use Multiplayer

Chesslyzer hosts multiplayer rooms directly from your local FastAPI WebSocket server.

### Option A: Same Wi-Fi / Local Network (LAN)
1. Launch Chesslyzer and click **Multiplayer** (from the Home screen or top bar).
2. Enter your display name, select a time control and preferred color, and uncheck **Auto-generate worldwide public link** (optional if playing locally).
3. Click **Create Shareable Room**.
4. Click **Copy LAN** (`http://<your-local-ip>:8000/?room=XXXXXX`) and open that link on another device on the same Wi-Fi network.
   *(If Windows Defender Firewall prompts on first run, allow access on private networks.)*

### Option B: Play Anyone Worldwide (Automatic Public Link)
1. Install Cloudflare Tunnel once on Windows:
   ```powershell
   winget install Cloudflare.cloudflared
   ```
2. Open Chesslyzer -> **Multiplayer**.
3. Keep **Auto-generate worldwide public link** checked and click **Create Shareable Room**.
4. Chesslyzer automatically starts a secure Cloudflare Quick Tunnel in the background and fills in your **Worldwide Invite URL** (`https://....trycloudflare.com/?room=XXXXXX`).
5. Click **Copy** and send that link to your friend anywhere in the world:
   - The second person who opens the link automatically takes the opponent seat.
   - Any additional people who open the link join as live **Spectators**.
   - When the match ends, both sides can inspect the automatic **Post-Match Recap** or vote for a **Rematch** (colors swap automatically).

---

## Project Structure

```text
Chesslyzer/
├── assets/
│   └── chesslyzer.ico          # Application icon (256x256)
├── backend/
│   ├── engine.py               # Stockfish UCI wrapper, calibrated Elo & Dual-Side Coach
│   ├── main.py                 # FastAPI REST & WebSocket endpoints + static SPA serving
│   ├── requirements.txt        # Python dependencies
│   ├── rooms.py                # Authoritative multiplayer rooms & server clocks
│   ├── setup_engine.py         # Automatic Stockfish binary downloader
│   └── tunnel.py               # Automatic Cloudflare Quick Tunnel manager
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── public/
│   │   └── chesslyzer-icon.svg # Vector app logo & favicon
│   └── src/
│       ├── App.jsx             # Main studio layout, state & WebSocket orchestration
│       ├── components/         # HomePage, CoachPanel, CoachOverlay, ComputerPanel,
│       │                       # MultiplayerPanel, GameReviewPanel, BoardEditorPanel, etc.
│       └── utils/              # Board themes, synthesized Web Audio sounds, roasts, helpers
├── Chesslyzer App.bat          # Windowless native desktop launcher
├── start.bat                   # Primary Windows launcher (--web for browser mode)
├── desktop_app.py              # Native pywebview desktop window + embedded server
├── run.py                      # Cross-mode setup & launcher script
├── .gitignore
└── README.md
```
