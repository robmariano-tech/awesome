import { Dumbbell } from 'lucide-react'
import { exName } from '../lib/exerciseText'
import { useState } from 'react'
import type { Exercise } from '../lib/types'
import { tr } from '../lib/i18n'

/** Shows start/end position photos (tap to toggle) or the illustration. Falls back to a neutral placeholder. */
export function ExerciseImage({ exercise, compact = false }: { exercise: Exercise; compact?: boolean }) {
  const [idx, setIdx] = useState(0)
  const [failed, setFailed] = useState(false)
  const imgs = exercise.images ?? []
  const h = compact ? 'h-20 w-24' : 'aspect-[4/3] w-full'

  if (!imgs.length || failed) {
    return (
      <div className={`${h} flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-600 bg-ink-800/60 text-mist-400`}>
        <Dumbbell className="h-6 w-6" />
        {!compact && <span className="mt-2 text-xs">{tr('Imagem indisponível')}</span>}
      </div>
    )
  }

  if (compact) {
    return <img src={imgs[0]} alt={exName(exercise)} loading="lazy" onError={() => setFailed(true)} className={`${h} shrink-0 rounded-2xl object-cover`} />
  }

  return (
    <figure className="relative overflow-hidden rounded-3xl border border-ink-700 bg-ink-950">
      <button type="button" className="block w-full" onClick={() => setIdx((i) => (i + 1) % imgs.length)} aria-label={tr('Alternar posição')}>
        <img src={imgs[idx]} alt={`${exName(exercise)} — ${idx === 0 ? tr('posição inicial') : tr('posição final')}`} onError={() => setFailed(true)} className={`${h} object-cover`} />
      </button>
      {imgs.length > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-4 pt-8 pb-3 text-xs">
          <span className="font-medium text-white">{idx === 0 ? tr('1 · Posição inicial') : tr('2 · Posição final')}</span>
          <span className="flex gap-1.5">
            {imgs.map((_, i) => (
              <button key={i} onClick={() => setIdx(i)} aria-label={tr('Imagem {n}', { n: i + 1 })} className={`h-2 w-6 rounded-full ${i === idx ? 'bg-pink-brand' : 'bg-white/30'}`} />
            ))}
          </span>
        </div>
      )}
      {exercise.image_is_illustration && (
        <figcaption className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-mist-300">{tr('Ilustração')}</figcaption>
      )}
    </figure>
  )
}
