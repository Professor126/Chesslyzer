import React, { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  Flame,
  Layers,
  Sparkles,
  Users,
} from 'lucide-react'

function MoveCard({
  label,
  moveData,
  accentClass,
  badgeClass,
  icon: Icon,
  sideKey,
  onPreviewStart,
  onPreviewEnd,
  onApplyMove,
  isActiveSide,
  isPreviewLocked,
}) {
  if (!moveData) return null

  return (
    <div
      className={`rounded-xl border bg-black/25 p-2.5 transition-colors ${accentClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${badgeClass}`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </span>
          <span className="font-mono text-sm font-bold text-white">{moveData.san}</span>
          <span className="font-mono text-[10px] text-zinc-500">#{moveData.rank}</span>
        </div>
        <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-200">
          {moveData.eval_text}
        </span>
      </div>

      <p className="mt-1 text-[11px] leading-snug text-zinc-300">{moveData.explanation}</p>

      {moveData.pv_san && moveData.pv_san.length > 0 && (
        <div className="mt-1.5 truncate font-mono text-[10px] text-zinc-400">
          Line: {moveData.pv_san.slice(0, 6).join(' ')}
        </div>
      )}

      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onMouseEnter={() => onPreviewStart(moveData, sideKey, false)}
          onMouseLeave={onPreviewEnd}
          onClick={() => onPreviewStart(moveData, sideKey, !isPreviewLocked)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
            isPreviewLocked
              ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
              : 'border-white/10 bg-white/5 text-zinc-200 hover:border-sky-400/40 hover:bg-sky-500/15 hover:text-sky-200'
          }`}
        >
          <Eye className="h-3 w-3" />
          Preview
        </button>

        {isActiveSide && (
          <button
            type="button"
            onClick={() => onApplyMove(moveData)}
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
          >
            Play {moveData.san}
          </button>
        )}
      </div>
    </div>
  )
}

export function SideCoachColumn({
  roleTitle,
  sideLabel,
  sideKey,
  data,
  isActiveSide,
  onPreviewStart,
  onPreviewEnd,
  onApplyMove,
  lockedPreviewUci,
  panelStyle,
}) {
  const [showAll, setShowAll] = useState(false)

  return (
    <aside
      className="flex flex-col gap-2.5 rounded-xl border border-white/10 p-3"
      style={panelStyle}
    >
      <div className="flex items-center justify-between border-b border-white/8 pb-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-3 w-3 rounded-sm border ${
              sideKey === 'white'
                ? 'border-zinc-200 bg-zinc-100'
                : 'border-zinc-500 bg-zinc-900'
            }`}
          />
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
              {roleTitle}
            </div>
            <div className="text-xs font-bold tracking-wide text-white uppercase">
              {sideLabel}
            </div>
          </div>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
            isActiveSide
              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
              : 'bg-white/5 text-zinc-400 ring-1 ring-white/10'
          }`}
        >
          {isActiveSide ? 'Turn to Move' : 'Opponent Threats'}
        </span>
      </div>

      {!data || !data.available ? (
        <div className="rounded-lg border border-white/5 bg-black/20 p-3 text-xs text-zinc-400">
          {data?.reason || 'Waiting for AI Dual-Pass analysis...'}
        </div>
      ) : (
        <>
          <MoveCard
            label="Best"
            moveData={data.best}
            accentClass="border-emerald-500/30 hover:border-emerald-400/55"
            badgeClass="bg-emerald-500/15 text-emerald-300"
            icon={CheckCircle2}
            sideKey={sideKey}
            onPreviewStart={onPreviewStart}
            onPreviewEnd={onPreviewEnd}
            onApplyMove={onApplyMove}
            isActiveSide={isActiveSide}
            isPreviewLocked={lockedPreviewUci === `${sideKey}:${data.best?.uci}`}
          />

          <MoveCard
            label="Predictable"
            moveData={data.predictable}
            accentClass="border-amber-500/30 hover:border-amber-400/55"
            badgeClass="bg-amber-500/15 text-amber-300"
            icon={Sparkles}
            sideKey={sideKey}
            onPreviewStart={onPreviewStart}
            onPreviewEnd={onPreviewEnd}
            onApplyMove={onApplyMove}
            isActiveSide={isActiveSide}
            isPreviewLocked={lockedPreviewUci === `${sideKey}:${data.predictable?.uci}`}
          />

          <MoveCard
            label="Worst Blunder"
            moveData={data.worst}
            accentClass="border-rose-500/30 hover:border-rose-400/55"
            badgeClass="bg-rose-500/15 text-rose-300"
            icon={AlertTriangle}
            sideKey={sideKey}
            onPreviewStart={onPreviewStart}
            onPreviewEnd={onPreviewEnd}
            onApplyMove={onApplyMove}
            isActiveSide={isActiveSide}
            isPreviewLocked={lockedPreviewUci === `${sideKey}:${data.worst?.uci}`}
          />

          {data.candidates && data.candidates.length > 1 && (
            <div className="rounded-lg border border-white/8 bg-black/20 p-2">
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Top Candidate Lines
              </div>
              <div className="space-y-1">
                {data.candidates.map((cand) => (
                  <div
                    key={cand.uci}
                    onMouseEnter={() => onPreviewStart(cand, sideKey, false)}
                    onMouseLeave={onPreviewEnd}
                    onClick={() => onPreviewStart(cand, sideKey, true)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-0.5 text-[11px] transition-colors hover:bg-white/5"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono text-[10px] text-zinc-500">#{cand.rank}</span>
                      <span className="font-mono font-semibold text-zinc-100">{cand.san}</span>
                      <span className="truncate font-mono text-[10px] text-zinc-500">
                        {cand.pv_san.slice(1, 5).join(' ')}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-zinc-300">
                      {cand.eval_text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.all_moves && data.all_moves.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg border border-white/8 bg-black/20 px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-200"
              >
                <span>All Legal Moves ({data.legal_moves_count})</span>
                {showAll ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showAll && (
                <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-white/8 bg-black/35 p-1.5 font-mono text-[11px]">
                  {data.all_moves.map((m) => (
                    <div
                      key={m.uci}
                      className="flex items-center justify-between rounded px-2 py-0.5 hover:bg-white/5"
                    >
                      <span className="text-zinc-400">
                        #{m.rank} <span className="font-semibold text-zinc-100">{m.san}</span>
                      </span>
                      <span
                        className={
                          m.rank === 1
                            ? 'text-emerald-400'
                            : m.delta_cp <= -200
                              ? 'text-rose-400'
                              : 'text-zinc-300'
                        }
                      >
                        {m.eval_text}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </aside>
  )
}

export function CoachControlBar({
  analyzing,
  error,
  depth,
  onDepthChange,
  toggles,
  onToggleChange,
  previewLabel,
  onClearPreview,
  aiEnabled,
  onAiEnabledChange,
  aiElo,
  onAiEloChange,
  humanSide,
  onHumanSideChange,
  aiThinking,
  panelStyle,
}) {
  const toggleBtn = (key, label, activeClasses) => (
    <button
      type="button"
      onClick={() => onToggleChange(key)}
      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
        toggles[key]
          ? activeClasses
          : 'border-white/10 bg-black/20 text-zinc-500 hover:text-zinc-300'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-emerald-400" />
          <span className="text-xs font-semibold text-white">Analyzer Controls</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-opacity ${
              analyzing ? 'bg-sky-500/15 text-sky-300 opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <Activity className="h-3 w-3 animate-pulse" />
            Scanning…
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] text-zinc-400" htmlFor="coach-depth">
            Depth
          </label>
          <select
            id="coach-depth"
            value={depth}
            onChange={(e) => onDepthChange(Number(e.target.value))}
            className="rounded-lg border border-white/10 bg-black/35 px-2 py-1 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-500/50"
          >
            <option value={10}>10 (Light)</option>
            <option value={12}>12 (Balanced)</option>
            <option value={14}>14 (Strong)</option>
            <option value={16}>16 (Deep)</option>
          </select>
        </div>
      </div>

      {/* Play 1v1 Self vs Play against Adjustable-Elo AI inside Analyzer */}
      <div className="mt-2.5 space-y-2 border-t border-white/8 pt-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 p-0.5">
            <button
              type="button"
              onClick={() => onAiEnabledChange(false)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                !aiEnabled
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="h-3 w-3" />
              1v1 Self
            </button>
            <button
              type="button"
              onClick={() => onAiEnabledChange(true)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                aiEnabled
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Bot className="h-3 w-3" />
              Play vs. AI
            </button>
          </div>

          {aiEnabled && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-400">You:</span>
              {['white', 'black'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onHumanSideChange(c)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize transition ${
                    humanSide === c
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-black/25 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {aiEnabled && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-white/8 bg-black/25 px-2.5 py-2">
            <span className="text-[11px] font-medium text-zinc-300">AI Elo:</span>
            <input
              type="range"
              min={800}
              max={3100}
              step={50}
              value={aiElo}
              onChange={(e) => onAiEloChange(Number(e.target.value))}
              className="min-w-[110px] flex-1 accent-emerald-500"
            />
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              {aiElo >= 3050 ? '3000+' : aiElo}
            </span>
            {aiThinking && (
              <span className="inline-flex items-center gap-1 text-[11px] text-sky-300">
                <Cpu className="h-3 w-3 animate-spin" />
                AI moving…
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2.5">
        <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-zinc-400">
          <Layers className="h-3.5 w-3.5" />
          Arrows:
        </span>
        {toggleBtn('white', 'White', 'border-zinc-300/40 bg-zinc-100/15 text-white')}
        {toggleBtn('black', 'Black', 'border-zinc-400/40 bg-zinc-700/45 text-zinc-100')}
        <span className="mx-1 h-4 w-px bg-white/10" />
        {toggleBtn('best', 'Best', 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300')}
        {toggleBtn('predictable', 'Predictable', 'border-amber-500/40 bg-amber-500/15 text-amber-300')}
        {toggleBtn('worst', 'Worst', 'border-rose-500/40 bg-rose-500/15 text-rose-300')}
      </div>

      {/* Fixed-height preview status row so hovering Preview NEVER causes layout jitter */}
      <div className="mt-2 flex h-7 items-center justify-between rounded-lg border border-white/8 bg-black/25 px-2.5 text-[11px]">
        {previewLabel ? (
          <>
            <span className="truncate font-mono text-sky-300">Preview: {previewLabel}</span>
            <button
              type="button"
              onClick={onClearPreview}
              className="ml-2 shrink-0 text-[10px] font-semibold text-sky-300 hover:text-white"
            >
              Clear
            </button>
          </>
        ) : (
          <span className="truncate text-zinc-500">
            Hover or click any Preview button to visualize the line on the board
          </span>
        )}
      </div>

      {error && (
        <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          {error}
        </div>
      )}
    </div>
  )
}
