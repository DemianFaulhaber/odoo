import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorOdoo } from './odoo/rpc'
import { ProveedorSesion } from './sesion/ProveedorSesion'
import './estilos/base.css'
import './estilos/disposicion.css'
import './estilos/componentes.css'
import './estilos/modulos.css'

const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Solo se reintentan errores de red: los de negocio o permisos no se arreglan solos.
      retry: (intentos, error) => (!(error instanceof ErrorOdoo) || error.tipo === 'red') && intentos < 2,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <ProveedorSesion>
        <App />
      </ProveedorSesion>
    </QueryClientProvider>
  </StrictMode>,
)
