import { useEffect, useState, type FormEvent } from 'react'
import { getInviteInfo } from '../lib/api'
import { Logo } from '../components/ui'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthProvider'
import { getLang, setLang, tr } from '../lib/i18n'
import { store } from '../lib/storage'

function translate(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.'
  if (m.includes('already registered') || m.includes('already been registered')) return tr('Este e-mail já está cadastrado. Faça login.')
  if (m.includes('password should be') || m.includes('at least')) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (m.includes('email not confirmed')) return tr('Confirme seu e-mail pelo link que enviamos antes de entrar.')
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return tr('Novos cadastros estão desativados. Fale com seu treinador.')
  if (m.includes('ask_coach_reset')) return tr('Peça ao seu treinador uma senha temporária (no app do treinador: Atletas → seu nome → "Esqueceu a senha").')
  if (m.includes('invite_used')) return tr('Este convite já foi usado. Se a conta é sua, faça login. Se não, peça um novo link ao seu treinador.')
  if (m.includes('invite_required')) return tr('Para criar uma conta você precisa do link de convite do seu treinador.')
  if (m.includes('rate limit')) return 'Muitas tentativas. Aguarde alguns minutos.'
  return msg
}

const INVITE_KEY = 'hs.invite'

/** Invite code from ?convite=… (kept until the account is created/linked). */
export function pendingInvite(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('convite')
    if (fromUrl) { store.set(INVITE_KEY, fromUrl); return fromUrl }
  } catch { /* ignore */ }
  return store.get(INVITE_KEY)
}
export function clearInvite() { store.set(INVITE_KEY, '') }

export function LoginPage() {
  const invite = pendingInvite()
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(invite ? 'signup' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [inv, setInv] = useState<{ valid: boolean; used?: boolean; personal?: boolean; name?: string; coach?: string } | null>(null)
  useEffect(() => {
    if (!invite) return
    void getInviteInfo(invite).then((x) => {
      setInv(x)
      if (x?.personal && x.name) setName((n) => n || x.name!)
      if (x && !x.valid) setMode('login')
    })
  }, [invite])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null); setInfo(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error(tr('A senha precisa ter pelo menos 8 caracteres.'))
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { full_name: name.trim(), invite: invite ?? '' }, emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        if (!data.session) setInfo(tr('Conta criada! Confira seu e-mail para confirmar o cadastro e depois faça login.'))
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (error) throw error
        setInfo(tr('Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.'))
      }
    } catch (e) {
      setErr(translate(e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm animate-in">
        <div className="flex flex-col items-center text-center">
          <Logo size="lg" />
          <p className="mt-4 text-sm tracking-[0.2em] text-mist-400 uppercase">{tr('Strength. Shape. Performance.')}</p>
        </div>

        <div className="mt-6 flex justify-center gap-1" role="radiogroup" aria-label="Idioma / Language">
          {(['pt', 'en'] as const).map((l) => (
            <button key={l} role="radio" aria-checked={getLang() === l} onClick={() => setLang(l)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${getLang() === l ? 'bg-violet-brand text-white' : 'text-mist-400'}`}>{l === 'pt' ? 'Português' : 'English'}</button>
          ))}
        </div>
        {invite && mode !== 'reset' && (!inv || inv.valid) && (
          <p className="mt-4 rounded-2xl border border-pink-brand/40 bg-pink-brand/10 px-4 py-3 text-center text-sm text-mist-100" data-testid="invite-banner">
            {inv?.personal && inv.name
              ? tr('Olá, {name}! Este é o seu convite pessoal{coach}. Crie sua conta para acessar o programa.', { name: inv.name, coach: inv.coach ? ` ${tr('de')} ${inv.coach}` : '' })
              : tr('Você recebeu um convite do seu treinador. Crie sua conta para acessar o programa.')}
          </p>
        )}
        {invite && inv && !inv.valid && (
          <p className="mt-4 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-center text-sm text-mist-100" role="alert" data-testid="invite-invalid">
            {inv.used ? tr('Este convite já foi usado. Se a conta é sua, faça login. Se não, peça um novo link ao seu treinador.') : tr('Este link de convite não está mais ativo. Peça um novo link ao seu treinador.')}
          </p>
        )}
        <form onSubmit={submit} className="card mt-4 space-y-4 p-6">
          <h1 className="h-display text-xl font-semibold">
            {mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Recuperar senha'}
          </h1>
          {mode === 'signup' && (
            <div>
              <label className="label" htmlFor="name">{tr('Nome')}</label>
              <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">{tr('E-mail')}</label>
            <input id="email" type="email" inputMode="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          {mode !== 'reset' && (
            <div>
              <label className="label" htmlFor="password">{tr('Senha')}</label>
              <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'signup' ? 8 : undefined} required />
            </div>
          )}
          {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
          {info && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{info}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}
          </button>
          <div className="flex justify-between pt-1 text-sm">
            {mode === 'login' ? (
              <>
                <button type="button" className="text-mist-400 hover:text-white" onClick={() => setMode('reset')}>{tr('Esqueci a senha')}</button>
                <button type="button" className="font-medium text-pink-brand" onClick={() => setMode('signup')}>{tr('Criar conta')}</button>
              </>
            ) : (
              <button type="button" className="text-mist-400 hover:text-white" onClick={() => setMode('login')}>{tr('← Voltar para entrar')}</button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

export function UpdatePasswordPage() {
  const { clearRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setErr(translate(error.message))
    else clearRecovery()
  }
  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <Logo />
        <h1 className="h-display text-xl font-semibold">{tr('Nova senha')}</h1>
        <input type="password" className="input" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder={tr('Mínimo 8 caracteres')} />
        {err && <p className="text-sm text-red-200">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{tr('Salvar nova senha')}</button>
      </form>
    </div>
  )
}

export function NotConfigured() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="card max-w-md p-6">
        <Logo />
        <h1 className="h-display mt-6 text-xl font-semibold">{tr('Configuração necessária')}</h1>
        <p className="mt-2 text-sm text-mist-300">
          {tr('Defina')} <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> {tr('(veja o README) e publique novamente.')}
        </p>
      </div>
    </div>
  )
}
