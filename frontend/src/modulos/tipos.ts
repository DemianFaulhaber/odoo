import type { RouteObject } from 'react-router'

/**
 * Una sección de la app (Ventas, Inventario…). Para agregar una nueva:
 * 1. crear la carpeta modulos/<nombre>/ con sus páginas,
 * 2. exportar un ModuloApp desde modulos/<nombre>/index.ts,
 * 3. sumarlo a la lista MODULOS en modulos/registro.ts.
 * El menú, la página de inicio y las rutas se arman solos a partir de esa lista.
 *
*/


export type ModuloApp = {
  /** Ruta base, sin barra: "ventas" → /app/ventas */
  ruta: string
  titulo: string
  descripcion: string
  /** Solo lo ven quienes administran permisos (sesion.is_admin). */
  soloAdministradores?: boolean
  /** Rutas relativas a la ruta base ("" es la página principal del módulo). */
  rutas: RouteObject[]
}
