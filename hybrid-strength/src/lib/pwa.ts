// Service worker registration for the installed web app (PWA).
// When a new version is published, the new worker takes over (skipWaiting + clientsClaim)
// and the page reloads once, so nobody keeps running an old cached version.
export function registerPwa() {
  if (import.meta.env.MODE === 'artifact' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (import.meta.env.DEV) return
  const hadController = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return // first install: nothing to refresh
    reloading = true
    window.location.reload()
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
      const check = () => { void reg.update().catch(() => undefined) }
      // look for a new version when the app comes back to the foreground and every 30 min
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
      setInterval(check, 30 * 60_000)
    }).catch(() => undefined)
  })
}
