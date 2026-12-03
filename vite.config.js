import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { publicSupabaseConfig } from './src/supabaseConfig.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  publicSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)

  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react()],
    ...(mode === 'smoke' ? {
      define: {
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://idz2-smoke.supabase.co'),
        'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_smoke_fixture'),
      },
    } : {}),
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
    },
  }
})
