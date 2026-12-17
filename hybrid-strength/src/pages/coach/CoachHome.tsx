import { Check, ChevronRight, Copy, MessageCircle, RefreshCw, Share2, UserPlus } from 'lucide-react'
import { unreadFor, useMessages } from '../Messages'
import { IS_ARTIFACT } from '../../lib/storage'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { Empty, ErrorBox, PageHeader, Spinner } from '../../components/ui'
import { InviteManager } from '../../components/InviteManager'
import { loadStandardizePreview, StandardizePlans } from '../../components/StandardizePlans'
import { canManageClients, canUseTemplates, getDefaultTemplate, getInviteCode, listMyAthletes, resetInviteCode, setDefaultTemplate } from '../../lib/api'
import { PROGRAM_TEMPLATES, templateName } from '../../lib/programTemplates'
import type { AthleteProfile, Profile, StandardizeReport } from '../../lib/types'
import { tr } from '../../lib/i18n'

export function CoachHome() {
  const { profile } = useAuth()
  const [list, setList] = useState<{ athlete: AthleteProfile; profile: Profile; pending?: boolean }[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [standard, setStandard] = useState<StandardizeReport[] | null>(null)
  useEffect(() => {
    if (profile) {
      Promise.all([listMyAthletes(profile.id), loadStandardizePreview()])
        .then(([l, r]) => { setStandard(r); setList(l) })
        .catch((e) => setErr(String(e?.message ?? e)))
    }
  }, [profile])

  if (err) return <ErrorBox message={err} />
  if (!list) return <Spinner />
  // the same name twice usually means the same person created two accounts
  const counts = new Map<string, number>()
  for (const x of list) counts.set(norm(x.profile.full_name), (counts.get(norm(x.profile.full_name)) ?? 0) + 1)
  const dupNames = new Set([...counts].filter(([k, n]) => k && n > 1).map(([k]) => k))
  return (
    <div className="animate-in">
      <PageHeader title={tr('Painel do treinador')} subtitle={tr('Olá, {name}. Acompanhe quem você treina.', { name: profile?.full_name?.split(' ')[0] ?? '' })} />
      {IS_ARTIFACT && list.some((x) => x.pending) && (
        <div className="card-glow mb-4 p-5">
          <div className="flex items-center gap-2"><Share2 className="h-5 w-5 text-pink-brand" /><p className="h-display text-lg font-semibold">{tr('Convide quem você treina')}</p></div>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-mist-300">
            <li>{tr('Toque no botão')} <b className="text-white">{tr('Compartilhar')}</b> {tr('(no topo desta página do Claude).')}</li>
            <li>{tr('Adicione o e-mail da pessoa com a permissão')} <b className="text-white">{tr('Editor')}</b>{tr('. Não ative o link público.')}</li>
            <li>{tr('A pessoa cria uma conta Claude gratuita com esse e-mail e abre este mesmo link.')}</li>
          </ol>
          <p className="mt-3 text-xs text-mist-400">{tr('No primeiro acesso, o painel é ativado. Enquanto isso, você já pode revisar e ajustar o programa abaixo.')}</p>
        </div>
      )}
      {!IS_ARTIFACT && (canManageClients ? <InviteManager extra={canUseTemplates ? <DefaultTemplate /> : undefined} /> : <InviteCard />)}
      {list.length > 0 && <StandardizePlans initial={standard} />}
      {list.length === 0 ? (
        <Empty icon={<UserPlus className="h-7 w-7" />} title={tr('Ninguém vinculado ainda')}>
          {tr('Envie o seu link de convite: quem criar a conta por ele entra automaticamente na sua lista.')}
        </Empty>
      ) : (
        <div className="space-y-3">
          {[...list].sort((x, y) => Number(!!x.athlete.frozen_at) - Number(!!y.athlete.frozen_at)).map(({ athlete, profile: p, pending }) => (
            <Link key={athlete.id} to={`/coach/atleta/${athlete.id}`} className={`card flex items-center gap-4 p-4 transition hover:border-violet-brand/50 ${athlete.frozen_at ? 'opacity-60' : ''}`} data-testid="client-row">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-brand to-pink-brand text-lg font-semibold text-white">
                {(p.full_name || '?').slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{p.full_name}</p>
                {pending && <p className="text-xs text-warn">{tr('Aguardando o primeiro acesso')}</p>}
                <div className="flex flex-wrap gap-1">
                  {athlete.frozen_at && <span className="rounded-full bg-ink-700 px-2 py-0.5 text-[10px] font-semibold text-mist-300">{tr('Pausado')}</span>}
                  {dupNames.has(norm(p.full_name)) && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[10px] font-semibold text-warn" data-testid="dup-badge">{tr('Possível duplicado')}</span>}
                </div>
                <p className="text-xs text-mist-400">
                  {[athlete.age && tr('{n} anos', { n: athlete.age }), athlete.height_cm && `${athlete.height_cm} cm`, athlete.training_level && tr(athlete.training_level)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <UnreadBadge athleteId={athlete.id} />
              <ChevronRight className="h-5 w-5 text-mist-400" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function UnreadBadge({ athleteId }: { athleteId: string }) {
  const { msgs } = useMessages(athleteId)
  const n = unreadFor(msgs, 'coach')
  if (!n) return null
  return <span className="flex items-center gap-1 rounded-full bg-pink-brand px-2 py-0.5 text-xs font-bold text-ink-950" aria-label={tr('{n} mensagens não lidas', { n })}><MessageCircle className="h-3.5 w-3.5" />{n}</span>
}

/** Personal invite link: clients who sign up through it are linked to this coach. */
function InviteCard() {
  const [code, setCode] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { getInviteCode().then(setCode).catch((e) => setErr(String(e?.message ?? e))) }, [])
  const link = code ? `${window.location.origin}/?convite=${code}` : ''
  const msg = tr('Oi! Este é o seu app de treino HYBRID STRENGTH. Crie sua conta por este link para acessar seu programa: {link}', { link })
  return (
    <div className="card-glow mb-4 p-5">
      <div className="flex items-center gap-2"><Share2 className="h-5 w-5 text-pink-brand" /><p className="h-display text-lg font-semibold">{tr('Convide clientes')}</p></div>
      <p className="mt-1 text-sm text-mist-300">{tr('Envie este link. Quem abrir cria o login (e-mail e senha) e já entra na sua lista, com o programa de 8 semanas pronto.')}</p>
      {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
      {code && (
        <>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-black/30 p-2">
            <code className="min-w-0 flex-1 truncate text-xs text-mist-100" data-testid="invite-link">{link}</code>
            <button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={async () => {
              try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setErr(tr('Não foi possível copiar. Selecione o link e copie manualmente.')) }
            }}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? tr('Copiado') : tr('Copiar')}</button>
          </div>
          {canUseTemplates && <DefaultTemplate />}
          <div className="mt-2 flex gap-2">
            <a className="btn btn-primary min-h-10 flex-1 text-sm" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">{tr('Enviar no WhatsApp')}</a>
            <button className="btn btn-ghost min-h-10 px-3 text-xs" title={tr('Gerar novo link (o antigo deixa de funcionar)')} aria-label={tr('Gerar novo link')}
              onClick={async () => { try { setCode(await resetInviteCode()) } catch (e) { setErr(String((e as Error).message)) } }}><RefreshCw className="h-4 w-4" /></button>
          </div>
        </>
      )}
    </div>
  )
}

/** Which ready-made program new clients get when they sign up through the link. */
function DefaultTemplate() {
  const [value, setValue] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { getDefaultTemplate().then(setValue).catch((e) => setErr(String(e?.message ?? e))) }, [])
  if (value == null) return err ? <p className="mt-2 text-sm text-red-200">{err}</p> : null
  return (
    <div className="mt-3">
      <label className="label" htmlFor="deftpl">{tr('Programa inicial de quem entra pelo link')}</label>
      <select id="deftpl" className="input" value={value} onChange={async (e) => {
        const v = e.target.value
        setValue(v); setSaved(false); setErr(null)
        try { await setDefaultTemplate(v); setSaved(true); setTimeout(() => setSaved(false), 1500) } catch (x) { setErr((x as Error).message) }
      }}>
        {PROGRAM_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{templateName(t)}</option>)}
      </select>
      {saved && <p className="mt-1 text-xs text-ok">{tr('✓ Salvo')}</p>}
      {err && <p className="mt-1 text-sm text-red-200">{err}</p>}
    </div>
  )
}

const norm = (s: string) => (s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
