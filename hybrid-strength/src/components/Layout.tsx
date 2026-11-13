import { BookOpen, ChartLine, Dumbbell, Home, Ruler, User, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from './ui'

interface Item { to: string; label: string; icon: ReactNode; end?: boolean }

const athleteNav: Item[] = [
  { to: '/', label: 'Início', icon: <Home className="h-5 w-5" />, end: true },
  { to: '/treinos', label: 'Treinos', icon: <Dumbbell className="h-5 w-5" /> },
  { to: '/evolucao', label: 'Evolução', icon: <ChartLine className="h-5 w-5" /> },
  { to: '/corpo', label: 'Corpo', icon: <Ruler className="h-5 w-5" /> },
  { to: '/exercicios', label: 'Exercícios', icon: <BookOpen className="h-5 w-5" /> },
]

const coachNav: Item[] = [
  { to: '/coach', label: 'Atletas', icon: <Users className="h-5 w-5" />, end: true },
  { to: '/exercicios', label: 'Exercícios', icon: <BookOpen className="h-5 w-5" /> },
  { to: '/perfil', label: 'Perfil', icon: <User className="h-5 w-5" /> },
]

export function Layout() {
  const { profile } = useAuth()
  const items = profile?.role === 'coach' ? coachNav : athleteNav
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl md:gap-6 md:px-6">
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col py-8 md:flex">
        <Logo />
        <p className="mt-2 pl-[42px] text-[11px] text-mist-400">Strength. Shape. Performance.</p>
        <nav className="mt-10 flex flex-col gap-1">
          {[...items, ...(profile?.role === 'coach' ? [] : [{ to: '/perfil', label: 'Perfil', icon: <User className="h-5 w-5" /> } as Item])].map((i) => (
            <NavLink
              key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${isActive ? 'bg-violet-deep/60 text-white' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100'}`}
            >
              {i.icon}{i.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto text-xs text-mist-400">
          {profile?.full_name}<br />
          <span className="text-violet-brand">{profile?.role === 'coach' ? 'Treinador(a)' : 'Atleta'}</span>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <div className="no-print safe-top sticky top-0 z-30 flex items-center justify-between border-b border-ink-700/60 bg-ink-900/80 px-4 py-3 backdrop-blur-xl md:hidden">
          <Logo size="sm" />
          {profile?.role !== 'coach' && (
            <NavLink to="/perfil" aria-label="Perfil" className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-600 bg-ink-800 text-mist-300">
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
          {items.map((i) => (
            <NavLink
              key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => `flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${isActive ? 'text-pink-brand' : 'text-mist-400'}`}
            >
              {i.icon}{i.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
