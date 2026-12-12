"""FastAPI application for Chesslyzer: Stockfish AI, Dual-Side Coach, and Multiplayer Rooms."""

from __future__ import annotations

import asyncio
import json
import socket
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import chess
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from engine import engine_manager
from rooms import room_manager
from setup_engine import download_stockfish
from tunnel import tunnel_manager


def _is_local_request(request: Request) -> bool:
    if request.headers.get("cf-connecting-ip") or request.headers.get("x-forwarded-for"):
        return False
    host = request.client.host if request.client else ""
    return host in ("127.0.0.1", "::1", "localhost", "testclient")


def _get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    room_manager.start_clock_loop()
    yield
    await room_manager.stop_clock_loop()
    tunnel_manager.stop()
    engine_manager.shutdown()


app = FastAPI(title="Chesslyzer Studio API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class EngineConfigRequest(BaseModel):
    path: str | None = None
    auto_download: bool = False


class PlayMoveRequest(BaseModel):
    fen: str
    elo: int = Field(default=1500, ge=800, le=3200)
    move_time_ms: int = Field(default=600, ge=100, le=5000)


class CoachAnalyzeRequest(BaseModel):
    fen: str
    depth: int = Field(default=14, ge=8, le=16)
    time_limit_per_side: float = Field(default=1.6, ge=0.4, le=5.0)


class GameReviewRequest(BaseModel):
    moves: list[str]
    initial_fen: str | None = None


class CreateRoomRequest(BaseModel):
    initial_seconds: int = Field(default=300, ge=0, le=7200)
    increment_seconds: int = Field(default=3, ge=0, le=120)
    host_color: str = Field(default="white")


@app.get("/api/health")
async def health(request: Request) -> dict[str, Any]:
    st = engine_manager.get_status()
    if not _is_local_request(request):
        st = {**st, "path": "stockfish" if st.get("available") else None}
    return {"ok": True, "engine": st}


@app.get("/api/network-info")
async def network_info(request: Request) -> dict[str, Any]:
    if not _is_local_request(request):
        return {
            "lan_ip": None,
            "tunnel": {"installed": False, "running": False, "public_url": None},
        }
    return {"lan_ip": _get_lan_ip(), "tunnel": tunnel_manager.get_status()}


@app.get("/api/tunnel/status")
async def tunnel_status(request: Request) -> dict[str, Any]:
    if not _is_local_request(request):
        return {"installed": False, "running": False, "public_url": None}
    return tunnel_manager.get_status()


@app.post("/api/tunnel/start")
async def tunnel_start(request: Request) -> dict[str, Any]:
    if not _is_local_request(request):
        raise HTTPException(status_code=403, detail="Only local host can manage tunnel.")
    return await tunnel_manager.start(port=8000)


@app.post("/api/tunnel/stop")
async def tunnel_stop(request: Request) -> dict[str, Any]:
    if not _is_local_request(request):
        raise HTTPException(status_code=403, detail="Only local host can manage tunnel.")
    return tunnel_manager.stop()


@app.get("/api/engine/status")
async def engine_status(request: Request) -> dict[str, Any]:
    st = engine_manager.get_status()
    if not _is_local_request(request):
        return {**st, "path": "stockfish" if st.get("available") else None}
    return st


@app.post("/api/engine/config")
async def configure_engine(req: EngineConfigRequest) -> dict[str, Any]:
    if req.path:
        try:
            return engine_manager.set_path(req.path)
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Failed to load engine: {exc}") from exc

    if req.auto_download:
        try:
            installed = await asyncio.to_thread(download_stockfish, False)
            return engine_manager.set_path(str(installed))
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc

    return engine_manager.get_status()


@app.post("/api/engine/play")
async def engine_play(req: PlayMoveRequest) -> dict[str, Any]:
    try:
        chess.Board(req.fen)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid FEN: {exc}") from exc

    try:
        return await engine_manager.play_move(req.fen, elo=req.elo, move_time_ms=req.move_time_ms)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Engine error: {exc}") from exc


@app.post("/api/coach/analyze")
async def coach_analyze(req: CoachAnalyzeRequest) -> dict[str, Any]:
    try:
        chess.Board(req.fen)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid FEN: {exc}") from exc

    try:
        return await engine_manager.analyze_dual_coach(
            req.fen, depth=req.depth, time_limit_per_side=req.time_limit_per_side
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Coach analysis error: {exc}") from exc


@app.post("/api/game/review")
async def game_review(req: GameReviewRequest) -> dict[str, Any]:
    if req.initial_fen:
        try:
            chess.Board(req.initial_fen)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid FEN: {exc}") from exc
    try:
        return await engine_manager.review_game(req.moves, initial_fen=req.initial_fen)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Game review error: {exc}") from exc


@app.websocket("/ws/coach")
async def coach_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    current_task: asyncio.Task[None] | None = None
    latest_seq = 0

    async def run_and_send(seq: int, fen: str, depth: int, time_limit: float) -> None:
        try:
            await websocket.send_json({"type": "analyzing", "seq": seq, "fen": fen})
            result = await engine_manager.analyze_dual_coach(
                fen, depth=depth, time_limit_per_side=time_limit
            )
            if seq == latest_seq:
                await websocket.send_json({"type": "coach_result", "seq": seq, "data": result})
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            if seq == latest_seq:
                await websocket.send_json({"type": "error", "seq": seq, "message": str(exc)})

    try:
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)
            if msg.get("type") == "analyze":
                fen = str(msg.get("fen", ""))
                depth = int(msg.get("depth", 14))
                time_limit = float(msg.get("time_limit_per_side", 1.6))
                try:
                    chess.Board(fen)
                except ValueError as exc:
                    await websocket.send_json({"type": "error", "message": f"Invalid FEN: {exc}"})
                    continue
                latest_seq += 1
                seq = latest_seq
                if current_task and not current_task.done():
                    current_task.cancel()
                current_task = asyncio.create_task(run_and_send(seq, fen, depth, time_limit))
    except WebSocketDisconnect:
        if current_task and not current_task.done():
            current_task.cancel()


@app.post("/api/rooms")
async def create_room(req: CreateRoomRequest) -> dict[str, Any]:
    room = room_manager.create_room(
        initial_seconds=req.initial_seconds,
        increment_seconds=req.increment_seconds,
        host_color=req.host_color,
    )
    return {
        "room_code": room.code,
        "initial_seconds": room.initial_seconds,
        "increment_seconds": room.increment_seconds,
        "host_color": room.host_color_pref,
    }


@app.get("/api/rooms/{code}")
async def get_room_info(code: str) -> dict[str, Any]:
    room = room_manager.get_room(code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room.snapshot()


@app.websocket("/ws/rooms/{code}")
async def room_ws(
    websocket: WebSocket, code: str, token: str | None = None, name: str = ""
) -> None:
    room = room_manager.get_room(code)
    if not room:
        await websocket.accept()
        await websocket.send_json({"type": "error", "message": "Room not found"})
        await websocket.close(code=4004)
        return

    await room_manager.connect(room, websocket, token=token, name=name)
    try:
        while True:
            data = await websocket.receive_json()
            await room_manager.handle_message(room, websocket, data)
    except WebSocketDisconnect:
        await room_manager.disconnect(room, websocket)
    except Exception:
        await room_manager.disconnect(room, websocket)


# Serve built frontend bundle when available (production / single-port tunneling)
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str) -> FileResponse:
        target = FRONTEND_DIST / full_path
        if full_path and target.is_file():
            return FileResponse(str(target))
        return FileResponse(
            str(FRONTEND_DIST / "index.html"),
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
            },
        )
