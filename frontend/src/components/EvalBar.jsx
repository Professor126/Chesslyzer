import React from 'react'

export default function EvalBar({ evalData, orientation = 'white' }) {
  const cp = evalData?.cp_white ?? 0
  const mate = evalData?.mate_white ?? null
  const text = evalData?.text ?? '0.00'

  // Logistic curve converting centipawns to White percentage [4%, 96%]
  let whitePct = 50
  if (mate !== null) {
    whitePct = mate > 0 ? 98 : 2
  } else {
    const winProb = 1 / (1 + Math.exp(-0.004 * cp))
    whitePct = Math.max(4, Math.min(96, winProb * 100))
  }

  const whiteOnBottom = orientation === 'white'
  const whiteAdvantage = mate !== null ? mate > 0 : cp >= 0

  return (
    <div
      className="relative flex h-full w-7 shrink-0 flex-col overflow-hidden rounded-lg border border-white/10 bg-[#1a1e26] select-none"
      title={`Evaluation: ${text}`}
    >
      {/* Background is dark side; animated fill represents White */}
      <div className="relative h-full w-full bg-[#1a1d24]">
        <div
          className="absolute left-0 right-0 bg-[#e6eaf0] transition-all duration-300 ease-out"
          style={{
            height: `${whitePct}%`,
            bottom: whiteOnBottom ? 0 : 'auto',
            top: whiteOnBottom ? 'auto' : 0,
          }}
        />
      </div>

      {/* Eval readout positioned inside the winning/larger side */}
      <span
        className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[10px] font-bold tracking-tight ${
          whiteAdvantage
            ? whiteOnBottom
              ? 'bottom-1.5 text-zinc-900'
              : 'top-1.5 text-zinc-900'
            : whiteOnBottom
              ? 'top-1.5 text-zinc-200'
              : 'bottom-1.5 text-zinc-200'
        }`}
      >
        {text}
      </span>
    </div>
  )
}
