import { useMemo } from 'react'
import { RouterProvider } from 'react-router'
import { crearEnrutador } from './rutas'
import { PantallaLogin } from './sesion/PantallaLogin'
import { useSesion } from './sesion/ProveedorSesion'

export function App() {
  const { sesion } = useSesion()
  // El enrutador se rehace solo cuando cambia el usuario (sus permisos definen las rutas).
  const enrutador = useMemo(() => (sesion ? crearEnrutador(sesion) : null), [sesion?.uid])
  if (!sesion || !enrutador) return <PantallaLogin />
  return <RouterProvider router={enrutador} />
}
