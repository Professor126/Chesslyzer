"""Real-time WebSocket multiplayer room manager with authoritative board & clocks."""

from __future__ import annotations

import asyncio
import random
import secrets
import time
from dataclasses import dataclass, field
from typing import Any

import chess
from fastapi import WebSocket


def _generate_room_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(6))


@dataclass
class Participant:
    websocket: WebSocket
    token: str
    role: str  # "white" | "black" | "spectator"
    name: str


@dataclass
class GameRoom:
    code: str
    initial_seconds: int  # 0 means unlimited
    increment_seconds: int
    host_color_pref: str  # "white" | "black" | "random"
    board: chess.Board = field(default_factory=chess.Board)
    white_token: str | None = None
    black_token: str | None = None
    white_name: str = "White"
    black_name: str = "Black"
    white_connected: bool = False
    black_connected: bool = False
    white_time_ms: int = 0
    black_time_ms: int = 0
    last_tick_at: float | None = None
    clock_started: bool = False
    status: str = "waiting"  # "waiting" | "active" | "finished"
    result: str | None = None  # "1-0" | "0-1" | "1/2-1/2"
    termination: str | None = None
    draw_offer_by: str | None = None  # "white" | "black" | None
    rematch_votes: set[str] = field(default_factory=set)
    moves_history: list[dict[str, Any]] = field(default_factory=list)
    participants: dict[WebSocket, Participant] = field(default_factory=dict)
    created_at: float = field(default_factory=time.monotonic)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def __post_init__(self) -> None:
        self.white_time_ms = self.initial_seconds * 1000
        self.black_time_ms = self.initial_seconds * 1000

    def _sync_clocks(self) -> None:
        if (
            self.initial_seconds <= 0
            or self.status != "active"
            or not self.clock_started
            or self.last_tick_at is None
        ):
            return
        now = time.monotonic()
        elapsed_ms = int((now - self.last_tick_at) * 1000)
        if elapsed_ms <= 0:
            return
        self.last_tick_at = now
        if self.board.turn == chess.WHITE:
            self.white_time_ms = max(0, self.white_time_ms - elapsed_ms)
            if self.white_time_ms == 0:
                self.status = "finished"
                self.result = "0-1"
                self.termination = "White flagged on time"
        else:
            self.black_time_ms = max(0, self.black_time_ms - elapsed_ms)
            if self.black_time_ms == 0:
                self.status = "finished"
                self.result = "1-0"
                self.termination = "Black flagged on time"

    def _assign_role(self, token: str | None, name: str) -> tuple[str, str]:
        if token:
            if token == self.white_token:
                self.white_name = name or self.white_name
                return "white", token
            if token == self.black_token:
                self.black_name = name or self.black_name
                return "black", token

        new_token = token or secrets.token_urlsafe(12)

        if self.white_token is None and self.black_token is None:
            pref = self.host_color_pref
            if pref == "random":
                pref = random.choice(["white", "black"])
            if pref == "white":
                self.white_token = new_token
                self.white_name = name or "Player 1"
                return "white", new_token
            self.black_token = new_token
            self.black_name = name or "Player 1"
            return "black", new_token

        if self.white_token is None:
            self.white_token = new_token
            self.white_name = name or "Player 2"
            return "white", new_token

        if self.black_token is None:
            self.black_token = new_token
            self.black_name = name or "Player 2"
            return "black", new_token

        return "spectator", new_token

    def _refresh_connection_flags(self) -> None:
        self.white_connected = any(p.role == "white" for p in self.participants.values())
        self.black_connected = any(p.role == "black" for p in self.participants.values())
        if self.status == "waiting" and self.white_token and self.black_token:
            self.status = "active"

    def snapshot(self, for_role: str | None = None, token: str | None = None) -> dict[str, Any]:
        self._sync_clocks()
        spectators = sum(1 for p in self.participants.values() if p.role == "spectator")
        turn_str = "white" if self.board.turn == chess.WHITE else "black"
        payload: dict[str, Any] = {
            "type": "room_state",
            "room_code": self.code,
            "fen": self.board.fen(),
            "turn": turn_str,
            "in_check": self.board.is_check(),
            "status": self.status,
            "result": self.result,
            "termination": self.termination,
            "initial_seconds": self.initial_seconds,
            "increment_seconds": self.increment_seconds,
            "white": {
                "name": self.white_name,
                "connected": self.white_connected,
                "claimed": self.white_token is not None,
                "time_ms": self.white_time_ms,
            },
            "black": {
                "name": self.black_name,
                "connected": self.black_connected,
                "claimed": self.black_token is not None,
                "time_ms": self.black_time_ms,
            },
            "spectators": spectators,
            "draw_offer_by": self.draw_offer_by,
            "rematch_votes": list(self.rematch_votes),
            "moves": self.moves_history,
            "clock_started": self.clock_started,
        }
        if for_role is not None:
            payload["your_role"] = for_role
        if token is not None:
            payload["your_token"] = token
        return payload


class RoomManager:
    """In-memory manager for WebSocket chess rooms."""

    def __init__(self) -> None:
        self._rooms: dict[str, GameRoom] = {}
        self._clock_task: asyncio.Task[None] | None = None

    def start_clock_loop(self) -> None:
        if self._clock_task is None or self._clock_task.done():
            self._clock_task = asyncio.create_task(self._clock_loop())

    async def stop_clock_loop(self) -> None:
        if self._clock_task is not None:
            self._clock_task.cancel()
            try:
                await self._clock_task
            except asyncio.CancelledError:
                pass
            self._clock_task = None

    async def _clock_loop(self) -> None:
        while True:
            await asyncio.sleep(0.5)
            for room in list(self._rooms.values()):
                if room.status != "active" or room.initial_seconds <= 0 or not room.clock_started:
                    continue
                async with room.lock:
                    prev_status = room.status
                    room._sync_clocks()
                    if room.status == "finished" and prev_status != "finished":
                        await self._broadcast_locked(room)

    def create_room(
        self,
        initial_seconds: int = 300,
        increment_seconds: int = 3,
        host_color: str = "white",
    ) -> GameRoom:
        code = _generate_room_code()
        while code in self._rooms:
            code = _generate_room_code()
        pref = host_color if host_color in ("white", "black", "random") else "white"
        room = GameRoom(
            code=code,
            initial_seconds=max(0, min(7200, int(initial_seconds))),
            increment_seconds=max(0, min(120, int(increment_seconds))),
            host_color_pref=pref,
        )
        self._rooms[code] = room
        return room

    def get_room(self, code: str) -> GameRoom | None:
        return self._rooms.get(code.strip().upper())

    async def _broadcast_locked(self, room: GameRoom) -> None:
        stale: list[WebSocket] = []
        for ws, participant in list(room.participants.items()):
            try:
                await ws.send_json(
                    room.snapshot(for_role=participant.role, token=participant.token)
                )
            except Exception:
                stale.append(ws)
        for ws in stale:
            room.participants.pop(ws, None)
        if stale:
            room._refresh_connection_flags()

    async def connect(
        self, room: GameRoom, websocket: WebSocket, token: str | None, name: str
    ) -> Participant:
        await websocket.accept()
        async with room.lock:
            role, assigned_token = room._assign_role(token, name.strip()[:24] if name else "")
            participant = Participant(
                websocket=websocket,
                token=assigned_token,
                role=role,
                name=name.strip()[:24] if name else role.title(),
            )
            room.participants[websocket] = participant
            room._refresh_connection_flags()
            await self._broadcast_locked(room)
            return participant

    async def disconnect(self, room: GameRoom, websocket: WebSocket) -> None:
        async with room.lock:
            room.participants.pop(websocket, None)
            room._refresh_connection_flags()
            await self._broadcast_locked(room)

    async def handle_message(
        self, room: GameRoom, websocket: WebSocket, data: dict[str, Any]
    ) -> None:
        msg_type = data.get("type")
        async with room.lock:
            participant = room.participants.get(websocket)
            if not participant:
                return

            if msg_type == "move":
                if participant.role not in ("white", "black"):
                    await websocket.send_json({"type": "error", "message": "Spectators cannot move."})
                    return
                if room.status == "finished":
                    await websocket.send_json({"type": "error", "message": "Game is already over."})
                    return
                if not (room.white_token and room.black_token):
                    await websocket.send_json(
                        {"type": "error", "message": "Waiting for opponent to join."}
                    )
                    return

                expected_turn = "white" if room.board.turn == chess.WHITE else "black"
                if participant.role != expected_turn:
                    await websocket.send_json({"type": "error", "message": "Not your turn."})
                    return

                room._sync_clocks()
                if room.status == "finished":
                    await self._broadcast_locked(room)
                    return

                from_sq = str(data.get("from", "")).lower()
                to_sq = str(data.get("to", "")).lower()
                promo = data.get("promotion")
                uci_str = f"{from_sq}{to_sq}{promo.lower() if promo else ''}"

                try:
                    move = chess.Move.from_uci(uci_str)
                except ValueError:
                    await websocket.send_json({"type": "error", "message": "Invalid move format."})
                    return

                if move not in room.board.legal_moves:
                    # Fallback: try queen promotion if client forgot promotion char
                    promo_move = chess.Move.from_uci(f"{from_sq}{to_sq}q")
                    if promo_move in room.board.legal_moves:
                        move = promo_move
                    else:
                        await websocket.send_json({"type": "error", "message": "Illegal move."})
                        return

                san = room.board.san(move)
                room.board.push(move)
                room.draw_offer_by = None

                # Update clocks
                if room.initial_seconds > 0:
                    if not room.clock_started:
                        room.clock_started = True
                    else:
                        if participant.role == "white":
                            room.white_time_ms += room.increment_seconds * 1000
                        else:
                            room.black_time_ms += room.increment_seconds * 1000
                    room.last_tick_at = time.monotonic()

                room.moves_history.append(
                    {
                        "uci": move.uci(),
                        "san": san,
                        "from": from_sq,
                        "to": to_sq,
                        "fen": room.board.fen(),
                        "by": participant.role,
                    }
                )

                if room.board.is_game_over():
                    room.status = "finished"
                    outcome = room.board.outcome()
                    if outcome:
                        room.result = outcome.result()
                        room.termination = outcome.termination.name.replace("_", " ").title()
                    else:
                        room.result = "*"
                        room.termination = "Game over"

                await self._broadcast_locked(room)

            elif msg_type == "resign":
                if participant.role not in ("white", "black") or room.status == "finished":
                    return
                room._sync_clocks()
                room.status = "finished"
                room.result = "0-1" if participant.role == "white" else "1-0"
                room.termination = f"{participant.role.title()} resigned"
                await self._broadcast_locked(room)

            elif msg_type == "offer_draw":
                if participant.role not in ("white", "black") or room.status != "active":
                    return
                room.draw_offer_by = participant.role
                await self._broadcast_locked(room)

            elif msg_type == "accept_draw":
                if participant.role not in ("white", "black") or room.status != "active":
                    return
                if room.draw_offer_by and room.draw_offer_by != participant.role:
                    room.status = "finished"
                    room.result = "1/2-1/2"
                    room.termination = "Draw by mutual agreement"
                    room.draw_offer_by = None
                    await self._broadcast_locked(room)

            elif msg_type == "decline_draw":
                if participant.role not in ("white", "black"):
                    return
                room.draw_offer_by = None
                await self._broadcast_locked(room)

            elif msg_type == "rematch":
                if participant.role not in ("white", "black") or room.status != "finished":
                    return
                room.rematch_votes.add(participant.role)
                if "white" in room.rematch_votes and "black" in room.rematch_votes:
                    # Swap colors and reset board
                    room.white_token, room.black_token = room.black_token, room.white_token
                    room.white_name, room.black_name = room.black_name, room.white_name
                    for p in room.participants.values():
                        if p.token == room.white_token:
                            p.role = "white"
                        elif p.token == room.black_token:
                            p.role = "black"
                    room.board.reset()
                    room.moves_history.clear()
                    room.white_time_ms = room.initial_seconds * 1000
                    room.black_time_ms = room.initial_seconds * 1000
                    room.clock_started = False
                    room.last_tick_at = None
                    room.status = "active"
                    room.result = None
                    room.termination = None
                    room.draw_offer_by = None
                    room.rematch_votes.clear()
                    room._refresh_connection_flags()
                await self._broadcast_locked(room)


room_manager = RoomManager()
