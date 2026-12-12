import React, { useEffect, useState } from 'react'
import { SparePiece } from 'react-chessboard'
import {
  Check,
  Copy,
  Eraser,
  MousePointer,
  Play,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react'

const WHITE_SPARES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP']
const BLACK_SPARES = ['bK', 'bQ', 'bR', 'bB', 'bN', 'bP']

const PIECE_LABELS = {
  wK: 'White King',
  wQ: 'White Queen',
  wR: 'White Rook',
  wB: 'White Bishop',
  wN: 'White Knight',
  wP: 'White Pawn',
  bK: 'Black King',
  bQ: 'Black Queen',
  bR: 'Black Rook',
  bB: 'Black Bishop',
  bN: 'Black Knight',
  bP: 'Black Pawn',
}

export function BoardEditorLeft({
  isEditingBoard,
  onToggleEditMode,
  onClearBoard,
  onResetBoard,
  editorTurn,
  onEditorTurnChange,
  editorCastling,
  onEditorCastlingChange,
  onApplyEditorToPlay,
  editorBrush,
  onEditorBrushChange,
  editorSelectedSquare,
  hasSelectedPiece,
  onDeleteSelected,
  panelStyle,
}) {
  const [msg, setMsg] = useState(null)

  const toggleCastle = (flag) => {
    const order = ['K', 'Q', 'k', 'q']
    const set = new Set(editorCastling === '-' ? [] : editorCastling.split(''))
    if (set.has(flag)) set.delete(flag)
    else set.add(flag)
    const next = order.filter((c) => set.has(c)).join('') || '-'
    onEditorCastlingChange(next)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">Sandbox & Board Editor</h2>
            <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
              {isEditingBoard
                ? 'Click a piece below then click squares to add, drag pieces, or click a square and press Delete.'
                : 'Play legal moves for both sides freely, or switch to Edit Pieces.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMsg(null)
            onToggleEditMode(!isEditingBoard)
          }}
          className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
            isEditingBoard
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10'
          }`}
        >
          {isEditingBoard ? (
            <>
              <Play className="h-3.5 w-3.5" />
              Switch to Play Moves
            </>
          ) : (
            <>
              <Sliders className="h-3.5 w-3.5" />
              Edit Pieces on Board
            </>
          )}
        </button>

        {isEditingBoard && (
          <div className="mt-3 space-y-3 border-t border-white/8 pt-3">
            {/* Edit Tool Bar: Select/Move, Click-to-Delete brush, and Delete Selected button */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onEditorBrushChange(null)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  editorBrush === null
                    ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
                title="Click a square to select or move pieces"
              >
                <MousePointer className="h-3.5 w-3.5" />
                Select
              </button>
              <button
                type="button"
                onClick={() =>
                  onEditorBrushChange(editorBrush === 'delete' ? null : 'delete')
                }
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  editorBrush === 'delete'
                    ? 'border-rose-500/60 bg-rose-500/25 text-rose-200'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
                title="Click any piece on the board to delete it immediately"
              >
                <Eraser className="h-3.5 w-3.5" />
                Delete Mode
              </button>
              <button
                type="button"
                disabled={!hasSelectedPiece}
                onClick={onDeleteSelected}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                  hasSelectedPiece
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'cursor-not-allowed border-white/8 bg-white/[0.03] text-zinc-600'
                }`}
                title="Delete selected piece (or press Delete / Backspace on keyboard)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {hasSelectedPiece ? `Del (${editorSelectedSquare})` : 'Delete'}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Click or Drag Pieces to Add
                </span>
                {editorBrush && editorBrush !== 'delete' && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                    Adding {PIECE_LABELS[editorBrush] || editorBrush}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-white/8 bg-black/30 p-2">
                {[...WHITE_SPARES, ...BLACK_SPARES].map((p) => {
                  const active = editorBrush === p
                  return (
                    <div
                      key={p}
                      role="button"
                      tabIndex={0}
                      title={`Click or drag to add ${PIECE_LABELS[p]}`}
                      onClick={() => onEditorBrushChange(active ? null : p)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onEditorBrushChange(active ? null : p)
                        }
                      }}
                      className={`flex aspect-square cursor-pointer items-center justify-center rounded-lg p-1 transition ${
                        active
                          ? 'bg-emerald-500/25 ring-2 ring-emerald-400'
                          : 'bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <SparePiece pieceType={p} />
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-400">Turn:</span>
                <button
                  type="button"
                  onClick={() => onEditorTurnChange('w')}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    editorTurn === 'w'
                      ? 'bg-zinc-100 text-zinc-900'
                      : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  White
                </button>
                <button
                  type="button"
                  onClick={() => onEditorTurnChange('b')}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    editorTurn === 'b'
                      ? 'bg-zinc-700 text-white ring-1 ring-white/25'
                      : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Black
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="mr-1 text-[11px] text-zinc-400">Castle:</span>
                {['K', 'Q', 'k', 'q'].map((flag) => {
                  const active = editorCastling.includes(flag)
                  return (
                    <button
                      key={flag}
                      type="button"
                      onClick={() => toggleCastle(flag)}
                      className={`h-6 w-6 rounded font-mono text-xs font-semibold transition ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                          : 'bg-white/5 text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {flag}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onClearBoard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>
              <button
                type="button"
                onClick={onResetBoard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Start Pos
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = onApplyEditorToPlay()
                  if (!res.ok) setMsg({ type: 'error', text: res.error })
                }}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5" />
                Apply
              </button>
            </div>
          </div>
        )}

        {msg && (
          <div
            className={`mt-2.5 rounded-lg border px-3 py-1.5 text-xs ${
              msg.type === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {msg.text}
          </div>
        )}
      </div>
    </div>
  )
}

export function SandboxFenPgnRight({ fen, pgn, onLoadFen, onLoadPgn, panelStyle }) {
  const [fenInput, setFenInput] = useState(fen)
  const [pgnInput, setPgnInput] = useState(pgn)
  const [copiedKey, setCopiedKey] = useState(null)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    setFenInput(fen)
  }, [fen])

  useEffect(() => {
    setPgnInput(pgn)
  }, [pgn])

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 1500)
    } catch {
      // ignore
    }
  }

  const handleLoadFen = () => {
    const res = onLoadFen(fenInput.trim())
    if (!res.ok) {
      setMsg({ type: 'error', text: res.error || 'Invalid FEN string' })
    } else {
      setMsg({ type: 'ok', text: 'FEN loaded onto board' })
      setTimeout(() => setMsg(null), 1800)
    }
  }

  const handleLoadPgn = () => {
    const res = onLoadPgn(pgnInput.trim())
    if (!res.ok) {
      setMsg({ type: 'error', text: res.error || 'Invalid PGN' })
    } else {
      setMsg({ type: 'ok', text: 'PGN imported' })
      setTimeout(() => setMsg(null), 1800)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-200">FEN</span>
          <button
            type="button"
            onClick={() => copyText('fen', fen)}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
          >
            {copiedKey === 'fen' ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy FEN
              </>
            )}
          </button>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={fenInput}
            onChange={(e) => setFenInput(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-500/50"
            placeholder="Paste FEN..."
          />
          <button
            type="button"
            onClick={handleLoadFen}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
          >
            <Upload className="h-3.5 w-3.5" />
            Load
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-200">PGN</span>
          <button
            type="button"
            onClick={() => copyText('pgn', pgn)}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
          >
            {copiedKey === 'pgn' ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy PGN
              </>
            )}
          </button>
        </div>
        <textarea
          rows={3}
          value={pgnInput}
          onChange={(e) => setPgnInput(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-black/35 px-2.5 py-2 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-500/50"
          placeholder="1. e4 e5 2. Nf3 Nc6 ..."
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          {msg ? (
            <span
              className={`text-[11px] ${
                msg.type === 'error' ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {msg.text}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={handleLoadPgn}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
          >
            <Upload className="h-3.5 w-3.5" />
            Import PGN
          </button>
        </div>
      </div>
    </div>
  )
}
