// Consultas compartidas del explorador (con caché de TanStack Query).
import { useQuery } from '@tanstack/react-query'
import { cargarMenus } from '../../odoo/menus'
import { cargarAccion } from '../../odoo/vistas'

/** Menús de Odoo del usuario. No cambian durante la sesión. */
export function useMenus() {
  return useQuery({ queryKey: ['menus-odoo'], queryFn: cargarMenus, staleTime: Infinity })
}

export function useAccion(idAccion: number) {
  return useQuery({ queryKey: ['accion-odoo', idAccion], queryFn: () => cargarAccion(idAccion), staleTime: Infinity })
}
