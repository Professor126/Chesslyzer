import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Bot, Flame, Globe, Sliders } from 'lucide-react'

const CARDS = [
  {
    id: 'coach',
    title: 'Analyzer',
    subtitle: 'Dual-side best & blunder coach',
    tag: 'Flagship',
    icon: Flame,
    iconClass: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30',
  },
  {
    id: 'computer',
    title: 'Play vs. AI',
    subtitle: '800 – 3100+ calibrated engine',
    tag: 'Offline',
    icon: Bot,
    iconClass: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30',
  },
  {
    id: 'multiplayer',
    title: 'Multiplayer',
    subtitle: 'Instant rooms & match recap',
    tag: 'Online',
    icon: Globe,
    iconClass: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30',
  },
  {
    id: 'sandbox',
    title: 'Sandbox',
    subtitle: 'Free board, editor & FEN/PGN',
    tag: 'Studio',
    icon: Sliders,
    iconClass: 'bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/30',
  },
]

function GlowingChessBackdrop({ containerRef }) {
  const backdropRef = useRef(null)

  useEffect(() => {
    const host = containerRef.current
    const el = backdropRef.current
    if (!host || !el) return

    let rafId = null
    let targetX = 0
    let targetY = 0

    const applyVars = () => {
      rafId = null
      el.style.setProperty('--mx', targetX.toFixed(3))
      el.style.setProperty('--my', targetY.toFixed(3))
    }

    const handleMove = (e) => {
      const rect = host.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2
      if (!rafId) {
        rafId = requestAnimationFrame(applyVars)
      }
    }

    const handleLeave = () => {
      targetX = 0
      targetY = 0
      if (!rafId) {
        rafId = requestAnimationFrame(applyVars)
      }
    }

    window.addEventListener('pointermove', handleMove, { passive: true })
    window.addEventListener('pointerleave', handleLeave)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerleave', handleLeave)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [containerRef])

  return (
    <div
      ref={backdropRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ '--mx': 0, '--my': 0 }}
      aria-hidden="true"
    >
      {/* Static multi-radial movie stage lighting (zero runtime GPU blur passes) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 22%, rgba(16, 185, 129, 0.16) 0%, transparent 42%), ' +
            'radial-gradient(circle at 80% 28%, rgba(245, 158, 11, 0.13) 0%, transparent 40%), ' +
            'radial-gradient(circle at 20% 84%, rgba(56, 189, 248, 0.11) 0%, transparent 42%), ' +
            'radial-gradient(circle at 78% 82%, rgba(139, 92, 246, 0.11) 0%, transparent 40%), ' +
            'linear-gradient(180deg, #0b0f0d 0%, #06080b 60%, #040507 100%)',
        }}
      />

      {/* Lightweight flat subtle board grid */}
      <div
        className="absolute inset-x-0 bottom-0 h-56 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
          backgroundSize: '52px 52px',
          maskImage: 'linear-gradient(to top, black 10%, transparent 95%)',
          WebkitMaskImage: 'linear-gradient(to top, black 10%, transparent 95%)',
        }}
      />

      {/* Glowing King Silhouette (Top Left) — floats + tracks cursor */}
      <div
        className="absolute top-14 left-[4%] md:left-[7%] transition-transform duration-200 ease-out"
        style={{
          transform:
            'translate3d(calc(var(--mx) * 28px), calc(var(--my) * 22px), 0)',
        }}
      >
        <svg
          viewBox="0 0 120 180"
          className="animate-float-slow h-72 w-48 opacity-65 md:h-88 md:w-60"
        >
          <defs>
            <linearGradient id="kingRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.9" />
              <stop offset="55%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path
            d="M56 12h8v14h12v8H64v14c16 4 24 17 20 34l-9 38h13c4 0 7 3 7 7v11H25v-11c0-4 3-7 7-7h13l-9-38c-4-17 4-30 20-34V34H44v-8h12V12zm-35 138h78v16H21v-16z"
            fill="url(#kingRim)"
            stroke="rgba(167,243,208,0.75)"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Glowing Knight Silhouette (Right) — floats + tracks cursor */}
      <div
        className="absolute top-20 right-[3%] md:right-[6%] transition-transform duration-200 ease-out"
        style={{
          transform:
            'translate3d(calc(var(--mx) * -32px), calc(var(--my) * 24px), 0)',
        }}
      >
        <svg
          viewBox="0 0 140 180"
          className="animate-float-reverse h-76 w-56 opacity-65 md:h-96 md:w-68"
        >
          <defs>
            <linearGradient id="knightRim" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.9" />
              <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path
            d="M92 24c12 10 20 26 22 46 3 25-5 51-16 70h16v18H28v-18h14c2-20 12-36 28-46 5-3 6-9 2-13-7-7-18-5-26 2l-18 11-11-17 24-28c10-12 24-21 41-24l4-10 10 9z"
            fill="url(#knightRim)"
            stroke="rgba(253,230,138,0.72)"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Glowing Queen Silhouette (Bottom Left) — floats + tracks cursor */}
      <div
        className="absolute -bottom-8 left-[12%] hidden lg:block transition-transform duration-200 ease-out"
        style={{
          transform:
            'translate3d(calc(var(--mx) * 22px), calc(var(--my) * -20px), 0)',
        }}
      >
        <svg viewBox="0 0 120 180" className="animate-float-reverse h-68 w-48 opacity-45">
          <defs>
            <linearGradient id="queenRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.85" />
              <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path
            d="M22 42a7 7 0 1 1 12 4l13 24 13-30a8 8 0 1 1 10 0l13 30 13-24a7 7 0 1 1 12-4l-14 78h8v16H28v-16h8L22 42zm0 108h86v16H22v-16z"
            fill="url(#queenRim)"
            stroke="rgba(186,230,253,0.68)"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Floating Glowing Pawn (Bottom Right) — floats + tracks cursor */}
      <div
        className="absolute bottom-6 right-[14%] hidden lg:block transition-transform duration-200 ease-out"
        style={{
          transform:
            'translate3d(calc(var(--mx) * -24px), calc(var(--my) * -22px), 0)',
        }}
      >
        <svg viewBox="0 0 100 150" className="animate-float-slow h-48 w-36 opacity-45">
          <defs>
            <linearGradient id="pawnRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ddd6fe" stopOpacity="0.85" />
              <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path
            d="M50 20a18 18 0 1 1 0 36 18 18 0 0 1 0-36zm-12 42h24l12 46H26l12-46zm-18 56h60v16H20v-16z"
            fill="url(#pawnRim)"
            stroke="rgba(221,214,254,0.68)"
            strokeWidth="1.4"
          />
        </svg>
      </div>
    </div>
  )
}

export default function HomePage({
  onSelectMode,
  onQuickJoinRoom,
  engineStatus,
  tunnelStatus,
}) {
  const [roomInput, setRoomInput] = useState('')
  const rootRef = useRef(null)

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-[calc(100vh-57px)] flex-col items-center justify-center overflow-hidden px-4 py-10"
    >
      <GlowingChessBackdrop containerRef={rootRef} />

      <div className="relative z-10 mx-auto flex w-full max-w-[920px] flex-col items-center">
        {/* iOS Dynamic Island Status Pill */}
        <div className="mb-7 inline-flex items-center gap-3 rounded-full border border-white/15 bg-[#101319]/90 px-4 py-1.5 text-[11px] font-medium text-zinc-200 shadow-lg">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                engineStatus?.available ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            {engineStatus?.available ? 'Engine Active' : 'Engine Offline'}
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                tunnelStatus?.running
                  ? 'bg-emerald-400'
                  : tunnelStatus?.installed
                    ? 'bg-sky-400'
                    : 'bg-zinc-400'
              }`}
            />
            {tunnelStatus?.running
              ? 'Worldwide Tunnel On'
              : tunnelStatus?.installed
                ? 'Multiplayer Ready'
                : 'LAN Ready'}
          </span>
        </div>

        {/* Minimal Bold Hero */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 rounded-[22px] border border-white/20 bg-[#141820]/90 p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.2)]">
            <img
              src="/chesslyzer-icon.svg"
              alt="Chesslyzer"
              className="h-16 w-16 rounded-[18px] object-cover"
            />
          </div>

          <h1 className="font-display bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-5xl font-black tracking-[-0.04em] text-transparent sm:text-6xl">
            CHESSLYZER
          </h1>
          <p className="mt-2.5 max-w-md text-sm font-normal tracking-wide text-zinc-300/90 sm:text-base">
            Analyze the Blunders. Play Without Limits.
          </p>

          {/* Compact iOS Quick-Join Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (roomInput.trim()) onQuickJoinRoom(roomInput.trim())
            }}
            className="mt-6 flex w-full max-w-[320px] items-center gap-1.5 rounded-full border border-white/15 bg-[#12161e]/90 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="Enter room code"
              maxLength={8}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-1 font-mono text-xs tracking-widest text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-400 uppercase outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-200 active:scale-95"
            >
              Join
            </button>
          </form>
        </div>

        {/* 4 Minimalist iOS Glass Cards */}
        <section className="mt-10 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
          {CARDS.map((card) => {
            const Icon = card.icon
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectMode(card.id)}
                className="group relative flex items-center justify-between gap-4 rounded-[26px] border border-white/[0.13] bg-[#11141b]/85 p-5 text-left shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)] transition-transform duration-150 hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#171b24]/95 active:scale-[0.985]"
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl ${card.iconClass}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold tracking-tight text-white">
                        {card.title}
                      </h2>
                      <span className="rounded-full border border-white/10 bg-black/35 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-zinc-300 uppercase">
                        {card.tag}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-zinc-400">
                      {card.subtitle}
                    </p>
                  </div>
                </div>

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300 transition-colors group-hover:bg-white group-hover:text-zinc-950">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </button>
            )
          })}
        </section>
      </div>
    </div>
  )
}
