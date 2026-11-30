import { Send, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { confirmDialog } from '../../components/ConfirmDialog'
import { Empty, Section, fmtDate } from '../../components/ui'
import { addCoachNote, deleteCoachNote } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import { tr } from '../../lib/i18n'

export function NotesPanel({ week, compact = false }: { week?: number; compact?: boolean }) {
  const { profile } = useAuth()
  const { data, setData, week: currentWeek } = useAthleteData()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const isCoach = profile?.role === 'coach'
  const notes = (data?.notes ?? []).filter((n) => week == null || n.week_number === week)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    setBusy(true); setErr(null)
    try {
      const n = await addCoachNote({ athlete_id: data!.athleteId, coach_id: profile!.id, week_number: week ?? currentWeek, body: body.trim() })
      setData((d) => ({ ...d, notes: [n, ...d.notes] }))
      setBody('')
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <Section title={week != null ? tr('Notas do treinador · semana {n}', { n: week }) : tr('Notas do treinador')}>
      {isCoach && (
        <form onSubmit={submit} className="no-print card mb-3 p-3">
          <textarea className="input min-h-24 py-3" value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('Escreva um feedback para a atleta (ela verá no painel dela)…')} aria-label={tr('Nova nota')} />
          {err && <p className="mt-2 text-sm text-red-200">{err}</p>}
          <button className="btn btn-primary mt-2 min-h-11 w-full text-sm" disabled={busy || !body.trim()}><Send className="h-4 w-4" /> {tr('Salvar nota')}</button>
        </form>
      )}
      {notes.length === 0 ? (
        !compact && <Empty title={tr('Nenhuma nota ainda')} />
      ) : (
        <div className="space-y-2">
          {notes.map((n) => (
            <div key={n.id} className="card flex gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-mist-400">{fmtDate(n.created_at, { day: '2-digit', month: 'short', year: 'numeric' })}{n.week_number != null && ' · ' + tr('semana {n}', { n: n.week_number })}</p>
                <p className="mt-1 text-sm whitespace-pre-line">{n.body}</p>
              </div>
              {isCoach && n.coach_id === profile?.id && (
                <button
                  className="no-print flex h-9 w-9 items-center justify-center rounded-full text-mist-400 hover:text-red-300" aria-label={tr('Excluir nota')}
                  onClick={async () => {
                    if (!(await confirmDialog(tr('Excluir esta nota?'), tr('Excluir')))) return
                    await deleteCoachNote(n.id)
                    setData((d) => ({ ...d, notes: d.notes.filter((x) => x.id !== n.id) }))
                  }}
                ><Trash2 className="h-4 w-4" /></button>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

export function NotesPage() {
  return <NotesPanel />
}
