import { AlertTriangle, CheckCircle2, ChevronRight, Clock, EyeOff, Plus, Search, Target } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { canUseCustomExercises } from '../../lib/api'
import { CoachExerciseActions } from '../coach/CustomExercise'
import { TrainingTabs } from '../../components/Layout'
import { exMuscles, exName, exText } from '../../lib/exerciseText'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ExerciseImage } from '../../components/ExerciseImage'
import { ExerciseVideos, useVideoExerciseIds } from '../../components/ExerciseVideos'
import { Empty, ErrorBox, PageHeader, Section, Spinner } from '../../components/ui'
import { MUSCLE_LABEL, MUSCLE_ORDER, muscleKey, type MuscleKey } from '../../lib/muscles'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  weekdayName, avgWeight, exerciseHistory, fmtKg, formatRest, personalRecord, previousPerformance, repsLabel, rirLabel,
  timeUnit,
} from '../../lib/progression'
import { CATEGORY_LABEL, type Exercise, type ExerciseCategory, type ProgramExercise } from '../../lib/types'
import { locale, tr } from '../../lib/i18n'

type LibTab = 'program' | 'library'
type CatFilter = 'all' | 'mine' | ExerciseCategory

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function ExerciseLibrary() {
  const { data, loading, error, reload, pesForDay, readOnly } = useAthleteData()
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<LibTab>('program')
  const [cat, setCat] = useState<CatFilter>('all')
  const [muscle, setMuscle] = useState<MuscleKey | 'all'>('all')
  const [showHidden, setShowHidden] = useState(false)
  const withVideo = useVideoExerciseIds()
  const { profile } = useAuth()
  const isCoach = profile?.role === 'coach' && canUseCustomExercises
  // the coach's library is not a client's plan: no "My workout" tab there
  const coachLib = profile?.role === 'coach'
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const visible = data.exercises.filter((e) => !e.hidden)
  const hiddenCount = data.exercises.length - visible.length
  const viewingHidden = isCoach && showHidden && hiddenCount > 0
  const pool = viewingHidden ? data.exercises.filter((e) => e.hidden) : visible
  const days = [...data.days].sort((a, b) => a.position - b.position)
  const inProgram = new Set(data.programExercises.map((p) => p.exercise_id))
  const match = (s: string) => norm(s).includes(norm(q))
  const matchEx = (ex: Exercise) => !q || match(ex.name_pt) || match(ex.name_en) || match(exName(ex)) || match(ex.equipment) || match(exMuscles(ex).equipment) || ex.muscles_primary.some(match) || exMuscles(ex).primary.some(match)
  const searching = q.trim().length > 0
  const showLibrary = coachLib || tab === 'library' || searching || viewingHidden

  const counts: Record<CatFilter, number> = { all: pool.length, mine: 0, gym: 0, bodyweight: 0, functional: 0, home: 0, mobility: 0, cardio: 0 }
  for (const e of pool) { counts[e.category ?? 'gym']++; if (e.custom) counts.mine++ }
  const base: CatFilter[] = ['gym', 'bodyweight', 'functional', 'home', 'mobility', 'cardio']
  const cats: CatFilter[] = counts.mine > 0 ? ['all', 'mine', ...base] : ['all', ...base]
  const libList = pool
    .filter((e) => cat === 'all' || (cat === 'mine' ? !!e.custom : (e.category ?? 'gym') === cat))
    .filter((e) => muscle === 'all' || [...e.muscles_primary, ...e.muscles_secondary].some((m) => muscleKey(m) === muscle))
    .filter(matchEx)

  return (
    <div className="animate-in">
      {!readOnly && <TrainingTabs />}
      <PageHeader title={tr('Exercícios')} subtitle={tr('{n} exercícios com técnica, músculos e erros comuns', { n: visible.length })} />
      {isCoach && (
        <div className="mb-3 flex gap-2">
          <Link to="/exercicios/novo" className="btn btn-primary flex-1 text-sm" data-testid="new-exercise"><Plus className="h-4 w-4" />{tr('Novo exercício')}</Link>
          {hiddenCount > 0 && (
            <button className={`btn text-sm ${viewingHidden ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={viewingHidden} onClick={() => setShowHidden((x) => !x)} data-testid="show-hidden">
              <EyeOff className="h-4 w-4" />{tr('Removidos ({n})', { n: hiddenCount })}
            </button>
          )}
        </div>
      )}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-mist-400" />
        <input className="input pl-11" placeholder={tr('Buscar exercício, músculo ou equipamento')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tr('Buscar exercício')} />
      </div>
      {coachLib && <p className="mb-3 rounded-2xl bg-ink-800 p-3 text-xs text-mist-300" data-testid="coach-plan-hint">{tr('O treino de cada cliente fica em Atletas → cliente → Programa. É exatamente o que o cliente vê no app dele.')}</p>}
      {!coachLib && !searching && !viewingHidden && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-ink-800 p-1" role="tablist">
          {([['program', tr('Meu treino')], ['library', tr('Biblioteca ({n})', { n: visible.length })]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`min-h-11 rounded-xl text-sm font-semibold transition ${tab === k ? 'bg-violet-brand text-white' : 'text-mist-300'}`}>{l}</button>
          ))}
        </div>
      )}

      {!showLibrary && days.map((d) => {
        const list = pesForDay(d.id).map((pe) => ({ pe, ex: data.exercises.find((e) => e.id === pe.exercise_id) })).filter((x): x is { pe: ProgramExercise; ex: Exercise } => !!x.ex)
        if (!list.length) return null
        return (
          <Section key={d.id} title={`${tr(d.name)} · ${weekdayName(d.weekday)}`}>
            <div className="space-y-2">
              {list.map(({ pe, ex }) => (
                <ExerciseRow key={pe.id} ex={ex} sub={`${pe.sets} × ${repsLabel(pe, ex.tracking, timeUnit(ex))}`} video={withVideo.has(ex.id)} />
              ))}
            </div>
          </Section>
        )
      })}

      {showLibrary && (
        <>
          <div className="-mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${cat === c ? 'bg-pink-brand text-ink-950' : 'bg-ink-800 text-mist-300'}`}>
                {c === 'all' ? tr('Todos') : c === 'mine' ? tr('Meus exercícios') : tr(CATEGORY_LABEL[c])} <span className="opacity-70">{counts[c]}</span>
              </button>
            ))}
          </div>
          <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            {(['all', ...MUSCLE_ORDER] as (MuscleKey | 'all')[]).map((m) => (
              <button key={m} onClick={() => setMuscle(m)} aria-pressed={muscle === m}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs whitespace-nowrap ${muscle === m ? 'border-violet-brand bg-violet-brand/20 text-white' : 'border-ink-600 text-mist-400'}`}>
                {m === 'all' ? tr('Todos os músculos') : tr(MUSCLE_LABEL[m])}
              </button>
            ))}
          </div>
          <p className="mb-2 text-xs text-mist-400">{libList.length} {tr('exercício(s)')}</p>
          {libList.length === 0 ? (
            <Empty title={tr('Nenhum exercício encontrado')}>{tr('Tente outro filtro ou outra palavra.')}</Empty>
          ) : (
            <div className="space-y-2">
              {libList.map((ex) => (
                <ExerciseRow key={ex.id} ex={ex} sub={[tr(CATEGORY_LABEL[ex.category ?? 'gym']), exMuscles(ex).equipment, exMuscles(ex).level].filter(Boolean).join(' · ')} badge={inProgram.has(ex.id) ? tr('No seu treino') : undefined} video={withVideo.has(ex.id)} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ExerciseRow({ ex, sub, badge, video }: { ex: Exercise; sub: string; badge?: string; video?: boolean }) {
  return (
    <Link to={`/exercicios/${ex.slug}`} className="card flex items-center gap-3 p-3 transition hover:border-violet-brand/50">
      <ExerciseImage exercise={ex} compact />
      <div className="min-w-0 flex-1">
        <p className="leading-tight font-semibold">{exName(ex)}</p>
        <p className="mt-0.5 truncate text-xs text-mist-400">{exMuscles(ex).primary.join(' · ')}</p>
        <p className="mt-1 truncate text-xs text-mist-300">{sub}</p>
        {badge && <span className="mt-1 inline-block rounded-full bg-ok/15 px-2 py-0.5 text-[10px] font-semibold text-ok">{badge}</span>}
        {ex.custom && <span className="mt-1 mr-1 inline-block rounded-full bg-violet-brand/20 px-2 py-0.5 text-[10px] font-semibold text-violet-brand">{tr('Exercício do treinador')}</span>}
        {ex.hidden && <span className="mt-1 mr-1 inline-block rounded-full bg-warn/15 px-2 py-0.5 text-[10px] font-semibold text-warn">{tr('Removido')}</span>}
        {video && <span className="mt-1 ml-1 inline-block rounded-full bg-pink-brand/15 px-2 py-0.5 text-[10px] font-semibold text-pink-brand">{tr('Vídeo do treinador')}</span>}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-mist-400" />
    </Link>
  )
}

export function ExerciseDetail() {
  const { slug } = useParams()
  const { data, loading, error, reload, phase } = useAthleteData()
  const { profile } = useAuth()
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? tr('Sem dados')} onRetry={reload} />
  const ex = data.exercises.find((e) => e.slug === slug)
  if (!ex) return <ErrorBox message={tr('Exercício não encontrado.')} />
  const pes = data.programExercises.filter((p) => p.exercise_id === ex.id)
  const prev = previousPerformance(ex.id, data.sessions, data.sets)
  const pr = personalRecord(ex.id, data.sessions, data.sets)

  return (
    <div className="animate-in">
      <PageHeader back title={exName(ex)} subtitle={[tr(CATEGORY_LABEL[ex.category ?? 'gym']), exMuscles(ex).equipment, exMuscles(ex).level].filter(Boolean).join(' · ')} />
      {profile?.role === 'coach' && <CoachExerciseActions ex={ex} />}
      <ExerciseImage exercise={ex} />
      {ex.images.length > 1 && <p className="mt-2 text-center text-xs text-mist-400">{tr('Toque na imagem para alternar entre posição inicial e final.')}</p>}
      <ExerciseVideos exerciseId={ex.id} />

      <p className="mt-5 text-[15px] leading-relaxed text-mist-100">{exText(ex).description}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {exMuscles(ex).primary.map((m) => <span key={m} className="chip !border-violet-brand/40 !text-violet-brand">{m}</span>)}
        {exMuscles(ex).secondary.map((m) => <span key={m} className="chip">{m}</span>)}
      </div>

      {pes.map((pe) => {
        const day = data.days.find((d) => d.id === pe.day_id)
        return (
          <div key={pe.id} className="card-glow mt-5 grid grid-cols-3 gap-2 p-4 text-center">
            <div><p className="text-[11px] text-mist-300 uppercase">{tr('Séries')}</p><p className="h-display text-2xl font-semibold">{pe.sets}</p></div>
            <div><p className="text-[11px] text-mist-300 uppercase">{ex.tracking === 'time' ? tr('Tempo') : tr('Reps')}</p><p className="h-display text-2xl font-semibold">{pe.reps_min === pe.reps_max ? pe.reps_min : `${pe.reps_min}–${pe.reps_max}`}</p>
              <p className="text-[10px] text-mist-400">{ex.tracking === 'time' ? (timeUnit(ex) === 'min' ? tr('minutos') : tr('segundos')) : pe.per_side ? tr('cada lado') : tr('repetições')}</p></div>
            <div><p className="text-[11px] text-mist-300 uppercase">{tr('Descanso')}</p><p className="h-display flex items-center justify-center gap-1 text-2xl font-semibold"><Clock className="h-4 w-4" />{formatRest(pe.rest_seconds)}</p></div>
            <p className="col-span-3 mt-1 text-xs text-mist-300">{day?.name} {tr('· meta da semana')} <b className="text-pink-brand">{rirLabel(phase)}</b>{pe.target_load_kg != null && <> {tr('· carga planejada')} <b>{fmtKg(pe.target_load_kg)}</b></>}</p>
            {ex.tracking === 'weight' && pe.set_loads?.some((x) => x != null) && <p className="col-span-3 text-xs text-pink-brand">{tr('Carga planejada:')} {pe.set_loads.slice(0, pe.sets).map((x, i) => `${tr('S{n}', { n: i + 1 })} ${x != null ? fmtKg(x) : '—'}`).join(' · ')}</p>}
            {pe.coach_notes && <p className="col-span-3 text-xs text-violet-brand">{tr('Treinador:')} {pe.coach_notes}</p>}
          </div>
        )
      })}

      {pes[0] && <WeekPlan exerciseId={ex.id} pe={pes[0]} />}

      {exText(ex).technique.length > 0 && <Section title={tr('Execução correta')}>
        <ol className="card space-y-3 p-4">
          {exText(ex).technique.map((t, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-deep text-xs font-semibold text-violet-brand">{i + 1}</span>
              <span className="pt-0.5">{t}</span>
            </li>
          ))}
        </ol>
      </Section>}

      {exText(ex).mistakes.length > 0 && <Section title={tr('Erros comuns')}>
        <ul className="card space-y-3 p-4">
          {exText(ex).mistakes.map((t, i) => (
            <li key={i} className="flex gap-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" /><span>{t}</span></li>
          ))}
        </ul>
      </Section>}

      {profile?.role !== 'coach' && <Section title={tr('Seu desempenho')}>
        <div className="card space-y-3 p-4 text-sm">
          {prev ? (
            <>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                <div>
                  <p className="text-mist-400">{tr('Último treino ·')} {new Date(prev.session.completed_at ?? prev.session.started_at).toLocaleDateString(locale())}</p>
                  <p className="font-medium">{prev.sets.map((s) => ex.tracking === 'weight' ? `${fmtKg(s.weight_kg)} × ${s.reps}` : ex.tracking === 'time' ? `${s.reps} ${timeUnit(ex)}` : `${s.reps} reps`).join(' · ')}</p>
                  {ex.tracking === 'weight' && <p className="text-xs text-mist-400">{tr('Média:')} {fmtKg(avgWeight(prev.sets))}</p>}
                </div>
              </div>
              {ex.tracking === 'weight' && pr.maxKg != null && (
                <div className="flex items-start gap-3">
                  <Target className="mt-0.5 h-4 w-4 shrink-0 text-pink-brand" />
                  <div><p className="text-mist-400">{tr('Recorde pessoal')}</p><p className="font-medium">{fmtKg(pr.maxKg)} × {pr.maxKgReps} {tr('reps')} {pr.bestE1rm ? <span className="text-xs text-mist-400">{tr('(1RM estimado')} {fmtKg(pr.bestE1rm)})</span> : null}</p></div>
                </div>
              )}
            </>
          ) : (
            <p className="text-mist-400">{tr('Ainda sem registros. Seus números aparecem aqui depois do primeiro treino.')}</p>
          )}
        </div>
      </Section>}
      {ex.image_is_illustration && <p className="mt-4 text-xs text-mist-400">{tr('Imagem ilustrativa da posição correta.')}</p>}
    </div>
  )
}

/** 8-week plan: target effort per week and what she actually logged. */
function WeekPlan({ exerciseId, pe }: { exerciseId: string; pe: ProgramExercise }) {
  const { data, week: current } = useAthleteData()
  const d = data!
  const ex = d.exercises.find((e) => e.id === exerciseId)!
  const hist = exerciseHistory(exerciseId, d.sessions, d.sets)
  const weeks = Array.from({ length: d.program?.weeks ?? 8 }, (_, i) => i + 1)
  return (
    <Section title={tr('Plano semana a semana')}>
      <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {weeks.map((w) => {
          const ph = d.phases.find((p) => w >= p.week_from && w <= p.week_to)
          const logs = hist.filter((h) => h.week === w)
          const last = logs[logs.length - 1]
          const hit = last && last.topReps >= pe.reps_max
          return (
            <div key={w} className={`card w-28 shrink-0 snap-start p-3 ${w === current ? '!border-pink-brand/60' : ''}`}>
              <p className="text-xs font-semibold">{tr('Semana')} {w}</p>
              <p className="mt-0.5 text-[11px] text-pink-brand">{rirLabel(ph)}</p>
              <p className="mt-2 text-[11px] text-mist-400">{pe.sets} × {pe.reps_min === pe.reps_max ? pe.reps_min : `${pe.reps_min}–${pe.reps_max}`}{ex.tracking === 'time' ? ' ' + timeUnit(ex) : ''}</p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${!last ? 'bg-ink-600' : hit ? 'bg-ok' : 'bg-violet-brand'}`} />
                <span className="text-xs font-medium">
                  {!last ? (w < current ? tr('não feito') : '—') : ex.tracking === 'weight' ? `${fmtKg(last.topKg)}×${last.topReps}` : `${last.topReps}${ex.tracking === 'time' ? ' ' + timeUnit(ex) : ''}`}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-2 flex gap-3 text-[11px] text-mist-400">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-ok" />{tr('topo da faixa')}</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-brand" />{tr('registrado')}</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-ink-600" />{tr('sem registro')}</span>
      </p>
    </Section>
  )
}
