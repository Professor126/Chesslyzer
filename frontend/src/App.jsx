import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard, ChessboardProvider } from 'react-chessboard'
import {
  ArrowLeftRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Globe,
  Home,
  MousePointer,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react'

import { BoardEditorLeft, SandboxFenPgnRight } from './components/BoardEditorPanel'
import CoachOverlay from './components/CoachOverlay'
import { CoachControlBar, SideCoachColumn } from './components/CoachPanel'
import { ComputerCornerPanel, ComputerSetupView } from './components/ComputerPanel'
import EvalBar from './components/EvalBar'
import GameReviewPanel from './components/GameReviewPanel'
import HomePage from './components/HomePage'
import MoveHistory from './components/MoveHistory'
import MultiplayerPanel from './components/MultiplayerPanel'
import PromotionModal from './components/PromotionModal'
import {
  buildWsUrl,
  fenToPositionObject,
  formatClock,
  isPromotionMove,
  positionObjectToFen,
  START_FEN,
} from './utils/chessHelpers'
import { evaluateBlunderRoast } from './utils/roasts'
import { pickMoveSound, playChessSound } from './utils/sounds'
import { DEFAULT_THEME_ID, THEMES } from './utils/themes'

const MODES = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'coach', label: 'Analyzer', icon: Flame },
  { id: 'sandbox', label: 'Sandbox & Editor', icon: Sliders },
  { id: 'computer', label: 'vs. AI', icon: Bot },
  { id: 'multiplayer', label: 'Multiplayer', icon: Globe },
]

const COACH_TIMER_PRESETS = [
  { label: 'Stopwatch', initial: 0, inc: 0 },
  { label: '3+2', initial: 180, inc: 2 },
  { label: '5+0', initial: 300, inc: 0 },
  { label: '10+0', initial: 600, inc: 0 },
]

function buildTimelineFromGame(game) {
  const history = game.history({ verbose: true })
  const temp = new Chess()
  const headers = game.getHeaders()
  if (headers.FEN) {
    try {
      temp.load(headers.FEN)
    } catch {
      temp.reset()
    }
  }
  const fens = [temp.fen()]
  const moves = []
  for (const mv of history) {
    temp.move(mv)
    fens.push(temp.fen())
    moves.push({
      san: mv.san,
      from: mv.from,
      to: mv.to,
      uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
    })
  }
  return { fens, moves }
}

function PlayerTimerBar({ label, side, timeMs, isTurn, isCountdown, flagged }) {
  return (
    <div
      className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
        flagged
          ? 'border-rose-500/50 bg-rose-500/15'
          : isTurn
            ? 'border-emerald-500/45 bg-black/35'
            : 'border-white/8 bg-black/20'
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`h-3.5 w-3.5 rounded-sm border ${
            side === 'white'
              ? 'border-zinc-200 bg-zinc-100'
              : 'border-zinc-500 bg-zinc-900'
          }`}
        />
        <span className="text-xs font-semibold text-zinc-100">{label}</span>
        {isTurn && !flagged && (
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        )}
      </div>

      <div
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${
          flagged
            ? 'bg-rose-500/25 text-rose-200'
            : isTurn
              ? 'bg-white/10 text-white'
              : 'bg-black/30 text-zinc-400'
        }`}
      >
        <Clock className="h-3.5 w-3.5 opacity-70" />
        <span>{flagged ? '00:00' : formatClock(timeMs)}</span>
        {!isCountdown && <span className="text-[10px] font-normal text-zinc-400">up</span>}
      </div>
    </div>
  )
}

export default function App() {
  const [mode, setMode] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('room') ? 'multiplayer' : 'home'
  })

  const [themeId, setThemeId] = useState(
    () => localStorage.getItem('chesslyzer_theme') || DEFAULT_THEME_ID
  )
  const theme = THEMES[themeId] || THEMES[DEFAULT_THEME_ID]

  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem('chesslyzer_sound') !== 'false'
  )
  const [hoverMoveMode, setHoverMoveMode] = useState(
    () => localStorage.getItem('chesslyzer_hover_move') === 'true'
  )

  const [orientation, setOrientation] = useState('white')
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [pendingPromo, setPendingPromo] = useState(null)

  // Shared timeline for Coach & Sandbox modes
  const [timeline, setTimeline] = useState([START_FEN])
  const [moveList, setMoveList] = useState([])
  const [viewStep, setViewStep] = useState(0)

  // Coach Timer state (waits for explicit Start click)
  const [coachTimerPreset, setCoachTimerPreset] = useState(COACH_TIMER_PRESETS[2]) // 5+0 default
  const [coachClocks, setCoachClocks] = useState({ white: 300000, black: 300000 })
  const [coachTimerRunning, setCoachTimerRunning] = useState(false)
  const [coachFlagged, setCoachFlagged] = useState(null)

  // Mode 4: Dual-Side Coach state + Blunder Roast
  const [coachAnalysis, setCoachAnalysis] = useState(null)
  const [coachAnalyzing, setCoachAnalyzing] = useState(false)
  const [coachError, setCoachError] = useState(null)
  const [coachDepth, setCoachDepth] = useState(12)
  const [coachToggles, setCoachToggles] = useState({
    white: true,
    black: true,
    best: true,
    predictable: true,
    worst: true,
  })
  const [previewLine, setPreviewLine] = useState({
    moves: [],
    label: null,
    locked: false,
    lockKey: null,
  })
  const [blunderRoast, setBlunderRoast] = useState(null)
  const [analyzerAiEnabled, setAnalyzerAiEnabled] = useState(false)
  const [analyzerAiElo, setAnalyzerAiElo] = useState(1200)
  const [analyzerHumanSide, setAnalyzerHumanSide] = useState('white')
  const [analyzerAiThinking, setAnalyzerAiThinking] = useState(false)
  const coachWsRef = useRef(null)
  const timelineRef = useRef(timeline)
  const viewStepRef = useRef(viewStep)
  useEffect(() => {
    timelineRef.current = timeline
    viewStepRef.current = viewStep
  }, [timeline, viewStep])

  // Sandbox Board Editor state
  const [isEditingBoard, setIsEditingBoard] = useState(false)
  const [editorPos, setEditorPos] = useState(() => fenToPositionObject(START_FEN))
  const [editorTurn, setEditorTurn] = useState('w')
  const [editorCastling, setEditorCastling] = useState('KQkq')
  const [editorBrush, setEditorBrush] = useState(null)
  const [editorSelectedSquare, setEditorSelectedSquare] = useState(null)

  const handleDeleteEditorSelected = useCallback(() => {
    if (!editorSelectedSquare) return
    setEditorPos((prev) => {
      if (!prev[editorSelectedSquare]) return prev
      const next = { ...prev }
      delete next[editorSelectedSquare]
      return next
    })
    setEditorSelectedSquare(null)
    playChessSound('capture', soundEnabled)
  }, [editorSelectedSquare, soundEnabled])

  useEffect(() => {
    if (mode !== 'sandbox' || !isEditingBoard) return
    const onKeyDown = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editorSelectedSquare && editorPos[editorSelectedSquare]) {
          e.preventDefault()
          handleDeleteEditorSelected()
        }
      } else if (e.key === 'Escape') {
        setEditorSelectedSquare(null)
        setEditorBrush(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, isEditingBoard, editorSelectedSquare, editorPos, handleDeleteEditorSelected])

  // Mode 2: Play vs. Computer state
  const [engineStatus, setEngineStatus] = useState({ available: false, path: null })
  const [cpuElo, setCpuElo] = useState(1500)
  const [cpuPlayerPref, setCpuPlayerPref] = useState('white')
  const [cpuTimeControl, setCpuTimeControl] = useState({ label: '5+0', initial: 300, inc: 0 })
  const [cpuState, setCpuState] = useState({
    active: false,
    fen: START_FEN,
    moves: [],
    humanSide: 'white',
    clocks: { white: 300000, black: 300000 },
    lastTick: null,
    over: null,
    thinking: false,
  })

  // Mode 3: Multiplayer state
  const [lanIp, setLanIp] = useState('')
  const [tunnelStatus, setTunnelStatus] = useState({
    installed: false,
    running: false,
    public_url: null,
  })
  const [tunnelStarting, setTunnelStarting] = useState(false)
  const [playerName, setPlayerName] = useState(
    () => localStorage.getItem('chesslyzer_name') || 'Player'
  )
  const [roomState, setRoomState] = useState(null)
  const [roomConnected, setRoomConnected] = useState(false)
  const [roomError, setRoomError] = useState(null)
  const [mpClocks, setMpClocks] = useState({ white: 0, black: 0 })
  const [mpReview, setMpReview] = useState(null)
  const [mpReviewLoading, setMpReviewLoading] = useState(false)
  const [mpReviewError, setMpReviewError] = useState(null)
  const [mpReviewPly, setMpReviewPly] = useState(0)
  const roomWsRef = useRef(null)
  const prevMpMovesCountRef = useRef(0)
  const reviewedGameKeyRef = useRef(null)

  const refreshEngineStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/engine/status')
      if (res.ok) setEngineStatus(await res.json())
    } catch {
      // ignore offline
    }
  }, [])

  useEffect(() => {
    refreshEngineStatus()
    fetch('/api/network-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.lan_ip) setLanIp(d.lan_ip)
        if (d?.tunnel) setTunnelStatus(d.tunnel)
      })
      .catch(() => {})
  }, [refreshEngineStatus])

  // Active FEN & chess.js instance
  const activeFen = useMemo(() => {
    if (mode === 'sandbox' && isEditingBoard) {
      return positionObjectToFen(editorPos, editorTurn, editorCastling)
    }
    if (mode === 'computer') return cpuState.fen
    if (mode === 'multiplayer') {
      if (roomState?.status === 'finished' && mpReview?.plies?.length) {
        if (mpReviewPly === 0) return START_FEN
        return mpReview.plies[mpReviewPly - 1]?.fen_after || roomState.fen
      }
      return roomState?.fen || START_FEN
    }
    return timeline[viewStep] || START_FEN
  }, [
    mode,
    isEditingBoard,
    editorPos,
    editorTurn,
    editorCastling,
    cpuState.fen,
    roomState?.fen,
    roomState?.status,
    mpReview,
    mpReviewPly,
    timeline,
    viewStep,
  ])

  const activeChess = useMemo(() => {
    if (mode === 'sandbox' && isEditingBoard) return null
    const c = new Chess()
    try {
      c.load(activeFen)
    } catch {
      c.reset()
    }
    return c
  }, [activeFen, mode, isEditingBoard])

  useEffect(() => {
    setSelectedSquare(null)
    setPreviewLine({ moves: [], label: null, locked: false, lockKey: null })
  }, [activeFen, mode])

  // --- Coach Timer tick (runs cleanly from start) ---
  useEffect(() => {
    if (mode !== 'coach' || !coachTimerRunning || coachFlagged) return
    if (activeChess && activeChess.isGameOver()) return

    const turnSide = activeChess?.turn() === 'b' ? 'black' : 'white'
    let last = Date.now()
    const id = setInterval(() => {
      const now = Date.now()
      const dt = now - last
      last = now
      setCoachClocks((prev) => {
        if (coachTimerPreset.initial === 0) {
          // Stopwatch count-up mode
          return { ...prev, [turnSide]: prev[turnSide] + dt }
        }
        const nextVal = Math.max(0, prev[turnSide] - dt)
        if (nextVal === 0) {
          setCoachFlagged(turnSide)
          setCoachTimerRunning(false)
          playChessSound('game_end', soundEnabled)
        }
        return { ...prev, [turnSide]: nextVal }
      })
    }, 500)
    return () => clearInterval(id)
  }, [mode, coachTimerRunning, coachFlagged, activeChess, coachTimerPreset.initial, soundEnabled])

  const selectCoachTimerPreset = (preset) => {
    setCoachTimerPreset(preset)
    const initMs = preset.initial * 1000
    setCoachClocks({ white: initMs, black: initMs })
    setCoachFlagged(null)
    setCoachTimerRunning(false)
  }

  // --- Mode 4: Dual-Side Coach WebSocket ---
  const requestCoachAnalysis = useCallback(async (fenToAnalyze, depthValue) => {
    setCoachAnalyzing(true)
    setCoachError(null)
    const ws = coachWsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'analyze',
          fen: fenToAnalyze,
          depth: depthValue,
          time_limit_per_side: depthValue >= 15 ? 1.3 : 0.85,
        })
      )
      return
    }
    try {
      const res = await fetch('/api/coach/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen: fenToAnalyze,
          depth: depthValue,
          time_limit_per_side: depthValue >= 15 ? 1.3 : 0.85,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Analysis failed')
      }
      setCoachAnalysis(await res.json())
    } catch (err) {
      setCoachError(err.message)
    } finally {
      setCoachAnalyzing(false)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'coach') return
    let closed = false
    const ws = new WebSocket(buildWsUrl('/ws/coach'))
    coachWsRef.current = ws

    ws.onopen = () => {
      if (!closed) {
        requestCoachAnalysis(timeline[viewStep] || START_FEN, coachDepth)
      }
    }
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data)
        if (msg.type === 'analyzing') {
          setCoachAnalyzing(true)
        } else if (msg.type === 'coach_result') {
          setCoachAnalysis(msg.data)
          setCoachAnalyzing(false)
          setCoachError(null)
        } else if (msg.type === 'error') {
          setCoachError(msg.message)
          setCoachAnalyzing(false)
        }
      } catch {
        // ignore
      }
    }
    ws.onerror = () => setCoachAnalyzing(false)

    return () => {
      closed = true
      ws.close()
      if (coachWsRef.current === ws) coachWsRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    if (mode !== 'coach') return
    const timer = setTimeout(() => {
      requestCoachAnalysis(activeFen, coachDepth)
    }, 80)
    return () => clearTimeout(timer)
  }, [mode, activeFen, coachDepth, requestCoachAnalysis])

  // --- Mode 2: Computer Match Clocks & Engine Turn ---
  useEffect(() => {
    if (
      mode !== 'computer' ||
      !cpuState.active ||
      cpuState.over ||
      cpuTimeControl.initial === 0
    ) {
      return
    }
    const interval = setInterval(() => {
      setCpuState((prev) => {
        if (!prev.active || prev.over || !prev.lastTick) return prev
        const now = Date.now()
        const dt = now - prev.lastTick
        const g = new Chess(prev.fen)
        const turnSide = g.turn() === 'w' ? 'white' : 'black'
        const nextRemaining = Math.max(0, prev.clocks[turnSide] - dt)
        const nextClocks = { ...prev.clocks, [turnSide]: nextRemaining }
        if (nextRemaining === 0) {
          playChessSound('game_end', soundEnabled)
          return {
            ...prev,
            clocks: nextClocks,
            lastTick: now,
            over: `${turnSide === 'white' ? 'Black' : 'White'} wins on time`,
          }
        }
        return { ...prev, clocks: nextClocks, lastTick: now }
      })
    }, 500)
    return () => clearInterval(interval)
  }, [mode, cpuState.active, cpuState.over, cpuTimeControl.initial, soundEnabled])

  const triggerComputerMove = useCallback(
    async (fen, eloValue) => {
      setCpuState((prev) => ({ ...prev, thinking: true }))
      try {
        const res = await fetch('/api/engine/play', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fen,
            elo: eloValue,
            move_time_ms: eloValue >= 2200 ? 850 : 500,
          }),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.detail || 'Engine failed to move')
        }
        const data = await res.json()
        setCpuState((prev) => {
          if (!prev.active || prev.fen !== fen || prev.over || !data.uci) {
            return { ...prev, thinking: false }
          }
          const g = new Chess(prev.fen)
          const mv = g.move({
            from: data.from,
            to: data.to,
            promotion: data.promotion || 'q',
          })
          if (!mv) return { ...prev, thinking: false }

          playChessSound(pickMoveSound(mv, g), soundEnabled)

          const engineSide = prev.humanSide === 'white' ? 'black' : 'white'
          const nextClocks = { ...prev.clocks }
          if (cpuTimeControl.initial > 0) {
            nextClocks[engineSide] += cpuTimeControl.inc * 1000
          }
          let overMsg = null
          if (g.isCheckmate()) {
            overMsg = `${mv.color === 'w' ? 'White' : 'Black'} wins by checkmate`
          } else if (g.isDraw()) {
            overMsg = 'Draw'
          }
          return {
            ...prev,
            fen: g.fen(),
            moves: [...prev.moves, { san: mv.san, from: mv.from, to: mv.to }],
            clocks: nextClocks,
            lastTick: Date.now(),
            over: overMsg,
            thinking: false,
          }
        })
      } catch (err) {
        setCpuState((prev) => ({ ...prev, thinking: false, over: err.message }))
      }
    },
    [cpuTimeControl.inc, cpuTimeControl.initial, soundEnabled]
  )

  const handleStartComputerGame = () => {
    const resolvedSide =
      cpuPlayerPref === 'random'
        ? Math.random() < 0.5
          ? 'white'
          : 'black'
        : cpuPlayerPref
    setOrientation(resolvedSide)
    const initMs = cpuTimeControl.initial * 1000
    playChessSound('move', soundEnabled)
    setCpuState({
      active: true,
      fen: START_FEN,
      moves: [],
      humanSide: resolvedSide,
      clocks: { white: initMs, black: initMs },
      lastTick: Date.now(),
      over: null,
      thinking: false,
    })
    if (resolvedSide === 'black') {
      triggerComputerMove(START_FEN, cpuElo)
    }
  }

  const handleConfigureEngine = async (payload) => {
    try {
      const res = await fetch('/api/engine/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        return { ok: false, error: err.detail || 'Configuration failed' }
      }
      setEngineStatus(await res.json())
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }

  // --- Mode 3: Multiplayer WebSocket Management ---
  const connectToRoom = useCallback(
    (code) => {
      const cleanCode = code.trim().toUpperCase()
      if (!cleanCode) return
      if (roomWsRef.current) {
        roomWsRef.current.close()
        roomWsRef.current = null
      }
      setRoomError(null)
      prevMpMovesCountRef.current = 0

      const tokenKey = `chesslyzer_token_${cleanCode}`
      const savedToken = localStorage.getItem(tokenKey) || ''
      const params = new URLSearchParams()
      if (savedToken) params.set('token', savedToken)
      if (playerName) params.set('name', playerName)

      const ws = new WebSocket(buildWsUrl(`/ws/rooms/${cleanCode}?${params.toString()}`))
      roomWsRef.current = ws

      ws.onopen = () => {
        setRoomConnected(true)
        const url = new URL(window.location.href)
        url.searchParams.set('room', cleanCode)
        window.history.replaceState({}, '', url.toString())
      }

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          if (msg.type === 'room_state') {
            const newCount = msg.moves?.length ?? 0
            if (newCount > prevMpMovesCountRef.current && newCount > 0) {
              const last = msg.moves[newCount - 1]
              const g = new Chess(msg.fen)
              playChessSound(
                pickMoveSound({ san: last.san, promotion: last.uci?.[4] }, g),
                soundEnabled
              )
            }
            prevMpMovesCountRef.current = newCount

            setRoomState(msg)
            setMpClocks({
              white: msg.white?.time_ms ?? 0,
              black: msg.black?.time_ms ?? 0,
            })
            if (msg.your_token) localStorage.setItem(tokenKey, msg.your_token)
            if (msg.your_role === 'black') setOrientation('black')
            else if (msg.your_role === 'white') setOrientation('white')
          } else if (msg.type === 'error') {
            setRoomError(msg.message)
          }
        } catch {
          // ignore
        }
      }

      ws.onclose = () => setRoomConnected(false)
      ws.onerror = () => {
        setRoomError('WebSocket connection error')
        setRoomConnected(false)
      }
    },
    [playerName, soundEnabled]
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initialRoom = params.get('room')
    if (initialRoom) connectToRoom(initialRoom)
    return () => {
      if (roomWsRef.current) roomWsRef.current.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (
      !roomState ||
      roomState.status !== 'active' ||
      roomState.initial_seconds <= 0 ||
      !roomState.clock_started
    ) {
      return
    }
    const turn = roomState.turn
    const timer = setInterval(() => {
      setMpClocks((prev) => ({ ...prev, [turn]: Math.max(0, prev[turn] - 500) }))
    }, 500)
    return () => clearInterval(timer)
  }, [roomState])

  const effectiveRoomState = useMemo(() => {
    if (!roomState) return null
    return {
      ...roomState,
      white: { ...roomState.white, time_ms: mpClocks.white },
      black: { ...roomState.black, time_ms: mpClocks.black },
    }
  }, [roomState, mpClocks])

  const handleStartTunnel = useCallback(async () => {
    setTunnelStarting(true)
    try {
      const res = await fetch('/api/tunnel/start', { method: 'POST' })
      if (res.ok) {
        const st = await res.json()
        setTunnelStatus(st)
        if (st.error) setRoomError(st.error)
        return st
      }
    } catch (err) {
      setRoomError(err.message)
    } finally {
      setTunnelStarting(false)
    }
    return null
  }, [])

  const handleStopTunnel = useCallback(async () => {
    try {
      const res = await fetch('/api/tunnel/stop', { method: 'POST' })
      if (res.ok) setTunnelStatus(await res.json())
    } catch {
      // ignore
    }
  }, [])

  const handleCreateRoom = async (
    initialSeconds,
    incrementSeconds,
    hostColor,
    autoTunnel = false
  ) => {
    setRoomError(null)
    try {
      if (autoTunnel && !tunnelStatus?.running) {
        await handleStartTunnel()
      }
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          initial_seconds: initialSeconds,
          increment_seconds: incrementSeconds,
          host_color: hostColor,
        }),
      })
      if (!res.ok) throw new Error('Failed to create room')
      const data = await res.json()
      connectToRoom(data.room_code)
    } catch (err) {
      setRoomError(err.message)
    }
  }

  const runMpGameReview = useCallback(async (movesArr) => {
    if (!movesArr || movesArr.length === 0) return
    setMpReviewLoading(true)
    setMpReviewError(null)
    try {
      const res = await fetch('/api/game/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moves: movesArr.map((m) => m.uci || m.san),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to review match')
      }
      const data = await res.json()
      setMpReview(data)
      setMpReviewPly(data.plies?.length || 0)
    } catch (err) {
      setMpReviewError(err.message)
    } finally {
      setMpReviewLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!roomState || roomState.status !== 'finished') {
      setMpReview(null)
      setMpReviewError(null)
      setMpReviewLoading(false)
      setMpReviewPly(0)
      reviewedGameKeyRef.current = null
      return
    }
    if (!roomState.moves || roomState.moves.length === 0) return
    const gameKey = `${roomState.room_code}:${roomState.moves.length}:${roomState.result}`
    if (reviewedGameKeyRef.current === gameKey) return
    reviewedGameKeyRef.current = gameKey
    runMpGameReview(roomState.moves)
  }, [roomState, runMpGameReview])

  const handleOpenReviewInAnalyzer = (plyIdx) => {
    if (!mpReview?.plies?.length) return
    const fens = [START_FEN, ...mpReview.plies.map((p) => p.fen_after)]
    const mvs = mpReview.plies.map((p) => ({
      san: p.san,
      from: p.from,
      to: p.to,
      uci: p.uci,
    }))
    setTimeline(fens)
    setMoveList(mvs)
    setViewStep(Math.max(0, Math.min(fens.length - 1, plyIdx)))
    setAnalyzerAiEnabled(false)
    setBlunderRoast(null)
    setMode('coach')
  }

  const handleLeaveRoom = () => {
    if (roomWsRef.current) {
      roomWsRef.current.close()
      roomWsRef.current = null
    }
    setRoomState(null)
    setRoomConnected(false)
    setMpReview(null)
    reviewedGameKeyRef.current = null
    const url = new URL(window.location.href)
    url.searchParams.delete('room')
    window.history.replaceState({}, '', url.toString())
  }

  const sendRoomAction = (payload) => {
    if (roomWsRef.current && roomWsRef.current.readyState === WebSocket.OPEN) {
      roomWsRef.current.send(JSON.stringify(payload))
    }
  }

  // --- Core Move Execution across Modes ---
  const executeMove = useCallback(
    (from, to, promotion = 'q') => {
      if (mode === 'coach' || mode === 'sandbox') {
        if (mode === 'coach' && (coachFlagged || (analyzerAiEnabled && analyzerAiThinking))) {
          return false
        }
        const currentBoardFen = timeline[viewStep] || START_FEN
        const g = new Chess(currentBoardFen)
        if (mode === 'coach' && analyzerAiEnabled) {
          const turnSide = g.turn() === 'w' ? 'white' : 'black'
          if (turnSide !== analyzerHumanSide) return false
        }
        let mv = null
        try {
          mv = g.move({ from, to, promotion })
        } catch {
          return false
        }
        if (!mv) return false

        // Evaluate blunder roast in Coach mode against current analysis
        if (mode === 'coach') {
          const roast =
            coachAnalysis && coachAnalysis.fen === currentBoardFen
              ? evaluateBlunderRoast(mv, coachAnalysis)
              : null
          setBlunderRoast(roast)
          if (
            roast &&
            (roast.severity === 'blunder' || roast.severity === 'catastrophic')
          ) {
            playChessSound('blunder', soundEnabled)
          } else {
            playChessSound(pickMoveSound(mv, g), soundEnabled)
          }

          // Add increment to side that just moved only if timer is running
          if (coachTimerRunning && coachTimerPreset.initial > 0 && coachTimerPreset.inc > 0) {
            const movedSide = mv.color === 'w' ? 'white' : 'black'
            setCoachClocks((prev) => ({
              ...prev,
              [movedSide]: prev[movedSide] + coachTimerPreset.inc * 1000,
            }))
          }
        } else {
          playChessSound(pickMoveSound(mv, g), soundEnabled)
        }

        const nextTimeline = [...timeline.slice(0, viewStep + 1), g.fen()]
        const nextMoves = [
          ...moveList.slice(0, viewStep),
          { san: mv.san, from: mv.from, to: mv.to, uci: `${mv.from}${mv.to}${mv.promotion || ''}` },
        ]
        setTimeline(nextTimeline)
        setMoveList(nextMoves)
        setViewStep(nextTimeline.length - 1)
        return true
      }

      if (mode === 'computer') {
        if (!cpuState.active || cpuState.over || cpuState.thinking) return false
        const g = new Chess(cpuState.fen)
        const turnSide = g.turn() === 'w' ? 'white' : 'black'
        if (turnSide !== cpuState.humanSide) return false

        let mv = null
        try {
          mv = g.move({ from, to, promotion })
        } catch {
          return false
        }
        if (!mv) return false

        playChessSound(pickMoveSound(mv, g), soundEnabled)

        const nextClocks = { ...cpuState.clocks }
        if (cpuTimeControl.initial > 0) {
          nextClocks[cpuState.humanSide] += cpuTimeControl.inc * 1000
        }
        let overMsg = null
        if (g.isCheckmate()) {
          overMsg = `${mv.color === 'w' ? 'White' : 'Black'} wins by checkmate`
        } else if (g.isDraw()) {
          overMsg = 'Draw'
        }

        const nextFen = g.fen()
        setCpuState((prev) => ({
          ...prev,
          fen: nextFen,
          moves: [...prev.moves, { san: mv.san, from: mv.from, to: mv.to }],
          clocks: nextClocks,
          lastTick: Date.now(),
          over: overMsg,
        }))

        if (!overMsg) triggerComputerMove(nextFen, cpuElo)
        return true
      }

      if (mode === 'multiplayer') {
        if (!roomState || roomState.status !== 'active') return false
        if (roomState.your_role !== roomState.turn) return false
        const g = new Chess(roomState.fen)
        let mv = null
        try {
          mv = g.move({ from, to, promotion })
        } catch {
          return false
        }
        if (!mv) return false
        sendRoomAction({ type: 'move', from, to, promotion: mv.promotion || undefined })
        return true
      }

      return false
    },
    [
      mode,
      timeline,
      viewStep,
      moveList,
      coachAnalysis,
      soundEnabled,
      coachTimerPreset.initial,
      coachTimerPreset.inc,
      coachTimerRunning,
      coachFlagged,
      analyzerAiEnabled,
      analyzerAiThinking,
      analyzerHumanSide,
      cpuState,
      cpuTimeControl,
      cpuElo,
      triggerComputerMove,
      roomState,
    ]
  )

  const handlePieceDrop = ({ piece, sourceSquare, targetSquare }) => {
    if (mode === 'sandbox' && isEditingBoard) {
      setEditorPos((prev) => {
        const next = { ...prev }
        if (piece.isSparePiece) {
          if (targetSquare) next[targetSquare] = { pieceType: piece.pieceType }
          return next
        }
        if (!targetSquare) {
          delete next[sourceSquare]
          return next
        }
        delete next[sourceSquare]
        next[targetSquare] = { pieceType: piece.pieceType }
        return next
      })
      setEditorSelectedSquare(targetSquare || null)
      playChessSound(targetSquare ? 'move' : 'capture', soundEnabled)
      return true
    }

    if (!targetSquare || sourceSquare === targetSquare || !activeChess) return false

    if (isPromotionMove(activeChess, sourceSquare, targetSquare)) {
      const legalPromos = activeChess
        .moves({ square: sourceSquare, verbose: true })
        .filter((m) => m.to === targetSquare && m.promotion)
      if (legalPromos.length === 0) return false
      setPendingPromo({
        from: sourceSquare,
        to: targetSquare,
        color: activeChess.turn(),
      })
      return false
    }

    return executeMove(sourceSquare, targetSquare)
  }

  const handleSquareClick = ({ square }) => {
    if (mode === 'sandbox' && isEditingBoard) {
      if (editorBrush === 'delete') {
        if (editorPos[square]) {
          setEditorPos((prev) => {
            const next = { ...prev }
            delete next[square]
            return next
          })
          playChessSound('capture', soundEnabled)
        }
        setEditorSelectedSquare(null)
        return
      }
      if (editorBrush) {
        setEditorPos((prev) => ({
          ...prev,
          [square]: { pieceType: editorBrush },
        }))
        setEditorSelectedSquare(square)
        playChessSound('move', soundEnabled)
        return
      }
      if (editorSelectedSquare === square) {
        setEditorSelectedSquare(null)
        return
      }
      if (editorPos[square]) {
        setEditorSelectedSquare(square)
        return
      }
      if (editorSelectedSquare && editorPos[editorSelectedSquare]) {
        const moving = editorPos[editorSelectedSquare]
        setEditorPos((prev) => {
          const next = { ...prev }
          delete next[editorSelectedSquare]
          next[square] = moving
          return next
        })
        setEditorSelectedSquare(square)
        playChessSound('move', soundEnabled)
        return
      }
      setEditorSelectedSquare(null)
      return
    }
    if (!activeChess) return

    if (mode === 'coach' && analyzerAiEnabled) {
      if (coachFlagged || activeChess.isGameOver() || analyzerAiThinking) return
      const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
      if (turnSide !== analyzerHumanSide) return
    }
    if (mode === 'computer') {
      if (!cpuState.active || cpuState.over || cpuState.thinking) return
      const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
      if (turnSide !== cpuState.humanSide) return
    }
    if (mode === 'multiplayer') {
      if (!roomState || roomState.status !== 'active') return
      if (roomState.your_role !== roomState.turn) return
    }

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        return
      }
      if (isPromotionMove(activeChess, selectedSquare, square)) {
        const legalPromos = activeChess
          .moves({ square: selectedSquare, verbose: true })
          .filter((m) => m.to === square && m.promotion)
        if (legalPromos.length > 0) {
          setPendingPromo({
            from: selectedSquare,
            to: square,
            color: activeChess.turn(),
          })
          setSelectedSquare(null)
          return
        }
      }
      if (executeMove(selectedSquare, square)) {
        setSelectedSquare(null)
        return
      }
    }

    const piece = activeChess.get(square)
    if (piece && piece.color === activeChess.turn()) {
      setSelectedSquare(square)
    } else {
      setSelectedSquare(null)
    }
  }

  const handleSquareRightClick = ({ square }) => {
    if (mode !== 'sandbox' || !isEditingBoard) return
    if (!editorPos[square]) return
    setEditorPos((prev) => {
      const next = { ...prev }
      delete next[square]
      return next
    })
    if (editorSelectedSquare === square) setEditorSelectedSquare(null)
    playChessSound('capture', soundEnabled)
  }

  const handleMouseOverSquare = ({ square }) => {
    if (!hoverMoveMode || !selectedSquare || selectedSquare === square) return
    if ((mode === 'sandbox' && isEditingBoard) || !activeChess) return

    if (mode === 'coach' && analyzerAiEnabled) {
      if (coachFlagged || activeChess.isGameOver() || analyzerAiThinking) return
      const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
      if (turnSide !== analyzerHumanSide) return
    }
    if (mode === 'computer') {
      if (!cpuState.active || cpuState.over || cpuState.thinking) return
      const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
      if (turnSide !== cpuState.humanSide) return
    }
    if (mode === 'multiplayer') {
      if (!roomState || roomState.status !== 'active') return
      if (roomState.your_role !== roomState.turn) return
    }

    const legalTargets = activeChess.moves({ square: selectedSquare, verbose: true })
    if (!legalTargets.some((m) => m.to === square)) return

    if (isPromotionMove(activeChess, selectedSquare, square)) {
      setPendingPromo({
        from: selectedSquare,
        to: square,
        color: activeChess.turn(),
      })
      setSelectedSquare(null)
      return
    }
    if (executeMove(selectedSquare, square)) {
      setSelectedSquare(null)
    }
  }

  const squareStyles = useMemo(() => {
    const styles = {}
    if (mode === 'sandbox' && isEditingBoard) {
      if (editorSelectedSquare) {
        styles[editorSelectedSquare] = {
          backgroundColor:
            editorBrush === 'delete'
              ? 'rgba(244, 63, 94, 0.42)'
              : 'rgba(16, 185, 129, 0.42)',
          boxShadow: 'inset 0 0 0 2px rgba(255, 255, 255, 0.75)',
        }
      }
      return styles
    }
    if (!activeChess) return styles

    let lastMove = null
    if ((mode === 'coach' || mode === 'sandbox') && viewStep > 0) {
      lastMove = moveList[viewStep - 1]
    } else if (mode === 'computer' && cpuState.moves.length > 0) {
      lastMove = cpuState.moves[cpuState.moves.length - 1]
    } else if (mode === 'multiplayer' && roomState?.moves?.length > 0) {
      if (roomState.status === 'finished' && mpReview?.plies?.length) {
        lastMove = mpReviewPly > 0 ? mpReview.plies[mpReviewPly - 1] : null
      } else {
        lastMove = roomState.moves[roomState.moves.length - 1]
      }
    }

    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: theme.lastMoveFrom }
      styles[lastMove.to] = { backgroundColor: theme.lastMoveTo }
    }

    if (activeChess.inCheck()) {
      const board = activeChess.board()
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const cell = board[r][f]
          if (cell && cell.type === 'k' && cell.color === activeChess.turn()) {
            const sq = `${files[f]}${8 - r}`
            styles[sq] = {
              ...styles[sq],
              background:
                'radial-gradient(circle, rgba(239,68,68,0.8) 0%, rgba(239,68,68,0.22) 70%, transparent 100%)',
            }
          }
        }
      }
    }

    if (selectedSquare) {
      styles[selectedSquare] = {
        ...styles[selectedSquare],
        backgroundColor: 'rgba(129, 182, 76, 0.45)',
      }
      const legal = activeChess.moves({ square: selectedSquare, verbose: true })
      for (const mv of legal) {
        const isCapture = Boolean(activeChess.get(mv.to))
        styles[mv.to] = {
          ...styles[mv.to],
          background: isCapture
            ? `radial-gradient(circle, transparent 58%, ${theme.dotColor} 62%, transparent 72%)`
            : `radial-gradient(circle, ${theme.dotColor} 22%, transparent 25%)`,
        }
      }
    }

    return styles
  }, [
    activeChess,
    selectedSquare,
    mode,
    isEditingBoard,
    editorSelectedSquare,
    editorBrush,
    viewStep,
    moveList,
    cpuState.moves,
    roomState?.moves,
    roomState?.status,
    mpReview,
    mpReviewPly,
    theme,
  ])

  // Sandbox FEN / PGN / Editor handlers
  const currentPgn = useMemo(() => {
    const g = new Chess()
    for (let i = 0; i < viewStep; i++) {
      const m = moveList[i]
      if (m) {
        try {
          g.move({ from: m.from, to: m.to, promotion: m.uci?.[4] })
        } catch {
          break
        }
      }
    }
    return g.pgn()
  }, [moveList, viewStep])

  const handleLoadFen = (fenStr) => {
    try {
      const g = new Chess(fenStr)
      setIsEditingBoard(false)
      setTimeline([g.fen()])
      setMoveList([])
      setViewStep(0)
      setBlunderRoast(null)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }

  const handleLoadPgn = (pgnStr) => {
    try {
      const g = new Chess()
      g.loadPgn(pgnStr)
      const { fens, moves } = buildTimelineFromGame(g)
      setIsEditingBoard(false)
      setTimeline(fens)
      setMoveList(moves)
      setViewStep(fens.length - 1)
      setBlunderRoast(null)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }

  const handleToggleEditMode = (nextEditing) => {
    setEditorSelectedSquare(null)
    setEditorBrush(null)
    if (nextEditing) {
      const fen = timeline[viewStep] || START_FEN
      const parts = fen.split(' ')
      setEditorPos(fenToPositionObject(fen))
      setEditorTurn(parts[1] === 'b' ? 'b' : 'w')
      setEditorCastling(parts[2] || '-')
      setIsEditingBoard(true)
    } else {
      setIsEditingBoard(false)
    }
  }

  const handleApplyEditorToPlay = () => {
    const fen = positionObjectToFen(editorPos, editorTurn, editorCastling)
    return handleLoadFen(fen)
  }

  const handleToggleAnalyzerAi = (enabled) => {
    setAnalyzerAiEnabled(enabled)
    setAnalyzerAiThinking(false)
    if (enabled) {
      setOrientation(analyzerHumanSide)
    }
  }

  const handleAnalyzerHumanSideChange = (side) => {
    setAnalyzerHumanSide(side)
    setOrientation(side)
  }

  // Trigger AI move automatically inside Analyzer when Play vs. AI is active
  useEffect(() => {
    if (mode !== 'coach' || !analyzerAiEnabled || coachFlagged) return
    if (!activeChess || activeChess.isGameOver()) return
    // Only auto-play when viewing the latest move on the timeline
    if (viewStep !== timeline.length - 1) return
    const turnSide = activeChess.turn() === 'b' ? 'black' : 'white'
    if (turnSide === analyzerHumanSide) return

    let cancelled = false
    const fenAtRequest = activeFen
    setAnalyzerAiThinking(true)

    fetch('/api/engine/play', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fen: fenAtRequest,
        elo: analyzerAiElo,
        move_time_ms: analyzerAiElo >= 2200 ? 800 : 450,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('AI move failed')
        return res.json()
      })
      .then((data) => {
        if (cancelled || !data.uci) return
        // Ensure board hasn't been reset or undone while AI was thinking
        if (timelineRef.current[viewStepRef.current] !== fenAtRequest) return

        const g = new Chess(fenAtRequest)
        const mv = g.move({
          from: data.from,
          to: data.to,
          promotion: data.promotion || 'q',
        })
        if (!mv) return

        playChessSound(pickMoveSound(mv, g), soundEnabled)

        if (coachTimerPreset.initial > 0 && coachTimerPreset.inc > 0) {
          const movedSide = mv.color === 'w' ? 'white' : 'black'
          setCoachClocks((prev) => ({
            ...prev,
            [movedSide]: prev[movedSide] + coachTimerPreset.inc * 1000,
          }))
        }

        const nextTimeline = [...timelineRef.current.slice(0, viewStepRef.current + 1), g.fen()]
        setTimeline(nextTimeline)
        setMoveList((prev) => [
          ...prev.slice(0, viewStepRef.current),
          {
            san: mv.san,
            from: mv.from,
            to: mv.to,
            uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          },
        ])
        setViewStep(nextTimeline.length - 1)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAnalyzerAiThinking(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    mode,
    analyzerAiEnabled,
    analyzerHumanSide,
    analyzerAiElo,
    activeFen,
    activeChess,
    viewStep,
    timeline.length,
    coachFlagged,
    coachTimerPreset.initial,
    coachTimerPreset.inc,
    soundEnabled,
  ])

  const handleResetTimeline = () => {
    setIsEditingBoard(false)
    setSelectedSquare(null)
    setPendingPromo(null)
    setPreviewLine({ moves: [], label: null, locked: false, lockKey: null })
    setAnalyzerAiThinking(false)
    setTimeline([START_FEN])
    setMoveList([])
    setViewStep(0)
    setBlunderRoast(null)
    const initMs = coachTimerPreset.initial * 1000
    setCoachClocks({ white: initMs, black: initMs })
    setCoachFlagged(null)
    setCoachTimerRunning(false)
    if (mode === 'coach') {
      requestCoachAnalysis(START_FEN, coachDepth)
    }
    playChessSound('move', soundEnabled)
  }

  // Coach Preview Line handlers (fixed-height status prevents hover jitter)
  const handlePreviewStart = useCallback((moveData, sideKey, lock = false) => {
    if (!moveData) return
    const lockKey = `${sideKey}:${moveData.uci}`
    setPreviewLine((prev) => {
      // Clicking the already-locked preview toggles it off
      if (lock && prev.locked && prev.lockKey === lockKey) {
        return { moves: [], label: null, locked: false, lockKey: null }
      }
      return {
        moves: moveData.pv_uci?.length ? moveData.pv_uci : [moveData.uci],
        label: `${sideKey === 'white' ? 'White' : 'Black'}: ${
          moveData.pv_san?.length ? moveData.pv_san.slice(0, 6).join(' ') : moveData.san
        }`,
        locked: lock || prev.locked,
        lockKey: lock ? lockKey : prev.lockKey,
      }
    })
  }, [])

  const handlePreviewEnd = useCallback(() => {
    setPreviewLine((prev) =>
      prev.locked ? prev : { moves: [], label: null, locked: false, lockKey: null }
    )
  }, [])

  const handleCoachApplyMove = (moveData) => {
    if (!moveData) return
    executeMove(moveData.from, moveData.to, moveData.uci?.[4] || 'q')
  }

  const displayedMoves = useMemo(() => {
    if (mode === 'computer') return cpuState.moves
    if (mode === 'multiplayer') return roomState?.moves || []
    return moveList
  }, [mode, cpuState.moves, roomState?.moves, moveList])

  const boardPosition = useMemo(() => {
    if (mode === 'sandbox' && isEditingBoard) return editorPos
    return activeFen
  }, [mode, isEditingBoard, editorPos, activeFen])

  // Determine Left (Your Playing Side) vs Right (Opponent Side) based on board orientation
  const yourSideKey = orientation === 'white' ? 'white' : 'black'
  const oppSideKey = orientation === 'white' ? 'black' : 'white'
  const activeTurnSide = activeChess?.turn() === 'b' ? 'black' : 'white'
  const currentReviewPly =
    mode === 'multiplayer' && roomState?.status === 'finished' && mpReview?.plies?.length
      ? mpReviewPly > 0
        ? mpReview.plies[mpReviewPly - 1]
        : null
      : null
  const showMpReviewEval =
    mode === 'multiplayer' && roomState?.status === 'finished' && Boolean(mpReview)
  const mpReviewEval = currentReviewPly
    ? {
        cp_white: currentReviewPly.eval_cp_white,
        mate_white: currentReviewPly.eval_mate_white,
        text: currentReviewPly.eval_text,
      }
    : { cp_white: 0, mate_white: null, text: '0.00' }

  const renderCenterBoardArea = () => (
    <div className="flex flex-col gap-2.5">
      {/* Opponent Player Bar (Top of board in Analyzer mode) */}
      {mode === 'coach' && (
        <PlayerTimerBar
          label={`${oppSideKey === 'white' ? 'White' : 'Black'} — ${
            analyzerAiEnabled && oppSideKey !== analyzerHumanSide
              ? `AI (${analyzerAiElo >= 3050 ? '3000+' : analyzerAiElo})`
              : 'Opponent'
          }`}
          side={oppSideKey}
          timeMs={coachClocks[oppSideKey]}
          isTurn={activeTurnSide === oppSideKey && coachTimerRunning}
          isCountdown={coachTimerPreset.initial > 0}
          flagged={coachFlagged === oppSideKey}
        />
      )}

      {/* Eval Bar + Chessboard */}
      <div className="flex items-stretch gap-2.5">
        {(mode === 'coach' || showMpReviewEval) && (
          <div className="w-7">
            <EvalBar
              evalData={mode === 'coach' ? coachAnalysis?.eval : mpReviewEval}
              orientation={orientation}
            />
          </div>
        )}

        <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-white/15 shadow-2xl">
          <Chessboard />
          {(mode === 'coach' || showMpReviewEval) && (
            <CoachOverlay
              analysis={coachAnalysis}
              orientation={orientation}
              toggles={coachToggles}
              previewMoves={previewLine.moves}
              reviewPly={currentReviewPly}
            />
          )}
        </div>
      </div>

      {/* Your Player Bar (Bottom of board in Coach mode) */}
      {mode === 'coach' && (
        <PlayerTimerBar
          label={`${yourSideKey === 'white' ? 'White' : 'Black'} — Your Side`}
          side={yourSideKey}
          timeMs={coachClocks[yourSideKey]}
          isTurn={activeTurnSide === yourSideKey && coachTimerRunning}
          isCountdown={coachTimerPreset.initial > 0}
          flagged={coachFlagged === yourSideKey}
        />
      )}

      {/* Fixed-height Game Over / Roast Status */}
      {mode === 'coach' && (activeChess?.isGameOver() || coachFlagged) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-white">
          <span className="font-semibold">
            {coachFlagged
              ? `${coachFlagged === 'white' ? 'Black' : 'White'} wins on time!`
              : activeChess?.isCheckmate()
                ? `${activeChess.turn() === 'w' ? 'Black' : 'White'} wins by checkmate!`
                : 'Game Over — Draw'}
          </span>
          <button
            type="button"
            onClick={handleResetTimeline}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Match
          </button>
        </div>
      )}

      {/* Fixed-height Blunder Roast Bar (Coach mode) */}
      {mode === 'coach' && (
        <div
          className={`flex min-h-[54px] items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
            blunderRoast?.severity === 'catastrophic' || blunderRoast?.severity === 'blunder'
              ? 'border-rose-500/45 bg-rose-950/40 text-rose-100'
              : blunderRoast?.severity === 'mistake'
                ? 'border-amber-500/40 bg-amber-950/35 text-amber-100'
                : blunderRoast?.severity === 'best'
                  ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-100'
                  : 'border-white/8 bg-black/20 text-zinc-500'
          }`}
        >
          {blunderRoast ? (
            <>
              <div className="shrink-0">
                {blunderRoast.severity === 'best' ? (
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Skull
                    className={`h-4 w-4 ${
                      blunderRoast.severity === 'mistake' ? 'text-amber-400' : 'text-rose-400'
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase">
                    {blunderRoast.title}
                  </span>
                  <span className="font-mono text-xs font-bold">{blunderRoast.san}</span>
                </div>
                <p className="text-xs leading-snug opacity-90">{blunderRoast.text}</p>
              </div>
            </>
          ) : (
            <span className="text-xs">
              Coach Roast Feed: Make a move — blunders will get roasted live here.
            </span>
          )}
        </div>
      )}

      {/* Studio Action Toolbar + Timer Controls */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 px-3 py-2"
        style={{ backgroundColor: theme.bgPanel }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            title="Flip Board"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Flip
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !hoverMoveMode
              setHoverMoveMode(next)
              localStorage.setItem('chesslyzer_hover_move', String(next))
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              hoverMoveMode
                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
            title="When enabled: click a piece to select, then hover cursor over a highlighted square to move"
          >
            <MousePointer className="h-3.5 w-3.5" />
            Hover Move
          </button>

          {(mode === 'coach' || mode === 'sandbox') && !isEditingBoard && (
            <>
              <button
                type="button"
                disabled={viewStep <= 0}
                onClick={() => setViewStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={viewStep >= timeline.length - 1}
                onClick={() => setViewStep((s) => Math.min(timeline.length - 1, s + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-40"
              >
                Redo
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetTimeline}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </>
          )}
        </div>

        {mode === 'coach' ? (
          <div className="flex items-center gap-1.5">
            <select
              value={coachTimerPreset.label}
              onChange={(e) => {
                const found = COACH_TIMER_PRESETS.find((p) => p.label === e.target.value)
                if (found) selectCoachTimerPreset(found)
              }}
              className="rounded-lg border border-white/10 bg-black/35 px-2 py-1 font-mono text-[11px] text-zinc-200 outline-none"
              title="Coach Timer Preset"
            >
              {COACH_TIMER_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCoachTimerRunning((r) => !r)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                coachTimerRunning
                  ? 'border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10'
                  : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
              }`}
              title={coachTimerRunning ? 'Pause Timer' : 'Start Timer'}
            >
              {coachTimerRunning ? (
                <>
                  <Pause className="h-3 w-3" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" /> Start
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
            {activeChess && (
              <>
                <span
                  className={`h-2.5 w-2.5 rounded-full border ${
                    activeChess.turn() === 'w'
                      ? 'border-zinc-300 bg-white'
                      : 'border-zinc-500 bg-zinc-900'
                  }`}
                />
                <span>{activeChess.turn() === 'w' ? 'White to move' : 'Black to move'}</span>
              </>
            )}
          </div>
        )}
      </div>

      {mode === 'coach' && (
        <CoachControlBar
          analyzing={coachAnalyzing}
          error={coachError}
          depth={coachDepth}
          onDepthChange={setCoachDepth}
          toggles={coachToggles}
          onToggleChange={(key) =>
            setCoachToggles((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          previewLabel={previewLine.label}
          onClearPreview={() =>
            setPreviewLine({ moves: [], label: null, locked: false, lockKey: null })
          }
          aiEnabled={analyzerAiEnabled}
          onAiEnabledChange={handleToggleAnalyzerAi}
          aiElo={analyzerAiElo}
          onAiEloChange={setAnalyzerAiElo}
          humanSide={analyzerHumanSide}
          onHumanSideChange={handleAnalyzerHumanSideChange}
          aiThinking={analyzerAiThinking}
          panelStyle={{ backgroundColor: theme.bgPanel }}
        />
      )}

      {mode === 'coach' && !isEditingBoard && (
        <MoveHistory
          moves={displayedMoves}
          viewIndex={viewStep - 1}
          onSelectIndex={(idx) => setViewStep(idx + 1)}
        />
      )}
    </div>
  )

  return (
    <div
      className="min-h-screen text-zinc-100 transition-colors duration-200"
      style={{ backgroundColor: mode === 'home' ? '#050608' : theme.bgApp }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-white/10"
        style={{
          backgroundColor: mode === 'home' ? 'rgba(9, 11, 15, 0.94)' : theme.bgPanel,
        }}
      >
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/chesslyzer-icon.svg"
              alt="Chesslyzer"
              className="h-9 w-9 rounded-lg object-cover shadow-sm ring-1 ring-white/15"
            />
            <div>
              <div className="font-display text-sm font-extrabold tracking-tight text-white">
                Chesslyzer
              </div>
              <div className="text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
                Analyze the Blunders
              </div>
            </div>
          </div>

          <nav
            className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 p-1"
            style={{ backgroundColor: theme.bgInset }}
          >
            {MODES.map((m) => {
              const Icon = m.icon
              const active = mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id !== 'sandbox') setIsEditingBoard(false)
                    setMode(m.id)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'text-zinc-950 font-semibold shadow-sm'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`}
                  style={active ? { backgroundColor: theme.accent } : undefined}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Theme + Sound + Engine Status */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/25 px-2 py-1">
              <Palette className="h-3.5 w-3.5 text-zinc-400" />
              <select
                value={themeId}
                onChange={(e) => {
                  setThemeId(e.target.value)
                  localStorage.setItem('chesslyzer_theme', e.target.value)
                }}
                className="bg-transparent text-xs font-medium text-zinc-200 outline-none"
                aria-label="Board Theme"
              >
                {Object.values(THEMES).map((t) => (
                  <option key={t.id} value={t.id} className="bg-zinc-900 text-zinc-100">
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled
                setSoundEnabled(next)
                localStorage.setItem('chesslyzer_sound', String(next))
                if (next) playChessSound('move', true)
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
              title={soundEnabled ? 'Mute Sounds' : 'Enable Sounds'}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
            </button>

            <div className="hidden items-center gap-1.5 text-[11px] text-zinc-400 xl:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  engineStatus.available ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>{engineStatus.available ? 'AI Ready' : 'No AI Engine'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <ChessboardProvider
        options={{
          id: 'chesslyzer-board',
          position: boardPosition,
          boardOrientation: orientation,
          onPieceDrop: handlePieceDrop,
          onSquareClick: handleSquareClick,
          onSquareRightClick: handleSquareRightClick,
          onMouseOverSquare: handleMouseOverSquare,
          dragActivationDistance: 1,
          canDragPiece: ({ isSparePiece, piece }) => {
            if (mode === 'sandbox' && isEditingBoard) return true
            if (isSparePiece) return false
            if (!activeChess) return false
            const pieceColor = piece?.pieceType?.[0] === 'w' ? 'white' : 'black'
            if (mode === 'coach' && analyzerAiEnabled) {
              if (coachFlagged || activeChess.isGameOver() || analyzerAiThinking) return false
              const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
              return pieceColor === analyzerHumanSide && turnSide === analyzerHumanSide
            }
            if (mode === 'computer') {
              if (!cpuState.active || cpuState.over || cpuState.thinking) return false
              const turnSide = activeChess.turn() === 'w' ? 'white' : 'black'
              return pieceColor === cpuState.humanSide && turnSide === cpuState.humanSide
            }
            if (mode === 'multiplayer') {
              if (!roomState || roomState.status !== 'active') return false
              return (
                roomState.your_role === pieceColor && roomState.turn === roomState.your_role
              )
            }
            return true
          },
          squareStyles,
          animationDurationInMs: 160,
          showAnimations: !(mode === 'sandbox' && isEditingBoard),
          allowDragOffBoard: mode === 'sandbox' && isEditingBoard,
          allowDrawingArrows: !(mode === 'sandbox' && isEditingBoard),
          clearArrowsOnPositionChange: true,
          darkSquareStyle: { backgroundColor: theme.darkSquare },
          lightSquareStyle: { backgroundColor: theme.lightSquare },
          darkSquareNotationStyle: {
            color: '#000000',
            fontSize: '11px',
            fontWeight: 700,
          },
          lightSquareNotationStyle: {
            color: '#000000',
            fontSize: '11px',
            fontWeight: 700,
          },
          boardStyle: {
            borderRadius: '6px',
            overflow: 'hidden',
          },
        }}
      >
        {mode === 'home' ? (
          <HomePage
            onSelectMode={(nextMode) => {
              setIsEditingBoard(false)
              setMode(nextMode)
            }}
            onQuickJoinRoom={(code) => {
              setMode('multiplayer')
              connectToRoom(code)
            }}
            engineStatus={engineStatus}
            tunnelStatus={tunnelStatus}
            theme={theme}
          />
        ) : mode === 'computer' && !cpuState.active ? (
          <main className="mx-auto flex max-w-[1680px] items-center justify-center px-4 py-8">
            <ComputerSetupView
              engineStatus={engineStatus}
              onConfigureEngine={handleConfigureEngine}
              elo={cpuElo}
              onEloChange={setCpuElo}
              playerColor={cpuPlayerPref}
              onPlayerColorChange={setCpuPlayerPref}
              timeControl={cpuTimeControl}
              onTimeControlChange={setCpuTimeControl}
              onStartNewGame={handleStartComputerGame}
              panelStyle={{ backgroundColor: theme.bgPanel }}
            />
          </main>
        ) : (
          /* 3-Column Centered Layout on ALL active board pages */
          <main className="mx-auto grid max-w-[1680px] grid-cols-1 items-start gap-4 px-4 py-4 lg:grid-cols-[minmax(280px,360px)_minmax(420px,580px)_minmax(280px,360px)] lg:justify-center">
            {/* Left Panel */}
            <div className="order-2 lg:order-1">
              {mode === 'coach' && (
                <SideCoachColumn
                  roleTitle="Your Playing Side"
                  sideLabel={yourSideKey === 'white' ? 'White' : 'Black'}
                  sideKey={yourSideKey}
                  data={coachAnalysis?.[yourSideKey]}
                  isActiveSide={coachAnalysis?.active_side === yourSideKey}
                  onPreviewStart={handlePreviewStart}
                  onPreviewEnd={handlePreviewEnd}
                  onApplyMove={handleCoachApplyMove}
                  lockedPreviewUci={previewLine.locked ? previewLine.lockKey : null}
                  panelStyle={{ backgroundColor: theme.bgPanel }}
                />
              )}

              {mode === 'sandbox' && (
                <BoardEditorLeft
                  isEditingBoard={isEditingBoard}
                  onToggleEditMode={handleToggleEditMode}
                  onClearBoard={() => {
                    setEditorPos({})
                    setEditorSelectedSquare(null)
                  }}
                  onResetBoard={() => {
                    setEditorPos(fenToPositionObject(START_FEN))
                    setEditorSelectedSquare(null)
                  }}
                  editorTurn={editorTurn}
                  onEditorTurnChange={setEditorTurn}
                  editorCastling={editorCastling}
                  onEditorCastlingChange={setEditorCastling}
                  onApplyEditorToPlay={handleApplyEditorToPlay}
                  editorBrush={editorBrush}
                  onEditorBrushChange={(nextBrush) => {
                    setEditorBrush(nextBrush)
                    setEditorSelectedSquare(null)
                  }}
                  editorSelectedSquare={editorSelectedSquare}
                  hasSelectedPiece={Boolean(
                    editorSelectedSquare && editorPos[editorSelectedSquare]
                  )}
                  onDeleteSelected={handleDeleteEditorSelected}
                  panelStyle={{ backgroundColor: theme.bgPanel }}
                />
              )}

              {mode === 'computer' && (
                <ComputerCornerPanel
                  elo={cpuElo}
                  timeControl={cpuTimeControl}
                  humanSide={cpuState.humanSide}
                  clocks={cpuState.clocks}
                  thinking={cpuState.thinking}
                  gameStatus={cpuState}
                  onStartNewGame={handleStartComputerGame}
                  onChangeSettings={() =>
                    setCpuState((prev) => ({ ...prev, active: false }))
                  }
                  onResign={() => {
                    playChessSound('game_end', soundEnabled)
                    setCpuState((prev) => ({
                      ...prev,
                      over: `${
                        prev.humanSide === 'white' ? 'Black' : 'White'
                      } wins by resignation`,
                    }))
                  }}
                  panelStyle={{ backgroundColor: theme.bgPanel }}
                />
              )}

              {mode === 'multiplayer' && (
                <MultiplayerPanel
                  roomState={effectiveRoomState}
                  connected={roomConnected}
                  error={roomError}
                  lanIp={lanIp}
                  tunnelStatus={tunnelStatus}
                  tunnelStarting={tunnelStarting}
                  onStartTunnel={handleStartTunnel}
                  onStopTunnel={handleStopTunnel}
                  playerName={playerName}
                  onPlayerNameChange={(name) => {
                    setPlayerName(name)
                    localStorage.setItem('chesslyzer_name', name)
                  }}
                  onCreateRoom={handleCreateRoom}
                  onJoinRoom={connectToRoom}
                  onLeaveRoom={handleLeaveRoom}
                  onResign={() => sendRoomAction({ type: 'resign' })}
                  onOfferDraw={() => sendRoomAction({ type: 'offer_draw' })}
                  onAcceptDraw={() => sendRoomAction({ type: 'accept_draw' })}
                  onDeclineDraw={() => sendRoomAction({ type: 'decline_draw' })}
                  onRematch={() => sendRoomAction({ type: 'rematch' })}
                  panelStyle={{ backgroundColor: theme.bgPanel }}
                />
              )}
            </div>

            {/* Middle: Centered Chessboard */}
            <div className="order-1 w-full lg:order-2">{renderCenterBoardArea()}</div>

            {/* Right Panel */}
            <div className="order-3 lg:order-3">
              {mode === 'coach' && (
                <SideCoachColumn
                  roleTitle="Opponent Side"
                  sideLabel={oppSideKey === 'white' ? 'White' : 'Black'}
                  sideKey={oppSideKey}
                  data={coachAnalysis?.[oppSideKey]}
                  isActiveSide={coachAnalysis?.active_side === oppSideKey}
                  onPreviewStart={handlePreviewStart}
                  onPreviewEnd={handlePreviewEnd}
                  onApplyMove={handleCoachApplyMove}
                  lockedPreviewUci={previewLine.locked ? previewLine.lockKey : null}
                  panelStyle={{ backgroundColor: theme.bgPanel }}
                />
              )}

              {mode === 'sandbox' && (
                <div className="flex flex-col gap-3">
                  <SandboxFenPgnRight
                    fen={activeFen}
                    pgn={currentPgn}
                    onLoadFen={handleLoadFen}
                    onLoadPgn={handleLoadPgn}
                    panelStyle={{ backgroundColor: theme.bgPanel }}
                  />
                  {!isEditingBoard && (
                    <MoveHistory
                      moves={displayedMoves}
                      viewIndex={viewStep - 1}
                      onSelectIndex={(idx) => setViewStep(idx + 1)}
                    />
                  )}
                </div>
              )}

              {mode === 'computer' && (
                <MoveHistory
                  moves={displayedMoves}
                  viewIndex={displayedMoves.length - 1}
                />
              )}

              {mode === 'multiplayer' && (
                <div className="flex flex-col gap-3">
                  {roomState?.status === 'finished' && roomState?.moves?.length > 0 ? (
                    <GameReviewPanel
                      review={mpReview}
                      loading={mpReviewLoading}
                      error={mpReviewError}
                      yourRole={roomState.your_role}
                      selectedPly={mpReviewPly}
                      onSelectPly={setMpReviewPly}
                      onAnalyze={() => runMpGameReview(roomState.moves)}
                      onOpenInAnalyzer={handleOpenReviewInAnalyzer}
                      panelStyle={{ backgroundColor: theme.bgPanel }}
                    />
                  ) : (
                    <>
                      <MoveHistory
                        moves={displayedMoves}
                        viewIndex={displayedMoves.length - 1}
                      />
                      <div
                        className="rounded-xl border border-white/10 p-3.5 text-xs text-zinc-400"
                        style={{ backgroundColor: theme.bgPanel }}
                      >
                        <div className="font-semibold text-zinc-200">Post-Match Analyzer</div>
                        <p className="mt-1 leading-relaxed">
                          When the match ends (win, loss, or draw), your full blunder recap,
                          accuracy scores, best moves, and alternative lines will appear right here.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </main>
        )}
      </ChessboardProvider>

      {pendingPromo && (
        <PromotionModal
          color={pendingPromo.color}
          onSelect={(promoPiece) => {
            const { from, to } = pendingPromo
            setPendingPromo(null)
            executeMove(from, to, promoPiece)
          }}
          onCancel={() => setPendingPromo(null)}
        />
      )}
    </div>
  )
}
