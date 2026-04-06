/**
 * App.jsx – Traffic Light Optimizer Dashboard  (v7 — Visual Upgrades IV)
 * ==========================================================================
 * NEW in v7:
 *   - Win-Rate Counter — tracks which agent leads each step, shows % dominance
 *   - Radar Chart — SVG spider chart comparing all agents across 4 metrics
 *   - Toast Notifications — non-blocking pop-ups for key events
 *   - Dim Mode toggle — softens all glows for low-light viewing
 */

import { useState, useEffect, useRef, useCallback } from 'react'

/* ═══════════════════════════════════════════════════════════════════
   CONFIG
═══════════════════════════════════════════════════════════════════ */
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const POLL_MS  = 800

const C = {
  bg        : '#020408',
  surface   : '#070d14',
  card      : '#0b1018',
  border    : '#0e1824',
  borderMid : '#142030',
  baseline  : '#f59e0b',
  ql        : '#a855f7',
  dqn       : '#06b6d4',
  green     : '#22c55e',
  red       : '#ef4444',
  yellow    : '#eab308',
  muted     : '#475569',
  dim       : '#334155',
  text      : '#94a3b8',
  textBright: '#f1f5f9',
  textWhite : '#ffffff',
  label     : '#cbd5e1',   // slate-300 — high-contrast labels
}

/* ═══════════════════════════════════════════════════════════════════
   GLOBAL CSS (injected once into <head>)
═══════════════════════════════════════════════════════════════════ */
const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=JetBrains+Mono:wght@400;600&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html { background: ${C.bg}; }

body {
  background: ${C.bg};
  color: ${C.text};
  font-family: 'JetBrains Mono', monospace;
  min-height: 100vh;
}

/* Grid-paper texture — dimmed so it doesn't compete with text */
body::before {
  content: '';
  position: fixed; inset: 0; z-index: 0; pointer-events: none;
  background-image:
    linear-gradient(${C.border}55 1px, transparent 1px),
    linear-gradient(90deg, ${C.border}55 1px, transparent 1px);
  background-size: 36px 36px;
  opacity: 0.22;
}

#root { position: relative; z-index: 1; }

/* Smooth metric bars */
.metric-fill {
  transition: width 0.65s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Brain-decision flash */
@keyframes brainFlash {
  0%   { box-shadow: 0 0 0 0 var(--fc, #fff8), inset 0 0 20px var(--fc, #fff2); }
  50%  { box-shadow: 0 0 0 6px transparent, inset 0 0 8px transparent; }
  100% { box-shadow: none; }
}
.brain-active { animation: brainFlash 0.55s ease-out forwards; }

/* Best-performer star pulse */
@keyframes starPulse {
  0%,100% { opacity:1; text-shadow: 0 0 6px #eab308, 0 0 12px #eab30888; }
  50%     { opacity:0.7; text-shadow: 0 0 14px #eab308, 0 0 28px #eab308aa; }
}
.star-pulse { animation: starPulse 1.4s ease-in-out infinite; }

/* Flowing car animations */
@keyframes flowDown  { to { transform: translateY(72px); opacity:0; } }
@keyframes flowUp    { to { transform: translateY(-72px); opacity:0; } }
@keyframes flowRight { to { transform: translateX(72px); opacity:0; } }
@keyframes flowLeft  { to { transform: translateX(-72px); opacity:0; } }

/* Panel fade-in */
@keyframes panelIn {
  from { opacity:0; transform: translateY(8px); }
  to   { opacity:1; transform: translateY(0); }
}
.panel-in { animation: panelIn 0.4s ease forwards; }

/* Step counter digit flip */
@keyframes digitFlip {
  0%   { transform: translateY(-6px); opacity:0; }
  100% { transform: translateY(0);    opacity:1; }
}
.digit-flip { animation: digitFlip 0.18s ease forwards; }

/* Gauge ring draw-in */
@keyframes gaugeIn {
  from { stroke-dashoffset: var(--full); }
  to   { stroke-dashoffset: var(--offset); }
}
.gauge-arc { animation: gaugeIn 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards; }

/* Sparkline slide-in */
@keyframes sparkIn {
  from { opacity:0; transform: scaleX(0); transform-origin: left; }
  to   { opacity:1; transform: scaleX(1); }
}
.spark-line { animation: sparkIn 0.5s ease forwards; }

/* Live clock blink colon */
@keyframes colonBlink {
  0%,49% { opacity:1; } 50%,100% { opacity:0.2; }
}
.colon-blink { animation: colonBlink 1s step-end infinite; }

/* Winning panel ambient border pulse */
@keyframes panelWin {
  0%,100% { box-shadow: var(--pw-base), 0 0 0 1px var(--pw-c); }
  50%     { box-shadow: var(--pw-base), 0 0 20px 4px var(--pw-c), 0 0 40px 8px var(--pw-c44); }
}
.panel-winning { animation: panelWin 2.2s ease-in-out infinite; }

/* Trophy drop */
@keyframes trophyDrop {
  0%   { transform: translateY(-16px) scale(0.8); opacity:0; }
  60%  { transform: translateY(4px) scale(1.05); opacity:1; }
  100% { transform: translateY(0) scale(1); opacity:1; }
}
.trophy-drop { animation: trophyDrop 0.5s cubic-bezier(0.34,1.56,0.64,1) forwards; }

/* Heat-cell pop */
@keyframes heatPop {
  0%   { transform: scale(0.5); opacity:0; }
  100% { transform: scale(1);   opacity:1; }
}
.heat-pop { animation: heatPop 0.25s ease forwards; }

/* Keyboard hint fade in */
@keyframes kbdFade {
  from { opacity:0; transform: translateY(4px); }
  to   { opacity:1; transform: translateY(0); }
}
.kbd-bar { animation: kbdFade 0.6s 0.8s ease both; }

/* Toast slide in/out */
@keyframes toastIn {
  from { transform: translateX(110%); opacity:0; }
  to   { transform: translateX(0);    opacity:1; }
}
@keyframes toastOut {
  from { transform: translateX(0);    opacity:1; }
  to   { transform: translateX(110%); opacity:0; }
}
.toast-in  { animation: toastIn  0.35s cubic-bezier(0.34,1.56,0.64,1) forwards; }
.toast-out { animation: toastOut 0.25s ease-in forwards; }

/* Radar chart line draw */
@keyframes radarDraw {
  from { stroke-dashoffset: 1000; }
  to   { stroke-dashoffset: 0; }
}
.radar-path { animation: radarDraw 0.9s ease forwards; }

/* Dim mode — reduces all box-shadow/text-shadow intensity globally */
.dim-mode * {
  --glow-scale: 0.3;
}
.dim-mode .panel-winning {
  animation: none !important;
}
.dim-mode .star-pulse {
  animation: none !important;
}

::-webkit-scrollbar { width: 4px; }
::-webkit-scrollbar-track { background: ${C.surface}; }
::-webkit-scrollbar-thumb { background: ${C.borderMid}; border-radius: 2px; }
`

function GlobalStyles() {
  useEffect(() => {
    const el = document.createElement('style')
    el.id = 'tlo-global'
    el.textContent = GLOBAL_CSS
    if (!document.getElementById('tlo-global')) document.head.appendChild(el)
    return () => { try { document.head.removeChild(el) } catch(e){} }
  }, [])
  return null
}

/* ═══════════════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════════════ */
const HISTORY_LEN = 40   // data points kept for sparklines

/* ═══════════════════════════════════════════════════════════════════
   SPARKLINE — mini SVG line chart for avg_wait history
   Shows last HISTORY_LEN samples as a path inside a 120×32 viewBox.
═══════════════════════════════════════════════════════════════════ */
function SparklineChart({ history, color, label }) {
  if (!history || history.length < 2) {
    return (
      <div style={{
        height:40, display:'flex', alignItems:'center', justifyContent:'center',
        fontSize:9, color:C.muted, letterSpacing:'0.08em',
      }}>— awaiting data —</div>
    )
  }

  const W = 120, H = 32
  const min = Math.min(...history)
  const max = Math.max(...history, min + 0.1)  // avoid division by zero
  const pts = history.map((v, i) => {
    const x = (i / (history.length - 1)) * W
    const y = H - ((v - min) / (max - min)) * (H - 4) - 2
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const d = `M${pts.join(' L')}`

  // Filled area
  const area = `M${pts[0]} L${pts.join(' L')} L${W},${H} L0,${H} Z`

  // Latest value
  const latest = history[history.length - 1]

  return (
    <div style={{ marginTop:8 }}>
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'baseline',
        marginBottom:4,
      }}>
        <span style={{ fontSize:8, fontWeight:600, color:C.label, letterSpacing:'0.1em' }}>
          {label}
        </span>
        <span style={{
          fontSize:10, fontFamily:'Orbitron, monospace', color,
          textShadow:`0 0 8px ${color}aa`,
        }}>
          {typeof latest === 'number' ? latest.toFixed(2) : latest}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}
        className="spark-line"
        style={{ display:'block', overflow:'visible' }}>
        {/* Gradient fill */}
        <defs>
          <linearGradient id={`sg-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.3"/>
            <stop offset="100%" stopColor={color} stopOpacity="0.02"/>
          </linearGradient>
        </defs>
        <path d={area}
          fill={`url(#sg-${color.replace('#','')})`} />
        <path d={d}
          fill="none" stroke={color} strokeWidth="1.5"
          strokeLinejoin="round" strokeLinecap="round"
          style={{ filter:`drop-shadow(0 0 3px ${color}88)` }}
        />
        {/* Latest point dot */}
        {(() => {
          const last = pts[pts.length - 1].split(',')
          return (
            <circle cx={last[0]} cy={last[1]} r="2.5"
              fill={color}
              style={{ filter:`drop-shadow(0 0 4px ${color})` }}
            />
          )
        })()}
      </svg>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   GAUGE RING — SVG donut showing cars_cleared efficiency
   Compares agent vs theoretical max (step × 8 cars possible/tick)
═══════════════════════════════════════════════════════════════════ */
function GaugeRing({ value, max, color, label, sub }) {
  const R    = 28
  const circ = 2 * Math.PI * R
  const pct  = max > 0 ? Math.min(value / max, 1) : 0
  const off  = circ * (1 - pct)

  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
      <svg width={72} height={72} viewBox="0 0 72 72">
        {/* Track ring */}
        <circle cx="36" cy="36" r={R}
          fill="none" stroke={C.border} strokeWidth="5" />
        {/* Value arc — draw counter-clockwise from top */}
        <circle cx="36" cy="36" r={R}
          fill="none"
          stroke={color} strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={off}
          transform="rotate(-90 36 36)"
          className="gauge-arc"
          style={{
            '--full': circ, '--offset': off,
            filter:`drop-shadow(0 0 4px ${color}99)`,
            transition:'stroke-dashoffset 0.7s cubic-bezier(0.4,0,0.2,1)',
          }}
        />
        {/* Centre value */}
        <text x="36" y="33" textAnchor="middle" dominantBaseline="middle"
          fontSize="11" fontWeight="700"
          fill={color} fontFamily="Orbitron, monospace"
          style={{ filter:`drop-shadow(0 0 6px ${color}aa)` }}>
          {Math.round(pct * 100)}%
        </text>
        <text x="36" y="46" textAnchor="middle"
          fontSize="6" fill={C.muted} fontFamily="JetBrains Mono, monospace">
          {sub}
        </text>
      </svg>
      <div style={{ fontSize:8, fontWeight:600, color:C.label, letterSpacing:'0.1em', textAlign:'center' }}>
        {label}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   LIVE CLOCK — HH:MM:SS with blinking colon
═══════════════════════════════════════════════════════════════════ */
function LiveClock() {
  const [time, setTime] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const hh = String(time.getHours()).padStart(2,'0')
  const mm = String(time.getMinutes()).padStart(2,'0')
  const ss = String(time.getSeconds()).padStart(2,'0')
  return (
    <span style={{
      fontFamily:'Orbitron, monospace', fontSize:11, fontWeight:600,
      color:C.dqn, letterSpacing:'0.12em',
      textShadow:`0 0 10px ${C.dqn}88`,
    }}>
      {hh}<span className="colon-blink">:</span>{mm}<span className="colon-blink">:</span>{ss}
    </span>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   STEP TICKER — animated step counter with flip effect
═══════════════════════════════════════════════════════════════════ */
function StepTicker({ count }) {
  const str     = String(count).padStart(5,'0')
  const prevRef = useRef(str)
  useEffect(() => { prevRef.current = str }, [str])

  return (
    <div style={{
      display:'flex', alignItems:'center', gap:1,
      fontFamily:'Orbitron, monospace', fontSize:13, fontWeight:900,
      color:C.dqn, letterSpacing:'0.05em',
    }}>
      {str.split('').map((ch, i) => {
        const changed = prevRef.current[i] !== ch
        return (
          <span key={i} className={changed ? 'digit-flip' : ''}
            style={{
              display:'inline-block', minWidth:'0.7em', textAlign:'center',
              textShadow:`0 0 12px ${C.dqn}cc`,
            }}>
            {ch}
          </span>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TROPHY BANNER — shown when one agent is clearly ahead
   "Clearly ahead" = best avg_wait is ≥15% lower than second-best
═══════════════════════════════════════════════════════════════════ */
const AGENT_META = {
  baseline  : { name:'BASELINE',   color:'#f59e0b' },
  q_learning: { name:'Q-LEARNING', color:'#a855f7' },
  dqn_agent : { name:'DQN AGENT',  color:'#06b6d4' },
}

function TrophyBanner({ simData }) {
  const candidates = Object.entries(AGENT_META)
    .map(([key, meta]) => {
      const d = simData?.[key]
      if (!d || d.engine === 'offline' || !d.avg_wait) return null
      return { key, ...meta, wait: d.avg_wait }
    })
    .filter(Boolean)

  if (candidates.length < 2) return null

  const sorted  = [...candidates].sort((a, b) => a.wait - b.wait)
  const best    = sorted[0]
  const second  = sorted[1]
  const margin  = (second.wait - best.wait) / second.wait

  if (margin < 0.15) return null   // not decisive enough to trumpet

  const pctBetter = Math.round(margin * 100)

  return (
    <div className="trophy-drop" style={{
      display:'flex', alignItems:'center', gap:12,
      background:`linear-gradient(135deg, ${best.color}12, ${best.color}06)`,
      border:`1px solid ${best.color}44`,
      borderRadius:10, padding:'10px 18px', marginBottom:14,
      boxShadow:`0 0 24px ${best.color}22`,
    }}>
      <span style={{ fontSize:22 }}>🏆</span>
      <div>
        <div style={{
          fontFamily:'Orbitron, monospace', fontSize:11, fontWeight:900,
          color:best.color, letterSpacing:'0.1em',
          textShadow:`0 0 12px ${best.color}`,
        }}>
          {best.name} LEADING
        </div>
        <div style={{ fontSize:9, color:C.label, marginTop:2, letterSpacing:'0.06em' }}>
          {pctBetter}% lower avg wait than {second.name} —
          <span style={{ color:best.color }}> {best.wait.toFixed(2)}s</span> vs
          <span style={{ color:C.text }}> {second.wait.toFixed(2)}s</span>
        </div>
      </div>
      <div style={{ marginLeft:'auto', textAlign:'right' }}>
        <div style={{
          fontSize:22, fontWeight:900, fontFamily:'Orbitron, monospace',
          color:best.color, textShadow:`0 0 16px ${best.color}cc`,
        }}>
          −{pctBetter}%
        </div>
        <div style={{ fontSize:8, color:C.muted, letterSpacing:'0.1em' }}>WAIT TIME</div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   QUEUE HEATMAP — 4×MAX grid of coloured cells showing lane density
   Displayed inside each panel under the SVG crossroad.
═══════════════════════════════════════════════════════════════════ */
const HEAT_MAX = 8   // cells per lane (clamped)

function heatColor(ratio, accent) {
  // 0 = transparent, 1 = full accent
  if (ratio <= 0) return 'transparent'
  const r = Math.min(ratio, 1)
  // lerp from a dark tint to full accent
  return `${accent}${Math.round(r * 220).toString(16).padStart(2,'0')}`
}

function QueueHeatmap({ queues, lights, accent }) {
  const labels = ['N','S','E','W']
  return (
    <div style={{
      background:C.surface, border:`1px solid ${C.border}`,
      borderRadius:7, padding:'10px 12px', marginTop:10,
    }}>
      <div style={{
        fontSize:9, fontWeight:600, color:C.label,
        letterSpacing:'0.1em', marginBottom:8,
      }}>
        QUEUE DENSITY
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
        {labels.map((lbl, i) => {
          const count = queues?.[i] ?? 0
          const green = lights?.[lbl] === 'green'
          const col   = green ? C.green : C.red
          return (
            <div key={lbl} style={{ display:'flex', alignItems:'center', gap:6 }}>
              {/* Lane label */}
              <span style={{
                fontSize:9, fontWeight:700, color: green ? C.green : C.muted,
                width:14, flexShrink:0, letterSpacing:'0.04em',
              }}>{lbl}</span>

              {/* Heat cells */}
              <div style={{ display:'flex', gap:3, flex:1 }}>
                {Array.from({ length: HEAT_MAX }).map((_, ci) => {
                  const filled = ci < Math.min(count, HEAT_MAX)
                  const ratio  = filled ? (HEAT_MAX - ci) / HEAT_MAX : 0
                  return (
                    <div key={ci} className={filled ? 'heat-pop' : ''} style={{
                      flex:1, height:10, borderRadius:2,
                      background: filled ? heatColor(ratio, col) : C.border,
                      boxShadow: filled && ci === 0
                        ? `0 0 6px ${col}88` : 'none',
                      transition:'background 0.3s ease',
                      animationDelay:`${ci * 30}ms`,
                    }}/>
                  )
                })}
              </div>

              {/* Count */}
              <span style={{
                fontSize:9, fontFamily:'Orbitron, monospace',
                color: green ? C.green : C.text,
                width:22, textAlign:'right', flexShrink:0,
                textShadow: green ? `0 0 6px ${C.green}88` : 'none',
              }}>{count}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   REACTION BADGE — tracks ticks-between-queue-spikes to clear
   Simple heuristic: ratio of cars_cleared to total_wait
═══════════════════════════════════════════════════════════════════ */
function ReactionBadge({ data, accent }) {
  if (!data || !data.total_wait || !data.cars_cleared) return null
  // Higher = more efficient (cleared more per unit wait)
  const efficiency = (data.cars_cleared / Math.max(data.total_wait, 1)) * 100
  const grade      = efficiency > 60 ? 'S' : efficiency > 40 ? 'A' : efficiency > 25 ? 'B' : efficiency > 12 ? 'C' : 'D'
  const gradeColor = { S:C.green, A:'#86efac', B:C.yellow, C:C.baseline, D:C.red }[grade]

  return (
    <div style={{
      display:'flex', alignItems:'center', gap:10,
      background:C.surface, border:`1px solid ${C.border}`,
      borderRadius:7, padding:'8px 12px', marginTop:10,
    }}>
      {/* Grade circle */}
      <div style={{
        width:36, height:36, borderRadius:'50%', flexShrink:0,
        border:`2px solid ${gradeColor}`,
        display:'flex', alignItems:'center', justifyContent:'center',
        fontFamily:'Orbitron, monospace', fontSize:16, fontWeight:900,
        color:gradeColor, boxShadow:`0 0 10px ${gradeColor}77`,
      }}>{grade}</div>

      <div>
        <div style={{ fontSize:9, fontWeight:600, color:C.label, letterSpacing:'0.1em' }}>
          EFFICIENCY RATING
        </div>
        <div style={{
          fontSize:11, fontFamily:'Orbitron, monospace',
          color:gradeColor, marginTop:2,
          textShadow:`0 0 8px ${gradeColor}99`,
        }}>
          {efficiency.toFixed(1)}% clearance rate
        </div>
      </div>

      {/* Mini bar */}
      <div style={{ flex:1, height:4, background:C.border, borderRadius:2, overflow:'hidden' }}>
        <div className="metric-fill" style={{
          height:'100%', width:`${Math.min(efficiency, 100)}%`,
          background:`linear-gradient(90deg, ${gradeColor}88, ${gradeColor})`,
          borderRadius:2, boxShadow:`0 0 6px ${gradeColor}`,
        }}/>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS BAR
═══════════════════════════════════════════════════════════════════ */
const SHORTCUTS = [
  { key:'Space', action:'Run / Pause' },
  { key:'R',     action:'Reset' },
  { key:'T',     action:'Train Q' },
  { key:'↑↓',   action:'Speed' },
]

function KeyboardBar({ onToggle, onReset, onTrain, onSpeedUp, onSpeedDown }) {
  // Wire actual keyboard events
  useEffect(() => {
    const handler = (e) => {
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.code === 'Space')  { e.preventDefault(); onToggle() }
      if (e.key  === 'r' || e.key === 'R') onReset()
      if (e.key  === 't' || e.key === 'T') onTrain()
      if (e.key  === 'ArrowUp')   onSpeedUp()
      if (e.key  === 'ArrowDown') onSpeedDown()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onToggle, onReset, onTrain, onSpeedUp, onSpeedDown])

  return (
    <div className="kbd-bar" style={{
      display:'flex', alignItems:'center', justifyContent:'center',
      gap:16, flexWrap:'wrap',
      padding:'8px 20px', marginTop:10,
      background:'rgba(7,13,20,0.5)',
      border:`1px solid ${C.border}`,
      borderRadius:8,
    }}>
      <span style={{ fontSize:8, color:C.muted, letterSpacing:'0.12em' }}>
        KEYBOARD
      </span>
      {SHORTCUTS.map(({ key, action }) => (
        <div key={key} style={{ display:'flex', alignItems:'center', gap:5 }}>
          <kbd style={{
            display:'inline-block',
            background:C.surface, border:`1px solid ${C.borderMid}`,
            borderBottom:`2px solid ${C.borderMid}`,
            borderRadius:4, padding:'2px 7px',
            fontSize:9, fontFamily:'JetBrains Mono, monospace',
            color:C.dqn, letterSpacing:'0.05em',
            boxShadow:`0 0 6px ${C.dqn}22`,
          }}>{key}</kbd>
          <span style={{ fontSize:8, color:C.text, letterSpacing:'0.06em' }}>{action}</span>
        </div>
      ))}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   WIN-RATE COUNTER
   Tracks how many steps each agent has held the lowest avg_wait.
   Displayed as a horizontal segmented bar inside MetricsPanel.
═══════════════════════════════════════════════════════════════════ */
function WinRateBar({ wins }) {
  const total = Object.values(wins).reduce((s, v) => s + v, 0)
  if (total === 0) return null

  const agents = [
    { key:'baseline',   label:'BASE', col:C.baseline },
    { key:'q_learning', label:'QTAB', col:C.ql       },
    { key:'dqn_agent',  label:'DQN',  col:C.dqn      },
  ]

  return (
    <div style={{ marginTop:16, paddingTop:14, borderTop:`1px solid ${C.border}` }}>
      <div style={{
        fontSize:9, fontWeight:600, color:C.label,
        letterSpacing:'0.1em', marginBottom:8,
      }}>
        STEP DOMINANCE  <span style={{ color:C.muted, fontWeight:400 }}>({total} steps)</span>
      </div>

      {/* Segmented bar */}
      <div style={{
        display:'flex', height:10, borderRadius:5,
        overflow:'hidden', border:`1px solid ${C.border}`,
        marginBottom:8,
      }}>
        {agents.map(a => {
          const pct = total > 0 ? (wins[a.key] ?? 0) / total * 100 : 0
          if (pct === 0) return null
          return (
            <div key={a.key} className="metric-fill" style={{
              width:`${pct}%`, height:'100%',
              background:`linear-gradient(90deg, ${a.col}99, ${a.col})`,
              boxShadow:`inset 0 0 6px ${a.col}44`,
              transition:'width 0.7s ease',
            }}/>
          )
        })}
      </div>

      {/* Legend */}
      <div style={{ display:'flex', gap:14, flexWrap:'wrap' }}>
        {agents.map(a => {
          const pct = total > 0 ? Math.round((wins[a.key] ?? 0) / total * 100) : 0
          return (
            <div key={a.key} style={{ display:'flex', alignItems:'center', gap:5 }}>
              <div style={{
                width:8, height:8, borderRadius:2,
                background:a.col, flexShrink:0,
                boxShadow:`0 0 4px ${a.col}`,
              }}/>
              <span style={{ fontSize:9, color:a.col, fontWeight:600 }}>{a.label}</span>
              <span style={{
                fontSize:10, fontFamily:'Orbitron, monospace',
                color: pct > 50 ? a.col : C.text,
              }}>{pct}%</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   RADAR CHART — SVG spider / polar chart
   Axes: Avg Wait, Cars Cleared, Queue Total, Efficiency
   Each agent gets a coloured polygon; lower wait = better → inverted.
═══════════════════════════════════════════════════════════════════ */
const RADAR_AXES = ['WAIT↓', 'CLEARED', 'EFFICIENCY', 'THROUGHPUT']
const RADAR_R    = 70    // outer radius
const RADAR_CX   = 90
const RADAR_CY   = 90

function polarToXY(angle, r, cx, cy) {
  const a = (angle - 90) * (Math.PI / 180)
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

function RadarChart({ baseline, qLearning, dqn }) {
  const n = RADAR_AXES.length
  const dqnLive = dqn?.engine !== 'offline'

  // Gather raw values per metric per agent
  const rawWait = [
    baseline?.avg_wait   ?? 0,
    qLearning?.avg_wait  ?? 0,
    dqnLive ? (dqn?.avg_wait ?? 0) : null,
  ]
  const rawClr = [
    baseline?.cars_cleared   ?? 0,
    qLearning?.cars_cleared  ?? 0,
    dqnLive ? (dqn?.cars_cleared ?? 0) : null,
  ]

  // Efficiency = cleared / max(total_wait,1) * 100
  const eff = (d) => d ? (d.cars_cleared ?? 0) / Math.max(d.total_wait ?? 1, 1) * 100 : 0
  const rawEff = [eff(baseline), eff(qLearning), dqnLive ? eff(dqn) : null]

  // Throughput = cleared / stepCount * 10 (scale to 0-100 range)
  const thru = (d) => d?._stepCount > 0 ? (d.cars_cleared ?? 0) / d._stepCount * 10 : 0
  const rawThru = [thru(baseline), thru(qLearning), dqnLive ? thru(dqn) : null]

  // Normalise each axis to 0-1 across agents (drop nulls)
  function normalise(arr) {
    const valid = arr.filter(v => v !== null)
    const mx = Math.max(...valid, 0.001)
    const mn = Math.min(...valid, 0)
    return arr.map(v => v === null ? null : (v - mn) / (mx - mn || 1))
  }

  // For wait: lower is better → invert
  const nWait = normalise(rawWait).map(v => v === null ? null : 1 - v)
  const nClr  = normalise(rawClr)
  const nEff  = normalise(rawEff)
  const nThru = normalise(rawThru)

  const agentScores = [
    { scores:[nWait[0], nClr[0], nEff[0], nThru[0]], col:C.baseline, label:'BASE' },
    { scores:[nWait[1], nClr[1], nEff[1], nThru[1]], col:C.ql,       label:'QTAB' },
    ...(dqnLive
      ? [{ scores:[nWait[2], nClr[2], nEff[2], nThru[2]], col:C.dqn, label:'DQN' }]
      : []),
  ]

  // Build polygon points for one agent
  function agentPoly(scores) {
    return scores.map((s, i) => {
      const angle = (i / n) * 360
      const r     = (s ?? 0) * RADAR_R
      return polarToXY(angle, r, RADAR_CX, RADAR_CY)
    })
  }

  // Axis lines and labels
  const axisLines = RADAR_AXES.map((label, i) => {
    const angle = (i / n) * 360
    const outer = polarToXY(angle, RADAR_R,      RADAR_CX, RADAR_CY)
    const lbl   = polarToXY(angle, RADAR_R + 14, RADAR_CX, RADAR_CY)
    return { label, outer, lbl }
  })

  // Grid rings
  const rings = [0.25, 0.5, 0.75, 1].map(r => ({
    r: r * RADAR_R,
    pts: RADAR_AXES.map((_, i) => polarToXY((i / n) * 360, r * RADAR_R, RADAR_CX, RADAR_CY)),
  }))

  return (
    <div style={{
      background:`linear-gradient(135deg, ${C.card} 0%, ${C.surface} 100%)`,
      border:`1px solid ${C.borderMid}`, borderRadius:12,
      padding:'16px 20px', marginBottom:16,
    }}>
      <div style={{
        display:'flex', alignItems:'center', justifyContent:'space-between',
        marginBottom:14, paddingBottom:12, borderBottom:`1px solid ${C.border}`,
      }}>
        <span style={{
          fontFamily:'Orbitron, monospace', fontSize:11, fontWeight:700,
          letterSpacing:'0.14em', color:C.textBright,
        }}>AGENT RADAR</span>
        <span style={{ fontSize:9, color:C.muted }}>multi-axis comparison</span>
      </div>

      <div style={{ display:'flex', alignItems:'center', gap:24, flexWrap:'wrap' }}>
        {/* SVG radar */}
        <svg viewBox="0 0 180 180" width={180} height={180}
          style={{ flexShrink:0, overflow:'visible' }}>

          {/* Grid rings */}
          {rings.map((ring, ri) => (
            <polygon key={ri}
              points={ring.pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={C.border} strokeWidth={ri === 3 ? 1 : 0.5}
              strokeDasharray={ri < 3 ? '2 3' : 'none'}
            />
          ))}

          {/* Axis spokes */}
          {axisLines.map(({ outer }, i) => (
            <line key={i}
              x1={RADAR_CX} y1={RADAR_CY}
              x2={outer.x.toFixed(1)} y2={outer.y.toFixed(1)}
              stroke={C.borderMid} strokeWidth="0.6"
            />
          ))}

          {/* Agent polygons */}
          {agentScores.map(({ scores, col, label }) => {
            const pts = agentPoly(scores)
            const pointStr = pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
            return (
              <g key={label}>
                <polygon
                  className="radar-path"
                  points={pointStr}
                  fill={`${col}20`}
                  stroke={col} strokeWidth="1.5"
                  strokeLinejoin="round"
                  style={{
                    filter:`drop-shadow(0 0 4px ${col}88)`,
                    strokeDasharray: 1000,
                  }}
                />
                {pts.map((pt, i) => (
                  <circle key={i}
                    cx={pt.x.toFixed(1)} cy={pt.y.toFixed(1)} r="2"
                    fill={col}
                    style={{ filter:`drop-shadow(0 0 3px ${col})` }}
                  />
                ))}
              </g>
            )
          })}

          {/* Axis labels */}
          {axisLines.map(({ label, lbl }, i) => (
            <text key={i}
              x={lbl.x.toFixed(1)} y={lbl.y.toFixed(1)}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="6.5" fill={C.label}
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >{label}</text>
          ))}

          {/* Centre dot */}
          <circle cx={RADAR_CX} cy={RADAR_CY} r="2"
            fill={C.borderMid}/>
        </svg>

        {/* Legend */}
        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
          {agentScores.map(({ col, label, scores }) => {
            const avg = scores.filter(s=>s!==null).reduce((a,b)=>a+b,0) / scores.filter(s=>s!==null).length
            return (
              <div key={label} style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{
                  width:10, height:10, borderRadius:2, flexShrink:0,
                  background:col, boxShadow:`0 0 5px ${col}`,
                }}/>
                <div>
                  <div style={{ fontSize:9, fontWeight:700, color:col, letterSpacing:'0.06em' }}>
                    {label}
                  </div>
                  <div style={{
                    fontSize:9, fontFamily:'Orbitron, monospace',
                    color:C.text, marginTop:1,
                  }}>
                    {(avg * 100).toFixed(0)}% overall
                  </div>
                </div>
              </div>
            )
          })}
          <div style={{
            fontSize:8, color:C.muted, lineHeight:1.6,
            paddingTop:6, borderTop:`1px solid ${C.border}`,
          }}>
            Axes normalised<br/>across agents.<br/>Larger = better.
          </div>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TOAST NOTIFICATION SYSTEM
   Call pushToast(msg, type) from anywhere via a ref.
   Types: 'success' | 'warn' | 'error' | 'info'
═══════════════════════════════════════════════════════════════════ */
let _toastPush = null   // module-level setter, wired in App

function pushToast(msg, type='info') {
  _toastPush?.({ id: Date.now(), msg, type })
}

function ToastContainer() {
  const [toasts, setToasts] = useState([])

  // Register global push function
  useEffect(() => {
    _toastPush = (t) => setToasts(prev => [...prev.slice(-4), t])
    return () => { _toastPush = null }
  }, [])

  // Auto-dismiss after 3.5s
  useEffect(() => {
    if (toasts.length === 0) return
    const id = setTimeout(() => {
      setToasts(prev => prev.slice(1))
    }, 3500)
    return () => clearTimeout(id)
  }, [toasts])

  if (toasts.length === 0) return null

  const typeStyle = {
    success: { col:C.green,    icon:'✅' },
    warn   : { col:C.yellow,   icon:'⚠️' },
    error  : { col:C.red,      icon:'❌' },
    info   : { col:C.dqn,      icon:'ℹ️' },
  }

  return (
    <div style={{
      position:'fixed', bottom:80, right:20, zIndex:200,
      display:'flex', flexDirection:'column', gap:8,
      pointerEvents:'none',
    }}>
      {toasts.map((t, i) => {
        const { col, icon } = typeStyle[t.type] ?? typeStyle.info
        return (
          <div key={t.id} className="toast-in" style={{
            display:'flex', alignItems:'center', gap:10,
            background:`linear-gradient(135deg, ${C.card}f0, ${C.surface}f0)`,
            border:`1px solid ${col}55`,
            borderRadius:8, padding:'10px 16px',
            backdropFilter:'blur(12px)',
            boxShadow:`0 0 20px ${col}33, 0 4px 16px rgba(0,0,0,0.5)`,
            minWidth:240, maxWidth:320,
            pointerEvents:'all',
          }}>
            <span style={{ fontSize:14, flexShrink:0 }}>{icon}</span>
            <span style={{
              fontSize:10, fontFamily:'JetBrains Mono, monospace',
              color:C.textBright, lineHeight:1.5, flex:1,
            }}>{t.msg}</span>
            <div style={{
              width:3, alignSelf:'stretch', borderRadius:2,
              background:col, flexShrink:0,
              boxShadow:`0 0 6px ${col}`,
            }}/>
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   SVG CROSSROAD
═══════════════════════════════════════════════════════════════════ */
const RW = 38   // road width
const CX = 100, CY = 100
const MAX_VISIBLE_CARS = 5

// Per-lane geometry
const LANE = {
  N: { axis:'y', dir:1,  carCX:CX,     stopY:CY-RW/2-2,  carW:7, carH:11 },
  S: { axis:'y', dir:-1, carCX:CX,     stopY:CY+RW/2+2,  carW:7, carH:11 },
  E: { axis:'x', dir:-1, stopX:CX+RW/2+2, carCY:CY,      carW:11, carH:7 },
  W: { axis:'x', dir:1,  stopX:CX-RW/2-2, carCY:CY,      carW:11, carH:7 },
}

const LIGHT_CORNERS = [
  { d:'N', lx: CX+RW/2+5,  ly: CY-RW/2-19 },
  { d:'S', lx: CX-RW/2-17, ly: CY+RW/2+3  },
  { d:'E', lx: CX+RW/2+5,  ly: CY+RW/2+3  },
  { d:'W', lx: CX-RW/2-17, ly: CY-RW/2-19 },
]

function CrossroadSVG({ queues, lights, accent }) {
  const q = { N: queues[0]??0, S: queues[1]??0, E: queues[2]??0, W: queues[3]??0 }
  const g = { N: lights?.N==='green', S: lights?.S==='green', E: lights?.E==='green', W: lights?.W==='green' }

  // Build car rects per lane
  const cars = []
  const SPACE = 13

  // N – cars stack upward from stop line (decreasing y)
  for (let i = 0; i < Math.min(q.N, MAX_VISIBLE_CARS); i++) {
    const y = LANE.N.stopY - i * SPACE
    const isLead = i === 0
    const flowAnim = g.N && isLead ? 'flowDown' : null
    cars.push(
      <rect key={`N${i}`}
        x={LANE.N.carCX - LANE.N.carW/2} y={y - LANE.N.carH}
        width={LANE.N.carW} height={LANE.N.carH} rx="1.5"
        fill={g.N ? C.green : C.red} fillOpacity={0.75 - i*0.1}
        style={flowAnim ? {
          animation: `${flowAnim} 0.9s ease-in infinite`,
          animationDelay: `${i*0.08}s`,
        } : {}}
      />
    )
  }
  // S – cars stack downward from stop line (increasing y)
  for (let i = 0; i < Math.min(q.S, MAX_VISIBLE_CARS); i++) {
    const y = LANE.S.stopY + i * SPACE
    const isLead = i === 0
    cars.push(
      <rect key={`S${i}`}
        x={LANE.S.carCX - LANE.S.carW/2} y={y}
        width={LANE.S.carW} height={LANE.S.carH} rx="1.5"
        fill={g.S ? C.green : C.red} fillOpacity={0.75 - i*0.1}
        style={g.S && isLead ? { animation:'flowUp 0.9s ease-in infinite', animationDelay:`${i*0.08}s` } : {}}
      />
    )
  }
  // E – cars stack rightward from stop line (increasing x)
  for (let i = 0; i < Math.min(q.E, MAX_VISIBLE_CARS); i++) {
    const x = LANE.E.stopX + i * SPACE
    const isLead = i === 0
    cars.push(
      <rect key={`E${i}`}
        x={x} y={LANE.E.carCY - LANE.E.carH/2}
        width={LANE.E.carW} height={LANE.E.carH} rx="1.5"
        fill={g.E ? C.green : C.red} fillOpacity={0.75 - i*0.1}
        style={g.E && isLead ? { animation:'flowLeft 0.9s ease-in infinite', animationDelay:`${i*0.08}s` } : {}}
      />
    )
  }
  // W – cars stack leftward from stop line (decreasing x)
  for (let i = 0; i < Math.min(q.W, MAX_VISIBLE_CARS); i++) {
    const x = LANE.W.stopX - i * SPACE
    const isLead = i === 0
    cars.push(
      <rect key={`W${i}`}
        x={x - LANE.W.carW} y={LANE.W.carCY - LANE.W.carH/2}
        width={LANE.W.carW} height={LANE.W.carH} rx="1.5"
        fill={g.W ? C.green : C.red} fillOpacity={0.75 - i*0.1}
        style={g.W && isLead ? { animation:'flowRight 0.9s ease-in infinite', animationDelay:`${i*0.08}s` } : {}}
      />
    )
  }

  return (
    <svg viewBox="0 0 200 200" width="100%" height="100%" style={{ display:'block' }}>
      {/* Dark base */}
      <rect x="0" y="0" width="200" height="200" fill="#030810" />

      {/* Road bands */}
      <rect x={CX-RW/2} y="0" width={RW} height="200" fill="#0a1420" />
      <rect x="0" y={CY-RW/2} width="200" height={RW} fill="#0a1420" />

      {/* Road edge lines */}
      {[
        [CX-RW/2,0,   CX-RW/2,CY-RW/2],
        [CX+RW/2,0,   CX+RW/2,CY-RW/2],
        [CX-RW/2,CY+RW/2, CX-RW/2,200],
        [CX+RW/2,CY+RW/2, CX+RW/2,200],
        [0,CY-RW/2,   CX-RW/2,CY-RW/2],
        [CX+RW/2,CY-RW/2, 200,CY-RW/2],
        [0,CY+RW/2,   CX-RW/2,CY+RW/2],
        [CX+RW/2,CY+RW/2, 200,CY+RW/2],
      ].map(([x1,y1,x2,y2],i) => (
        <line key={`e${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="#162535" strokeWidth="0.8"/>
      ))}

      {/* Centre dashes */}
      {[8,22,36,50,118,132,146,160].map(v=>(
        <g key={`d${v}`}>
          <rect x={CX-.5} y={v} width={1} height={6} fill="#1a3040"/>
          <rect x={v} y={CY-.5} width={6} height={1} fill="#1a3040"/>
        </g>
      ))}

      {/* Stop lines */}
      <line x1={CX-RW/2} y1={CY-RW/2-1.5} x2={CX+RW/2} y2={CY-RW/2-1.5}
        stroke={g.N?C.green:C.red} strokeWidth="1.5" strokeOpacity="0.8"/>
      <line x1={CX-RW/2} y1={CY+RW/2+1.5} x2={CX+RW/2} y2={CY+RW/2+1.5}
        stroke={g.S?C.green:C.red} strokeWidth="1.5" strokeOpacity="0.8"/>
      <line x1={CX+RW/2+1.5} y1={CY-RW/2} x2={CX+RW/2+1.5} y2={CY+RW/2}
        stroke={g.E?C.green:C.red} strokeWidth="1.5" strokeOpacity="0.8"/>
      <line x1={CX-RW/2-1.5} y1={CY-RW/2} x2={CX-RW/2-1.5} y2={CY+RW/2}
        stroke={g.W?C.green:C.red} strokeWidth="1.5" strokeOpacity="0.8"/>

      {/* Intersection box */}
      <rect x={CX-RW/2} y={CY-RW/2} width={RW} height={RW}
        fill="#0d1a28" stroke={accent} strokeWidth="0.6" strokeOpacity="0.4"/>
      {/* Corner marks */}
      {[[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dy],i)=>(
        <g key={`cm${i}`}>
          <line x1={CX+dx*RW/2} y1={CY+dy*RW/2}
                x2={CX+dx*(RW/2-7)} y2={CY+dy*RW/2}
            stroke={accent} strokeWidth="1" strokeOpacity="0.55"/>
          <line x1={CX+dx*RW/2} y1={CY+dy*RW/2}
                x2={CX+dx*RW/2} y2={CY+dy*(RW/2-7)}
            stroke={accent} strokeWidth="1" strokeOpacity="0.55"/>
        </g>
      ))}

      {/* Cars */}
      {cars}

      {/* Mini traffic lights */}
      {LIGHT_CORNERS.map(({d,lx,ly})=>{
        const green = g[d]
        return (
          <g key={`tl${d}`}>
            <rect x={lx} y={ly} width={12} height={18} rx="2"
              fill="#05101c" stroke="#0f2035" strokeWidth="0.8"/>
            <circle cx={lx+6} cy={ly+5} r="3.2"
              fill={!green ? C.red : '#0a1828'}
              style={{filter: !green ? `drop-shadow(0 0 3px ${C.red})` : 'none'}}
            />
            <circle cx={lx+6} cy={ly+13} r="3.2"
              fill={green ? C.green : '#0a1828'}
              style={{filter: green ? `drop-shadow(0 0 3px ${C.green})` : 'none'}}
            />
          </g>
        )
      })}

      {/* Queue labels */}
      {[
        {d:'N', tx:CX-RW/2-10, ty:CY-RW/2-10},
        {d:'S', tx:CX+RW/2+5,  ty:CY+RW/2+18},
        {d:'E', tx:CX+RW/2+5,  ty:CY-RW/2-6},
        {d:'W', tx:CX-RW/2-10, ty:CY+RW/2+18},
      ].map(({d,tx,ty})=>(
        <text key={`ql${d}`} x={tx} y={ty}
          fontSize="6.5" fill={g[d]?C.green:C.muted}
          fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          {d}:{q[d]}
        </text>
      ))}
    </svg>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   BRAIN PANEL — agent decision visualizer
═══════════════════════════════════════════════════════════════════ */
function BrainPanel({ data, accent }) {
  const action  = data?.action
  const qVals   = data?.q_values ?? [0,0]
  const maxAbsQ = Math.max(Math.abs(qVals[0]), Math.abs(qVals[1]), 0.001)

  const panelRef = useRef(null)
  const prevRef  = useRef(null)

  useEffect(() => {
    if (panelRef.current && action !== prevRef.current && action !== null && action !== undefined) {
      panelRef.current.style.setProperty('--fc', accent + 'aa')
      panelRef.current.classList.remove('brain-active')
      void panelRef.current.offsetWidth
      panelRef.current.classList.add('brain-active')
    }
    prevRef.current = action
  }, [action, accent])

  return (
    <div ref={panelRef} style={{
      background: C.surface, border:`1px solid ${C.borderMid}`,
      borderRadius:8, padding:'10px 12px', marginTop:10,
    }}>
      <div style={{fontSize:9, fontWeight:600, color:C.label, letterSpacing:'0.14em', marginBottom:9}}>
        AGENT DECISION
      </div>

      {/* Action toggles */}
      <div style={{display:'flex', gap:6, marginBottom:10}}>
        {[{label:'N↕S GREEN',val:0},{label:'E↔W GREEN',val:1}].map(({label,val})=>{
          const chosen = action === val
          return (
            <div key={val} style={{
              flex:1, textAlign:'center', padding:'7px 4px',
              borderRadius:5, fontSize:8, fontWeight:700, letterSpacing:'0.06em',
              border:`1px solid ${chosen ? accent : C.border}`,
              color: chosen ? accent : C.dim,
              background: chosen ? `${accent}14` : 'transparent',
              boxShadow: chosen ? `0 0 12px ${accent}55, inset 0 0 10px ${accent}0d` : 'none',
              transition:'all 0.3s ease',
            }}>
              {label}
              {chosen && (
                <div style={{
                  width:4, height:4, borderRadius:'50%',
                  background:accent, margin:'4px auto 0',
                  boxShadow:`0 0 5px ${accent}`,
                }}/>
              )}
            </div>
          )
        })}
      </div>

      {/* Q-value bars */}
      {['NS','EW'].map((lbl,i)=>{
        const q    = qVals[i] ?? 0
        const pct  = Math.abs(q) / maxAbsQ * 100
        const best = (action === i)
        return (
          <div key={lbl} style={{marginBottom:7}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:3}}>
              <span style={{fontSize:8, color: best ? accent : C.muted}}>Q[{lbl}]</span>
              <span style={{fontSize:9, color: best ? accent : C.dim, fontVariantNumeric:'tabular-nums'}}>
                {q.toFixed(3)}
              </span>
            </div>
            <div style={{height:5, background:C.border, borderRadius:3, overflow:'hidden'}}>
              <div className="metric-fill" style={{
                height:'100%', width:`${pct}%`,
                background: best ? `linear-gradient(90deg, ${accent}aa, ${accent})` : C.muted,
                borderRadius:3,
                boxShadow: best ? `0 0 6px ${accent}` : 'none',
              }}/>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   INTERSECTION PANEL
═══════════════════════════════════════════════════════════════════ */
function IntersectionPanel({ label, accent, data, badge, engineBadge, isWinner }) {
  if (data?.engine === 'offline') {
    return (
      <div style={ps(accent, false)} className="panel-in">
        <PH label={label} accent={accent} badge={badge} extra={engineBadge}/>
        <div style={{
          marginTop:20, padding:28, textAlign:'center',
          border:`1px dashed ${C.borderMid}`, borderRadius:10,
          background:`${C.red}07`,
        }}>
          <div style={{fontSize:28, marginBottom:10}}>⚠️</div>
          <div style={{fontSize:10, color:C.red, letterSpacing:'0.1em', marginBottom:8}}>
            ONNX ENGINE OFFLINE
          </div>
          <div style={{fontSize:9, color:C.muted, lineHeight:2}}>
            {data.error || 'traffic_model.onnx not found'}
          </div>
          <div style={{
            marginTop:14, fontSize:9, color:C.dim, lineHeight:2.2,
            padding:'10px 14px', background:C.surface,
            borderRadius:6, border:`1px solid ${C.border}`,
          }}>
            python train_dqn.py<br/>
            cp traffic_model.onnx backend/<br/>
            → rebuild &amp; redeploy Koyeb
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div style={ps(accent, false)} className="panel-in">
        <PH label={label} accent={accent} badge={badge}/>
        <div style={{
          marginTop:50, textAlign:'center',
          color:C.dim, fontSize:10, letterSpacing:'0.12em',
        }}>
          <div style={{marginBottom:8, fontSize:20, opacity:0.3}}>◌</div>
          AWAITING DATA
        </div>
      </div>
    )
  }

  return (
    <div style={ps(accent, isWinner)}
      className={`panel-in${isWinner ? ' panel-winning' : ''}`}>
      <PH label={label} accent={accent} badge={badge} extra={engineBadge}/>

      {/* Winner crown strip */}
      {isWinner && (
        <div style={{
          marginTop:6, marginBottom:4,
          fontSize:9, fontWeight:700, color:accent,
          letterSpacing:'0.1em', textAlign:'center',
          textShadow:`0 0 10px ${accent}`,
        }}>
          🏆 CURRENT LEADER
        </div>
      )}

      {/* SVG Crossroad */}
      <div style={{
        margin:'12px 0', height:200,
        borderRadius:10, overflow:'hidden',
        border:`1px solid ${C.borderMid}`,
        background:'#030810', position:'relative',
      }}>
        <CrossroadSVG queues={data.queues??[0,0,0,0]} lights={data.lights} accent={accent}/>
        {/* Corner accent marks */}
        {[{t:0,l:0},{t:0,r:0},{b:0,l:0},{b:0,r:0}].map((s,i)=>(
          <div key={i} style={{
            position:'absolute', width:10, height:10,
            borderTop:    s.t===0?`1.5px solid ${accent}44`:'none',
            borderBottom: s.b===0?`1.5px solid ${accent}44`:'none',
            borderLeft:   s.l===0?`1.5px solid ${accent}44`:'none',
            borderRight:  s.r===0?`1.5px solid ${accent}44`:'none',
            ...s,
          }}/>
        ))}
      </div>

      {/* Stats row */}
      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8}}>
        {[
          {label:'AVG WAIT', value:`${data.avg_wait??0}s`},
          {label:'CLEARED',  value:data.cars_cleared??0},
        ].map(({label:l,value})=>(
          <div key={l} style={{
            background:C.surface, border:`1px solid ${C.border}`,
            borderRadius:7, padding:'9px 12px',
          }}>
            {/* High-contrast label: slate-300 weight-600 */}
            <div style={{
              fontSize:9, fontWeight:600, letterSpacing:'0.12em',
              color: C.label, marginBottom:5,
            }}>{l}</div>
            {/* Glowing accent number */}
            <div style={{
              fontSize:22, fontWeight:900, color:accent,
              fontFamily:'Orbitron, monospace', lineHeight:1,
              textShadow:`0 0 10px ${accent}dd, 0 0 28px ${accent}77`,
            }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Brain panel for RL agents only */}
      {data.q_values !== undefined && (
        <BrainPanel data={data} accent={accent}/>
      )}

      {/* Sparkline — avg_wait history */}
      {data._waitHistory && data._waitHistory.length > 1 && (
        <div style={{
          background:C.surface, border:`1px solid ${C.border}`,
          borderRadius:7, padding:'10px 12px', marginTop:10,
        }}>
          <SparklineChart
            history={data._waitHistory}
            color={accent}
            label="WAIT TIME TREND"
          />
        </div>
      )}

      {/* Gauge ring — throughput efficiency */}
      {data._stepCount > 0 && (
        <div style={{
          marginTop:10, display:'flex', justifyContent:'center',
          background:C.surface, border:`1px solid ${C.border}`,
          borderRadius:7, padding:'12px 0',
        }}>
          <GaugeRing
            value={data.cars_cleared ?? 0}
            max={data._stepCount * 3.2}
            color={accent}
            label="THROUGHPUT"
            sub="efficiency"
          />
        </div>
      )}

      {/* Queue density heatmap */}
      <QueueHeatmap queues={data.queues ?? [0,0,0,0]} lights={data.lights} accent={accent}/>

      {/* Efficiency rating badge */}
      <ReactionBadge data={data} accent={accent}/>
    </div>
  )
}

function PH({ label, accent, badge, extra }) {
  return (
    <div style={{display:'flex', alignItems:'center', gap:9, flexWrap:'wrap', marginBottom:2}}>
      <div style={{
        width:8, height:8, borderRadius:'50%', flexShrink:0,
        background:accent,
        boxShadow:`0 0 8px 2px ${accent}99, 0 0 16px 4px ${accent}44`,
      }}/>
      <span style={{
        fontFamily:'Orbitron, monospace', fontSize:11, fontWeight:700,
        letterSpacing:'0.12em', color:C.textBright,
      }}>
        {label.toUpperCase()}
      </span>
      {badge && (
        <span style={{
          fontSize:8, fontFamily:'JetBrains Mono, monospace',
          color:accent, border:`1px solid ${accent}44`,
          borderRadius:3, padding:'1px 5px', background:`${accent}0e`,
          letterSpacing:'0.08em',
        }}>{badge}</span>
      )}
      {extra && <div style={{marginLeft:'auto'}}>{extra}</div>}
    </div>
  )
}

function ps(accent, isWinner) {
  const base = `0 0 0 1px ${accent}18, 0 12px 40px rgba(0,0,0,0.6)`
  return {
    flex:'1 1 290px', minWidth:270,
    background:`linear-gradient(155deg, ${C.card} 0%, ${C.surface} 100%)`,
    border:`1px solid ${isWinner ? accent : C.borderMid}`,
    borderRadius:12, padding:16,
    boxShadow: base,
    position:'relative',
    // CSS vars consumed by panelWin animation
    '--pw-base': base,
    '--pw-c'   : accent,
    '--pw-c44' : accent + '44',
  }
}

/* ═══════════════════════════════════════════════════════════════════
   METRICS PANEL
═══════════════════════════════════════════════════════════════════ */
function MetricsPanel({ baseline, qLearning, dqn, wins }) {
  const dqnLive = dqn?.engine !== 'offline'
  const agents  = [
    {lbl:'BASELINE',   sh:'BASE', col:C.baseline, wait:baseline?.avg_wait??0,  clr:baseline?.cars_cleared??0 },
    {lbl:'Q-LEARNING', sh:'QTAB', col:C.ql,       wait:qLearning?.avg_wait??0, clr:qLearning?.cars_cleared??0},
    ...(dqnLive ? [{lbl:'DQN AGENT', sh:'DQN', col:C.dqn, wait:dqn?.avg_wait??0, clr:dqn?.cars_cleared??0}] : []),
  ]
  const maxW = Math.max(...agents.map(a=>a.wait), 1)
  const maxC = Math.max(...agents.map(a=>a.clr),  1)

  return (
    <div style={{
      background:`linear-gradient(135deg, ${C.card} 0%, ${C.surface} 100%)`,
      border:`1px solid ${C.borderMid}`, borderRadius:12,
      padding:'16px 20px', marginBottom:16,
      boxShadow:'0 4px 24px rgba(0,0,0,0.5)',
    }}>
      {/* Title */}
      <div style={{
        display:'flex', alignItems:'center', gap:12, paddingBottom:12,
        borderBottom:`1px solid ${C.border}`, marginBottom:16,
      }}>
        <span style={{
          fontFamily:'Orbitron, monospace', fontSize:11, fontWeight:700,
          letterSpacing:'0.14em', color:C.textBright,
        }}>LIVE PERFORMANCE</span>
        <span style={{fontSize:9, fontWeight:600, color:C.label, letterSpacing:'0.1em'}}>
          {agents.length}-AGENT COMPARISON
        </span>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:24}}>
        {[
          {label:'AVG WAIT (s)', key:'wait', max:maxW, lo:true},
          {label:'VEHICLES CLEARED', key:'clr', max:maxC, lo:false},
        ].map(({label,key,max,lo})=>{
          const vals = agents.map(a=>a[key])
          const best = lo ? Math.min(...vals) : Math.max(...vals)
          return (
            <div key={key}>
              {/* High-contrast section sub-heading */}
              <div style={{
                fontSize:9, fontWeight:600, color:C.label,
                letterSpacing:'0.1em', marginBottom:10,
              }}>
                {label} <span style={{color:C.muted, fontWeight:400}}>{lo ? '↓ lower better' : '↑ higher better'}</span>
              </div>
              {agents.map(a=>{
                const v   = a[key]
                const pct = (v/max)*100
                const win = v===best
                return (
                  <div key={a.lbl} style={{marginBottom:9}}>
                    <div style={{display:'flex', justifyContent:'space-between', marginBottom:4}}>
                      <span style={{fontSize:9, fontWeight:600, color:a.col}}>
                        {a.sh}{' '}
                        {win && (
                          <span className="star-pulse" style={{color:'#eab308', fontWeight:900}}>★</span>
                        )}
                      </span>
                      <span style={{
                        fontSize:10, fontFamily:'Orbitron, monospace',
                        color: win ? a.col : C.text,
                        fontVariantNumeric:'tabular-nums',
                        textShadow: win ? `0 0 8px ${a.col}99` : 'none',
                      }}>
                        {typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : v}
                      </span>
                    </div>
                    <div style={{height:6, background:C.border, borderRadius:3, overflow:'hidden'}}>
                      <div className="metric-fill" style={{
                        height:'100%', width:`${pct}%`,
                        background:`linear-gradient(90deg, ${a.col}88, ${a.col})`,
                        borderRadius:3,
                        boxShadow: win ? `0 0 8px ${a.col}99` : 'none',
                      }}/>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {/* Step dominance bar */}
      {wins && <WinRateBar wins={wins}/>}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   FOOTER — glassmorphism personal branding bar
═══════════════════════════════════════════════════════════════════ */
const TECH_STACK = ['FastAPI', 'React', 'ONNX Runtime', 'Tailwind', 'Koyeb', 'Vercel']

function Footer() {
  return (
    <footer style={{
      marginTop: 20,
      borderRadius: 12,
      border: `1px solid ${C.borderMid}`,
      /* glassmorphism */
      background: 'rgba(7, 13, 20, 0.60)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      boxShadow: `0 -1px 0 ${C.borderMid}, 0 4px 32px rgba(0,0,0,0.4)`,
      padding: '16px 24px',
      display: 'flex', alignItems: 'center',
      gap: 16, flexWrap: 'wrap',
    }}>

      {/* LEFT — built-by credit */}
      <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
        <span style={{ fontSize:10, color:C.label, fontWeight:600, letterSpacing:'0.06em' }}>
          Built with{' '}
          <span style={{ color:C.baseline, textShadow:`0 0 8px ${C.baseline}` }}>⚡</span>
          {' '}by{' '}
          <span style={{
            color: C.dqn, fontFamily:'Orbitron, monospace', fontWeight:700,
            letterSpacing:'0.08em', textShadow:`0 0 10px ${C.dqn}88`,
          }}>
            HARISH D
          </span>
        </span>
      </div>

      {/* CENTER — tech stack pills */}
      <div style={{
        display:'flex', gap:6, flexWrap:'wrap',
        flex:1, justifyContent:'center',
      }}>
        {TECH_STACK.map((tech, i) => {
          const accents = [C.baseline, C.ql, C.dqn, C.green, C.ql, C.dqn]
          const col = accents[i % accents.length]
          return (
            <span key={tech} style={{
              fontSize:8, fontFamily:'JetBrains Mono, monospace',
              letterSpacing:'0.1em', fontWeight:600,
              color: col, border:`1px solid ${col}33`,
              borderRadius:4, padding:'3px 9px',
              background:`${col}0c`,
            }}>{tech}</span>
          )
        })}
      </div>

      {/* RIGHT — links */}
      <div style={{ display:'flex', gap:12, alignItems:'center', flexShrink:0 }}>
        {[
          { label:'Portfolio', href:'https://harishps.vercel.app', color:C.ql },
          { label:'GitHub',    href:'https://github.com/harishd-dev', color:C.dqn },
        ].map(({ label, href, color }) => (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer"
            style={{
              fontSize:9, fontFamily:'Orbitron, monospace', fontWeight:700,
              letterSpacing:'0.1em', color,
              textDecoration:'none',
              border:`1px solid ${color}44`, borderRadius:5,
              padding:'5px 12px', background:`${color}0e`,
              boxShadow:`0 0 0 0 ${color}`,
              transition:'all 0.25s ease',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = `0 0 10px ${color}66`
              e.currentTarget.style.background = `${color}1e`
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = 'none'
              e.currentTarget.style.background = `${color}0e`
            }}
          >
            {label === 'GitHub' ? '⌥ ' : '◈ '}{label}
          </a>
        ))}
      </div>
    </footer>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   DEBUGGER
═══════════════════════════════════════════════════════════════════ */
function Debugger({ rawData, systemLogs, connectionError }) {
  const [tab, setTab] = useState('logs')
  const ref = useRef(null)
  useEffect(()=>{ if(ref.current) ref.current.scrollTop=ref.current.scrollHeight },[systemLogs])

  return (
    <div style={{
      background:C.card, border:`1px solid ${C.borderMid}`,
      borderRadius:12, overflow:'hidden',
    }}>
      <div style={{
        display:'flex', borderBottom:`1px solid ${C.border}`,
        background:C.surface,
      }}>
        {[['logs','SYS LOGS'],['json','RAW JSON']].map(([id,title])=>(
          <button key={id} onClick={()=>setTab(id)} style={{
            background:'transparent', border:'none',
            color: tab===id ? C.textBright : C.muted,
            padding:'10px 16px', cursor:'pointer',
            fontFamily:'JetBrains Mono, monospace',
            fontSize:9, letterSpacing:'0.12em',
            borderBottom: tab===id ? `2px solid ${C.dqn}` : '2px solid transparent',
            transition:'color 0.2s',
          }}>{title}</button>
        ))}
        {connectionError && (
          <span style={{
            marginLeft:'auto', padding:'10px 16px',
            color:C.red, fontSize:9, letterSpacing:'0.06em',
          }}>◉ {connectionError}</span>
        )}
      </div>
      <div ref={ref} style={{
        height:175, overflowY:'auto', padding:14,
        whiteSpace:'pre-wrap', wordBreak:'break-all',
        fontSize:10, lineHeight:1.9,
      }}>
        {tab==='logs' && (
          systemLogs.length===0
            ? <span style={{color:C.border}}>// no logs yet —</span>
            : systemLogs.map((l,i)=>(
                <div key={i} style={{
                  color: l.includes('❌')?C.red : l.includes('✅')?C.green : l.includes('⚠')?C.yellow : '#475569'
                }}>{l}</div>
              ))
        )}
        {tab==='json' && (
          rawData
            ? <span style={{color:'#7c6fe0'}}>{JSON.stringify(rawData,null,2)}</span>
            : <span style={{color:C.border}}>// awaiting first tick —</span>
        )}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   SMALL SHARED COMPONENTS
═══════════════════════════════════════════════════════════════════ */
function Chip({ label, color }) {
  return (
    <span style={{
      fontSize:9, fontFamily:'JetBrains Mono, monospace',
      letterSpacing:'0.08em', color,
      border:`1px solid ${color}44`, borderRadius:4,
      padding:'3px 8px', background:`${color}0e`,
    }}>{label}</span>
  )
}

function CtrlBtn({ onClick, label, color, active, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      background: active
        ? `linear-gradient(135deg, ${color}dd, ${color}88)`
        : 'transparent',
      border:`1px solid ${active ? color : color+'55'}`,
      color: active ? '#fff' : color,
      borderRadius:6, padding:'7px 16px',
      cursor: disabled ? 'not-allowed' : 'pointer',
      fontFamily:'Orbitron, monospace',
      fontSize:9, fontWeight:700, letterSpacing:'0.1em',
      opacity: disabled ? 0.4 : 1,
      transition:'all 0.25s ease',
      boxShadow: active ? `0 0 16px ${color}66` : 'none',
    }}>{label}</button>
  )
}

function EngineBadge({ engine, engineMsg }) {
  const ready = engine === 'ready'
  const color = ready ? C.green : C.red
  return (
    <span style={{
      fontSize:8, fontFamily:'JetBrains Mono, monospace',
      letterSpacing:'0.06em', color,
      border:`1px solid ${color}44`, borderRadius:3,
      padding:'2px 6px', background:`${color}0e`,
      whiteSpace:'nowrap',
    }}>
      {ready ? '◉' : '◎'} {engineMsg || engine}
    </span>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN APP  (API logic unchanged from v2)
═══════════════════════════════════════════════════════════════════ */
export default function App() {
  const [simData,   setSimData]   = useState(null)
  const [running,   setRunning]   = useState(false)
  const [training,  setTraining]  = useState(false)
  const [connErr,   setConnErr]   = useState(null)
  const [sysLogs,   setSysLogs]   = useState([])
  const [stepCount, setStepCount] = useState(0)
  const [pollMs,    setPollMs]    = useState(POLL_MS)
  const [dimMode,   setDimMode]   = useState(false)
  const [wins,      setWins]      = useState({ baseline:0, q_learning:0, dqn_agent:0 })
  const timerRef    = useRef(null)

  // Rolling history buffers for sparklines (keyed by agent)
  const historyRef = useRef({ baseline:[], q_learning:[], dqn_agent:[] })

  const addLog = useCallback((msg) => {
    const ts = new Date().toLocaleTimeString()
    setSysLogs(prev => [...prev.slice(-49), `[${ts}] ${msg}`])
  }, [])

  const tick = useCallback(async () => {
    try {
      const res  = await fetch(`${API_BASE}/sim-step`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()

      // Append avg_wait to rolling history buffers
      const h = historyRef.current
      let newStep = 0
      setStepCount(s => { newStep = s + 1; return newStep })
      ;['baseline','q_learning','dqn_agent'].forEach(key => {
        const v = data[key]?.avg_wait
        if (typeof v === 'number') {
          h[key] = [...h[key], v].slice(-HISTORY_LEN)
        }
      })

      // Attach history + step count into data so panels can read it
      const enriched = { ...data }
      ;['baseline','q_learning','dqn_agent'].forEach(key => {
        if (enriched[key]) {
          enriched[key] = {
            ...enriched[key],
            _waitHistory: [...h[key]],
            _stepCount: newStep,
          }
        }
      })

      setSimData(enriched)
      setConnErr(null)

      // Track which agent leads this step
      const candidates = [
        { key:'baseline',   wait: data.baseline?.avg_wait },
        { key:'q_learning', wait: data.q_learning?.avg_wait },
        { key:'dqn_agent',  wait: data.dqn_agent?.engine !== 'offline' ? data.dqn_agent?.avg_wait : null },
      ].filter(a => typeof a.wait === 'number' && a.wait > 0)

      if (candidates.length > 0) {
        const stepWinner = candidates.reduce((b, a) => a.wait < b.wait ? a : b).key
        setWins(prev => ({ ...prev, [stepWinner]: prev[stepWinner] + 1 }))
      }
      if (data.logs?.length) {
        setSysLogs(prev => {
          const set   = new Set(prev)
          const fresh = data.logs.filter(l => !set.has(l))
          return [...prev, ...fresh].slice(-50)
        })
      }
      if (!data.ok) addLog(`❌ Backend: ${data.error}`)
    } catch (err) {
      const msg = err.name === 'TimeoutError' ? 'Backend Timeout' : err.message
      setConnErr(msg)
      addLog(`❌ ${msg}`)
      pushToast(msg, 'error')
    }
  }, [addLog])

  useEffect(() => {
    if (running) { timerRef.current = setInterval(tick, pollMs) }
    else         { clearInterval(timerRef.current) }
    return () => clearInterval(timerRef.current)
  }, [running, tick, pollMs])

  const handleReset = async () => {
    setRunning(false)
    await fetch(`${API_BASE}/reset`, { method:'POST' }).catch(()=>{})
    setSimData(null); setStepCount(0); setSysLogs([])
    setWins({ baseline:0, q_learning:0, dqn_agent:0 })
    historyRef.current = { baseline:[], q_learning:[], dqn_agent:[] }
    addLog('🔄 Reset requested')
    pushToast('Simulation reset — all agents restarted', 'info')
  }

  const handleTrain = async () => {
    setTraining(true)
    addLog('⏳ Q-Learning training request sent…')
    pushToast('Q-Learning training started…', 'info')
    try {
      const res  = await fetch(`${API_BASE}/train?steps=2000`, { method:'POST', signal:AbortSignal.timeout(30000) })
      const data = await res.json()
      const msg  = data.ok ? `✅ Training done (${data.steps} steps)` : `❌ Training failed: ${data.error}`
      addLog(msg)
      pushToast(data.ok ? `Training complete — ${data.steps} steps applied` : `Training failed: ${data.error}`, data.ok ? 'success' : 'error')
    } catch(e) {
      addLog(`❌ Train error: ${e.message}`)
      pushToast(`Train error: ${e.message}`, 'error')
    }
    setTraining(false)
  }

  const qlOk   = simData?.ql_weights_loaded
  const dqnOk  = simData?.dqn_model_loaded
  const dqnEng = simData?.dqn_agent?.engine

  // Determine which agent has the lowest avg_wait (the "winner")
  const agentWaits = [
    { key:'baseline',   wait: simData?.baseline?.avg_wait },
    { key:'q_learning', wait: simData?.q_learning?.avg_wait },
    { key:'dqn_agent',  wait: simData?.dqn_agent?.engine !== 'offline' ? simData?.dqn_agent?.avg_wait : null },
  ].filter(a => typeof a.wait === 'number' && a.wait > 0)

  const winnerKey = agentWaits.length > 0
    ? agentWaits.reduce((best, a) => a.wait < best.wait ? a : best).key
    : null

  const handleSpeedUp   = useCallback(() => setPollMs(p => Math.max(200, p - 100)),  [])
  const handleSpeedDown = useCallback(() => setPollMs(p => Math.min(2000, p + 100)), [])
  const handleToggle    = useCallback(() => setRunning(r => !r), [])

  return (
    <>
      <GlobalStyles/>
      <ToastContainer/>
      <div style={{minHeight:'100vh'}} className={dimMode ? 'dim-mode' : ''}>

        {/* ── HEADER ── */}
        <header style={{
          position:'sticky', top:0, zIndex:50,
          borderBottom:`1px solid ${C.borderMid}`,
          padding:'13px 24px',
          display:'flex', alignItems:'center', gap:16, flexWrap:'wrap',
          background:`linear-gradient(90deg, ${C.card} 0%, ${C.surface} 60%, ${C.card} 100%)`,
          boxShadow:`0 1px 0 ${C.borderMid}, 0 4px 24px rgba(0,0,0,0.7)`,
        }}>
          {/* Logo */}
          <div style={{display:'flex', alignItems:'center', gap:14}}>
            <div style={{
              width:38, height:38, borderRadius:9, flexShrink:0,
              background:`linear-gradient(135deg, #091828, #0f2035)`,
              border:`1px solid ${C.borderMid}`,
              display:'flex', alignItems:'center', justifyContent:'center',
              fontSize:20, boxShadow:`0 0 16px ${C.dqn}44`,
            }}>🚦</div>
            <div>
              <div style={{
                fontFamily:'Orbitron, monospace', fontSize:14, fontWeight:900,
                letterSpacing:'0.14em', color:C.textBright,
                textShadow:`0 0 24px ${C.dqn}66`,
              }}>
                TRAFFIC OPTIMIZER
              </div>
              <div style={{fontSize:8, color:C.text, letterSpacing:'0.18em', marginTop:2}}>
                BASELINE · Q-LEARNING · DQN/ONNX
              </div>
            </div>
          </div>

          {/* Live clock + step ticker */}
          <div style={{
            display:'flex', alignItems:'center', gap:16,
            background:C.surface, border:`1px solid ${C.borderMid}`,
            borderRadius:8, padding:'7px 14px', flexShrink:0,
          }}>
            <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
              <span style={{ fontSize:7, color:C.muted, letterSpacing:'0.12em' }}>LOCAL TIME</span>
              <LiveClock/>
            </div>
            <div style={{ width:1, height:28, background:C.borderMid }}/>
            <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
              <span style={{ fontSize:7, color:C.muted, letterSpacing:'0.12em' }}>SIM STEP</span>
              <StepTicker count={stepCount}/>
            </div>
          </div>

          {/* Status chips */}
          <div style={{display:'flex', gap:8, flexWrap:'wrap', alignItems:'center'}}>
            <Chip label={qlOk  ? 'Q-WEIGHTS ✓' : 'Q-WEIGHTS –'}  color={qlOk ? C.green : C.yellow} />
            <Chip label={dqnOk ? 'ONNX ✓'      : 'ONNX –'}       color={dqnOk ? C.green : C.muted} />
            {connErr && <Chip label={`⚠ ${connErr}`} color={C.red}/>}
          </div>

          {/* Speed slider + controls */}
          <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
            <div style={{
              display:'flex', alignItems:'center', gap:8,
              background:C.surface, border:`1px solid ${C.borderMid}`,
              borderRadius:7, padding:'6px 12px',
            }}>
              <span style={{ fontSize:8, color:C.label, letterSpacing:'0.1em', whiteSpace:'nowrap' }}>
                SPEED
              </span>
              <input type="range" min="200" max="2000" step="100"
                value={pollMs}
                onChange={e => setPollMs(Number(e.target.value))}
                style={{
                  width:70, accentColor:C.ql, cursor:'pointer',
                  height:3,
                }}
              />
              <span style={{
                fontSize:9, fontFamily:'Orbitron, monospace',
                color:C.ql, minWidth:36, textAlign:'right',
              }}>
                {pollMs}ms
              </span>
            </div>
            <div style={{display:'flex', gap:8}}>
              <CtrlBtn
                onClick={()=>setRunning(r=>!r)} active={running}
                label={running ? '⏸ PAUSE' : '▶ RUN'} color={C.ql}
              />
              <CtrlBtn
                onClick={handleTrain} disabled={training}
                label={training ? '···' : '⚡ TRAIN Q'} color={C.dqn}
              />
              <CtrlBtn onClick={handleReset} label="↺ RESET" color={C.muted}/>
              <CtrlBtn
                onClick={() => setDimMode(d => !d)} active={dimMode}
                label={dimMode ? '☀ BRIGHT' : '🌙 DIM'} color={C.yellow}
              />
            </div>
          </div>
        </header>

        {/* ── MAIN ── */}
        <main style={{padding:'20px 24px', maxWidth:1440, margin:'0 auto'}}>

          {/* Radar comparison chart */}
          <RadarChart
            baseline={simData?.baseline}
            qLearning={simData?.q_learning}
            dqn={simData?.dqn_agent}
          />

          <MetricsPanel
            baseline={simData?.baseline}
            qLearning={simData?.q_learning}
            dqn={simData?.dqn_agent}
            wins={wins}
          />

          {/* Trophy banner — appears when one agent pulls clearly ahead */}
          {simData && <TrophyBanner simData={simData}/>}

          <div style={{
            display:'grid',
            gridTemplateColumns:'repeat(auto-fit, minmax(290px, 1fr))',
            gap:16, marginBottom:16,
          }}>
            <IntersectionPanel
              label="Baseline"   accent={C.baseline}
              data={simData?.baseline} badge="FIXED-30s"
              isWinner={winnerKey === 'baseline'}
            />
            <IntersectionPanel
              label="Q-Learning" accent={C.ql}
              data={simData?.q_learning} badge="Q-TABLE"
              isWinner={winnerKey === 'q_learning'}
            />
            <IntersectionPanel
              label="DQN Agent"  accent={C.dqn}
              data={simData?.dqn_agent} badge="ONNX"
              isWinner={winnerKey === 'dqn_agent'}
              engineBadge={
                <EngineBadge
                  engine={dqnEng||(dqnOk?'ready':'offline')}
                  engineMsg={simData?.dqn_agent?.engine_msg||(dqnOk?'ONNX Engine: Ready':'ONNX Engine: Offline')}
                />
              }
            />
          </div>

          <Debugger rawData={simData} systemLogs={sysLogs} connectionError={connErr}/>

          {/* Keyboard shortcuts bar */}
          <KeyboardBar
            onToggle={handleToggle}
            onReset={handleReset}
            onTrain={handleTrain}
            onSpeedUp={handleSpeedUp}
            onSpeedDown={handleSpeedDown}
          />

          <Footer/>
        </main>
      </div>
    </>
  )
}