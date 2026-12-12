import React from 'react'

const PROMO_PIECES = [
  { type: 'q', label: 'Queen', glyphW: '♕', glyphB: '♛' },
  { type: 'r', label: 'Rook', glyphW: '♖', glyphB: '♜' },
  { type: 'b', label: 'Bishop', glyphW: '♗', glyphB: '♝' },
  { type: 'n', label: 'Knight', glyphW: '♘', glyphB: '♞' },
]

export default function PromotionModal({ color = 'w', onSelect, onCancel }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="rounded-2xl border border-white/15 bg-[#141820] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 text-center text-xs font-semibold tracking-wider text-zinc-300 uppercase">
          Promote Pawn
        </div>
        <div className="grid grid-cols-4 gap-2">
          {PROMO_PIECES.map((p) => (
            <button
              key={p.type}
              type="button"
              onClick={() => onSelect(p.type)}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#1b212c] transition hover:border-emerald-400/50 hover:bg-emerald-500/15"
            >
              <span className="text-3xl leading-none text-white">
                {color === 'w' ? p.glyphW : p.glyphB}
              </span>
              <span className="mt-1 text-[10px] text-zinc-400">{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
