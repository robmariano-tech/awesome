import { LogOut, Smartphone } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader, Section } from '../components/ui'
import { updateAthleteProfile, updateFullName } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { AthleteProfile } from '../lib/types'

export function ProfilePage() {
  const { profile, session, signOut, refreshProfile } = useAuth()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [ap, setAp] = useState<AthleteProfile | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile?.role === 'athlete') {
      void supabase.from('athlete_profiles').select('*').eq('id', profile.id).single().then(({ data }) => setAp(data as AthleteProfile))
    }
  }, [profile])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null); setErr(null)
    try {
      await updateFullName(profile!.id, name.trim())
      if (ap) {
        await updateAthleteProfile(ap.id, {
          age: ap.age, height_cm: ap.height_cm, training_level: ap.training_level, injuries: ap.injuries, goal: ap.goal,
        })
      }
      await refreshProfile()
      setMsg('Perfil salvo.')
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <div className="animate-in">
      <PageHeader title="Perfil" subtitle={session?.user.email} />
      <form onSubmit={save} className="card space-y-4 p-4">
        <div>
          <label className="label" htmlFor="pname">Nome</label>
          <input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        {ap && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="age">Idade</label>
                <input id="age" inputMode="numeric" className="input" value={ap.age ?? ''} onChange={(e) => setAp({ ...ap, age: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} />
              </div>
              <div>
                <label className="label" htmlFor="height">Altura (cm)</label>
                <input id="height" inputMode="decimal" className="input" value={ap.height_cm ?? ''} onChange={(e) => setAp({ ...ap, height_cm: e.target.value ? Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) : null })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="level">Nível de treino</label>
              <input id="level" className="input" value={ap.training_level ?? ''} onChange={(e) => setAp({ ...ap, training_level: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="injuries">Lesões ou limitações</label>
              <input id="injuries" className="input" value={ap.injuries ?? ''} onChange={(e) => setAp({ ...ap, injuries: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="goal">Objetivo</label>
              <input id="goal" className="input" value={ap.goal ?? ''} onChange={(e) => setAp({ ...ap, goal: e.target.value })} placeholder="Ex.: ganhar força e definir" />
            </div>
          </>
        )}
        {msg && <p className="text-sm text-ok">{msg}</p>}
        {err && <p className="text-sm text-red-200">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </form>

      <Section title="Instalar o app">
        <div className="card flex gap-3 p-4 text-sm text-mist-300">
          <Smartphone className="h-5 w-5 shrink-0 text-violet-brand" />
          <div className="space-y-1">
            <p><b className="text-mist-100">iPhone:</b> abra no Safari → botão Compartilhar → “Adicionar à Tela de Início”.</p>
            <p><b className="text-mist-100">Android:</b> abra no Chrome → menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.</p>
          </div>
        </div>
      </Section>

      <button className="btn btn-ghost mt-6 w-full" onClick={() => void signOut()}><LogOut className="h-4 w-4" /> Sair</button>
      <p className="mt-6 text-center text-xs text-mist-400">HYBRID STRENGTH · Strength. Shape. Performance.</p>
    </div>
  )
}
