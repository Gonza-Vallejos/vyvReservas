import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo la web llama a /api del mismo origen y Vite lo reenvía al backend
// (igual que vercel.json en producción). Así la cookie de sesión es de primera parte.
// VITE_PROXY_TARGET: backend al que reenviar (por defecto el local en el puerto 3000).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://localhost:3000'

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
      },
    },
  }
})
