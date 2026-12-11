// Menús de Odoo: las mismas aplicaciones y submenús que ve el usuario en el backoffice
// (Odoo ya los filtra según sus permisos).
import { llamarMetodo } from './orm'

export type MenuOdoo = {
  id: number
  name: string
  children: number[]
  /** "ir.actions.act_window,123" o false si es solo una carpeta */
  action: string | false
  app_id: number
  web_icon: string | false
  xmlid: string
}

export type ArbolMenus = {
  aplicaciones: MenuOdoo[]
  menusPorId: Record<number, MenuOdoo>
}

export async function cargarMenus(): Promise<ArbolMenus> {
  const todos = await llamarMetodo<Record<string, MenuOdoo>>('ir.ui.menu', 'load_menus', [false])
  const menusPorId: Record<number, MenuOdoo> = {}
  for (const [clave, menu] of Object.entries(todos)) {
    if (clave !== 'root') menusPorId[menu.id] = menu
  }
  const aplicaciones = todos.root.children.map((id) => menusPorId[id]).filter(Boolean)
  return { aplicaciones, menusPorId }
}

/** "ir.actions.act_window,123" → 123 */
export function idAccionDeMenu(menu: MenuOdoo): number | null {
  if (!menu.action) return null
  return Number(menu.action.split(',')[1]) || null
}

/** La primera acción dentro de un menú (lo que abre Odoo al entrar a una app). */
export function primeraAccion(menu: MenuOdoo, menusPorId: Record<number, MenuOdoo>): number | null {
  const propia = idAccionDeMenu(menu)
  if (propia) return propia
  for (const idHijo of menu.children) {
    const hijo = menusPorId[idHijo]
    const encontrada = hijo && primeraAccion(hijo, menusPorId)
    if (encontrada) return encontrada
  }
  return null
}
