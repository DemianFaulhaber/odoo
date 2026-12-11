import type { Sesion } from '../odoo/sesion'
import { moduloInventario } from './inventario'
import type { ModuloApp } from './tipos'
import { moduloUsuarios } from './usuarios'
import { moduloVentas } from './ventas'

/** Secciones propias de Index, en el orden del menú. Ver modulos/tipos.ts para agregar una. */
export const MODULOS: ModuloApp[] = [moduloVentas, moduloInventario, moduloUsuarios]

export function modulosVisibles(sesion: Sesion | null): ModuloApp[] {
  return MODULOS.filter((modulo) => !modulo.soloAdministradores || sesion?.is_admin)
}
