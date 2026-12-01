import { Check, Copy, Link2, RefreshCw, Share2, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createInvite, getGeneralLink, listInvites, resetInviteCode, revokeInvite, setGeneralLink, type InviteRow } from '../lib/api'
import { tr } from '../lib/i18n'
import { confirmDialog } from './ConfirmDialog'
import { fmtDate } from './ui'

const linkFor = (code: string) => `${window.location.origin}/?convite=${code}`
const waText = (link: string, name?: string) => name
  ? tr('Oi, {name}! Este é o seu convite pessoal para o app de treino HYBRID STRENGTH. Crie sua conta por este link (ele funciona só uma vez): {link}', { name, link })
  : tr('Oi! Este é o seu app de treino HYBRID STRENGTH. Crie sua conta por este link para acessar seu programa: {link}', { link })

function CopyButton({ text, onError }: { text: string; onError: (m: string) => void }) {
  const [ok, setOk] = useState(false)
  return (
    <button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000) } catch { onError(tr('Não foi possível copiar. Selecione o link e copie manualmente.')) }
    }}>{ok ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {ok ? tr('Copiado') : tr('Copiar')}</button>
  )
}

/**
 * Coach invitations: one personal, single-use link per client (so nobody can create a second
 * account), plus the optional general link that the coach can switch off.
 */
export function InviteManager({ extra }: { extra?: ReactNode }) {
  const [rows, setRows] = useState<InviteRow[] | null>(null)
  const [name, setName] = useState('')
  const [created, setCreated] = useState<InviteRow | null>(null)
  const [general, setGeneral] = useState<{ enabled: boolean; code: string } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [genOpen, setGenOpen] = useState(false)

  useEffect(() => {
    listInvites().then(setRows).catch((e) => setErr(String(e?.message ?? e)))
    getGeneralLink().then((g) => { setGeneral(g); setGenOpen(!!g?.enabled) }).catch(() => undefined)
  }, [])

  const pending = (rows ?? []).filter((r) => !r.used_at)
  const used = (rows ?? []).filter((r) => r.used_at).slice(0, 5)

  async function create() {
    if (!name.trim()) { setErr(tr('Informe o nome da pessoa')); return }
    setBusy(true); setErr(null)
    try { const r = await createInvite(name.trim()); setCreated(r); setRows((x) => [r, ...(x ?? [])]); setName('') }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="card-glow mb-4 space-y-4 p-5" data-testid="invite-manager">
      <div>
        <div className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-pink-brand" /><p className="h-display text-lg font-semibold">{tr('Convidar cliente')}</p></div>
        <p className="mt-1 text-sm text-mist-300">{tr('Crie um link individual para cada pessoa. Ele funciona uma única vez: depois que a conta é criada, ninguém consegue usar o mesmo link de novo.')}</p>
        <div className="mt-3 flex gap-2">
          <input className="input flex-1" placeholder={tr('Nome da pessoa')} value={name} maxLength={100} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void create() }} aria-label={tr('Nome da pessoa')} />
          <button className="btn btn-primary px-4 text-sm" disabled={busy} onClick={() => void create()}>{tr('Criar link')}</button>
        </div>
        {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
        {created && (
          <div className="mt-3 rounded-xl border border-pink-brand/40 bg-black/30 p-3" data-testid="new-invite">
            <p className="text-xs text-mist-400">{tr('Link de {name}', { name: created.name })}</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate text-xs text-mist-100" data-testid="personal-link">{linkFor(created.code)}</code>
              <CopyButton text={linkFor(created.code)} onError={setErr} />
            </div>
            <a className="btn btn-primary mt-2 min-h-10 w-full text-sm" href={`https://wa.me/?text=${encodeURIComponent(waText(linkFor(created.code), created.name))}`} target="_blank" rel="noreferrer">{tr('Enviar no WhatsApp')}</a>
          </div>
        )}
      </div>

      {pending.length > 0 && (
        <div>
          <p className="label">{tr('Convites aguardando cadastro')}</p>
          <ul className="space-y-2">
            {pending.map((r) => (
              <li key={r.code} className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-sm" data-testid="pending-invite">
                <span className="min-w-0 flex-1 truncate">{r.name} <span className="text-xs text-mist-400">· {fmtDate(r.created_at, { day: '2-digit', month: 'short' })}</span></span>
                <CopyButton text={linkFor(r.code)} onError={setErr} />
                <a className="btn btn-ghost min-h-9 px-3 text-xs" href={`https://wa.me/?text=${encodeURIComponent(waText(linkFor(r.code), r.name))}`} target="_blank" rel="noreferrer" aria-label={tr('Enviar no WhatsApp')}><Share2 className="h-4 w-4" /></a>
                <button className="btn btn-ghost min-h-9 px-2 text-xs" aria-label={tr('Cancelar convite')} onClick={async () => {
                  if (!(await confirmDialog(tr('Cancelar o convite de {name}? O link deixa de funcionar.', { name: r.name }), tr('Cancelar convite')))) return
                  try { await revokeInvite(r.code); setRows((x) => (x ?? []).filter((y) => y.code !== r.code)); if (created?.code === r.code) setCreated(null) } catch (e) { setErr((e as Error).message) }
                }}><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {used.length > 0 && (
        <p className="text-xs text-mist-400">{tr('Usados recentemente')}: {used.map((r) => `${r.name}${r.used_by_name && r.used_by_name !== r.name ? ` (${r.used_by_name})` : ''} ✓`).join(' · ')}</p>
      )}

      {extra}

      {general && (
        <details className="rounded-xl border border-ink-700 p-3" open={genOpen} onToggle={(e) => setGenOpen(e.currentTarget.open)}>
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><Link2 className="h-4 w-4 text-mist-400" />{tr('Link geral')} <span className={`ml-auto text-xs ${general.enabled ? 'text-warn' : 'text-mist-400'}`}>{general.enabled ? tr('ligado') : tr('desligado')}</span></summary>
          <p className="mt-2 text-xs text-mist-400">{tr('Qualquer pessoa com este link pode criar conta — e a mesma pessoa pode criar mais de uma. Para evitar contas duplicadas, use os links individuais e deixe o link geral desligado.')}</p>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-pink-500" checked={general.enabled} data-testid="general-toggle" onChange={async (e) => {
              const on = e.target.checked
              setGeneral({ ...general, enabled: on }) // optimistic
              try { await setGeneralLink(on) } catch (x) { setGeneral({ ...general, enabled: !on }); setErr((x as Error).message) }
            }} /> {tr('Permitir cadastro pelo link geral')}
          </label>
          {general.enabled && (
            <>
              <div className="mt-2 flex items-center gap-2 rounded-xl bg-black/30 p-2">
                <code className="min-w-0 flex-1 truncate text-xs text-mist-100" data-testid="invite-link">{linkFor(general.code)}</code>
                <CopyButton text={linkFor(general.code)} onError={setErr} />
              </div>
              <div className="mt-2 flex gap-2">
                <a className="btn btn-ghost min-h-9 flex-1 text-xs" href={`https://wa.me/?text=${encodeURIComponent(waText(linkFor(general.code)))}`} target="_blank" rel="noreferrer">{tr('Enviar no WhatsApp')}</a>
                <button className="btn btn-ghost min-h-9 px-3 text-xs" title={tr('Gerar novo link (o antigo deixa de funcionar)')} aria-label={tr('Gerar novo link')}
                  onClick={async () => { try { const c = await resetInviteCode(); if (c) setGeneral({ ...general, code: c }) } catch (x) { setErr((x as Error).message) } }}><RefreshCw className="h-4 w-4" /></button>
              </div>
            </>
          )}
        </details>
      )}
    </div>
  )
}
