import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * `vite build --mode artifact` produces the claude.ai artifact version:
 * same UI, but login + database come from the claude.ai runtime instead of Supabase.
 */
function artifactBackend(): Plugin {
  const swaps: Record<string, string> = {
    [path.resolve(__dirname, 'src/lib/api.ts')]: path.resolve(__dirname, 'src/lib/api.artifact.ts'),
    [path.resolve(__dirname, 'src/lib/supabase.ts')]: path.resolve(__dirname, 'src/lib/supabase.artifact.ts'),
    [path.resolve(__dirname, 'src/auth/AuthProvider.tsx')]: path.resolve(__dirname, 'src/auth/AuthProvider.artifact.tsx'),
  }
  return {
    name: 'artifact-backend',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith('.')) return null
      const r = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (r && swaps[r.id]) return swaps[r.id]
      return null
    },
  }
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact'
  return {
    base: artifact ? './' : '/',
    build: artifact ? { outDir: 'dist-artifact', emptyOutDir: true } : undefined,
    plugins: [
      ...(artifact ? [artifactBackend()] : []),
      react(),
      tailwindcss(),
      ...(artifact ? [] : [VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Hybrid Strength – Women',
          short_name: 'Hybrid Strength',
          description: 'Strength. Shape. Performance. — Treino de força e acompanhamento de evolução.',
          lang: 'pt-BR',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#121016',
          theme_color: '#121016',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallback: '/index.html',
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/exercises/'),
              handler: 'CacheFirst',
              options: { cacheName: 'exercise-images', expiration: { maxEntries: 80 } },
            },
          ],
        },
      })]),
    ],
  }
})
