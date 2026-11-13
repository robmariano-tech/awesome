import { useEffect, useState } from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ConfirmHost } from './components/ConfirmDialog'
import { IS_ARTIFACT } from './lib/storage'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage, NotConfigured, UpdatePasswordPage } from './auth/AuthPages'
import { Layout } from './components/Layout'
import { RestTimerProvider } from './components/RestTimer'
import { ErrorBox, Spinner } from './components/ui'
import { AthleteDataProvider } from './lib/AthleteDataContext'
import { listMyAthletes } from './lib/api'
import { isConfigured } from './lib/supabase'
import { flush } from './lib/syncQueue'
import { BodyPage } from './pages/athlete/Body'
import { Dashboard } from './pages/athlete/Dashboard'
import { ExerciseDetail, ExerciseLibrary } from './pages/athlete/Exercises'
import { DayPreview, ProgramPage, SessionHistory } from './pages/athlete/Program'
import { ProgressPage } from './pages/athlete/Progress'
import { SessionDetail } from './pages/athlete/SessionDetail'
import { WorkoutPage } from './pages/athlete/Workout'
import { CoachAthleteLayout } from './pages/coach/CoachAthlete'
import { CoachHome } from './pages/coach/CoachHome'
import { NotesPage } from './pages/coach/Notes'
import { ProgramEditor } from './pages/coach/ProgramEditor'
import { WeeklyReport } from './pages/coach/WeeklyReport'
import { ProfilePage } from './pages/Profile'

function AthleteApp({ athleteId }: { athleteId: string }) {
  return (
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
          <Route path="perfil" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AthleteDataProvider>
  )
}

/** Coach's exercise library uses the first linked athlete's program for context. */
function CoachLibrary({ detail }: { detail?: boolean }) {
  const { profile } = useAuth()
  const [id, setId] = useState<string | null | undefined>(undefined)
  useEffect(() => { if (profile) void listMyAthletes(profile.id).then((l) => setId(l[0]?.athlete.id ?? null)).catch(() => setId(null)) }, [profile])
  if (id === undefined) return <Spinner />
  if (id === null) return <ErrorBox message="Vincule uma atleta para ver a biblioteca com o programa." />
  return <AthleteDataProvider athleteId={id} readOnly base={`/coach/atleta/${id}`}>{detail ? <ExerciseDetail /> : <ExerciseLibrary />}</AthleteDataProvider>
}

function CoachApp() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="coach" element={<CoachHome />} />
        <Route path="coach/atleta/:athleteId" element={<CoachAthleteLayout />}>
          <Route index element={<WeeklyReport />} />
          <Route path="historico" element={<SessionHistory title="Todos os treinos" />} />
          <Route path="historico/:sessionId" element={<SessionDetail />} />
          <Route path="evolucao" element={<ProgressPage />} />
          <Route path="corpo" element={<BodyPage />} />
          <Route path="programa" element={<ProgramEditor />} />
          <Route path="notas" element={<NotesPage />} />
        </Route>
        <Route path="exercicios" element={<CoachLibrary />} />
        <Route path="exercicios/:slug" element={<CoachLibrary detail />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/coach" replace />} />
      </Route>
    </Routes>
  )
}

function Gate() {
  const { session, profile, loading, error, recovery, signOut } = useAuth()
  useEffect(() => { if (session) void flush() }, [session])
  if (!isConfigured) return <NotConfigured />
  if (loading) return <Spinner />
  if (recovery && session) return <UpdatePasswordPage />
  if (!session) return <LoginPage />
  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={() => location.reload()} /></div>
  if (!profile) {
    return (
      <div className="p-6">
        <ErrorBox message="Perfil não encontrado para esta conta." />
        <button className="btn btn-ghost mt-4" onClick={() => void signOut()}>Sair</button>
      </div>
    )
  }
  return profile.role === 'coach' ? <CoachApp /> : <AthleteApp athleteId={profile.id} />
}

const Router = IS_ARTIFACT ? MemoryRouter : BrowserRouter

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <RestTimerProvider>
          <Gate />
          <ConfirmHost />
        </RestTimerProvider>
      </AuthProvider>
    </Router>
  )
}
