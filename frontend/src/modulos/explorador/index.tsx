import type { RouteObject } from 'react-router'
import { DisposicionAplicacion, RedirigirAPrimeraAccion } from './DisposicionAplicacion'
import { FormularioGenerico } from './FormularioGenerico'
import { ListaGenerica } from './ListaGenerica'
import { PaginaAplicacionesOdoo } from './PaginaAplicacionesOdoo'

/**
 * Explorador de Odoo: cualquier aplicación instalada, con los menús y permisos del usuario.
 *   /odoo                          todas las aplicaciones
 *   /odoo/:idApp                   entra a la primera pantalla de la app
 *   /odoo/:idApp/:idAccion         lista de registros
 *   /odoo/:idApp/:idAccion/nuevo   formulario de alta
 *   /odoo/:idApp/:idAccion/:id     formulario de un registro
 */
export const rutasExplorador: RouteObject[] = [
  { index: true, element: <PaginaAplicacionesOdoo /> },
  {
    path: ':idApp',
    element: <DisposicionAplicacion />,
    children: [
      { index: true, element: <RedirigirAPrimeraAccion /> },
      { path: ':idAccion', element: <ListaGenerica /> },
      { path: ':idAccion/:idRegistro', element: <FormularioGenerico /> },
    ],
  },
]
