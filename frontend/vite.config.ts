import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo, Vite reenvía las llamadas a Odoo para que todo sea "mismo origen"
// (la cookie de sesión de Odoo funciona sin CORS). En producción lo hace nginx.
// Por defecto usa el stack de Docker; para otro Odoo: ODOO_URL=http://… npm run dev
const ODOO_URL = process.env.ODOO_URL ?? 'http://localhost:8080'

export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Todo lo que no es /app va a Odoo, igual que en nginx: datos, PDFs, imágenes y backoffice.
      '^/(?!app(/|$))': ODOO_URL,
    },
  },
})
