const CATASTROPHIC_ROASTS = [
  (san, drop, bestSan) =>
    `${san}?? (${drop}) — The AI literally blinked twice. ${bestSan} was sitting right there.`,
  (san, drop, bestSan) =>
    `Played ${san}?? (${drop}). Congrats, you just speedran self-sabotage instead of ${bestSan}.`,
  (san, drop, bestSan) =>
    `${san}?? (${drop}) — That move belongs in a "What Not To Do" museum. ${bestSan} wins easily.`,
  (san, drop, bestSan) =>
    `Did your mouse slip or was ${san}?? (${drop}) an intentional charity donation? (${bestSan} was best)`,
  (san, drop, bestSan) =>
    `${san}?? (${drop}) — Even a 400 Elo bot is shaking its head right now. Play ${bestSan}!`,
]

const MISTAKE_ROASTS = [
  (san, drop, bestSan) =>
    `${san}? (${drop}) — Ouch, ${bestSan} kept the clamp on and you let them off the hook.`,
  (san, drop, bestSan) =>
    `${san}? (${drop}) — Giving away free equity like it's Black Friday. ${bestSan} was cleaner.`,
  (san, drop, bestSan) =>
    `Played ${san}? (${drop}). Your position just sighed loudly. ${bestSan} was much sharper.`,
]

const WORST_MOVE_ROASTS = [
  (san, drop, bestSan) =>
    `DEAD LAST RANK! ${san}?? (${drop}) was literally the single worst legal move on the board. (${bestSan} was #1)`,
  (san, drop, bestSan) =>
    `Achievement unlocked: Worst Possible Move (${san}??, ${drop}). Out of every legal move, you picked rock bottom over ${bestSan}.`,
]

export function evaluateBlunderRoast(playedMove, priorAnalysis) {
  if (!playedMove || !priorAnalysis) return null
  const sideKey = playedMove.color === 'w' ? 'white' : 'black'
  const sideData = priorAnalysis[sideKey]
  if (!sideData || !sideData.available || !sideData.all_moves?.length) return null

  const uci = `${playedMove.from}${playedMove.to}${playedMove.promotion || ''}`
  const found = sideData.all_moves.find((m) => m.uci === uci)
  if (!found) return null

  const total = sideData.legal_moves_count || sideData.all_moves.length
  const best = sideData.best
  const bestSan = best?.san || 'the best move'
  const deltaCp = found.delta_cp ?? 0
  const dropStr = `${(deltaCp / 100).toFixed(2)}`
  const idx = (playedMove.from.charCodeAt(0) + playedMove.to.charCodeAt(1)) % 10

  // Check if worst legal move (and actually bad, not forced equal moves)
  if (total >= 3 && found.rank === total && deltaCp <= -150) {
    const fn = WORST_MOVE_ROASTS[idx % WORST_MOVE_ROASTS.length]
    return {
      severity: 'catastrophic',
      title: `WORST MOVE (#${found.rank}/${total})`,
      san: `${playedMove.san}??`,
      delta: dropStr,
      bestSan,
      text: fn(playedMove.san, dropStr, bestSan),
    }
  }

  // Major blunder
  if (deltaCp <= -280) {
    const fn = CATASTROPHIC_ROASTS[idx % CATASTROPHIC_ROASTS.length]
    const extra =
      sideData.worst?.uci === uci && sideData.worst?.explanation
        ? ` (${sideData.worst.explanation})`
        : ''
    return {
      severity: 'blunder',
      title: `BLUNDER (#${found.rank}/${total})`,
      san: `${playedMove.san}??`,
      delta: dropStr,
      bestSan,
      text: `${fn(playedMove.san, dropStr, bestSan)}${extra}`,
    }
  }

  // Mistake
  if (deltaCp <= -120) {
    const fn = MISTAKE_ROASTS[idx % MISTAKE_ROASTS.length]
    return {
      severity: 'mistake',
      title: `MISTAKE (#${found.rank}/${total})`,
      san: `${playedMove.san}?`,
      delta: dropStr,
      bestSan,
      text: fn(playedMove.san, dropStr, bestSan),
    }
  }

  // Clean/Best praise (optional subtle feedback or clear roast)
  if (found.rank === 1) {
    return {
      severity: 'best',
      title: `ENGINE TOP #1`,
      san: `${playedMove.san}!`,
      delta: '0.00',
      bestSan,
      text: `Spot-on! ${playedMove.san} is the AI's #1 choice.`,
    }
  }

  return null
}
