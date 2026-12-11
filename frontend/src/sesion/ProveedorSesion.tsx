import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { registrarAvisoSesionVencida } from '../odoo/rpc'
import { cerrarSesion, iniciarSesion, obtenerSesion, type Sesion } from '../odoo/sesion'

type EstadoSesion = {
  sesion: Sesion | null
  ingresar: (usuario: string, contrasena: string) => Promise<void>
  salir: () => Promise<void>
}

const ContextoSesion = createContext<EstadoSesion | null>(null)
const CLAVE_SESION = ['sesion']

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const clienteConsultas = useQueryClient()
  const { data: sesion, isPending } = useQuery({ queryKey: CLAVE_SESION, queryFn: obtenerSesion, staleTime: Infinity })

  useEffect(() => {
    // Si Odoo responde "sesión vencida" en cualquier llamada, se vuelve al login.
    registrarAvisoSesionVencida(() => clienteConsultas.setQueryData(CLAVE_SESION, null))
  }, [clienteConsultas])

  if (isPending) return <div className="pantalla-carga">Cargando…</div>

  const estado: EstadoSesion = {
    sesion: sesion ?? null,
    async ingresar(usuario, contrasena) {
      await iniciarSesion(usuario, contrasena)
      clienteConsultas.setQueryData(CLAVE_SESION, await obtenerSesion())
    },
    async salir() {
      await cerrarSesion()
      // Borra los datos del usuario, pero no la consulta de sesión (este proveedor la está mirando).
      clienteConsultas.removeQueries({ predicate: (consulta) => consulta.queryKey[0] !== CLAVE_SESION[0] })
      clienteConsultas.setQueryData(CLAVE_SESION, null)
    },
  }
  return <ContextoSesion.Provider value={estado}>{children}</ContextoSesion.Provider>
}

export function useSesion() {
  const estado = useContext(ContextoSesion)
  if (!estado) throw new Error('useSesion tiene que usarse dentro de <ProveedorSesion>')
  return estado
}
