import { useEffect, useState } from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ConfirmHost } from './components/ConfirmDialog'
import { IS_ARTIFACT } from './lib/storage'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage, NotConfigured, UpdatePasswordPage, clearInvite, pendingInvite } from './auth/AuthPages'
import { Layout } from './components/Layout'
import { RestTimerProvider } from './components/RestTimer'
import { ErrorBox, Spinner } from './components/ui'
import { AthleteDataProvider } from './lib/AthleteDataContext'
import { joinCoach, listMyAthletes, loadExercises } from './lib/api'
import type { AthleteData } from './lib/types'
import { isConfigured } from './lib/supabase'
import { flush } from './lib/syncQueue'
import { BodyPage } from './pages/athlete/Body'
import { Dashboard } from './pages/athlete/Dashboard'
import { ExerciseDetail, ExerciseLibrary } from './pages/athlete/Exercises'
import { CustomExerciseForm } from './pages/coach/CustomExercise'
import { DayPreview, ProgramPage, SessionHistory } from './pages/athlete/Program'
import { ProgressPage } from './pages/athlete/Progress'
import { SessionDetail } from './pages/athlete/SessionDetail'
import { WorkoutPage } from './pages/athlete/Workout'
import { CoachAthleteLayout } from './pages/coach/CoachAthlete'
import { CoachHome } from './pages/coach/CoachHome'
import { NotesPage } from './pages/coach/Notes'
import { ProgramEditor } from './pages/coach/ProgramEditor'
import { WeeklyReport } from './pages/coach/WeeklyReport'
import { ClientProfile } from './pages/coach/ClientProfile'
import { ProfilePage } from './pages/Profile'
import { AiCoachPage } from './pages/athlete/AiCoach'
import { IntakePage } from './pages/athlete/Intake'
import { CyclePage } from './pages/athlete/Cycle'
import { canUseIntake, getIntake } from './lib/api'
import { useNavigate } from 'react-router-dom'
import { AthleteMessagesPage, ChatPanel, CoachBoardPage } from './pages/Messages'
import { useAthleteData } from './lib/AthleteDataContext'
import { getLang, onLangChange } from './lib/i18n'
import { tr } from './lib/i18n'

/** New clients answer the initial questionnaire first (they may postpone it for this session). */
function IntakeGate({ athleteId, children }: { athleteId: string; children: React.ReactNode }) {
  const [state, setState] = useState<'loading' | 'needed' | 'ok'>(canUseIntake ? 'loading' : 'ok')
  useEffect(() => {
    if (!canUseIntake) return
    let later = false
    try { later = sessionStorage.getItem('hs.intakeLater') === '1' } catch { /* ignore */ }
    getIntake(athleteId).then((r) => setState(r || later ? 'ok' : 'needed')).catch(() => setState('ok'))
  }, [athleteId])
  if (state === 'loading') return <Spinner />
  if (state === 'needed') {
    return <IntakePage athleteId={athleteId} onDone={() => { setState('ok'); window.location.replace('/') }}
      onLater={() => { try { sessionStorage.setItem('hs.intakeLater', '1') } catch { /* ignore */ } setState('ok') }} />
  }
  return <>{children}</>
}

function IntakeRoute({ athleteId }: { athleteId: string }) {
  const nav = useNavigate()
  return <IntakePage athleteId={athleteId} onDone={() => { window.location.replace('/') }} onLater={() => nav('/')} />
}

function AthleteApp({ athleteId }: { athleteId: string }) {
  return (
    <IntakeGate athleteId={athleteId}>
    <AthleteDataProvider athleteId={athleteId}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="treinos" element={<ProgramPage />} />
          <Route path="treinos/dia/:dayId" element={<DayPreview />} />
          <Route path="treino/:sessionId" element={<WorkoutPage />} />
          <Route path="historico/:sessionId" element={<SessionDetail />} />
          <Route path="evolucao" element={<ProgressPage />} />
          <Route path="corpo" element={<BodyPage />} />
          <Route path="exercicios" element={<ExerciseLibrary />} />
          <Route path="exercicios/:slug" element={<ExerciseDetail />} />
          <Route path="ia" element={<AiCoachPage />} />
          <Route path="mensagens" element={<AthleteMessagesPage athleteId={athleteId} />} />
          <Route path="perfil" element={<ProfilePage />} />
          <Route path="questionario" element={<IntakeRoute athleteId={athleteId} />} />
          <Route path="ciclo" element={<CyclePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AthleteDataProvider>
    </IntakeGate>
  )
}

/** Coach's exercise library uses the first linked athlete's program for context. */
type LibPage = 'list' | 'detail' | 'new' | 'edit'
function libPage(page: LibPage) {
  return page === 'detail' ? <ExerciseDetail /> : page === 'new' || page === 'edit' ? <CustomExerciseForm /> : <ExerciseLibrary />
}
function CoachLibrary({ page = 'list' }: { page?: LibPage }) {
  const { profile } = useAuth()
  const [id, setId] = useState<string | null | undefined>(undefined)
  useEffect(() => { if (profile) void listMyAthletes(profile.id).then((l) => setId(l[0]?.athlete.id ?? null)).catch(() => setId(null)) }, [profile])
  if (id === undefined) return <Spinner />
  if (id === null) return <LibraryOnly page={page} />
  return <AthleteDataProvider athleteId={id} readOnly base={`/coach/atleta/${id}`}>{libPage(page)}</AthleteDataProvider>
}

/** No client yet: the coach still browses the library (and adds videos). */
function LibraryOnly({ page }: { page: LibPage }) {
  const { profile } = useAuth()
  const [data, setData] = useState<AthleteData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    loadExercises().then((exercises) => setData({
      athleteId: '', profile: profile!, athlete: { id: '', coach_id: null, age: null, height_cm: null, training_level: null, injuries: null, goal: null },
      program: null, phases: [], days: [], programExercises: [], exercises, sessions: [], sets: [], feedback: [], measurements: [], notes: [], water: [],
    })).catch((e) => setErr(String(e?.message ?? e)))
  }, [profile])
  if (err) return <ErrorBox message={err} />
  if (!data) return <Spinner />
  return <AthleteDataProvider athleteId="" readOnly base="/coach" initialData={data}>{libPage(page)}</AthleteDataProvider>
}

function CoachChat() {
  const { data } = useAthleteData()
  return data ? <ChatPanel athleteId={data.athleteId} me="coach" otherName={data.profile.full_name} /> : null
}

function CoachApp() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="coach" element={<CoachHome />} />
        <Route path="coach/atleta/:athleteId" element={<CoachAthleteLayout />}>
          <Route index element={<ClientProfile />} />
          <Route path="relatorio" element={<WeeklyReport />} />
          <Route path="historico" element={<SessionHistory title={tr('Todos os treinos')} />} />
          <Route path="historico/:sessionId" element={<SessionDetail />} />
          <Route path="evolucao" element={<ProgressPage />} />
          <Route path="corpo" element={<BodyPage />} />
          <Route path="programa" element={<ProgramEditor />} />
          <Route path="notas" element={<NotesPage />} />
          <Route path="chat" element={<CoachChat />} />
        </Route>
        <Route path="coach/mural" element={<CoachBoardPage />} />
        <Route path="exercicios" element={<CoachLibrary />} />
        <Route path="exercicios/novo" element={<CoachLibrary key="new" page="new" />} />
        <Route path="exercicios/:slug" element={<CoachLibrary key="detail" page="detail" />} />
        <Route path="exercicios/:slug/editar" element={<CoachLibrary key="edit" page="edit" />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/coach" replace />} />
      </Route>
    </Routes>
  )
}

function Gate() {
  const { session, profile, loading, error, recovery, signOut } = useAuth()
  useEffect(() => { if (session) void flush() }, [session])
  // Supabase version: an existing account that opened an invite link joins that coach
  const [joining, setJoining] = useState(false)
  useEffect(() => {
    const code = IS_ARTIFACT ? null : pendingInvite()
    if (!session || profile?.role !== 'athlete' || !code) return
    setJoining(true)
    void joinCoach(code).catch(() => false).finally(() => { clearInvite(); setJoining(false) })
  }, [session, profile])
  if (!isConfigured) return <NotConfigured />
  if (loading || joining) return <Spinner />
  if (recovery && session) return <UpdatePasswordPage />
  if (!session) return <LoginPage />
  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={() => location.reload()} /></div>
  if (profile?.frozen) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="card max-w-sm p-6 text-center" data-testid="frozen">
          <p className="h-display text-xl font-semibold">{tr('Conta pausada')}</p>
          <p className="mt-2 text-sm text-mist-300">{tr('Seu treinador pausou o seu acesso por enquanto. Seus dados estão guardados. Fale com seu treinador para reativar.')}</p>
          <button className="btn btn-ghost mt-5 w-full" onClick={() => void signOut()}>{tr('Sair')}</button>
        </div>
      </div>
    )
  }
  if (!profile) {
    return (
      <div className="p-6">
        <ErrorBox message={tr('Perfil não encontrado para esta conta.')} />
        <button className="btn btn-ghost mt-4" onClick={() => void signOut()}>{tr('Sair')}</button>
      </div>
    )
  }
  return profile.role === 'coach' ? <CoachApp /> : <AthleteApp athleteId={profile.id} />
}

const Router = IS_ARTIFACT ? MemoryRouter : BrowserRouter

export default function App() {
  // Changing the language re-renders every screen (the router keeps the current page).
  const [lang, setLangState] = useState(getLang())
  useEffect(() => onLangChange(setLangState), [])
  useEffect(() => { document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR' }, [lang])
  return (
    <Router>
      <AuthProvider>
        <RestTimerProvider>
          <Gate key={lang} />
          <ConfirmHost />
        </RestTimerProvider>
      </AuthProvider>
    </Router>
  )
}
