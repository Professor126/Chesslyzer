export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

export function buildWsUrl(path) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}${path}`
}

export function formatClock(ms) {
  if (ms === null || ms === undefined) return '∞'
  const clamped = Math.max(0, ms)
  const totalSec = Math.floor(clamped / 1000)
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  if (clamped < 10000 && clamped > 0) {
    const tenths = Math.floor((clamped % 1000) / 100)
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/**
 * Convert a FEN placement string into react-chessboard v5 PositionDataType.
 * Works even for partial/kingless editor boards.
 */
export function fenToPositionObject(fen) {
  const placement = (fen || START_FEN).trim().split(' ')[0]
  const rows = placement.split('/')
  const pos = {}
  if (rows.length !== 8) return pos

  for (let r = 0; r < 8; r++) {
    const rank = 8 - r
    let fileIdx = 0
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        fileIdx += parseInt(ch, 10)
      } else {
        const isWhite = ch === ch.toUpperCase()
        const pieceType = `${isWhite ? 'w' : 'b'}${ch.toUpperCase()}`
        const sq = `${FILES[fileIdx]}${rank}`
        pos[sq] = { pieceType }
        fileIdx += 1
      }
    }
  }
  return pos
}

/**
 * Convert react-chessboard v5 PositionDataType back to a FEN string.
 */
export function positionObjectToFen(pos, turn = 'w', castling = '-', ep = '-') {
  const ranks = []
  for (let r = 8; r >= 1; r--) {
    let row = ''
    let empty = 0
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${r}`
      const entry = pos[sq]
      if (!entry || !entry.pieceType) {
        empty += 1
      } else {
        if (empty > 0) {
          row += String(empty)
          empty = 0
        }
        const color = entry.pieceType[0]
        const type = entry.pieceType[1]
        row += color === 'w' ? type.toUpperCase() : type.toLowerCase()
      }
    }
    if (empty > 0) row += String(empty)
    ranks.push(row)
  }
  return `${ranks.join('/')} ${turn} ${castling || '-'} ${ep || '-'} 0 1`
}

export function squareToCoords(square, orientation = 'white') {
  const fileIdx = FILES.indexOf(square[0])
  const rankIdx = parseInt(square[1], 10) - 1
  if (orientation === 'white') {
    return {
      x: fileIdx * 100 + 50,
      y: (7 - rankIdx) * 100 + 50,
    }
  }
  return {
    x: (7 - fileIdx) * 100 + 50,
    y: rankIdx * 100 + 50,
  }
}

export function isPromotionMove(chessInstance, from, to) {
  const piece = chessInstance.get(from)
  if (!piece || piece.type !== 'p') return false
  const targetRank = to[1]
  return (piece.color === 'w' && targetRank === '8') || (piece.color === 'b' && targetRank === '1')
}
