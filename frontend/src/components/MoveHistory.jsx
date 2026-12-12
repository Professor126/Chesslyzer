import React from 'react'

export default function MoveHistory({ moves = [], viewIndex, onSelectIndex }) {
  const rows = []
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i],
      whiteIdx: i,
      black: moves[i + 1] || null,
      blackIdx: i + 1,
    })
  }

  return (
    <div className="rounded-xl border border-white/8 bg-[#12151a] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
          Move List
        </span>
        <span className="font-mono text-[11px] text-zinc-500">{moves.length} plies</span>
      </div>

      {rows.length === 0 ? (
        <div className="py-3 text-center text-xs text-zinc-500">No moves played yet</div>
      ) : (
        <div className="max-h-44 overflow-y-auto pr-1 font-mono text-xs">
          {rows.map((r) => (
            <div
              key={r.moveNumber}
              className="grid grid-cols-[2.2rem_1fr_1fr] items-center gap-1 rounded px-1 py-0.5 hover:bg-white/[0.02]"
            >
              <span className="text-zinc-500">{r.moveNumber}.</span>
              <button
                type="button"
                onClick={() => onSelectIndex && onSelectIndex(r.whiteIdx)}
                className={`rounded px-1.5 py-0.5 text-left transition ${
                  viewIndex === r.whiteIdx
                    ? 'bg-emerald-500/20 font-semibold text-emerald-300'
                    : 'text-zinc-200 hover:bg-white/5'
                }`}
              >
                {r.white.san}
              </button>
              {r.black ? (
                <button
                  type="button"
                  onClick={() => onSelectIndex && onSelectIndex(r.blackIdx)}
                  className={`rounded px-1.5 py-0.5 text-left transition ${
                    viewIndex === r.blackIdx
                      ? 'bg-emerald-500/20 font-semibold text-emerald-300'
                      : 'text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  {r.black.san}
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
