/**
 * Offline Web Audio synthesizer for crisp chess wooden/tactile sound effects.
 */

let audioCtx = null

function getCtx() {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (Ctx) audioCtx = new Ctx()
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function playWoodThock(ctx, startTime, freq = 190, gainAmt = 0.28, dur = 0.065) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(freq, startTime)
  osc.frequency.exponentialRampToValueAtTime(55, startTime + dur)

  gain.gain.setValueAtTime(gainAmt, startTime)
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(startTime)
  osc.stop(startTime + dur)

  // Short filtered click transient for wooden attack
  const bufferSize = Math.floor(ctx.sampleRate * 0.018)
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28))
  }
  const noise = ctx.createBufferSource()
  noise.buffer = noiseBuffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1100, startTime)
  filter.Q.setValueAtTime(1.8, startTime)

  const noiseGain = ctx.createGain()
  noiseGain.gain.setValueAtTime(gainAmt * 0.9, startTime)
  noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.018)

  noise.connect(filter)
  filter.connect(noiseGain)
  noiseGain.connect(ctx.destination)
  noise.start(startTime)
}

export function playChessSound(type, enabled = true) {
  if (!enabled) return
  const ctx = getCtx()
  if (!ctx) return

  const now = ctx.currentTime

  switch (type) {
    case 'capture': {
      playWoodThock(ctx, now, 250, 0.34, 0.07)
      playWoodThock(ctx, now + 0.032, 160, 0.24, 0.055)
      break
    }
    case 'castle': {
      playWoodThock(ctx, now, 185, 0.26, 0.055)
      playWoodThock(ctx, now + 0.075, 220, 0.28, 0.065)
      break
    }
    case 'check': {
      playWoodThock(ctx, now, 220, 0.3, 0.06)
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(660, now)
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.14)
      gain.gain.setValueAtTime(0.14, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.16)
      break
    }
    case 'promote': {
      playWoodThock(ctx, now, 220, 0.26, 0.06)
      ;[523.25, 659.25, 783.99].forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(f, now + idx * 0.045)
        g.gain.setValueAtTime(0.1, now + idx * 0.045)
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.18)
        osc.connect(g)
        g.connect(ctx.destination)
        osc.start(now + idx * 0.045)
        osc.stop(now + idx * 0.045 + 0.19)
      })
      break
    }
    case 'game_end': {
      ;[440, 554.37, 659.25].forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(f, now + idx * 0.06)
        g.gain.setValueAtTime(0.13, now + idx * 0.06)
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.35)
        osc.connect(g)
        g.connect(ctx.destination)
        osc.start(now + idx * 0.06)
        osc.stop(now + idx * 0.06 + 0.36)
      })
      break
    }
    case 'blunder': {
      // Comedic descending low brass-like "uh-oh" buzz
      ;[240, 175].forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sawtooth'
        const t = now + idx * 0.13
        osc.frequency.setValueAtTime(f, t)
        osc.frequency.linearRampToValueAtTime(f * 0.84, t + 0.12)
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.setValueAtTime(650, t)
        g.gain.setValueAtTime(0.09, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
        osc.connect(lp)
        lp.connect(g)
        g.connect(ctx.destination)
        osc.start(t)
        osc.stop(t + 0.16)
      })
      break
    }
    case 'move':
    default: {
      playWoodThock(ctx, now, 195, 0.28, 0.06)
      break
    }
  }
}

export function pickMoveSound(moveObj, chessAfter) {
  if (!moveObj) return 'move'
  if (chessAfter && chessAfter.isGameOver()) return 'game_end'
  if (chessAfter && chessAfter.inCheck()) return 'check'
  if (moveObj.promotion) return 'promote'
  if (moveObj.flags && (moveObj.flags.includes('k') || moveObj.flags.includes('q'))) {
    return 'castle'
  }
  if (moveObj.captured || (moveObj.san && moveObj.san.includes('x'))) return 'capture'
  return 'move'
}
