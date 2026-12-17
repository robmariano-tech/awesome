import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { exName, exMuscles } from '../lib/exerciseText'
import { tr } from '../lib/i18n'
import { muscleKey } from '../lib/muscles'
import { CATEGORY_LABEL, type Exercise, type ExerciseCategory } from '../lib/types'
import { ExerciseImage } from './ExerciseImage'

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Bottom-sheet to choose an exercise. With `similarTo`, alternatives for the same muscle come first. */
export function ExercisePicker({ exercises, title, similarTo, excludeIds = [], onPick, onClose, busy }: {
  exercises: Exercise[]
  title: string
  similarTo?: Exercise
  excludeIds?: string[]
  onPick: (ex: Exercise) => void
  onClose: () => void
  busy?: boolean
}) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ExerciseCategory | 'all'>('all')
  const target = useMemo(() => new Set((similarTo?.muscles_primary ?? []).map(muscleKey).filter(Boolean)), [similarTo])

  const list = useMemo(() => {
    const excl = new Set(excludeIds)
    const score = (e: Exercise) => {
      if (!similarTo) return 0
      const keys = e.muscles_primary.map(muscleKey)
      const overlap = keys.filter((k) => k && target.has(k)).length
      return overlap * 10 + (e.category === similarTo.category ? 2 : 0) + (e.equipment === similarTo.equipment ? 1 : 0)
    }
    return exercises
      .filter((e) => !excl.has(e.id) && !e.hidden)
      .filter((e) => cat === 'all' || (e.category ?? 'gym') === cat)
      .filter((e) => !q || norm(e.name_pt).includes(norm(q)) || norm(e.name_en).includes(norm(q)) || norm(e.equipment).includes(norm(q)))
      .map((e) => ({ e, s: score(e) }))
      .filter((x) => !similarTo || q || x.s >= 10)
      .sort((a, b) => b.s - a.s || exName(a.e).localeCompare(exName(b.e)))
      .slice(0, 60)
      .map((x) => x.e)
  }, [exercises, excludeIds, cat, q, similarTo, target])

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/70 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="card flex max-h-[88dvh] w-full max-w-lg flex-col rounded-b-none p-4 sm:rounded-3xl animate-in">
        <div className="flex items-center justify-between">
          <h2 className="h-display text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-800" aria-label={tr('Fechar')}><X className="h-4 w-4" /></button>
        </div>
        {similarTo && <p className="mt-1 text-xs text-mist-400">{tr('Alternativas que trabalham os mesmos músculos de {name}. Busque para ver todos.', { name: exName(similarTo) })}</p>}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-mist-400" />
          <input className="input pl-11" placeholder={tr('Buscar exercício')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tr('Buscar exercício')} />
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
          {(['all', 'gym', 'bodyweight', 'functional', 'home', 'mobility', 'cardio'] as const).map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${cat === c ? 'bg-pink-brand text-ink-950' : 'bg-ink-800 text-mist-300'}`}>
              {c === 'all' ? tr('Todos') : tr(CATEGORY_LABEL[c])}
            </button>
          ))}
        </div>
        <div className="mt-2 -mx-1 flex-1 space-y-2 overflow-y-auto px-1 pb-2">
          {list.length === 0 && <p className="py-8 text-center text-sm text-mist-400">{tr('Nenhum exercício encontrado.')}</p>}
          {list.map((e) => (
            <button key={e.id} disabled={busy} onClick={() => onPick(e)} className="flex w-full items-center gap-3 rounded-2xl border border-ink-700 bg-ink-900/60 p-2 text-left transition hover:border-violet-brand/60 disabled:opacity-50">
              <ExerciseImage exercise={e} compact />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-tight font-semibold">{exName(e)}</p>
                <p className="mt-0.5 truncate text-xs text-mist-400">{exMuscles(e).primary.join(' · ')}</p>
                <p className="truncate text-[11px] text-mist-400">{tr(CATEGORY_LABEL[e.category ?? 'gym'])} · {exMuscles(e).equipment}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
