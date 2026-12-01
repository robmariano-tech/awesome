import { CalendarHeart, ChevronDown, Droplet, Info, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { confirmDialog } from '../../components/ConfirmDialog'
import { ErrorBox, PageHeader, Section, Spinner, fmtDate } from '../../components/ui'
import { deletePeriod, getCycle, logPeriod, saveCycleSettings } from '../../lib/api'
import { useAthleteData } from '../../lib/AthleteDataContext'
import {
  CONTRACEPTION_LABEL, CYCLE_DISCLAIMER, PHASES, averageCycle, cycleStatus, guideFor, isHormonal,
  type Contraception, type CycleData, type CycleSettings, type PhaseGuide,
} from '../../lib/cycle'
import { tr } from '../../lib/i18n'
import { toISODate } from '../../lib/progression'

const DEFAULTS: Omit<CycleSettings, 'updated_at'> = { tracking: true, cycle_length: 28, period_length: 5, contraception: null, share: true }

/** Menstrual cycle: log periods, see the current phase and how to adapt training. */
export function CyclePage() {
  const { data } = useAthleteData()
  const athleteId = data!.athleteId
  const [cd, setCd] = useState<CycleData | null | undefined>(undefined)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [other, setOther] = useState(toISODate(new Date()))
  const [showSettings, setShowSettings] = useState(false)

  const load = () => getCycle(athleteId).then(setCd).catch((e) => { setErr(String(e?.message ?? e)); setCd(null) })
  useEffect(() => { void load() }, [athleteId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (cd === undefined) return <Spinner />
  const on = !!cd?.settings.tracking
  const st = cycleStatus(cd ?? null)
  const g = st ? guideFor(st.phase) : null
  const settings = cd?.settings ?? { ...DEFAULTS, tracking: false }

  async function save(s: Omit<CycleSettings, 'updated_at'>) {
    setBusy(true); setErr(null)
    try { await saveCycleSettings(s); await load() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  async function log(day: string) {
    setBusy(true); setErr(null)
    try { await logPeriod(day); await load() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="animate-in" data-testid="cycle-page">
      <PageHeader back="/perfil" title={tr('Ciclo menstrual')} subtitle={tr('Entenda como cada fase influencia seu treino e adapte o programa')} />
      {err && <div className="mb-4"><ErrorBox message={err} /></div>}

      {!on ? (
        <div className="card-glow p-5">
          <div className="flex items-center gap-2"><CalendarHeart className="h-6 w-6 text-pink-brand" /><p className="h-display text-lg font-semibold">{tr('Acompanhe seu ciclo')}</p></div>
          <p className="mt-2 text-sm text-mist-300">{tr('Registre o primeiro dia da menstruação. O app mostra em que fase você está, como ela pode afetar força, energia e recuperação, e como ajustar o treino. É opcional e você pode desligar quando quiser.')}</p>
          <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={() => void save({ ...settings, tracking: true })}>{tr('Ativar acompanhamento do ciclo')}</button>
        </div>
      ) : (
        <>
          {st && g ? (
            <div className="card-glow p-5" data-testid="cycle-status">
              <p className="eyebrow">{tr('Hoje')}</p>
              <p className="h-display mt-1 text-2xl font-semibold">{g.emoji} {tr('Fase')} {tr(g.name).toLowerCase()}</p>
              <p className="mt-1 text-sm text-mist-300">{tr('Dia {d} de ~{n} do ciclo', { d: st.day, n: st.length })}{st.latePhase ? ` · ${tr('pré-menstrual (TPM)')}` : ''}</p>
              <p className="mt-1 text-sm text-mist-400">
                {st.late ? tr('A menstruação está {n} dia(s) atrasada em relação à média. Registre quando começar.', { n: st.day - st.length })
                  : tr('Próxima menstruação prevista: {date} (em {n} dias)', { date: fmtDate(st.nextPeriod, { day: '2-digit', month: 'short' }), n: st.daysToNext })}
              </p>
              <p className="mt-3 rounded-xl bg-black/25 px-3 py-2 text-sm">{tr(g.short)}</p>
              {isHormonal(settings.contraception) && <p className="mt-2 flex gap-2 text-xs text-mist-400"><Info className="h-4 w-4 shrink-0" />{tr('Com método hormonal, as variações entre as fases costumam ser menores. Use as dicas como referência e observe como você se sente.')}</p>}
            </div>
          ) : (
            <div className="card p-5"><p className="text-sm text-mist-300">{tr('Registre o primeiro dia da sua última menstruação para ver sua fase atual.')}</p></div>
          )}

          <div className="card mt-4 space-y-3 p-4">
            <p className="flex items-center gap-2 font-semibold"><Droplet className="h-4 w-4 text-pink-brand" />{tr('Registrar menstruação')}</p>
            <button className="btn btn-primary w-full" disabled={busy} onClick={() => void log(toISODate(new Date()))}>{tr('Minha menstruação começou hoje')}</button>
            <div className="flex gap-2">
              <input type="date" className="input flex-1" value={other} max={toISODate(new Date())} onChange={(e) => setOther(e.target.value)} aria-label={tr('Primeiro dia da menstruação')} />
              <button className="btn btn-ghost px-4 text-sm" disabled={busy || !other} onClick={() => void log(other)}>{tr('Registrar data')}</button>
            </div>
            {cd!.periods.length > 0 && (
              <div>
                <p className="label">{tr('Histórico')} · {tr('ciclo médio de {n} dias', { n: averageCycle(cd!.periods, settings.cycle_length) })}</p>
                <ul className="space-y-1.5">
                  {cd!.periods.map((p) => (
                    <li key={p.id} className="flex items-center justify-between rounded-xl bg-black/20 px-3 py-2 text-sm" data-testid="period-row">
                      <span>{fmtDate(p.start_date, { day: '2-digit', month: 'long', year: 'numeric' })}</span>
                      <button className="text-mist-400 hover:text-red-300" aria-label={tr('Excluir registro')} onClick={async () => {
                        if (!(await confirmDialog(tr('Excluir este registro?'), tr('Excluir')))) return
                        await deletePeriod(p.id); await load()
                      }}><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}

      <Section title={tr('Como cada fase influencia o treino')}>
        <div className="space-y-2">
          {PHASES.map((p) => <PhaseCard key={p.phase} g={p} current={g?.phase === p.phase} />)}
        </div>
        <p className="mt-3 flex gap-2 text-xs text-mist-400"><Info className="h-4 w-4 shrink-0" />{tr(CYCLE_DISCLAIMER)}</p>
      </Section>

      {on && (
        <Section title={tr('Configurações')}>
          <button className="flex w-full items-center justify-between text-sm text-mist-300" onClick={() => setShowSettings((x) => !x)}>
            {tr('Duração do ciclo, método contraceptivo e privacidade')} <ChevronDown className={`h-4 w-4 transition ${showSettings ? 'rotate-180' : ''}`} />
          </button>
          {showSettings && <SettingsForm s={settings} busy={busy} onSave={(s) => void save(s)} />}
        </Section>
      )}
    </div>
  )
}

function PhaseCard({ g, current }: { g: PhaseGuide; current: boolean }) {
  const [open, setOpen] = useState(current)
  useEffect(() => { if (current) setOpen(true) }, [current])
  return (
    <div className={`card p-4 ${current ? 'border-pink-brand/60' : ''}`} data-testid={`phase-${g.phase}`}>
      <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
        <span className="text-2xl" aria-hidden>{g.emoji}</span>
        <span className="flex-1"><span className="font-semibold">{tr(g.name)}</span>{current && <span className="chip ml-2 text-[10px]">{tr('Agora')}</span>}<br /><span className="text-xs text-mist-400">{tr(g.days)}</span></span>
        <ChevronDown className={`h-4 w-4 text-mist-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-2 text-sm">
          <p><b className="text-mist-100">{tr('No corpo')}:</b> <span className="text-mist-300">{tr(g.body)}</span></p>
          <p><b className="text-mist-100">{tr('No treino')}:</b> <span className="text-mist-300">{tr(g.training)}</span></p>
          <div><b className="text-mist-100">{tr('Como adaptar')}:</b>
            <ul className="mt-1 space-y-1 text-mist-300">{g.adapt.map((x) => <li key={x}>• {tr(x)}</li>)}</ul>
          </div>
        </div>
      )}
    </div>
  )
}

function SettingsForm({ s, busy, onSave }: { s: Omit<CycleSettings, 'updated_at'>; busy: boolean; onSave: (s: Omit<CycleSettings, 'updated_at'>) => void }) {
  const [f, setF] = useState(s)
  return (
    <div className="card mt-3 space-y-3 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="c-len">{tr('Duração do ciclo (dias)')}</label>
          <input id="c-len" inputMode="numeric" className="input" value={f.cycle_length} onChange={(e) => setF({ ...f, cycle_length: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </div>
        <div>
          <label className="label" htmlFor="c-per">{tr('Duração da menstruação')}</label>
          <input id="c-per" inputMode="numeric" className="input" value={f.period_length} onChange={(e) => setF({ ...f, period_length: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="c-contra">{tr('Método contraceptivo')}</label>
        <select id="c-contra" className="input" value={f.contraception ?? ''} onChange={(e) => setF({ ...f, contraception: (e.target.value || null) as Contraception | null })}>
          <option value="">{tr('Prefiro não informar')}</option>
          {(Object.keys(CONTRACEPTION_LABEL) as Contraception[]).map((k) => <option key={k} value={k}>{tr(CONTRACEPTION_LABEL[k])}</option>)}
        </select>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-pink-500" checked={f.share} onChange={(e) => setF({ ...f, share: e.target.checked })} />
        <span>{tr('Compartilhar a fase do ciclo com meu treinador (para ajustar o treino)')}</span></label>
      <p className="text-xs text-mist-400">{tr('O ciclo médio é calculado automaticamente pelos seus registros; o valor acima é usado enquanto houver poucos registros.')}</p>
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={busy || f.cycle_length < 21 || f.cycle_length > 45 || f.period_length < 2 || f.period_length > 10} onClick={() => onSave(f)}>{tr('Salvar')}</button>
        <button className="btn btn-ghost px-4 text-sm" disabled={busy} onClick={async () => {
          if (await confirmDialog(tr('Desligar o acompanhamento do ciclo? Seus registros ficam guardados.'), tr('Desligar'))) onSave({ ...f, tracking: false })
        }}>{tr('Desligar')}</button>
      </div>
    </div>
  )
}
