import { Navigate, Outlet, useParams } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { primeraAccion } from '../../odoo/menus'
import { useMenus } from './api'
import { MenuAplicacion } from './componentes/MenuAplicacion'

/** Una aplicación de Odoo: su menú a la izquierda y la pantalla elegida a la derecha. */
export function DisposicionAplicacion() {
  const idApp = Number(useParams().idApp)
  const { data: menus, error } = useMenus()
  if (error) return <AvisoError error={error} />
  if (!menus) return <p className="vacio">Cargando…</p>

  const aplicacion = menus.menusPorId[idApp]
  if (!aplicacion) return <Navigate to="/odoo" replace />

  return (
    <div className="disposicion-aplicacion">
      <MenuAplicacion aplicacion={aplicacion} menusPorId={menus.menusPorId} />
      <div className="contenido-aplicacion">
        <Outlet />
      </div>
    </div>
  )
}

export function RedirigirAPrimeraAccion() {
  const idApp = Number(useParams().idApp)
  const { data: menus } = useMenus()
  const aplicacion = menus?.menusPorId[idApp]
  const idAccion = aplicacion && menus && primeraAccion(aplicacion, menus.menusPorId)
  if (!idAccion) return <p className="vacio">Esta aplicación no tiene pantallas para abrir.</p>
  return <Navigate to={String(idAccion)} replace />
}
