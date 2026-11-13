import { ChevronRight, Share2, UserPlus } from 'lucide-react'
import { IS_ARTIFACT } from '../../lib/storage'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { Empty, ErrorBox, PageHeader, Spinner } from '../../components/ui'
import { listMyAthletes } from '../../lib/api'
import type { AthleteProfile, Profile } from '../../lib/types'

export function CoachHome() {
  const { profile } = useAuth()
  const [list, setList] = useState<{ athlete: AthleteProfile; profile: Profile; pending?: boolean }[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (profile) listMyAthletes(profile.id).then(setList).catch((e) => setErr(String(e?.message ?? e)))
  }, [profile])

  if (err) return <ErrorBox message={err} />
  if (!list) return <Spinner />
  return (
    <div className="animate-in">
      <PageHeader title="Painel do treinador" subtitle={`Olá, ${profile?.full_name?.split(' ')[0] ?? ''}. Acompanhe suas atletas.`} />
      {IS_ARTIFACT && list.some((x) => x.pending) && (
        <div className="card-glow mb-4 p-5">
          <div className="flex items-center gap-2"><Share2 className="h-5 w-5 text-pink-brand" /><p className="h-display text-lg font-semibold">Convide sua atleta</p></div>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-mist-300">
            <li>Toque no botão <b className="text-white">Compartilhar</b> (no topo desta página do Claude).</li>
            <li>Adicione o e-mail dela com a permissão <b className="text-white">Editor</b>. Não ative o link público.</li>
            <li>Ela cria uma conta Claude gratuita com esse e-mail e abre este mesmo link.</li>
          </ol>
          <p className="mt-3 text-xs text-mist-400">Quando ela entrar pela primeira vez, o painel dela é ativado. Enquanto isso, você já pode revisar e ajustar o programa abaixo.</p>
        </div>
      )}
      {list.length === 0 ? (
        <Empty icon={<UserPlus className="h-7 w-7" />} title="Nenhuma atleta vinculada">
          Peça para a atleta criar a conta no app e depois vincule-a no Supabase (SQL Editor):<br />
          <code className="mt-2 block rounded-lg bg-ink-950 p-2 text-left text-xs">select public.link_athlete('email-da-atleta', 'seu-email');</code>
        </Empty>
      ) : (
        <div className="space-y-3">
          {list.map(({ athlete, profile: p, pending }) => (
            <Link key={athlete.id} to={`/coach/atleta/${athlete.id}`} className="card flex items-center gap-4 p-4 transition hover:border-violet-brand/50">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-brand to-pink-brand text-lg font-semibold text-white">
                {(p.full_name || '?').slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{p.full_name}</p>
                {pending && <p className="text-xs text-warn">Aguardando o primeiro acesso dela</p>}
                <p className="text-xs text-mist-400">
                  {[athlete.age && `${athlete.age} anos`, athlete.height_cm && `${athlete.height_cm} cm`, athlete.training_level].filter(Boolean).join(' · ')}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-mist-400" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
