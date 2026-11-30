import { Megaphone, MessageCircle, Pin, Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { confirmDialog } from '../components/ConfirmDialog'
import { Empty, ErrorBox, PageHeader, Spinner, fmtDate } from '../components/ui'
import {
  addAnnouncement, deleteAnnouncement, listAnnouncements, listMessages, markMessagesRead, sendMessage, subscribeMessages,
} from '../lib/api'
import { locale, tr } from '../lib/i18n'
import type { Announcement, ChatMessage } from '../lib/types'

type Who = 'coach' | 'athlete'

/** Live list of messages for one athlete's conversation. */
export function useMessages(athleteId: string | null) {
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!athleteId) return
    let alive = true
    listMessages(athleteId).then((m) => { if (alive) setMsgs(m) }).catch((e) => { if (alive) setError(String(e?.message ?? e)) })
    const unsub = subscribeMessages(athleteId, (m) => { if (alive) setMsgs(m) })
    return () => { alive = false; unsub() }
  }, [athleteId])
  return { msgs, setMsgs, error }
}

export function unreadFor(msgs: ChatMessage[] | null, me: Who): number {
  return (msgs ?? []).filter((m) => m.sender !== me && !m.read_at).length
}

export function ChatPanel({ athleteId, me, otherName }: { athleteId: string; me: Who; otherName: string }) {
  const { msgs, setMsgs, error } = useMessages(athleteId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const marking = useRef(false)

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [msgs?.length])
  useEffect(() => {
    if (!msgs || marking.current || !unreadFor(msgs, me)) return
    marking.current = true
    void markMessagesRead(athleteId, me, msgs).catch(() => undefined).finally(() => { marking.current = false })
  }, [msgs, me, athleteId])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true); setErr(null)
    try {
      const m = await sendMessage(athleteId, me, text)
      setMsgs((cur) => (cur ?? []).some((x) => x.id === m.id) ? cur : [...(cur ?? []), m])
      setText('')
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : String(e2)) } finally { setBusy(false) }
  }

  if (error) return <ErrorBox message={error} />
  if (!msgs) return <Spinner />
  let lastDay = ''
  return (
    <div className="flex flex-col">
      <div className="card min-h-[40vh] space-y-2 p-3" aria-live="polite">
        {msgs.length === 0 && (
          <Empty icon={<MessageCircle className="h-7 w-7" />} title={tr('Nenhuma mensagem ainda')}>
            {me === 'athlete' ? tr('Mande uma dúvida ou conte como foi o treino.') : tr('Envie um recado para {name}.', { name: otherName })}
          </Empty>
        )}
        {msgs.map((m) => {
          const day = m.created_at.slice(0, 10)
          const showDay = day !== lastDay
          lastDay = day
          const mine = m.sender === me
          return (
            <div key={m.id}>
              {showDay && <p className="py-2 text-center text-[11px] text-mist-400">{fmtDate(m.created_at, { weekday: 'short', day: '2-digit', month: 'short' })}</p>}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line ${mine ? 'rounded-br-md bg-gradient-to-br from-violet-brand to-pink-brand/80 text-white' : 'rounded-bl-md bg-ink-700 text-mist-100'}`}>
                  {m.body}
                  <span className={`mt-1 block text-right text-[10px] ${mine ? 'text-white/70' : 'text-mist-400'}`}>
                    {new Date(m.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
                    {mine && (m.read_at ? ' · ' + tr('lida') : '')}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
      <form onSubmit={send} className="no-print sticky bottom-[76px] z-20 mt-3 flex gap-2 md:bottom-4">
        <input className="input flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Escreva uma mensagem…')} aria-label={tr('Mensagem')} maxLength={4000} />
        <button className="btn btn-primary px-4" disabled={busy || !text.trim()} aria-label={tr('Enviar')}><Send className="h-5 w-5" /></button>
      </form>
    </div>
  )
}

export function useAnnouncements() {
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    listAnnouncements().then((a) => { if (alive) setItems(a) }).catch((e) => { if (alive) setError(String(e?.message ?? e)) })
    return () => { alive = false }
  }, [])
  return { items, setItems, error }
}

export function BoardPanel({ canEdit }: { canEdit: boolean }) {
  const { items, setItems, error } = useAnnouncements()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pinned, setPinned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true); setErr(null)
    try {
      const a = await addAnnouncement({ title, body, pinned })
      setItems((cur) => [a, ...(cur ?? [])].sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.created_at.localeCompare(x.created_at)))
      setTitle(''); setBody(''); setPinned(false)
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : String(e2)) } finally { setBusy(false) }
  }

  if (error) return <ErrorBox message={error} />
  if (!items) return <Spinner />
  return (
    <div className="space-y-3">
      {canEdit && (
        <form onSubmit={add} className="card space-y-3 p-4">
          <p className="font-semibold">{tr('Novo aviso')}</p>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('Título (ex.: Feriado — treino na quinta)')} aria-label={tr('Título')} maxLength={200} />
          <textarea className="input min-h-24 py-3" value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('Detalhes, links, dicas…')} aria-label={tr('Texto do aviso')} maxLength={5000} />
          <label className="flex items-center gap-2 text-sm text-mist-300"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-violet-500" /> {tr('Fixar no topo')}</label>
          {err && <p className="text-sm text-red-200">{err}</p>}
          <button className="btn btn-primary w-full" disabled={busy || !title.trim()}><Megaphone className="h-4 w-4" /> {tr('Publicar aviso')}</button>
        </form>
      )}
      {items.length === 0 ? (
        <Empty icon={<Megaphone className="h-7 w-7" />} title={tr('Nenhum aviso')}>{canEdit ? tr('Publique informações, regras, horários e dicas para quem você treina.') : tr('Os avisos do seu treinador aparecem aqui.')}</Empty>
      ) : items.map((a) => (
        <article key={a.id} className={`card p-4 ${a.pinned ? 'border-pink-brand/40' : ''}`}>
          <div className="flex items-start gap-2">
            {a.pinned && <Pin className="mt-0.5 h-4 w-4 shrink-0 text-pink-brand" aria-label={tr('Fixado')} />}
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{a.title}</h3>
              <p className="text-[11px] text-mist-400">{fmtDate(a.created_at, { day: '2-digit', month: 'short', year: 'numeric' })}</p>
              {a.body && <p className="mt-2 text-sm whitespace-pre-line text-mist-100">{a.body}</p>}
            </div>
            {canEdit && (
              <button className="flex h-9 w-9 items-center justify-center rounded-full text-mist-400 hover:text-red-300" aria-label={tr('Excluir aviso')}
                onClick={async () => {
                  if (!(await confirmDialog(tr('Excluir este aviso?'), tr('Excluir')))) return
                  await deleteAnnouncement(a.id)
                  setItems((cur) => (cur ?? []).filter((x) => x.id !== a.id))
                }}><Trash2 className="h-4 w-4" /></button>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

/** Athlete: chat with the coach + the coach's info board. */
export function AthleteMessagesPage({ athleteId }: { athleteId: string }) {
  const [tab, setTab] = useState<'chat' | 'board'>('chat')
  return (
    <div className="animate-in">
      <PageHeader title={tr('Mensagens')} subtitle={tr('Fale com seu treinador e veja os avisos')} />
      <Tabs value={tab} onChange={setTab} items={[['chat', tr('Chat')], ['board', tr('Avisos')]]} />
      {tab === 'chat' ? <ChatPanel athleteId={athleteId} me="athlete" otherName={tr('treinador')} /> : <BoardPanel canEdit={false} />}
    </div>
  )
}

export function CoachBoardPage() {
  return (
    <div className="animate-in">
      <PageHeader title={tr('Mural de avisos')} subtitle={tr('Informações que aparecem para todos que você treina')} />
      <BoardPanel canEdit />
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className={`mb-4 grid gap-1 rounded-2xl bg-ink-800 p-1`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} role="tablist">
      {items.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={`min-h-11 rounded-xl text-sm font-semibold transition ${value === k ? 'bg-violet-brand text-white' : 'text-mist-300'}`}>{l}</button>
      ))}
    </div>
  )
}
