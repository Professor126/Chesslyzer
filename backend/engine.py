"""Stockfish UCI engine wrapper for Play vs. Computer and Dual-Side Tactical Coach."""

from __future__ import annotations

import asyncio
import math
import os
import random
import subprocess
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import chess
import chess.engine

from setup_engine import download_stockfish, find_existing_stockfish

PIECE_NAMES = {
    chess.PAWN: "Pawn",
    chess.KNIGHT: "Knight",
    chess.BISHOP: "Bishop",
    chess.ROOK: "Rook",
    chess.QUEEN: "Queen",
    chess.KING: "King",
}

PIECE_VALUES = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
    chess.KING: 100,
}


@dataclass
class RankedMove:
    rank: int
    uci: str
    san: str
    from_sq: str
    to_sq: str
    cp_white: int
    cp_pov: int
    mate_white: int | None
    mate_pov: int | None
    eval_text: str
    pv_uci: list[str]
    pv_san: list[str]


def _format_score(cp: int, mate: int | None) -> str:
    if mate is not None:
        return f"#{mate}" if mate > 0 else f"#-{abs(mate)}"
    pawns = cp / 100.0
    if pawns > 0:
        return f"+{pawns:.2f}"
    return f"{pawns:.2f}"


def _pov_to_cp_and_mate(
    score: chess.engine.PovScore, perspective: chess.Color
) -> tuple[int, int | None]:
    pov = score.pov(perspective)
    mate = pov.mate()
    if mate is not None:
        cp = 100000 - abs(mate) * 100 if mate > 0 else -100000 + abs(mate) * 100
        return cp, mate
    cp = pov.score(mate_score=100000)
    return (cp if cp is not None else 0), None


def _pv_to_san(board: chess.Board, pv: list[chess.Move], max_plies: int = 8) -> list[str]:
    temp = board.copy(stack=False)
    sans: list[str] = []
    for mv in pv[:max_plies]:
        if mv not in temp.legal_moves:
            break
        sans.append(temp.san(mv))
        temp.push(mv)
    return sans


def _is_natural_human_move(board: chess.Board, move: chess.Move) -> tuple[bool, str]:
    """Heuristic tag for human-like candidate moves (captures, checks, development, center)."""
    if board.is_castling(move):
        return True, "Natural castling move"
    if board.gives_check(move):
        return True, "Forcing check"
    if board.is_capture(move):
        return True, "Natural tactical capture"
    piece = board.piece_at(move.from_square)
    to_file = chess.square_file(move.to_square)
    to_rank = chess.square_rank(move.to_square)
    if piece and piece.piece_type in (chess.KNIGHT, chess.BISHOP):
        home_rank = 0 if board.turn == chess.WHITE else 7
        if chess.square_rank(move.from_square) == home_rank:
            return True, "Natural piece development"
    if piece and piece.piece_type == chess.PAWN and to_file in (2, 3, 4, 5) and to_rank in (3, 4):
        return True, "Central space / pawn break"
    return False, "Solid positional candidate"


def _explain_move_outcome(
    board: chess.Board,
    ranked: RankedMove,
    best: RankedMove,
    is_best: bool = False,
) -> str:
    """Generate a concise centipawn swing + tactical explanation."""
    if is_best:
        if ranked.mate_pov is not None and ranked.mate_pov > 0:
            return f"Forces checkmate in {ranked.mate_pov}"
        if board.is_capture(chess.Move.from_uci(ranked.uci)):
            captured = board.piece_at(chess.Move.from_uci(ranked.uci).to_square)
            if captured:
                return f"Top engine choice; captures {PIECE_NAMES[captured.piece_type]}"
        if board.gives_check(chess.Move.from_uci(ranked.uci)):
            return "Top engine choice; delivers strong check"
        return f"Optimal continuation ({ranked.eval_text})"

    delta_cp = ranked.cp_pov - best.cp_pov
    delta_pawns = delta_cp / 100.0
    delta_str = f"{delta_pawns:+.2f}"

    if ranked.mate_pov is not None and ranked.mate_pov < 0:
        return f"Allows forced mate in {abs(ranked.mate_pov)}"

    if best.mate_pov is not None and best.mate_pov > 0 and ranked.mate_pov is None:
        return f"Misses forced mate in {best.mate_pov}"

    move = chess.Move.from_uci(ranked.uci)
    after = board.copy(stack=False)
    after.push(move)
    us = board.turn
    them = not us

    # Check if the moved piece lands on an undefended or losing square
    moved_piece = after.piece_at(move.to_square)
    if moved_piece:
        attackers = after.attackers(them, move.to_square)
        defenders = after.attackers(us, move.to_square)
        if attackers:
            min_attacker_val = min(
                PIECE_VALUES[after.piece_at(sq).piece_type]
                for sq in attackers
                if after.piece_at(sq) is not None
            )
            moved_val = PIECE_VALUES[moved_piece.piece_type]
            if not defenders:
                return f"Drops {delta_pawns:.2f}; hangs {PIECE_NAMES[moved_piece.piece_type]}"
            if min_attacker_val < moved_val:
                return (
                    f"Drops {delta_pawns:.2f}; places {PIECE_NAMES[moved_piece.piece_type]} "
                    f"under attack"
                )

    # Check if opponent's first PV reply captures a high-value piece
    if len(ranked.pv_uci) >= 2:
        try:
            opp_move = chess.Move.from_uci(ranked.pv_uci[1])
            if after.is_capture(opp_move):
                victim = after.piece_at(opp_move.to_square)
                if victim and victim.color == us and PIECE_VALUES[victim.piece_type] >= 3:
                    return (
                        f"Drops {delta_pawns:.2f}; loses {PIECE_NAMES[victim.piece_type]} "
                        f"to {ranked.pv_san[1] if len(ranked.pv_san) > 1 else opp_move.uci()}"
                    )
        except ValueError:
            pass

    if delta_cp <= -300:
        return f"Blunder ({delta_str}); severe material or tactical collapse"
    if delta_cp <= -120:
        return f"Mistake ({delta_str}); concedes significant advantage"
    if delta_cp <= -50:
        return f"Inaccuracy ({delta_str}); loses initiative"
    return f"Playable alternative ({delta_str} vs best)"


class StockfishManager:
    """Thread-safe Stockfish engine lifecycle and analysis manager."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._engine: chess.engine.SimpleEngine | None = None
        self._engine_path: Path | None = find_existing_stockfish()

    def get_status(self) -> dict[str, Any]:
        with self._lock:
            exists = self._engine_path is not None and self._engine_path.is_file()
            return {
                "available": exists,
                "path": str(self._engine_path) if self._engine_path else None,
                "running": self._engine is not None,
            }

    def set_path(self, new_path: str) -> dict[str, Any]:
        candidate = Path(new_path).expanduser().resolve()
        if not candidate.is_file():
            raise FileNotFoundError(f"Stockfish binary not found at: {candidate}")
        with self._lock:
            self._close_locked()
            self._engine_path = candidate
            self._ensure_started_locked()
        return self.get_status()

    def ensure_installed_sync(self) -> Path:
        if self._engine_path and self._engine_path.is_file():
            return self._engine_path
        path = download_stockfish(force=False)
        self._engine_path = path
        return path

    def _close_locked(self) -> None:
        if self._engine is not None:
            try:
                self._engine.quit()
            except Exception:
                pass
            self._engine = None

    def _ensure_started_locked(self) -> chess.engine.SimpleEngine:
        if self._engine is not None:
            try:
                # Verify process is still alive
                if self._engine.id is not None:
                    return self._engine
            except Exception:
                self._close_locked()

        path = self.ensure_installed_sync()
        popen_kwargs: dict[str, Any] = {}
        if os.name == "nt":
            startupinfo = subprocess.STARTUPINFO()
            startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            startupinfo.wShowWindow = 0
            popen_kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
            popen_kwargs["startupinfo"] = startupinfo
        engine = chess.engine.SimpleEngine.popen_uci(str(path), **popen_kwargs)
        try:
            engine.configure({"Threads": 1, "Hash": 64})
        except Exception:
            pass
        self._engine = engine
        return engine

    def shutdown(self) -> None:
        with self._lock:
            self._close_locked()

    def _play_humanized_move_locked(
        self, engine: chess.engine.SimpleEngine, board: chess.Board, elo: int
    ) -> chess.Move | None:
        """Emulate 800-1499 Elo realistically via MultiPV softmax + blunder sampling."""
        legal_moves = list(board.legal_moves)
        if not legal_moves:
            return None
        if len(legal_moves) == 1:
            return legal_moves[0]

        try:
            engine.configure({"UCI_LimitStrength": False, "Skill Level": 20})
        except Exception:
            pass

        infos = engine.analyse(
            board,
            chess.engine.Limit(depth=3, time=0.14),
            multipv=len(legal_moves),
        )
        if not isinstance(infos, list):
            infos = [infos]

        scored: list[tuple[int, int | None, chess.Move]] = []
        seen: set[str] = set()
        for info in infos:
            pv = info.get("pv")
            score = info.get("score")
            if not pv or score is None:
                continue
            mv = pv[0]
            if mv not in board.legal_moves or mv.uci() in seen:
                continue
            seen.add(mv.uci())
            cp_pov, mate_pov = _pov_to_cp_and_mate(score, board.turn)
            scored.append((cp_pov, mate_pov, mv))

        if not scored:
            return random.choice(legal_moves)

        scored.sort(key=lambda item: item[0], reverse=True)
        best_cp, best_mate, best_mv = scored[0]

        t = max(0.0, min(1.0, (1500 - elo) / 700.0))

        # Spot obvious mate-in-1 most of the time, but beginners occasionally miss it
        if best_mate == 1 and random.random() < (1.0 - 0.35 * t):
            return best_mv

        # Occasional natural beginner/intermediate blunder
        blunder_prob = 0.26 * (t ** 1.25)
        if random.random() < blunder_prob:
            blunder_pool = [
                mv
                for cp, mate, mv in scored
                if -650 <= (cp - best_cp) <= -140 and (mate is None or mate < -1)
            ]
            if not blunder_pool:
                blunder_pool = [
                    mv for cp, _, mv in scored if -800 <= (cp - best_cp) <= -80
                ]
            if blunder_pool:
                return random.choice(blunder_pool)

        # Softmax over non-catastrophic moves weighted by rating temperature
        temperature = 25.0 + 195.0 * (t ** 1.35)
        pool = [
            (cp, mv) for cp, _, mv in scored if (cp - best_cp) >= -(220 + 260 * t)
        ] or [(cp, mv) for cp, _, mv in scored[:3]]

        weights = [math.exp(max(-20.0, (cp - best_cp) / temperature)) for cp, _ in pool]
        return random.choices([mv for _, mv in pool], weights=weights, k=1)[0]

    def _play_move_sync(
        self, fen: str, elo: int = 1500, move_time_ms: int = 600
    ) -> dict[str, Any]:
        board = chess.Board(fen)
        if board.is_game_over():
            return {"game_over": True, "move": None}

        clamped_elo = max(800, min(3200, int(elo)))
        sec = max(0.1, min(5.0, move_time_ms / 1000.0))

        chosen_move: chess.Move | None = None
        with self._lock:
            engine = self._ensure_started_locked()
            try:
                if clamped_elo < 1500:
                    chosen_move = self._play_humanized_move_locked(engine, board, clamped_elo)
                elif clamped_elo <= 2850:
                    engine.configure(
                        {
                            "UCI_LimitStrength": True,
                            "UCI_Elo": clamped_elo,
                            "Skill Level": 20,
                        }
                    )
                    result = engine.play(
                        board, chess.engine.Limit(depth=12, time=min(sec, 0.35))
                    )
                    chosen_move = result.move
                else:
                    engine.configure({"UCI_LimitStrength": False, "Skill Level": 20})
                    result = engine.play(
                        board, chess.engine.Limit(depth=14, time=min(sec, 0.55))
                    )
                    chosen_move = result.move
            except chess.engine.EngineTerminatedError:
                self._close_locked()
                engine = self._ensure_started_locked()
                result = engine.play(board, chess.engine.Limit(time=sec))
                chosen_move = result.move

        if chosen_move is None:
            return {"game_over": True, "move": None}

        move = chosen_move
        san = board.san(move)
        board.push(move)
        return {
            "game_over": board.is_game_over(),
            "uci": move.uci(),
            "san": san,
            "from": chess.square_name(move.from_square),
            "to": chess.square_name(move.to_square),
            "promotion": chess.piece_symbol(move.promotion) if move.promotion else None,
            "fen": board.fen(),
        }

    def _analyze_side_locked(
        self,
        engine: chess.engine.SimpleEngine,
        board: chess.Board,
        depth: int,
        time_limit: float,
    ) -> dict[str, Any]:
        side_name = "white" if board.turn == chess.WHITE else "black"
        legal_moves = list(board.legal_moves)
        n_legal = len(legal_moves)

        if n_legal == 0:
            outcome = board.outcome()
            if board.is_checkmate():
                status = "checkmate"
                reason = f"{side_name.title()} is checkmated"
            elif board.is_stalemate():
                status = "stalemate"
                reason = "Stalemate — no legal moves"
            else:
                status = "draw"
                reason = outcome.termination.name.lower() if outcome else "Game over"
            return {
                "side": side_name,
                "available": False,
                "legal_moves_count": 0,
                "status": status,
                "reason": reason,
                "best": None,
                "predictable": None,
                "worst": None,
                "candidates": [],
                "all_moves": [],
            }

        # Reset full strength before analysis
        try:
            engine.configure({"UCI_LimitStrength": False, "Skill Level": 20})
        except Exception:
            pass

        # Two-stage hybrid analysis:
        # Stage 1: Rank all legal moves quickly at shallow depth (light CPU)
        # Stage 2: Deeply verify top 3 candidates at full depth so Best Move >= AI strength
        clamped_depth = max(8, min(16, depth))
        stage1_depth = min(8, clamped_depth)
        stage1_infos = engine.analyse(
            board,
            chess.engine.Limit(depth=stage1_depth, time=min(0.4, time_limit)),
            multipv=n_legal,
        )
        if not isinstance(stage1_infos, list):
            stage1_infos = [stage1_infos]

        entries_by_uci: dict[
            str, tuple[int, int | None, int, int | None, chess.Move, list[chess.Move]]
        ] = {}

        def ingest_infos(info_list: list[Any]) -> None:
            for info in info_list:
                pv = info.get("pv")
                score = info.get("score")
                if not pv or score is None:
                    continue
                mv = pv[0]
                if mv not in board.legal_moves:
                    continue
                cp_pov, mate_pov = _pov_to_cp_and_mate(score, board.turn)
                cp_white, mate_white = _pov_to_cp_and_mate(score, chess.WHITE)
                entries_by_uci[mv.uci()] = (
                    cp_pov,
                    mate_pov,
                    cp_white,
                    mate_white,
                    mv,
                    pv,
                )

        ingest_infos(stage1_infos)

        if clamped_depth > stage1_depth and n_legal >= 1:
            stage2_infos = engine.analyse(
                board,
                chess.engine.Limit(depth=clamped_depth, time=min(0.95, time_limit)),
                multipv=min(3, n_legal),
            )
            if not isinstance(stage2_infos, list):
                stage2_infos = [stage2_infos]
            ingest_infos(stage2_infos)

        # Ensure every legal move is represented even if engine exited early
        for mv in legal_moves:
            if mv.uci() not in entries_by_uci:
                entries_by_uci[mv.uci()] = (0, None, 0, None, mv, [mv])

        raw_entries = list(entries_by_uci.values())
        # Sort strictly best -> worst from this side's POV
        raw_entries.sort(key=lambda item: item[0], reverse=True)

        ranked_moves: list[RankedMove] = []
        for idx, (cp_pov, mate_pov, cp_white, mate_white, mv, pv) in enumerate(raw_entries, start=1):
            pv_san = _pv_to_san(board, pv, max_plies=8)
            ranked_moves.append(
                RankedMove(
                    rank=idx,
                    uci=mv.uci(),
                    san=board.san(mv),
                    from_sq=chess.square_name(mv.from_square),
                    to_sq=chess.square_name(mv.to_square),
                    cp_white=cp_white,
                    cp_pov=cp_pov,
                    mate_white=mate_white,
                    mate_pov=mate_pov,
                    eval_text=_format_score(cp_pov, mate_pov),
                    pv_uci=[m.uci() for m in pv[:8]],
                    pv_san=pv_san,
                )
            )

        best = ranked_moves[0]
        worst = ranked_moves[-1]

        # Select Predictable Human/Likely Move from top 2-3 candidates (distinct from #1 if possible)
        predictable = best
        predictable_note = "Only legal move"
        if len(ranked_moves) >= 2:
            top_pool = ranked_moves[1 : min(3, len(ranked_moves))]
            chosen = top_pool[0]
            _, tag = _is_natural_human_move(board, chess.Move.from_uci(chosen.uci))
            for cand in top_pool:
                is_nat, nat_tag = _is_natural_human_move(board, chess.Move.from_uci(cand.uci))
                if is_nat and (best.cp_pov - cand.cp_pov) <= 150:
                    chosen = cand
                    tag = nat_tag
                    break
            predictable = chosen
            delta = (predictable.cp_pov - best.cp_pov) / 100.0
            predictable_note = f"{tag} (Rank #{predictable.rank}, {delta:+.2f} vs best)"

        def serialize(rm: RankedMove, role_explanation: str) -> dict[str, Any]:
            return {
                "rank": rm.rank,
                "uci": rm.uci,
                "san": rm.san,
                "from": rm.from_sq,
                "to": rm.to_sq,
                "cp_white": rm.cp_white,
                "cp_pov": rm.cp_pov,
                "mate_white": rm.mate_white,
                "mate_pov": rm.mate_pov,
                "eval_text": rm.eval_text,
                "eval_white_text": _format_score(rm.cp_white, rm.mate_white),
                "pv_uci": rm.pv_uci,
                "pv_san": rm.pv_san,
                "explanation": role_explanation,
            }

        best_dict = serialize(best, _explain_move_outcome(board, best, best, is_best=True))
        pred_dict = serialize(predictable, predictable_note)
        worst_dict = serialize(
            worst,
            _explain_move_outcome(board, worst, best, is_best=(len(ranked_moves) == 1)),
        )

        candidates = [
            serialize(rm, _explain_move_outcome(board, rm, best, is_best=(rm.rank == 1)))
            for rm in ranked_moves[:3]
        ]

        all_moves = [
            {
                "rank": rm.rank,
                "uci": rm.uci,
                "san": rm.san,
                "eval_text": rm.eval_text,
                "cp_pov": rm.cp_pov,
                "delta_cp": rm.cp_pov - best.cp_pov,
            }
            for rm in ranked_moves
        ]

        return {
            "side": side_name,
            "available": True,
            "legal_moves_count": n_legal,
            "status": "ok",
            "reason": None,
            "best": best_dict,
            "predictable": pred_dict,
            "worst": worst_dict,
            "candidates": candidates,
            "all_moves": all_moves,
        }

    def _analyze_dual_coach_sync(
        self, fen: str, depth: int = 14, time_limit_per_side: float = 1.6
    ) -> dict[str, Any]:
        board = chess.Board(fen)
        active_side = "white" if board.turn == chess.WHITE else "black"

        # Prepare flipped-turn board for inactive side analysis
        flipped = board.copy(stack=False)
        flipped.turn = not board.turn
        # En passant target is invalid once turn bit is flipped
        flipped.ep_square = None

        with self._lock:
            engine = self._ensure_started_locked()
            try:
                active_res = self._analyze_side_locked(
                    engine, board, depth=depth, time_limit=time_limit_per_side
                )
            except chess.engine.EngineTerminatedError:
                self._close_locked()
                engine = self._ensure_started_locked()
                active_res = self._analyze_side_locked(
                    engine, board, depth=depth, time_limit=time_limit_per_side
                )

            # Inactive side can only be analyzed cleanly if active side isn't currently in check
            if board.is_check():
                inactive_side_name = "white" if flipped.turn == chess.WHITE else "black"
                inactive_res: dict[str, Any] = {
                    "side": inactive_side_name,
                    "available": False,
                    "legal_moves_count": 0,
                    "status": "opponent_delivering_check",
                    "reason": (
                        f"{active_side.title()} is currently in check — "
                        f"opponent's king-capture threats are active; resolve check first."
                    ),
                    "best": None,
                    "predictable": None,
                    "worst": None,
                    "candidates": [],
                    "all_moves": [],
                }
            elif not flipped.is_valid():
                inactive_side_name = "white" if flipped.turn == chess.WHITE else "black"
                inactive_res = {
                    "side": inactive_side_name,
                    "available": False,
                    "legal_moves_count": 0,
                    "status": "invalid_flipped_position",
                    "reason": "Flipped-turn position is illegal for engine evaluation.",
                    "best": None,
                    "predictable": None,
                    "worst": None,
                    "candidates": [],
                    "all_moves": [],
                }
            else:
                inactive_res = self._analyze_side_locked(
                    engine,
                    flipped,
                    depth=min(12, depth),
                    time_limit=min(0.7, time_limit_per_side),
                )

        white_res = active_res if active_side == "white" else inactive_res
        black_res = active_res if active_side == "black" else inactive_res

        # Live eval bar always comes from the true active-side evaluation in White's perspective
        eval_cp_white = 0
        eval_mate_white: int | None = None
        eval_text = "0.00"
        if active_res.get("best"):
            eval_cp_white = active_res["best"]["cp_white"]
            eval_mate_white = active_res["best"]["mate_white"]
            eval_text = _format_score(eval_cp_white, eval_mate_white)
        elif board.is_checkmate():
            eval_mate_white = -1 if board.turn == chess.WHITE else 1
            eval_cp_white = -100000 if board.turn == chess.WHITE else 100000
            eval_text = "0-1" if board.turn == chess.WHITE else "1-0"

        return {
            "fen": board.fen(),
            "flipped_fen": flipped.fen(),
            "active_side": active_side,
            "depth": max(8, min(16, depth)),
            "in_check": board.is_check(),
            "game_over": board.is_game_over(),
            "eval": {
                "cp_white": eval_cp_white,
                "mate_white": eval_mate_white,
                "text": eval_text,
            },
            "white": white_res,
            "black": black_res,
        }

    def _review_game_sync(
        self, moves: list[str], initial_fen: str | None = None
    ) -> dict[str, Any]:
        board = chess.Board(initial_fen) if initial_fen else chess.Board()
        parsed_moves: list[chess.Move] = []
        for raw in moves[:240]:
            try:
                mv = chess.Move.from_uci(raw.strip())
            except ValueError:
                try:
                    mv = board.parse_san(raw.strip())
                except ValueError:
                    break
            if mv not in board.legal_moves:
                break
            parsed_moves.append(mv)
            board.push(mv)

        # Replay from start with light Stockfish review
        board = chess.Board(initial_fen) if initial_fen else chess.Board()
        total_plies = len(parsed_moves)
        per_ply_time = 0.08 if total_plies > 70 else 0.12

        plies_out: list[dict[str, Any]] = []
        stats: dict[str, dict[str, Any]] = {
            "white": {
                "best": 0,
                "excellent": 0,
                "good": 0,
                "inaccuracy": 0,
                "mistake": 0,
                "blunder": 0,
                "cpl_list": [],
            },
            "black": {
                "best": 0,
                "excellent": 0,
                "good": 0,
                "inaccuracy": 0,
                "mistake": 0,
                "blunder": 0,
                "cpl_list": [],
            },
        }

        with self._lock:
            engine = self._ensure_started_locked()
            try:
                engine.configure({"UCI_LimitStrength": False, "Skill Level": 20})
            except Exception:
                pass

            for idx, mv in enumerate(parsed_moves):
                mover = board.turn
                side_name = "white" if mover == chess.WHITE else "black"
                fen_before = board.fen()
                n_legal = board.legal_moves.count()

                infos = engine.analyse(
                    board,
                    chess.engine.Limit(depth=10, time=per_ply_time),
                    multipv=min(3, max(1, n_legal)),
                )
                if not isinstance(infos, list):
                    infos = [infos]

                top_lines: list[RankedMove] = []
                seen_uci: set[str] = set()
                for rank_idx, info in enumerate(infos, start=1):
                    pv = info.get("pv")
                    score = info.get("score")
                    if not pv or score is None:
                        continue
                    cand = pv[0]
                    if cand not in board.legal_moves or cand.uci() in seen_uci:
                        continue
                    seen_uci.add(cand.uci())
                    cp_pov, mate_pov = _pov_to_cp_and_mate(score, mover)
                    cp_w, mate_w = _pov_to_cp_and_mate(score, chess.WHITE)
                    top_lines.append(
                        RankedMove(
                            rank=rank_idx,
                            uci=cand.uci(),
                            san=board.san(cand),
                            from_sq=chess.square_name(cand.from_square),
                            to_sq=chess.square_name(cand.to_square),
                            cp_white=cp_w,
                            cp_pov=cp_pov,
                            mate_white=mate_w,
                            mate_pov=mate_pov,
                            eval_text=_format_score(cp_w, mate_w),
                            pv_uci=[m.uci() for m in pv[:6]],
                            pv_san=_pv_to_san(board, pv, max_plies=6),
                        )
                    )

                best_rm = top_lines[0] if top_lines else RankedMove(
                    rank=1,
                    uci=mv.uci(),
                    san=board.san(mv),
                    from_sq=chess.square_name(mv.from_square),
                    to_sq=chess.square_name(mv.to_square),
                    cp_white=0,
                    cp_pov=0,
                    mate_white=None,
                    mate_pov=None,
                    eval_text="0.00",
                    pv_uci=[mv.uci()],
                    pv_san=[board.san(mv)],
                )

                played_san = board.san(mv)
                played_uci = mv.uci()

                # Evaluate actual played move
                matched_top = next((rm for rm in top_lines if rm.uci == played_uci), None)
                board.push(mv)
                fen_after = board.fen()

                if matched_top is not None:
                    played_cp_pov = matched_top.cp_pov
                    played_mate_pov = matched_top.mate_pov
                    played_cp_w = matched_top.cp_white
                    played_mate_w = matched_top.mate_white
                    played_pv_uci = matched_top.pv_uci
                    played_pv_san = matched_top.pv_san
                elif board.is_checkmate():
                    played_cp_pov = 100000
                    played_mate_pov = 1
                    played_cp_w = 100000 if mover == chess.WHITE else -100000
                    played_mate_w = 1 if mover == chess.WHITE else -1
                    played_pv_uci = [played_uci]
                    played_pv_san = [played_san]
                elif board.is_stalemate() or board.is_insufficient_material():
                    played_cp_pov = 0
                    played_mate_pov = None
                    played_cp_w = 0
                    played_mate_w = None
                    played_pv_uci = [played_uci]
                    played_pv_san = [played_san]
                else:
                    after_info = engine.analyse(
                        board,
                        chess.engine.Limit(depth=9, time=min(0.08, per_ply_time)),
                        multipv=1,
                    )
                    if isinstance(after_info, list):
                        after_info = after_info[0]
                    after_score = after_info.get("score")
                    if after_score is not None:
                        played_cp_pov, played_mate_pov = _pov_to_cp_and_mate(after_score, mover)
                        played_cp_w, played_mate_w = _pov_to_cp_and_mate(after_score, chess.WHITE)
                    else:
                        played_cp_pov, played_mate_pov = best_rm.cp_pov, None
                        played_cp_w, played_mate_w = best_rm.cp_white, None
                    after_pv = after_info.get("pv", [])
                    played_pv_uci = [played_uci] + [m.uci() for m in after_pv[:5]]
                    played_pv_san = [played_san] + _pv_to_san(board, after_pv, max_plies=5)

                raw_loss = max(0, best_rm.cp_pov - played_cp_pov)
                # Treat missed mate vs won position cleanly
                if played_uci == best_rm.uci or raw_loss <= 15:
                    classification = "best"
                elif raw_loss <= 45:
                    classification = "excellent"
                elif raw_loss <= 100:
                    classification = "good"
                elif raw_loss <= 180:
                    classification = "inaccuracy"
                elif raw_loss <= 320:
                    classification = "mistake"
                else:
                    classification = "blunder"

                stats[side_name][classification] += 1
                stats[side_name]["cpl_list"].append(min(1000, raw_loss))

                # Build move explanation using pre-move board
                board_before = chess.Board(fen_before)
                played_rm = RankedMove(
                    rank=matched_top.rank if matched_top else 4,
                    uci=played_uci,
                    san=played_san,
                    from_sq=chess.square_name(mv.from_square),
                    to_sq=chess.square_name(mv.to_square),
                    cp_white=played_cp_w,
                    cp_pov=played_cp_pov,
                    mate_white=played_mate_w,
                    mate_pov=played_mate_pov,
                    eval_text=_format_score(played_cp_w, played_mate_w),
                    pv_uci=played_pv_uci,
                    pv_san=played_pv_san,
                )
                if classification == "best":
                    pov_eval = _format_score(played_cp_pov, played_mate_pov)
                    explanation = f"Best move ({pov_eval} for {side_name.title()})."
                elif classification in ("excellent", "good"):
                    diff = (played_cp_pov - best_rm.cp_pov) / 100.0
                    explanation = (
                        f"Solid {classification} ({diff:+.2f} vs best {best_rm.san})."
                    )
                else:
                    explanation = _explain_move_outcome(
                        board_before, played_rm, best_rm, is_best=False
                    )

                alternatives = [
                    {
                        "rank": rm.rank,
                        "san": rm.san,
                        "uci": rm.uci,
                        "from": rm.from_sq,
                        "to": rm.to_sq,
                        "eval_text": rm.eval_text,
                        "pv_san": rm.pv_san,
                    }
                    for rm in top_lines
                    if rm.uci != played_uci
                ][:3]

                plies_out.append(
                    {
                        "ply": idx + 1,
                        "move_number": (idx // 2) + 1,
                        "side": side_name,
                        "san": played_san,
                        "uci": played_uci,
                        "from": chess.square_name(mv.from_square),
                        "to": chess.square_name(mv.to_square),
                        "fen_before": fen_before,
                        "fen_after": fen_after,
                        "classification": classification,
                        "cp_loss": raw_loss,
                        "eval_cp_white": played_cp_w,
                        "eval_mate_white": played_mate_w,
                        "eval_text": _format_score(played_cp_w, played_mate_w),
                        "best": {
                            "san": best_rm.san,
                            "uci": best_rm.uci,
                            "from": best_rm.from_sq,
                            "to": best_rm.to_sq,
                            "eval_text": best_rm.eval_text,
                            "pv_san": best_rm.pv_san,
                        },
                        "alternatives": alternatives,
                        "explanation": explanation,
                    }
                )

        def summarize_side(s_key: str) -> dict[str, Any]:
            s = stats[s_key]
            cpls = s["cpl_list"]
            if cpls:
                avg_cpl = sum(cpls) / len(cpls)
                acc = max(0.0, min(99.9, 103.1668 * math.exp(-0.04354 * (avg_cpl / 10.0)) - 3.1669))
            else:
                avg_cpl = 0.0
                acc = 100.0
            return {
                "accuracy": round(acc, 1),
                "avg_cpl": round(avg_cpl, 1),
                "total_moves": len(cpls),
                "best": s["best"],
                "excellent": s["excellent"],
                "good": s["good"],
                "inaccuracy": s["inaccuracy"],
                "mistake": s["mistake"],
                "blunder": s["blunder"],
            }

        return {
            "summary": {
                "white": summarize_side("white"),
                "black": summarize_side("black"),
            },
            "plies": plies_out,
        }

    async def play_move(self, fen: str, elo: int = 1500, move_time_ms: int = 600) -> dict[str, Any]:
        return await asyncio.to_thread(self._play_move_sync, fen, elo, move_time_ms)

    async def analyze_dual_coach(
        self, fen: str, depth: int = 14, time_limit_per_side: float = 1.6
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            self._analyze_dual_coach_sync, fen, depth, time_limit_per_side
        )

    async def review_game(
        self, moves: list[str], initial_fen: str | None = None
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._review_game_sync, moves, initial_fen)


engine_manager = StockfishManager()
