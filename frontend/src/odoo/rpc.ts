// Transporte JSON-RPC con Odoo. Es lo único que hace fetch contra el backend.
// Usa la cookie de sesión de Odoo, por eso el front se sirve en el mismo origen
// (proxy de Vite en desarrollo, nginx en Docker).

/** Error que devuelve Odoo (UserError, ValidationError, AccessError, …) o la red. */
export class ErrorOdoo extends Error {
  readonly tipo: string
  readonly esSesionVencida: boolean

  constructor(mensaje: string, tipo: string) {
    super(mensaje)
    this.name = 'ErrorOdoo'
    this.tipo = tipo
    this.esSesionVencida = tipo === 'odoo.http.SessionExpiredException'
  }
}

type RespuestaRpc<T> = {
  result?: T
  error?: { message: string; data?: { name?: string; message?: string } }
}

let alVencerSesion: (() => void) | undefined

/** Lo registra el proveedor de sesión: si cualquier llamada dice "sesión vencida", vuelve al login. */
export function registrarAvisoSesionVencida(avisar: () => void) {
  alVencerSesion = avisar
}

export async function llamarRpc<T>(url: string, parametros: Record<string, unknown>): Promise<T> {
  const respuesta = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: Date.now(), params: parametros }),
  })
  if (!respuesta.ok) {
    throw new ErrorOdoo(`No se pudo conectar con el servidor (${respuesta.status})`, 'red')
  }
  const cuerpo = (await respuesta.json()) as RespuestaRpc<T>
  if (cuerpo.error) {
    const error = new ErrorOdoo(
      cuerpo.error.data?.message ?? cuerpo.error.message,
      cuerpo.error.data?.name ?? 'desconocido',
    )
    if (error.esSesionVencida) alVencerSesion?.()
    throw error
  }
  return cuerpo.result as T
}
