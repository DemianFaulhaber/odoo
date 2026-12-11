import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo, Vite reenvía las llamadas a Odoo para que todo sea "mismo origen"
// (la cookie de sesión de Odoo funciona sin CORS). En producción lo hace nginx.
const ODOO_URL = process.env.ODOO_URL ?? 'http://localhost:8069'

export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/web': ODOO_URL,
      '/report': ODOO_URL,
      // Íconos de las apps de Odoo (ej. /sale_management/static/description/icon.png)
      '^/[^/]+/static/': ODOO_URL,
    },
  },
})
