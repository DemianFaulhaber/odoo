import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { Disposicion } from './disposicion/Disposicion'
import { rutasExplorador } from './modulos/explorador'
import { PaginaInicio } from './modulos/inicio/PaginaInicio'
import { modulosVisibles } from './modulos/registro'
import type { Sesion } from './odoo/sesion'

/** Arma las rutas según la sesión: un módulo solo para administradores no existe para el resto. */
export function crearEnrutador(sesion: Sesion) {
  const rutasDeModulos: RouteObject[] = modulosVisibles(sesion).map((modulo) => ({
    path: modulo.ruta,
    children: modulo.rutas,
  }))

  return createBrowserRouter(
    [
      {
        element: <Disposicion />,
        children: [
          { index: true, element: <PaginaInicio /> },
          ...rutasDeModulos,
          { path: 'odoo', children: rutasExplorador },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
    { basename: '/app' },
  )
}
