import { Clapperboard, Link2, Trash2, Upload, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { addYoutubeVideo, canUseVideos, deleteExerciseVideo, listExerciseVideos, uploadExerciseVideo } from '../lib/api'
import { tr } from '../lib/i18n'
import type { ExerciseVideo } from '../lib/types'
import { confirmDialog } from './ConfirmDialog'

// ids of exercises that have at least one coach video (shared by the library list)
let cache: Promise<ExerciseVideo[]> | null = null
export function invalidateVideoCache() { cache = null }
export function useVideoExerciseIds(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!canUseVideos) return
    cache ??= listExerciseVideos().catch(() => [])
    let alive = true
    void cache.then((v) => { if (alive) setIds(new Set(v.map((x) => x.exercise_id))) })
    return () => { alive = false }
  }, [])
  return ids
}

/** Coach's own demo videos for an exercise. The coach can add (phone upload or YouTube) and remove them. */
export function ExerciseVideos({ exerciseId }: { exerciseId: string }) {
  const { profile } = useAuth()
  const isCoach = profile?.role === 'coach'
  const [videos, setVideos] = useState<ExerciseVideo[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!canUseVideos) return
    listExerciseVideos(exerciseId).then(setVideos).catch((e) => setErr(String(e?.message ?? e)))
  }, [exerciseId])

  if (!canUseVideos) return null
  if (!isCoach && (!videos || videos.length === 0)) return null

  async function onFile(f: File | undefined) {
    if (!f) return
    setErr(null)
    if (f.size > 95 * 1024 * 1024) { setErr(tr('Vídeo muito grande (máx. 95 MB). Grave mais curto ou use um link do YouTube.')); return }
    setProgress(0)
    try {
      const v = await uploadExerciseVideo(exerciseId, f, title.trim(), setProgress)
      setVideos((x) => [...(x ?? []), v]); setTitle(''); invalidateVideoCache()
    } catch (e) { setErr((e as Error).message) } finally { setProgress(null); if (fileRef.current) fileRef.current.value = '' }
  }

  async function onLink() {
    setErr(null)
    try {
      const v = await addYoutubeVideo(exerciseId, link.trim(), title.trim())
      setVideos((x) => [...(x ?? []), v]); setLink(''); setTitle(''); invalidateVideoCache()
    } catch (e) { setErr((e as Error).message) }
  }

  return (
    <section className="mt-6" aria-label={tr('Vídeos do treinador')}>
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-wide text-mist-300 uppercase"><Clapperboard className="h-4 w-4 text-pink-brand" />{tr('Vídeos do treinador')}</h2>
      {err && <p className="mb-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
      <div className="space-y-3">
        {(videos ?? []).map((v) => (
          <figure key={v.id} className="card overflow-hidden" data-testid="coach-video">
            {v.kind === 'youtube' ? (
              <div className="aspect-video w-full">
                <iframe className="h-full w-full" src={v.url} title={v.title || tr('Vídeo do exercício')} loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              </div>
            ) : (
              <video className="aspect-video w-full bg-black" src={v.url} controls playsInline preload="metadata" />
            )}
            {(v.title || isCoach) && (
              <figcaption className="flex items-center gap-2 px-4 py-2 text-sm">
                {v.kind === 'youtube' ? <Link2 className="h-4 w-4 text-mist-400" /> : <Video className="h-4 w-4 text-mist-400" />}
                <span className="flex-1">{v.title}</span>
                {isCoach && (
                  <button className="text-mist-400 hover:text-red-300" aria-label={tr('Remover vídeo')} onClick={async () => {
                    if (!(await confirmDialog(tr('Remover este vídeo?'), tr('Remover')))) return
                    try { await deleteExerciseVideo(v.id); setVideos((x) => (x ?? []).filter((y) => y.id !== v.id)); invalidateVideoCache() } catch (e) { setErr((e as Error).message) }
                  }}><Trash2 className="h-4 w-4" /></button>
                )}
              </figcaption>
            )}
          </figure>
        ))}
      </div>

      {isCoach && (
        <div className="card mt-3 space-y-3 p-4">
          <p className="text-sm text-mist-300">{tr('Adicione seu próprio vídeo deste exercício. Seus clientes veem aqui, na técnica do exercício.')}</p>
          <input className="input" placeholder={tr('Título (opcional), ex.: "Minha execução"')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label={tr('Título do vídeo')} />
          <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} data-testid="video-file" />
          <button className="btn btn-primary w-full" disabled={progress != null} onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> {progress != null ? tr('Enviando… {p}%', { p: progress }) : tr('Enviar vídeo do celular')}
          </button>
          <div className="flex gap-2">
            <input className="input flex-1" inputMode="url" placeholder={tr('Link do YouTube')} value={link} onChange={(e) => setLink(e.target.value)} aria-label={tr('Link do YouTube')} />
            <button className="btn btn-ghost px-4" disabled={!link.trim()} onClick={() => void onLink()}>{tr('Adicionar')}</button>
          </div>
          <p className="text-xs text-mist-400">{tr('Até 95 MB (cerca de 1–2 min). No iPhone, para tocar em qualquer celular: Ajustes → Câmera → Formatos → "Mais Compatível".')}</p>
        </div>
      )}
    </section>
  )
}
