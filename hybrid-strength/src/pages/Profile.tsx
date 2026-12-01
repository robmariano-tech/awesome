import { Languages, LogOut, Smartphone } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader, Section } from '../components/ui'
import { canUseCycle, canUseIntake, getAthleteProfile, updateAthleteProfile, updateFullName } from '../lib/api'
import { Link } from 'react-router-dom'
import { CalendarHeart, ClipboardList } from 'lucide-react'
import { IS_ARTIFACT } from '../lib/storage'
import type { AthleteProfile, GoalType } from '../lib/types'
import { getLang, setLang, tr, type Lang } from '../lib/i18n'

export const GOALS: [GoalType, string][] = [
  ['lose_fat', 'Perder gordura'], ['gain_muscle', 'Ganhar músculo'], ['recomp', 'Definir (recomposição)'], ['performance', 'Performance / força'],
]

export function ProfilePage() {
  const { profile, session, signOut, refreshProfile } = useAuth()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [ap, setAp] = useState<AthleteProfile | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile?.role === 'athlete') {
      void getAthleteProfile(profile.id).then(setAp).catch(() => setAp(null))
    }
  }, [profile])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null); setErr(null)
    try {
      await updateFullName(profile!.id, name.trim())
      if (ap) {
        await updateAthleteProfile(ap.id, {
          age: ap.age, height_cm: ap.height_cm, training_level: ap.training_level, injuries: ap.injuries, goal: ap.goal, goal_type: ap.goal_type ?? null,
        })
      }
      await refreshProfile()
      setMsg(tr('Perfil salvo.'))
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <div className="animate-in">
      <PageHeader title={tr('Perfil')} subtitle={session?.user.email} />
      <form onSubmit={save} className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="pname">{tr('Nome')}</label>
          <input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        {ap && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="age">{tr('Idade')}</label>
                <input id="age" inputMode="numeric" className="input" value={ap.age ?? ''} onChange={(e) => setAp({ ...ap, age: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} />
              </div>
              <div>
                <label className="label" htmlFor="height">{tr('Altura (cm)')}</label>
                <input id="height" inputMode="decimal" className="input" value={ap.height_cm ?? ''} onChange={(e) => setAp({ ...ap, height_cm: e.target.value ? Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) : null })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="level">{tr('Nível de treino')}</label>
              <input id="level" className="input" value={ap.training_level ?? ''} onChange={(e) => setAp({ ...ap, training_level: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="injuries">{tr('Lesões ou limitações')}</label>
              <input id="injuries" className="input" value={ap.injuries ?? ''} onChange={(e) => setAp({ ...ap, injuries: e.target.value })} />
            </div>
            <div>
              <span className="label">{tr('Objetivo principal')}</span>
              <div className="grid grid-cols-2 gap-2">
                {GOALS.map(([k, l]) => (
                  <button type="button" key={k} onClick={() => setAp({ ...ap, goal_type: ap.goal_type === k ? null : k })} aria-pressed={ap.goal_type === k}
                    className={`min-h-11 rounded-xl border px-2 text-sm font-medium ${ap.goal_type === k ? 'border-pink-brand bg-pink-brand/15 text-white' : 'border-ink-600 bg-ink-800 text-mist-300'}`}>{tr(l)}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="goal">{tr('Objetivo')}</label>
              <input id="goal" className="input" value={ap.goal ?? ''} onChange={(e) => setAp({ ...ap, goal: e.target.value })} placeholder={tr('Ex.: ganhar força e definir')} />
            </div>
          </>
        )}
        {ap && canUseIntake && (
          <Link to="/questionario" className="btn btn-ghost w-full text-sm"><ClipboardList className="h-4 w-4" /> {tr('Questionário inicial (saúde e objetivos)')}</Link>
        )}
        {ap && canUseCycle && (
          <Link to="/ciclo" className="btn btn-ghost w-full text-sm" data-testid="cycle-link"><CalendarHeart className="h-4 w-4" /> {tr('Ciclo menstrual (opcional)')}</Link>
        )}
        {msg && <p className="text-sm text-ok">{msg}</p>}
        {err && <p className="text-sm text-red-200">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? tr('Salvando…') : tr('Salvar')}</button>
      </form>

      <Section title={tr('Idioma / Language')}>
        <div className="card flex items-center gap-3 p-3">
          <Languages className="h-5 w-5 shrink-0 text-violet-brand" />
          <div className="grid flex-1 grid-cols-2 gap-2" role="radiogroup" aria-label="Idioma / Language">
            {([['pt', 'Português'], ['en', 'English']] as [Lang, string][]).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={getLang() === k} onClick={() => setLang(k)}
                className={`min-h-11 rounded-xl text-sm font-semibold ${getLang() === k ? 'bg-violet-brand text-white' : 'bg-ink-800 text-mist-300'}`}>{l}</button>
            ))}
          </div>
        </div>
      </Section>

      {!IS_ARTIFACT && <Section title={tr('Instalar o app')}>
        <div className="card flex gap-3 p-4 text-sm text-mist-300">
          <Smartphone className="h-5 w-5 shrink-0 text-violet-brand" />
          <div className="space-y-1">
            <p><b className="text-mist-100">{tr('iPhone:')}</b> {tr('abra no Safari → botão Compartilhar → “Adicionar à Tela de Início”.')}</p>
            <p><b className="text-mist-100">{tr('Android:')}</b> {tr('abra no Chrome → menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.')}</p>
          </div>
        </div>
      </Section>}

      {!IS_ARTIFACT && <button className="btn btn-ghost mt-6 w-full" onClick={() => void signOut()}><LogOut className="h-4 w-4" /> {tr('Sair')}</button>}
      <p className="mt-6 text-center text-xs text-mist-400">{tr('HYBRID STRENGTH · Strength. Shape. Performance.')}</p>
    </div>
  )
}
