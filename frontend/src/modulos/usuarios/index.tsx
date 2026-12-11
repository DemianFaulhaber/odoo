import type { ModuloApp } from '../tipos'
import { FormularioUsuario } from './FormularioUsuario'
import { ListaUsuarios } from './ListaUsuarios'

export const moduloUsuarios: ModuloApp = {
  ruta: 'usuarios',
  titulo: 'Usuarios',
  descripcion: 'Altas, bajas, contraseñas y permisos de cada persona.',
  // Odoo igual rechaza los cambios de quien no tenga "Administración: Permisos de acceso";
  // esto solo evita mostrar una sección que no puede usar.
  soloAdministradores: true,
  rutas: [
    { index: true, element: <ListaUsuarios /> },
    { path: 'nuevo', element: <FormularioUsuario key="nuevo" /> },
    { path: ':idUsuario', element: <FormularioUsuario /> },
  ],
}
