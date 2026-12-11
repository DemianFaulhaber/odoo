// Acceso a los modelos de Odoo (el ORM) por JSON-RPC.
// Los nombres de modelos y campos son los de Odoo (sale.order, partner_id…);
// el resto del código está en castellano.
import { llamarRpc } from './rpc'

/** Dominio de búsqueda de Odoo, ej. [['state', '=', 'sale'], '|', …] */
export type Dominio = (string | [string, string, unknown])[]
/** Contexto de Odoo (idioma, valores por defecto, etc.). */
export type Contexto = Record<string, unknown>
/** Many2one tal como lo devuelve read/search_read: [id, nombre] o false. */
export type MuchosAUno = [number, string] | false

/**
 * Idioma, zona horaria y empresa del usuario. Odoo los necesita en cada llamada
 * (si no, responde en inglés y con hora UTC). Lo carga la sesión al iniciar.
 */
let contextoDelUsuario: Contexto = {}
export function establecerContextoDelUsuario(contexto: Contexto) {
  contextoDelUsuario = contexto
}
const conContextoDelUsuario = (contexto: unknown) => ({ ...contextoDelUsuario, ...(contexto as Contexto | undefined) })

/** Llama a cualquier método público de un modelo: search_read, write, métodos propios… */
export function llamarMetodo<T>(
  modelo: string,
  metodo: string,
  argumentos: unknown[] = [],
  opciones: Record<string, unknown> = {},
): Promise<T> {
  return llamarRpc<T>(`/web/dataset/call_kw/${modelo}/${metodo}`, {
    model: modelo,
    method: metodo,
    args: argumentos,
    kwargs: { ...opciones, context: conContextoDelUsuario(opciones.context) },
  })
}

/** Igual que llamarMetodo, pero para botones de formulario (pueden devolver una acción). */
export function llamarBoton<T>(modelo: string, metodo: string, ids: number[], contexto: Contexto = {}) {
  return llamarRpc<T>('/web/dataset/call_button', {
    model: modelo,
    method: metodo,
    args: [ids],
    kwargs: { context: conContextoDelUsuario(contexto) },
  })
}

export function buscarYLeer<T>(
  modelo: string,
  dominio: Dominio,
  campos: string[],
  opciones: { limit?: number; offset?: number; order?: string } = {},
): Promise<T[]> {
  return llamarMetodo<T[]>(modelo, 'search_read', [dominio, campos], opciones)
}

export function leer<T>(modelo: string, ids: number[], campos: string[]): Promise<T[]> {
  return llamarMetodo<T[]>(modelo, 'read', [ids, campos])
}

export function contar(modelo: string, dominio: Dominio): Promise<number> {
  return llamarMetodo<number>(modelo, 'search_count', [dominio])
}

export function crear(modelo: string, valores: Record<string, unknown>, contexto: Contexto = {}): Promise<number> {
  return llamarMetodo<number>(modelo, 'create', [valores], { context: contexto })
}

export function escribir(modelo: string, ids: number[], valores: Record<string, unknown>): Promise<boolean> {
  return llamarMetodo<boolean>(modelo, 'write', [ids, valores])
}

/** Autocompletar: devuelve [[id, nombre], …] como el buscador de Odoo. */
export function buscarPorNombre(modelo: string, texto: string, dominio: Dominio = [], limite = 8) {
  return llamarMetodo<[number, string][]>(modelo, 'name_search', [], { name: texto, args: dominio, limit: limite })
}

/** Comandos para escribir campos one2many / many2many. */
export const Comando = {
  crear: (valores: Record<string, unknown>) => [0, 0, valores] as const,
  actualizar: (id: number, valores: Record<string, unknown>) => [1, id, valores] as const,
  borrar: (id: number) => [2, id, 0] as const,
}
