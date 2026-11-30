import type { ReactNode } from 'react'
import type { MuscleKey } from '../lib/muscles'
import { tr } from '../lib/i18n'

const BASE = '#2a2236'
const NEUTRAL = '#3a3048'

/** 0..1 → colour from deep violet to brand pink. */
export function heat(v: number | undefined): string {
  if (v == null || v <= 0) return BASE
  const t = Math.max(0, Math.min(1, v))
  const stops = [[75, 47, 120], [139, 77, 255], [196, 106, 224], [240, 140, 192]]
  const p = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), f = p - i
  const c = stops[i].map((a, j) => Math.round(a + (stops[i + 1][j] - a) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

type Shape = ReactNode

function Region({ k, values, children, onSelect }: { k: MuscleKey; values: Partial<Record<MuscleKey, number>>; children: Shape; onSelect?: (k: MuscleKey) => void }) {
  return (
    <g fill={heat(values[k])} data-muscle={k} onClick={onSelect ? () => onSelect(k) : undefined} style={{ cursor: onSelect ? 'pointer' : undefined, transition: 'fill .4s' }}>
      {children}
    </g>
  )
}

function Neutral({ children }: { children: Shape }) {
  return <g fill={NEUTRAL}>{children}</g>
}

/** Mirror helper: shape drawn for the left side, mirrored around x = 100. */
const M = ({ children }: { children: Shape }) => <><g>{children}</g><g transform="translate(200 0) scale(-1 1)">{children}</g></>

function Front({ values, onSelect }: { values: Partial<Record<MuscleKey, number>>; onSelect?: (k: MuscleKey) => void }) {
  const R = (k: MuscleKey, s: Shape) => <Region k={k} values={values} onSelect={onSelect}>{s}</Region>
  return (
    <g>
      <Neutral>
        <circle cx="100" cy="32" r="19" />
        <rect x="92" y="49" width="16" height="14" rx="5" />
        <M><ellipse cx="52" cy="148" rx="6" ry="18" /><circle cx="50" cy="174" r="5.5" /><circle cx="84" cy="287" r="8" /><ellipse cx="84" cy="373" rx="9" ry="5" /></M>
        <path d="M80 166 L120 166 L126 192 L74 192 Z" />
      </Neutral>
      {R('shoulders', <M><ellipse cx="70" cy="80" rx="12" ry="11" /></M>)}
      {R('chest', <M><path d="M76 74 Q90 68 98.5 72 L98.5 100 Q86 107 76 97 Z" /></M>)}
      {R('core', <><rect x="86" y="106" width="28" height="58" rx="8" /><M><path d="M77 104 L84 110 L84 162 L80 158 Q74 132 77 104 Z" /></M></>)}
      {R('biceps', <M><ellipse cx="58" cy="110" rx="7.5" ry="18" /></M>)}
      {R('glute_med', <M><ellipse cx="70" cy="186" rx="6" ry="12" /></M>)}
      {R('quads', <M><path d="M70 196 Q64 240 79 280 L92 280 Q97 240 95.5 198 Z" /></M>)}
      {R('adductors', <M><path d="M96.5 200 L99 200 L99 250 Q95 232 96.5 200 Z" /></M>)}
      {R('calves', <M><ellipse cx="84" cy="330" rx="9" ry="31" /></M>)}
    </g>
  )
}

function Back({ values, onSelect }: { values: Partial<Record<MuscleKey, number>>; onSelect?: (k: MuscleKey) => void }) {
  const R = (k: MuscleKey, s: Shape) => <Region k={k} values={values} onSelect={onSelect}>{s}</Region>
  return (
    <g>
      <Neutral>
        <circle cx="100" cy="32" r="19" />
        <rect x="92" y="49" width="16" height="14" rx="5" />
        <M><ellipse cx="52" cy="148" rx="6" ry="18" /><circle cx="50" cy="174" r="5.5" /><circle cx="85" cy="287" r="8" /><ellipse cx="85" cy="373" rx="9" ry="5" /></M>
      </Neutral>
      {R('upper_back', <path d="M81 64 L119 64 L111 120 L89 120 Z" />)}
      {R('shoulders', <M><ellipse cx="70" cy="80" rx="12" ry="11" /></M>)}
      {R('lats', <M><path d="M73 88 Q80 100 86 122 L88 146 Q78 140 74 116 Z" /></M>)}
      {R('lower_back', <rect x="89" y="126" width="22" height="46" rx="7" />)}
      {R('triceps', <M><ellipse cx="58" cy="110" rx="7.5" ry="18" /></M>)}
      {R('glute_med', <M><ellipse cx="76" cy="176" rx="9" ry="7" /></M>)}
      {R('glutes', <M><ellipse cx="87" cy="197" rx="14" ry="16.5" /></M>)}
      {R('hamstrings', <M><path d="M71 216 Q67 250 80 280 L92 280 Q98 248 97.5 216 Z" /></M>)}
      {R('calves', <M><ellipse cx="85" cy="324" rx="11" ry="29" /></M>)}
    </g>
  )
}

export function MuscleMap({ values, onSelect, className = '' }: { values: Partial<Record<MuscleKey, number>>; onSelect?: (k: MuscleKey) => void; className?: string }) {
  return (
    <svg viewBox="0 0 420 400" className={className} role="img" aria-label={tr('Mapa muscular (frente e costas)')}>
      <g transform="translate(0 4)"><Front values={values} onSelect={onSelect} /></g>
      <g transform="translate(220 4)"><Back values={values} onSelect={onSelect} /></g>
      <text x="100" y="398" textAnchor="middle" fontSize="11" fill="#8f86a0">Frente</text>
      <text x="320" y="398" textAnchor="middle" fontSize="11" fill="#8f86a0">Costas</text>
    </svg>
  )
}

export function HeatLegend({ low = 'pouco', high = 'muito' }: { low?: string; high?: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px] text-mist-400">
      <span>{low}</span>
      <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${heat(0.05)}, ${heat(0.5)}, ${heat(1)})` }} />
      <span>{high}</span>
    </div>
  )
}
