// Gestión de usuarios: modelo res.users de Odoo, más index_permission_sections (módulo index_frontend_api).
import { buscarYLeer, crear, type Dominio, escribir, llamarMetodo, type MuchosAUno } from '../../odoo/orm'

export type ResumenUsuario = {
  id: number
  name: string
  login: string
  email: string | false
  active: boolean
  /** true = usuario de portal o público (no interno) */
  share: boolean
  login_date: string | false
}

export type Usuario = ResumenUsuario & {
  lang: string
  company_id: MuchosAUno
}

/** Una sección de permisos, como en la ficha de usuario de Odoo. */
export type SeccionPermisos = {
  title: string
  /** selection: se elige un nivel (ej. Ventas: Usuario / Administrador). boolean: casillas sueltas. */
  kind: 'selection' | 'boolean'
  is_user_type: boolean
  /** En la sección de tipo de usuario: el valor que significa "Usuario interno". */
  internal_option: number | false
  fields: { name: string; label: string; options: [number, string][] }[]
}

/** Valor de cada campo de permiso: id del grupo elegido (o false) en selection; sí/no en boolean. */
export type ValoresPermisos = Record<string, number | boolean>

const CAMPOS_RESUMEN = ['name', 'login', 'email', 'active', 'share', 'login_date']
const CAMPOS_USUARIO = [...CAMPOS_RESUMEN, 'lang', 'company_id']

export async function listarUsuarios(texto: string, verArchivados: boolean) {
  const dominio: Dominio = [['active', '=', !verArchivados]]
  if (texto) dominio.push('|', ['name', 'ilike', texto], ['login', 'ilike', texto])
  return buscarYLeer<ResumenUsuario>('res.users', dominio, CAMPOS_RESUMEN, { order: 'name' })
}

export const obtenerSeccionesPermisos = () =>
  llamarMetodo<SeccionPermisos[]>('res.users', 'index_permission_sections')

export const camposDePermisos = (secciones: SeccionPermisos[]) =>
  secciones.flatMap((seccion) => seccion.fields.map((campo) => campo.name))

export async function obtenerUsuario(idUsuario: number, camposPermisos: string[]) {
  // active_test: false para poder abrir también usuarios archivados.
  const [usuario] = await llamarMetodo<(Usuario & ValoresPermisos)[]>(
    'res.users', 'read', [[idUsuario], [...CAMPOS_USUARIO, ...camposPermisos]], { context: { active_test: false } },
  )
  if (!usuario) throw new Error('El usuario no existe o no tenés acceso.')
  return usuario
}

export const obtenerIdiomasInstalados = () =>
  llamarMetodo<[string, string][]>('res.lang', 'get_installed')

export type DatosUsuario = { name: string; login: string; email: string; lang: string }

/** Crea el usuario con sus datos, los permisos que cambiaron respecto de los por defecto y (opcional) contraseña. */
export function crearUsuario(datos: DatosUsuario, permisos: ValoresPermisos, contrasena: string) {
  return crear('res.users', { ...datos, ...permisos, ...(contrasena ? { password: contrasena } : {}) })
}

export function actualizarUsuario(idUsuario: number, valores: Record<string, unknown>) {
  return escribir('res.users', [idUsuario], valores)
}

export const cambiarContrasena = (idUsuario: number, contrasena: string) =>
  escribir('res.users', [idUsuario], { password: contrasena })

/** Archivar = desactivar: no puede entrar, pero se conserva su historial. Odoo no deja archivarse a uno mismo. */
export const cambiarActivo = (idUsuario: number, activo: boolean) =>
  escribir('res.users', [idUsuario], { active: activo })

/** Permisos que Odoo le da por defecto a un usuario nuevo (plantilla "Default User"). */
export const permisosPorDefecto = (camposPermisos: string[]) =>
  llamarMetodo<ValoresPermisos>('res.users', 'default_get', [camposPermisos])
