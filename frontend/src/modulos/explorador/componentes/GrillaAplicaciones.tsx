import { Link } from 'react-router'
import { AvisoError } from '../../../componentes/Aviso'
import { urlIconoApp } from '../../../odoo/enlaces'
import { useMenus } from '../api'

/** Las aplicaciones de Odoo que puede usar el usuario, como en la pantalla de inicio de Odoo. */
export function GrillaAplicaciones() {
  const { data: menus, isPending, error } = useMenus()
  if (error) return <AvisoError error={error} />
  if (isPending) return <p className="vacio">Cargando aplicaciones…</p>
  return (
    <ul className="grilla-aplicaciones">
      {menus.aplicaciones.map((aplicacion) => {
        const icono = urlIconoApp(aplicacion.web_icon)
        return (
          <li key={aplicacion.id}>
            <Link to={`/odoo/${aplicacion.id}`} className="aplicacion vidrio">
              {icono ? <img src={icono} alt="" width="48" height="48" /> : <span className="aplicacion-sin-icono" aria-hidden="true">{aplicacion.name[0]}</span>}
              <span>{aplicacion.name}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
