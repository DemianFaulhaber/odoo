import { NavLink } from 'react-router'
import { idAccionDeMenu, type MenuOdoo } from '../../../odoo/menus'

type PropsElemento = { menu: MenuOdoo; idApp: number; menusPorId: Record<number, MenuOdoo> }

const submenusDe = (menu: MenuOdoo, menusPorId: Record<number, MenuOdoo>) =>
  menu.children.map((id) => menusPorId[id]).filter(Boolean)

/** Un menú: si abre una pantalla es un enlace; si no, es el título de una carpeta. */
function ElementoMenu({ menu, idApp, menusPorId }: PropsElemento) {
  const idAccion = idAccionDeMenu(menu)
  const submenus = submenusDe(menu, menusPorId)
  return (
    <li>
      {idAccion
        ? <NavLink to={`/odoo/${idApp}/${idAccion}`}>{menu.name}</NavLink>
        : <span className="menu-carpeta">{menu.name}</span>}
      {submenus.length > 0 && (
        <ul>{submenus.map((submenu) => <ElementoMenu key={submenu.id} menu={submenu} idApp={idApp} menusPorId={menusPorId} />)}</ul>
      )}
    </li>
  )
}

/** Menú lateral de una aplicación de Odoo. */
export function MenuAplicacion({ aplicacion, menusPorId }: { aplicacion: MenuOdoo; menusPorId: Record<number, MenuOdoo> }) {
  return (
    <nav className="menu-aplicacion vidrio" aria-label={`Menú de ${aplicacion.name}`}>
      <h2>{aplicacion.name}</h2>
      <ul>
        {submenusDe(aplicacion, menusPorId).map((menu) => (
          <ElementoMenu key={menu.id} menu={menu} idApp={aplicacion.id} menusPorId={menusPorId} />
        ))}
      </ul>
    </nav>
  )
}
