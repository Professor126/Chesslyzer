import React, { useState } from 'react'
import {
  Activity,
  Check,
  Copy,
  Eye,
  Flag,
  Globe,
  Handshake,
  LogOut,
  Plus,
  RefreshCw,
  Users,
  Wifi,
} from 'lucide-react'
import { formatClock } from '../utils/chessHelpers'

const ROOM_TIME_PRESETS = [
  { label: '3+2', initial: 180, inc: 2 },
  { label: '5+0', initial: 300, inc: 0 },
  { label: '10+0', initial: 600, inc: 0 },
  { label: '15+10', initial: 900, inc: 10 },
  { label: '∞', initial: 0, inc: 0 },
]

export default function MultiplayerPanel({
  roomState,
  connected,
  error,
  lanIp,
  tunnelStatus,
  tunnelStarting,
  onStartTunnel,
  onStopTunnel,
  playerName,
  onPlayerNameChange,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onResign,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onRematch,
  panelStyle,
}) {
  const [joinCode, setJoinCode] = useState('')
  const [timePreset, setTimePreset] = useState(ROOM_TIME_PRESETS[0])
  const [hostColor, setHostColor] = useState('white')
  const [autoPublicLink, setAutoPublicLink] = useState(true)
  const [copied, setCopied] = useState(null)

  const isLocalOrigin =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'

  // Automatically prefer the active public tunnel URL if available
  const baseShareOrigin = tunnelStatus?.public_url
    ? tunnelStatus.public_url
    : window.location.origin

  const inviteUrl = roomState ? `${baseShareOrigin}/?room=${roomState.room_code}` : ''
  const lanUrl =
    roomState && lanIp && lanIp !== '127.0.0.1'
      ? `${window.location.protocol}//${lanIp}:${window.location.port || (window.location.protocol === 'https:' ? '443' : '80')}/?room=${roomState.room_code}`
      : ''

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      // ignore
    }
  }

  if (!roomState) {
    return (
      <div className="flex flex-col gap-3">
        <div
          className="space-y-3.5 rounded-xl border border-white/10 p-3.5"
          style={panelStyle}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">Multiplayer</h2>
            </div>
            {tunnelStatus?.running && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Wifi className="h-3 w-3" />
                Public Online
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-zinc-400">
            Create a room to get a shareable link automatically. Works on local Wi-Fi or
            worldwide via built-in Cloudflare Tunnel.
          </p>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
              Your Display Name
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              maxLength={24}
              placeholder="Player"
              className="w-full rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500/50"
            />
          </div>

          <div className="space-y-2.5 border-t border-white/8 pt-3">
            <div className="text-xs font-semibold text-zinc-200">Host New Room</div>
            <div className="grid grid-cols-5 gap-1.5">
              {ROOM_TIME_PRESETS.map((tc) => (
                <button
                  key={tc.label}
                  type="button"
                  onClick={() => setTimePreset(tc)}
                  className={`rounded-lg border py-1.5 font-mono text-xs font-medium transition ${
                    timePreset.label === tc.label
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/8 bg-black/25 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {['white', 'random', 'black'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setHostColor(c)}
                  className={`rounded-lg border py-1.5 text-xs font-medium capitalize transition ${
                    hostColor === c
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/8 bg-black/25 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {isLocalOrigin && tunnelStatus?.installed && (
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/25 px-2.5 py-2 text-[11px] text-zinc-300">
                <span>Auto-generate worldwide public link</span>
                <input
                  type="checkbox"
                  checked={autoPublicLink}
                  onChange={(e) => setAutoPublicLink(e.target.checked)}
                  className="accent-emerald-500"
                />
              </label>
            )}

            <button
              type="button"
              disabled={tunnelStarting}
              onClick={() =>
                onCreateRoom(
                  timePreset.initial,
                  timePreset.inc,
                  hostColor,
                  isLocalOrigin && autoPublicLink && tunnelStatus?.installed
                )
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {tunnelStarting ? (
                <>
                  <Activity className="h-3.5 w-3.5 animate-spin" />
                  Creating Worldwide Link…
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  Create Shareable Room
                </>
              )}
            </button>
          </div>

          <div className="space-y-2 border-t border-white/8 pt-3">
            <div className="text-xs font-semibold text-zinc-200">Join Existing Room</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={8}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 font-mono text-xs tracking-widest text-zinc-100 uppercase outline-none focus:border-emerald-500/50"
              />
              <button
                type="button"
                onClick={() => joinCode.trim() && onJoinRoom(joinCode.trim())}
                className="rounded-lg border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
              >
                Join
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>
      </div>
    )
  }

  const role = roomState.your_role
  const opponentRole = role === 'white' ? 'black' : role === 'black' ? 'white' : null
  const pendingDrawFromOpponent =
    roomState.draw_offer_by && opponentRole && roomState.draw_offer_by === opponentRole

  return (
    <div className="flex flex-col gap-3">
      {/* Room Header & Invite */}
      <div className="space-y-3 rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className="font-mono text-sm font-bold tracking-wider text-white">
              ROOM {roomState.room_code}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300">
              <Eye className="h-3 w-3" />
              {roomState.spectators}
            </span>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
            >
              <LogOut className="h-3 w-3" />
              Leave
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-white/8 bg-black/30 px-2.5 py-2">
          <span className="text-[11px] text-zinc-400">Your Seat</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
              role === 'spectator'
                ? 'bg-zinc-800 text-zinc-300'
                : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {role === 'spectator' ? 'Spectating (Read-Only)' : `Playing ${role}`}
          </span>
        </div>

        {/* Shareable Invite Links */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
              {tunnelStatus?.public_url ? 'Worldwide Invite URL' : 'Shareable Invite URL'}
            </span>
            {isLocalOrigin && tunnelStatus?.installed && !tunnelStatus?.running && (
              <button
                type="button"
                disabled={tunnelStarting}
                onClick={onStartTunnel}
                className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
              >
                <Wifi className="h-3 w-3" />
                {tunnelStarting ? 'Connecting…' : 'Go Worldwide'}
              </button>
            )}
            {tunnelStatus?.running && (
              <button
                type="button"
                onClick={onStopTunnel}
                className="text-[10px] text-zinc-400 hover:text-zinc-200"
              >
                Stop Tunnel
              </button>
            )}
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/35 px-2 py-1 font-mono text-[11px] text-zinc-300 outline-none"
            />
            <button
              type="button"
              onClick={() => copyText('url', inviteUrl)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              {copied === 'url' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied === 'url' ? 'Copied' : 'Copy'}
            </button>
          </div>
          {lanUrl && (
            <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
              <span className="truncate font-mono">LAN: {lanUrl}</span>
              <button
                type="button"
                onClick={() => copyText('lan', lanUrl)}
                className="shrink-0 text-zinc-400 hover:text-white"
              >
                {copied === 'lan' ? 'Copied' : 'Copy LAN'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Live Players & Clocks */}
      <div className="grid grid-cols-2 gap-2.5">
        {['white', 'black'].map((side) => {
          const info = roomState[side]
          const isTurn = roomState.status === 'active' && roomState.turn === side
          return (
            <div
              key={side}
              className={`rounded-xl border p-3 transition ${
                isTurn ? 'border-emerald-500/45' : 'border-white/10'
              }`}
              style={panelStyle}
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="flex items-center gap-1.5 truncate font-medium text-zinc-200">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      info.connected ? 'bg-emerald-400' : 'bg-zinc-600'
                    }`}
                  />
                  {info.claimed ? info.name : `Waiting (${side})`}
                </span>
                <span className="uppercase text-zinc-500">{side[0]}</span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-white">
                {roomState.initial_seconds === 0 ? '∞' : formatClock(info.time_ms)}
              </div>
            </div>
          )
        })}
      </div>

      {/* Status & Actions */}
      <div className="space-y-2.5 rounded-xl border border-white/10 p-3.5" style={panelStyle}>
        {roomState.status === 'waiting' && (
          <div className="flex items-center gap-2 text-xs text-amber-300">
            <Users className="h-4 w-4 shrink-0" />
            Waiting for opponent to join using code{' '}
            <span className="font-mono font-bold">{roomState.room_code}</span>…
          </div>
        )}

        {roomState.status === 'finished' && (
          <div className="rounded-lg border border-white/10 bg-black/35 p-2.5 text-center">
            <div className="font-mono text-sm font-bold text-white">{roomState.result}</div>
            <div className="mt-0.5 text-xs text-zinc-400">{roomState.termination}</div>
          </div>
        )}

        {pendingDrawFromOpponent && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <span>Opponent offers a draw</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onAcceptDraw}
                className="rounded bg-emerald-500 px-2 py-0.5 font-semibold text-zinc-950"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={onDeclineDraw}
                className="rounded bg-white/10 px-2 py-0.5 text-zinc-200"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {role !== 'spectator' && roomState.status === 'active' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onOfferDraw}
              disabled={roomState.draw_offer_by === role}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
            >
              <Handshake className="h-3.5 w-3.5" />
              {roomState.draw_offer_by === role ? 'Draw Offered' : 'Offer Draw'}
            </button>
            <button
              type="button"
              onClick={onResign}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <Flag className="h-3.5 w-3.5" />
              Resign
            </button>
          </div>
        )}

        {role !== 'spectator' && roomState.status === 'finished' && (
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {roomState.rematch_votes?.includes(role)
              ? 'Rematch Requested (Waiting)…'
              : 'Request Rematch'}
          </button>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}
