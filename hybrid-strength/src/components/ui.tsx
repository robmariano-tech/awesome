import { ChevronLeft, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { locale, tr } from '../lib/i18n'

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-base' : 'text-xl'
  return (
    <div className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}logo-rm.png`} alt="RM" className={`${size === 'lg' ? 'h-12' : 'h-8'} w-auto object-contain`} />
      <div className="leading-none">
        <div className={`h-display font-semibold tracking-[0.12em] ${cls}`}>
          HYBRID <span className="text-gradient">STRENGTH</span>
        </div>
        {size !== 'sm' && <div className="mt-1 text-[10px] tracking-[0.3em] text-mist-400">WOMEN</div>}
      </div>
    </div>
  )
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-mist-400" role="status">
      <Loader2 className="h-7 w-7 animate-spin text-violet-brand" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card border-red-400/30 p-4 text-sm text-red-200" role="alert">
      <p className="font-semibold">{tr('Algo deu errado')}</p>
      <p className="mt-1 text-red-200/80">{message}</p>
      {onRetry && <button className="btn btn-ghost mt-3 min-h-10" onClick={onRetry}>{tr('Tentar novamente')}</button>}
    </div>
  )
}

export function PageHeader({ title, subtitle, back, right }: { title: ReactNode; subtitle?: ReactNode; back?: string | true; right?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="mb-5 flex items-start gap-3">
      {back && (
        <button
          aria-label={tr('Voltar')}
          className="no-print -ml-1 mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink-600 bg-ink-800/70 text-mist-300 hover:text-white"
          onClick={() => (back === true ? nav(-1) : nav(back))}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="h-display text-2xl font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-mist-400">{subtitle}</p>}
      </div>
      {right}
    </header>
  )
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-medium tracking-wide text-mist-400 uppercase">{label}</div>
      <div className={`h-display mt-1.5 text-2xl font-semibold ${accent ? 'text-gradient' : ''}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-mist-400">{hint}</div>}
    </div>
  )
}

export function ProgressRing({ value, total, size = 64 }: { value: number; total: number; size?: number }) {
  const r = (size - 8) / 2
  const c = 2 * Math.PI * r
  const pct = total ? Math.min(1, value / total) : 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`${value} de ${total}`}>
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a66cff" />
          <stop offset="1" stopColor="#f08cc0" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#2c2238" strokeWidth="7" fill="none" />
      <circle
        cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth="7" fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset .6s ease' }}
      />
      <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle" fill="#ece8f3" fontSize={size / 4.2} fontWeight={600}>
        {value}/{total}
      </text>
    </svg>
  )
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 text-violet-brand">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-mist-400">{children}</div>}
    </div>
  )
}

export function Diff({ value, unit = 'kg', invert = false, neutral = false }: { value: number | null | undefined; unit?: string; invert?: boolean; neutral?: boolean }) {
  if (value == null) return <span className="text-mist-400">—</span>
  const v = Math.round(value * 100) / 100
  const good = invert ? v < 0 : v > 0
  const cls = v === 0 || neutral ? 'text-mist-300' : good ? 'text-ok' : 'text-warn'
  return <span className={cls}>{v > 0 ? '+' : ''}{v.toLocaleString(locale())} {unit}</span>
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-mist-300 uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) {
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso)
  return d.toLocaleDateString(locale(), opts).replace('.', '')
}
