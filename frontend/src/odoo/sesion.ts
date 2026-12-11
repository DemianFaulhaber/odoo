import { BASE_DE_DATOS } from './configuracion'
import { type Contexto, establecerContextoDelUsuario } from './orm'
import { ErrorOdoo, llamarRpc } from './rpc'

/** Lo que Odoo devuelve de la sesión (solo lo que usamos). */
export type Sesion = {
  uid: number
  name: string
  username: string
  /** Tiene "Administración: Permisos de acceso": puede gestionar usuarios. */
  is_admin: boolean
  /** Idioma, zona horaria, etc. Se manda en cada llamada al ORM. */
  user_context: Contexto
}

export async function obtenerSesion(): Promise<Sesion | null> {
  try {
    const sesion = await llamarRpc<Sesion>('/web/session/get_session_info', {})
    if (!sesion?.uid) return null
    establecerContextoDelUsuario(sesion.user_context)
    return sesion
  } catch (error) {
    if (error instanceof ErrorOdoo && error.esSesionVencida) return null
    throw error
  }
}

export async function iniciarSesion(usuario: string, contrasena: string): Promise<void> {
  await llamarRpc('/web/session/authenticate', { db: BASE_DE_DATOS, login: usuario, password: contrasena })
}

export async function cerrarSesion(): Promise<void> {
  await llamarRpc('/web/session/destroy', {})
}
