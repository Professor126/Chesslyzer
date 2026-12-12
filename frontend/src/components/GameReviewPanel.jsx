import React, { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Flame,
  Sparkles,
  Target,
} from 'lucide-react'

const CLASS_STYLE = {
  best: {
    label: 'Best',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    dot: '#10b981',
  },
  excellent: {
    label: 'Excellent',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    dot: '#14b8a6',
  },
  good: {
    label: 'Good',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    dot: '#38bdf8',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    dot: '#f59e0b',
  },
  mistake: {
    label: 'Mistake',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    dot: '#f97316',
  },
  blunder: {
    label: 'Blunder',
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    dot: '#ef4444',
  },
}

function AccuracyCard({ title, sideName, summary, isYou }) {
  if (!summary) return null
  return (
    <div
      className={`rounded-xl border p-2.5 ${
        isYou ? 'border-emerald-500/35 bg-emerald-950/20' : 'border-white/10 bg-black/25'
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            {title}
          </div>
          <div className="text-xs font-bold text-white capitalize">{sideName}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg font-extrabold text-white">
            {summary.accuracy}%
          </div>
          <div className="text-[10px] text-zinc-400">Accuracy</div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1 text-center font-mono text-[10px]">
        <div className="rounded bg-emerald-500/10 px-1 py-1 text-emerald-300">
          <div className="font-bold">{summary.best}</div>
          <div className="opacity-75">Best</div>
        </div>
        <div className="rounded bg-amber-500/10 px-1 py-1 text-amber-300">
          <div className="font-bold">{summary.inaccuracy}</div>
          <div className="opacity-75">Inacc</div>
        </div>
        <div className="rounded bg-orange-500/10 px-1 py-1 text-orange-300">
          <div className="font-bold">{summary.mistake}</div>
          <div className="opacity-75">Mist</div>
        </div>
        <div className="rounded bg-rose-500/10 px-1 py-1 text-rose-300">
          <div className="font-bold">{summary.blunder}</div>
          <div className="opacity-75">Blund</div>
        </div>
      </div>
    </div>
  )
}

export default function GameReviewPanel({
  review,
  loading,
  error,
  yourRole,
  selectedPly,
  onSelectPly,
  onAnalyze,
  onOpenInAnalyzer,
  panelStyle,
}) {
  const [tab, setTab] = useState('recap') // 'recap' | 'all'

  const plies = review?.plies || []
  const currentPly = selectedPly > 0 && selectedPly <= plies.length ? plies[selectedPly - 1] : null

  const keyMoments = useMemo(() => {
    return plies.filter(
      (p) =>
        p.classification === 'blunder' ||
        p.classification === 'mistake' ||
        p.classification === 'inaccuracy'
    )
  }, [plies])

  // Build SVG evaluation graph points
  const graphPoints = useMemo(() => {
    if (!plies.length) return []
    return plies.map((p, idx) => {
      const clamped = Math.max(-800, Math.min(800, p.eval_cp_white ?? 0))
      const y = 50 - (clamped / 800) * 44 // 6..94
      const x = plies.length === 1 ? 50 : (idx / (plies.length - 1)) * 100
      return { x, y, ply: p.ply, cls: p.classification }
    })
  }, [plies])

  const pathD = useMemo(() => {
    if (!graphPoints.length) return ''
    return graphPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
      .join(' ')
  }, [graphPoints])

  if (loading) {
    return (
      <div
        className="rounded-xl border border-white/10 p-4 text-center"
        style={panelStyle}
      >
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Activity className="h-4 w-4 animate-spin" />
          Analyzing your match moves & blunders…
        </div>
        <p className="mt-1 text-[11px] text-zinc-400">
          Computing accuracy, blunders, best moves, and alternatives for both sides.
        </p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3.5 text-xs text-rose-200">
        <div>{error}</div>
        <button
          type="button"
          onClick={onAnalyze}
          className="mt-2 rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
        >
          Retry Match Review
        </button>
      </div>
    )
  }

  if (!review) {
    return (
      <div className="rounded-xl border border-white/10 p-4 text-center" style={panelStyle}>
        <button
          type="button"
          onClick={onAnalyze}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
        >
          <Sparkles className="h-4 w-4" />
          Analyze Finished Match
        </button>
      </div>
    )
  }

  const yourSummarySide = yourRole === 'black' ? 'black' : 'white'
  const oppSummarySide = yourSummarySide === 'white' ? 'black' : 'white'

  return (
    <div className="flex flex-col gap-3">
      {/* Accuracy Summary */}
      <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" />
            <h3 className="text-xs font-bold tracking-wide text-white uppercase">
              Post-Match Recap
            </h3>
          </div>
          {onOpenInAnalyzer && (
            <button
              type="button"
              onClick={() => onOpenInAnalyzer(selectedPly)}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Flame className="h-3 w-3" />
              Open in Analyzer
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <AccuracyCard
            title={yourRole === 'spectator' ? 'White' : 'Your Side'}
            sideName={yourSummarySide}
            summary={review.summary?.[yourSummarySide]}
            isYou={yourRole !== 'spectator'}
          />
          <AccuracyCard
            title={yourRole === 'spectator' ? 'Black' : 'Opponent'}
            sideName={oppSummarySide}
            summary={review.summary?.[oppSummarySide]}
            isYou={false}
          />
        </div>

        {/* Interactive Eval Graph */}
        {graphPoints.length > 0 && (
          <div className="mt-3 rounded-lg border border-white/8 bg-[#0e1014] p-2">
            <div className="mb-1 flex items-center justify-between text-[10px] text-zinc-400">
              <span>Match Advantage Graph</span>
              <span>Click any point to inspect</span>
            </div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-14 w-full">
              <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.15)" strokeWidth="0.8" />
              <path d={pathD} fill="none" stroke="#10b981" strokeWidth="1.6" />
              {graphPoints.map((pt) => {
                const isErr = pt.cls === 'blunder' || pt.cls === 'mistake'
                const isSelected = pt.ply === selectedPly
                if (!isErr && !isSelected) return null
                return (
                  <circle
                    key={pt.ply}
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 2.6 : 1.9}
                    fill={isSelected ? '#38bdf8' : CLASS_STYLE[pt.cls]?.dot || '#ef4444'}
                    className="cursor-pointer"
                    onClick={() => onSelectPly(pt.ply)}
                  />
                )
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Selected Ply Replay & Breakdown */}
      <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
        <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-2">
          <span className="text-[11px] font-semibold text-zinc-300">
            {currentPly
              ? `Move ${currentPly.move_number}${currentPly.side === 'white' ? '.' : '...'} ${currentPly.san}`
              : 'Starting Position'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectPly(0)}
              disabled={selectedPly <= 0}
              className="rounded border border-white/10 bg-white/5 p-1 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
              title="Start"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(Math.max(0, selectedPly - 1))}
              disabled={selectedPly <= 0}
              className="rounded border border-white/10 bg-white/5 p-1 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
              title="Previous Move"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(Math.min(plies.length, selectedPly + 1))}
              disabled={selectedPly >= plies.length}
              className="rounded border border-white/10 bg-white/5 p-1 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
              title="Next Move"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(plies.length)}
              disabled={selectedPly >= plies.length}
              className="rounded border border-white/10 bg-white/5 p-1 text-zinc-300 hover:bg-white/10 disabled:opacity-35"
              title="Final Position"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {currentPly ? (
          <div className="mt-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    CLASS_STYLE[currentPly.classification]?.badge || ''
                  }`}
                >
                  {CLASS_STYLE[currentPly.classification]?.label || currentPly.classification}
                </span>
                <span className="text-[11px] font-semibold text-zinc-300">
                  {yourRole === 'spectator'
                    ? `${currentPly.side === 'white' ? 'White' : 'Black'}`
                    : currentPly.side === yourRole
                      ? 'Your Move'
                      : "Opponent's Move"}
                </span>
              </div>
              <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-xs font-bold text-white">
                {currentPly.eval_text}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-zinc-200">{currentPly.explanation}</p>

            {/* Best & Alternative Moves */}
            <div className="space-y-1.5 rounded-lg border border-white/8 bg-black/25 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Best: <span className="font-mono">{currentPly.best?.san}</span>
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  {currentPly.best?.eval_text}
                </span>
              </div>
              {currentPly.best?.pv_san?.length > 1 && (
                <div className="truncate font-mono text-[10px] text-zinc-400">
                  Line: {currentPly.best.pv_san.join(' ')}
                </div>
              )}

              {currentPly.alternatives && currentPly.alternatives.length > 0 && (
                <div className="mt-1.5 border-t border-white/8 pt-1.5">
                  <div className="mb-1 text-[10px] font-semibold text-zinc-400 uppercase">
                    Alternative Best Moves
                  </div>
                  <div className="space-y-1">
                    {currentPly.alternatives.map((alt) => (
                      <div
                        key={alt.uci}
                        className="flex items-center justify-between gap-2 font-mono text-[11px]"
                      >
                        <span className="text-sky-300">
                          {alt.san}{' '}
                          <span className="text-zinc-500">
                            {alt.pv_san?.slice(1, 4).join(' ')}
                          </span>
                        </span>
                        <span className="shrink-0 text-zinc-300">{alt.eval_text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="py-3 text-center text-xs text-zinc-400">
            Click Next or any blunder below to inspect moves.
          </div>
        )}
      </div>

      {/* Blunders & Turning Points vs All Moves */}
      <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
        <div className="mb-2 flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 p-0.5">
          <button
            type="button"
            onClick={() => setTab('recap')}
            className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition ${
              tab === 'recap'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Blunders & Mistakes ({keyMoments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition ${
              tab === 'all'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Moves ({plies.length})
          </button>
        </div>

        {tab === 'recap' ? (
          keyMoments.length === 0 ? (
            <div className="py-3 text-center text-xs text-emerald-300">
              Clean game! Zero inaccuracies, mistakes, or blunders detected.
            </div>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {keyMoments.map((m) => {
                const who =
                  yourRole === 'spectator'
                    ? m.side
                    : m.side === yourRole
                      ? 'You'
                      : 'Opponent'
                return (
                  <button
                    key={m.ply}
                    type="button"
                    onClick={() => onSelectPly(m.ply)}
                    className={`w-full rounded-lg border p-2 text-left transition ${
                      selectedPly === m.ply
                        ? 'border-sky-400/60 bg-sky-500/10'
                        : 'border-white/8 bg-black/20 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                        <AlertTriangle
                          className="h-3.5 w-3.5"
                          style={{ color: CLASS_STYLE[m.classification]?.dot }}
                        />
                        {m.move_number}
                        {m.side === 'white' ? '.' : '...'} {m.san}
                        <span className="font-sans text-[10px] font-medium text-zinc-400">
                          ({who})
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-emerald-300">
                        Best: {m.best?.san}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-zinc-300">
                      {m.explanation}
                    </div>
                  </button>
                )
              })}
            </div>
          )
        ) : (
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1 font-mono text-xs">
            {plies.map((m) => (
              <button
                key={m.ply}
                type="button"
                onClick={() => onSelectPly(m.ply)}
                className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                  selectedPly === m.ply ? 'bg-sky-500/20 text-white' : 'hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CLASS_STYLE[m.classification]?.dot }}
                  />
                  <span className="text-zinc-400">
                    {m.move_number}
                    {m.side === 'white' ? '.' : '...'}
                  </span>
                  <span className="font-semibold text-zinc-100">{m.san}</span>
                </span>
                <span className="text-[11px] text-zinc-400">
                  {m.classification !== 'best' ? `Best: ${m.best?.san}` : m.eval_text}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
