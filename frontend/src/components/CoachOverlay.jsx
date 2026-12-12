import React from 'react'
import { squareToCoords } from '../utils/chessHelpers'

const ROLE_COLORS = {
  best: '#10b981', // Emerald Green
  predictable: '#f59e0b', // Amber
  worst: '#ef4444', // Crimson Red
  preview: '#38bdf8', // Sky Blue
}

function shortenArrow(x1, y1, x2, y2, headOffset = 18, startOffset = 16) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 1) return { sx: x1, sy: y1, ex: x2, ey: y2 }
  const ux = dx / len
  const uy = dy / len
  return {
    sx: x1 + ux * startOffset,
    sy: y1 + uy * startOffset,
    ex: x2 - ux * headOffset,
    ey: y2 - uy * headOffset,
  }
}

export default function CoachOverlay({
  analysis,
  orientation = 'white',
  toggles,
  previewMoves = [],
  reviewPly = null,
}) {
  const items = []

  if (reviewPly) {
    if (reviewPly.best && reviewPly.best.uci !== reviewPly.uci) {
      items.push({
        key: `rev-best-${reviewPly.ply}`,
        from: reviewPly.best.from,
        to: reviewPly.best.to,
        color: ROLE_COLORS.best,
        dashed: false,
        opacity: 0.92,
        width: 5.6,
        badge: '★',
        sideOffset: 0,
      })
    }
    if (reviewPly.alternatives && reviewPly.alternatives[0]) {
      const alt = reviewPly.alternatives[0]
      if (alt.uci !== reviewPly.uci && alt.uci !== reviewPly.best?.uci) {
        items.push({
          key: `rev-alt-${reviewPly.ply}`,
          from: alt.from,
          to: alt.to,
          color: ROLE_COLORS.preview,
          dashed: true,
          opacity: 0.8,
          width: 4.0,
          badge: '2',
          sideOffset: 0,
        })
      }
    }
    if (
      reviewPly.classification === 'blunder' ||
      reviewPly.classification === 'mistake' ||
      reviewPly.classification === 'inaccuracy'
    ) {
      items.push({
        key: `rev-played-${reviewPly.ply}`,
        from: reviewPly.from,
        to: reviewPly.to,
        color:
          reviewPly.classification === 'inaccuracy'
            ? ROLE_COLORS.predictable
            : ROLE_COLORS.worst,
        dashed: false,
        opacity: 0.85,
        width: 4.5,
        badge: reviewPly.classification === 'blunder' ? '??' : '?',
        sideOffset: 0,
      })
    }
  } else if (previewMoves && previewMoves.length > 0) {
    previewMoves.slice(0, 6).forEach((uci, idx) => {
      if (!uci || uci.length < 4) return
      items.push({
        key: `preview-${idx}-${uci}`,
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        color: ROLE_COLORS.preview,
        dashed: idx % 2 === 1,
        opacity: Math.max(0.5, 0.94 - idx * 0.08),
        width: idx === 0 ? 5.8 : 4.2,
        badge: String(idx + 1),
        sideOffset: 0,
      })
    })
  } else if (analysis) {
    const pushSide = (sideKey, sideData, isDashed, sideOffset) => {
      if (!sideData || !sideData.available) return
      const roles = ['worst', 'predictable', 'best']
      const seenKey = new Set()

      roles.forEach((role) => {
        if (!toggles[role]) return
        const moveObj = sideData[role]
        if (!moveObj) return
        const moveKey = `${moveObj.from}-${moveObj.to}`
        if (role !== 'best' && seenKey.has(moveKey)) return
        seenKey.add(moveKey)

        items.push({
          key: `${sideKey}-${role}-${moveKey}`,
          from: moveObj.from,
          to: moveObj.to,
          color: ROLE_COLORS[role],
          dashed: isDashed,
          opacity: role === 'best' ? 0.92 : 0.84,
          width: role === 'best' ? 5.6 : 4.2,
          badge: sideKey === 'white' ? 'W' : 'B',
          sideOffset,
        })
      })
    }

    if (toggles.black) {
      pushSide('black', analysis.black, true, 4.5)
    }
    if (toggles.white) {
      pushSide('white', analysis.white, false, -4.5)
    }
  }

  if (items.length === 0) return null

  return (
    <svg
      viewBox="0 0 800 800"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        {Object.values(ROLE_COLORS).map((color) => (
          <marker
            key={color}
            id={`head-${color.replace('#', '')}`}
            viewBox="0 0 12 12"
            refX="8.5"
            refY="6"
            markerWidth="3.6"
            markerHeight="3.6"
            orient="auto-start-reverse"
          >
            <path d="M 1 2 L 10.5 6 L 1 10 L 3.2 6 z" fill={color} />
          </marker>
        ))}
      </defs>

      {items.map((item) => {
        const start = squareToCoords(item.from, orientation)
        const end = squareToCoords(item.to, orientation)

        const dx = end.x - start.x
        const dy = end.y - start.y
        const len = Math.hypot(dx, dy) || 1
        const nx = (-dy / len) * (toggles.white && toggles.black ? item.sideOffset : 0)
        const ny = (dx / len) * (toggles.white && toggles.black ? item.sideOffset : 0)

        const { sx, sy, ex, ey } = shortenArrow(
          start.x + nx,
          start.y + ny,
          end.x + nx,
          end.y + ny,
          20,
          16
        )

        const markerId = `head-${item.color.replace('#', '')}`
        const bx = sx + (ex - sx) * 0.36
        const by = sy + (ey - sy) * 0.36

        return (
          <g key={item.key} opacity={item.opacity}>
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke="#090b0f"
              strokeWidth={item.width + 2.2}
              strokeLinecap="round"
              strokeDasharray={item.dashed ? '11 8' : undefined}
              opacity={0.28}
            />
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke={item.color}
              strokeWidth={item.width}
              strokeLinecap="round"
              strokeDasharray={item.dashed ? '11 8' : undefined}
              markerEnd={`url(#${markerId})`}
            />
            {item.badge && (
              <g transform={`translate(${bx}, ${by})`}>
                <circle r="8.5" fill="#111419" stroke={item.color} strokeWidth="1.6" />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#f8fafc"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {item.badge}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
