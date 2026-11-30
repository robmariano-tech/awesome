// Tiny i18n: Portuguese is the source language; `tr()` looks the Portuguese
// text up in the English dictionary when English is selected.
// The app root is keyed by the language, so changing it re-renders everything.
import { EN } from './i18n.en'
import { store } from './storage'

export type Lang = 'pt' | 'en'
const KEY = 'hs.lang'

function initial(): Lang {
  const saved = store.get(KEY)
  if (saved === 'pt' || saved === 'en') return saved
  try {
    if (typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('pt')) return 'en'
  } catch { /* ignore */ }
  return 'pt'
}

let lang: Lang = initial()
const listeners = new Set<(l: Lang) => void>()

export function getLang(): Lang { return lang }
export function locale(): string { return lang === 'en' ? 'en-US' : 'pt-BR' }

export function setLang(l: Lang) {
  if (l === lang) return
  lang = l
  store.set(KEY, l)
  listeners.forEach((fn) => fn(l))
}

export function onLangChange(fn: (l: Lang) => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Translate a Portuguese UI string. `{name}` placeholders are filled from `vars`. */
export function tr(pt: string, vars?: Record<string, string | number | null | undefined>): string {
  let s = lang === 'en' ? (EN[pt] ?? pt) : pt
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v == null ? '' : String(v))
  return s
}

/** Pick the right language from a pt/en pair (used for data like exercise text). */
export function pick<T>(pt: T, en: T | undefined | null): T {
  return lang === 'en' && en != null && (!(Array.isArray(en)) || en.length > 0) && en !== '' ? en : pt
}
