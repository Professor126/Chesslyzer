import React, { useState } from 'react'
import { Bot, Clock, Cpu, Flag, Play, RefreshCw, Settings2, Sliders, Trophy } from 'lucide-react'
import { formatClock } from '../utils/chessHelpers'

const ELO_PRESETS = [
  { label: 'Beginner', elo: 800 },
  { label: 'Casual', elo: 1200 },
  { label: 'Club', elo: 1600 },
  { label: 'Advanced', elo: 2000 },
  { label: 'Master', elo: 2500 },
  { label: 'Max', elo: 3100 },
]

const TIME_PRESETS = [
  { label: '1+0', initial: 60, inc: 0 },
  { label: '3+2', initial: 180, inc: 2 },
  { label: '5+0', initial: 300, inc: 0 },
  { label: '10+0', initial: 600, inc: 0 },
  { label: '∞', initial: 0, inc: 0 },
]

function getEloTierLabel(elo) {
  if (elo >= 3050) return '3000+ (Grandmaster Max)'
  if (elo >= 2400) return `${elo} (Master)`
  if (elo >= 1900) return `${elo} (Advanced)`
  if (elo >= 1500) return `${elo} (Club)`
  if (elo >= 1100) return `${elo} (Casual — occasional mistakes)`
  return `${elo} (Beginner — hangs pieces & misses tactics)`
}

export function ComputerSetupView({
  engineStatus,
  onConfigureEngine,
  elo,
  onEloChange,
  playerColor,
  onPlayerColorChange,
  timeControl,
  onTimeControlChange,
  onStartNewGame,
  panelStyle,
}) {
  const [showPathConfig, setShowPathConfig] = useState(false)
  const [customPath, setCustomPath] = useState('')
  const [configMsg, setConfigMsg] = useState(null)

  const handleSavePath = async () => {
    if (!customPath.trim()) return
    const res = await onConfigureEngine({ path: customPath.trim() })
    if (res.ok) {
      setConfigMsg({ type: 'ok', text: 'AI engine binary loaded.' })
      setShowPathConfig(false)
    } else {
      setConfigMsg({ type: 'error', text: res.error })
    }
  }

  const handleAutoInstall = async () => {
    setConfigMsg({ type: 'ok', text: 'Installing local AI engine…' })
    const res = await onConfigureEngine({ auto_download: true })
    if (res.ok) {
      setConfigMsg({ type: 'ok', text: 'AI engine ready.' })
    } else {
      setConfigMsg({ type: 'error', text: res.error })
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-[540px] rounded-2xl border border-white/10 p-6 shadow-2xl"
      style={panelStyle}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Play vs. AI</h2>
            <p className="text-xs text-zinc-400">
              Configure your AI opponent, time control, and side to start
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowPathConfig((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/10"
        >
          <Settings2 className="h-3.5 w-3.5" />
          Engine
        </button>
      </div>

      {/* Engine Ready Indicator */}
      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              engineStatus?.available ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          />
          <span className="truncate font-mono text-zinc-300">
            {engineStatus?.available
              ? 'Local AI Engine Ready'
              : 'Local AI Engine not detected'}
          </span>
        </div>
        {!engineStatus?.available && (
          <button
            type="button"
            onClick={handleAutoInstall}
            className="shrink-0 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Auto-Install AI
          </button>
        )}
      </div>

      {showPathConfig && (
        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="text-[11px] text-zinc-400">
            Custom AI Engine Binary Path (optional)
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="C:\path\to\engine.exe"
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-500/50"
            />
            <button
              type="button"
              onClick={handleSavePath}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
            >
              Load
            </button>
          </div>
        </div>
      )}

      {configMsg && (
        <div
          className={`mt-3 rounded-lg px-3 py-1.5 text-xs ${
            configMsg.type === 'error'
              ? 'bg-rose-500/15 text-rose-300'
              : 'bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {configMsg.text}
        </div>
      )}

      {/* Match Settings */}
      <div className="mt-5 space-y-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-200">AI Strength (Elo)</span>
            <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
              {getEloTierLabel(elo)}
            </span>
          </div>
          <input
            type="range"
            min={800}
            max={3100}
            step={50}
            value={elo}
            onChange={(e) => onEloChange(Number(e.target.value))}
            className="mt-2.5 w-full accent-emerald-500"
          />
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {ELO_PRESETS.map((p) => (
              <button
                key={p.elo}
                type="button"
                onClick={() => onEloChange(p.elo)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  Math.abs(elo - p.elo) <= 50
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-black/25 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold text-zinc-200">Time Control</div>
          <div className="grid grid-cols-5 gap-2">
            {TIME_PRESETS.map((tc) => {
              const active =
                timeControl.initial === tc.initial && timeControl.inc === tc.inc
              return (
                <button
                  key={tc.label}
                  type="button"
                  onClick={() => onTimeControlChange(tc)}
                  className={`rounded-xl border py-2 font-mono text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-black/25 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tc.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold text-zinc-200">Play As</div>
          <div className="grid grid-cols-3 gap-2">
            {['white', 'random', 'black'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onPlayerColorChange(c)}
                className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                  playerColor === c
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-black/25 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onStartNewGame}
          disabled={!engineStatus?.available}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 shadow-lg transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play className="h-4 w-4 fill-current" />
          Play Match vs. AI
        </button>
      </div>
    </div>
  )
}

export function ComputerCornerPanel({
  elo,
  timeControl,
  humanSide,
  clocks,
  thinking,
  gameStatus,
  onStartNewGame,
  onChangeSettings,
  onResign,
  panelStyle,
}) {
  return (
    <div className="flex flex-col gap-3">
      {/* Corner Badge Showing Active Match Settings */}
      <div className="rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        <div className="flex items-center justify-between border-b border-white/8 pb-2.5">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold tracking-wide text-white uppercase">
              Match Settings
            </span>
          </div>
          <button
            type="button"
            onClick={onChangeSettings}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/10"
          >
            <Sliders className="h-3 w-3" />
            Change
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
            <div className="text-[10px] text-zinc-400 uppercase">AI Strength</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-emerald-300">
              {elo >= 3050 ? '3000+' : `${elo} Elo`}
            </div>
          </div>
          <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
            <div className="text-[10px] text-zinc-400 uppercase">Time</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-zinc-100">
              {timeControl.label}
            </div>
          </div>
          <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
            <div className="text-[10px] text-zinc-400 uppercase">You Play</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-zinc-100 capitalize">
              {humanSide}
            </div>
          </div>
        </div>
      </div>

      {/* Live Match Clocks */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>White</span>
            <span className="font-semibold text-zinc-200">
              {humanSide === 'white' ? 'You' : 'AI'}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-xl font-bold text-white">
            <Clock className="h-4 w-4 text-zinc-500" />
            {timeControl.initial === 0 ? '∞' : formatClock(clocks.white)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 p-3" style={panelStyle}>
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Black</span>
            <span className="font-semibold text-zinc-200">
              {humanSide === 'black' ? 'You' : 'AI'}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-xl font-bold text-white">
            <Clock className="h-4 w-4 text-zinc-500" />
            {timeControl.initial === 0 ? '∞' : formatClock(clocks.black)}
          </div>
        </div>
      </div>

      {/* Match Actions */}
      <div className="rounded-xl border border-white/10 p-3.5 space-y-2.5" style={panelStyle}>
        {thinking && (
          <div className="flex items-center gap-2 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-300">
            <Cpu className="h-3.5 w-3.5 animate-spin" />
            AI is thinking…
          </div>
        )}

        {gameStatus?.over && (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-white">
            <Trophy className="h-4 w-4 text-emerald-400" />
            {gameStatus.over}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartNewGame}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Rematch
          </button>
          {!gameStatus?.over && (
            <button
              type="button"
              onClick={onResign}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <Flag className="h-3.5 w-3.5" />
              Resign
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
