import { BookOpen, ChartLine, Dumbbell, Home, Megaphone, MessageCircle, Sparkles, User, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { tr } from '../lib/i18n'
import { unreadFor, useMessages } from '../pages/Messages'
import { Logo } from './ui'

interface Item { to: string; label: string; icon: ReactNode; match: (path: string) => boolean; badge?: number }

function athleteNav(unread: number): Item[] {
  return [
    { to: '/', label: 'Início', icon: <Home className="h-5 w-5" />, match: (p) => p === '/' },
    { to: '/treinos', label: 'Treinos', icon: <Dumbbell className="h-5 w-5" />, match: (p) => /^\/(treinos|treino|exercicios|historico)/.test(p) },
    { to: '/evolucao', label: 'Progresso', icon: <ChartLine className="h-5 w-5" />, match: (p) => /^\/(evolucao|corpo)/.test(p) },
    { to: '/ia', label: 'Coach IA', icon: <Sparkles className="h-5 w-5" />, match: (p) => p.startsWith('/ia') },
    { to: '/mensagens', label: 'Mensagens', icon: <MessageCircle className="h-5 w-5" />, match: (p) => p.startsWith('/mensagens'), badge: unread },
  ]
}

const coachNav: Item[] = [
  { to: '/coach', label: 'Atletas', icon: <Users className="h-5 w-5" />, match: (p) => p === '/coach' || p.startsWith('/coach/atleta') },
  { to: '/coach/mural', label: 'Mural', icon: <Megaphone className="h-5 w-5" />, match: (p) => p.startsWith('/coach/mural') },
  { to: '/exercicios', label: 'Exercícios', icon: <BookOpen className="h-5 w-5" />, match: (p) => p.startsWith('/exercicios') },
  { to: '/perfil', label: 'Perfil', icon: <User className="h-5 w-5" />, match: (p) => p.startsWith('/perfil') },
]

function AthleteUnread({ athleteId, children }: { athleteId: string; children: (n: number) => ReactNode }) {
  const { msgs } = useMessages(athleteId)
  return <>{children(unreadFor(msgs, 'athlete'))}</>
}

export function Layout() {
  const { profile } = useAuth()
  if (profile?.role === 'athlete') {
    return <AthleteUnread athleteId={profile.id}>{(n) => <Shell items={athleteNav(n)} />}</AthleteUnread>
  }
  return <Shell items={coachNav} />
}

function Badge({ n }: { n?: number }) {
  if (!n) return null
  return <span className="absolute -top-1 -right-2 min-w-4 rounded-full bg-pink-brand px-1 text-center text-[10px] leading-4 font-bold text-ink-950" aria-label={tr('{n} não lidas', { n })}>{n > 9 ? '9+' : n}</span>
}

function Shell({ items }: { items: Item[] }) {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const isCoach = profile?.role === 'coach'
  const side: Item[] = isCoach ? items : [...items, { to: '/perfil', label: 'Perfil', icon: <User className="h-5 w-5" />, match: (p: string) => p.startsWith('/perfil') }]
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl md:gap-6 md:px-6">
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col py-8 md:flex">
        <Logo />
        <p className="mt-2 pl-[42px] text-[11px] text-mist-400">Strength. Shape. Performance.</p>
        <nav className="mt-10 flex flex-col gap-1">
          {side.map((i) => {
            const active = i.match(pathname)
            return (
              <NavLink key={i.to} to={i.to} aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${active ? 'bg-violet-deep/60 text-white' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100'}`}>
                <span className="relative">{i.icon}<Badge n={i.badge} /></span>{tr(i.label)}
              </NavLink>
            )
          })}
        </nav>
        <div className="mt-auto text-xs text-mist-400">
          {profile?.full_name}<br />
          <span className="text-violet-brand">{isCoach ? tr('Treinador(a)') : tr('Atleta')}</span>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <div className="no-print safe-top sticky top-0 z-30 flex items-center justify-between border-b border-ink-700/60 bg-ink-900/80 px-4 py-3 backdrop-blur-xl md:hidden">
          <Logo size="sm" />
          {!isCoach && (
            <NavLink to="/perfil" aria-label={tr('Perfil')} className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-600 bg-ink-800 text-mist-300">
              <User className="h-4 w-4" />
            </NavLink>
          )}
        </div>
        <main className="px-4 pt-5 pb-40 md:px-0 md:pt-8 md:pb-16">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-700/70 bg-ink-900/90 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-xl">
          {items.map((i) => {
            const active = i.match(pathname)
            return (
              <NavLink key={i.to} to={i.to} aria-current={active ? 'page' : undefined}
                className={`flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${active ? 'text-pink-brand' : 'text-mist-400'}`}>
                <span className="relative">{i.icon}<Badge n={i.badge} /></span>{tr(i.label)}
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

/** Small segmented links at the top of a section (e.g. Programa | Exercícios). */
export function SubNav({ items }: { items: { to: string; label: string; match: (p: string) => boolean }[] }) {
  const { pathname } = useLocation()
  return (
    <div className="no-print mb-4 grid gap-1 rounded-2xl bg-ink-800 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((i) => {
        const active = i.match(pathname)
        return (
          <NavLink key={i.to} to={i.to} aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold transition ${active ? 'bg-violet-brand text-white' : 'text-mist-300'}`}>{tr(i.label)}</NavLink>
        )
      })}
    </div>
  )
}

export const TrainingTabs = () => (
  <SubNav items={[
    { to: '/treinos', label: 'Programa', match: (p) => p === '/treinos' },
    { to: '/exercicios', label: 'Exercícios', match: (p) => p.startsWith('/exercicios') },
  ]} />
)

export const ProgressTabs = () => (
  <SubNav items={[
    { to: '/evolucao', label: 'Força', match: (p) => p.startsWith('/evolucao') },
    { to: '/corpo', label: 'Corpo', match: (p) => p.startsWith('/corpo') },
  ]} />
)
