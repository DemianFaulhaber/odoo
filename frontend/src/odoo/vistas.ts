// Pantallas genéricas de Odoo, ya interpretadas por el módulo index_frontend_api.
// El frontend no lee XML de vistas ni evalúa Python: recibe JSON listo para dibujar.
import { type Contexto, type Dominio, llamarMetodo } from './orm'

export type TipoCampo =
  | 'char' | 'text' | 'html' | 'integer' | 'float' | 'monetary' | 'boolean'
  | 'date' | 'datetime' | 'selection' | 'many2one' | 'one2many' | 'many2many'
  | 'binary' | 'image' | 'reference' | 'properties' | 'json'

export type DescripcionCampo = {
  name: string
  label: string
  type: TipoCampo
  widget: string | null
  relation: string | null
  selection: [string, string][]
  help: string | null
  readonly: boolean
  required: boolean
}

export type AccionVentana = {
  id: number
  name: string
  supported: boolean
  /** Por qué no se puede mostrar acá (si supported es false). */
  reason: string | null
  backoffice_url: string
  model: string
  domain: Dominio
  context: Contexto
  list_view_id: number | false
  form_view_id: number | false
  can_create: boolean
  has_active_field: boolean
}

export type BotonFormulario = {
  name: string
  label: string
  /** "object" llama a un método del modelo; "action" abre otra pantalla (va al backoffice). */
  type: 'object' | 'action'
  highlight: boolean
  confirm: string | null
}

export type SeccionFormulario = { title: string | null; fields: DescripcionCampo[] }
export type DisenoFormulario = { buttons: BotonFormulario[]; sections: SeccionFormulario[] }

const API = 'index.frontend'

export const cargarAccion = (idAccion: number) =>
  llamarMetodo<AccionVentana>(API, 'load_action', [idAccion])

export const cargarColumnasLista = (modelo: string, idVista: number | false) =>
  llamarMetodo<{ columns: DescripcionCampo[] }>(API, 'list_layout', [modelo, idVista]).then((r) => r.columns)

export const cargarDisenoFormulario = (modelo: string, idRegistro: number | false, idVista: number | false, contexto: Contexto) =>
  llamarMetodo<DisenoFormulario>(API, 'form_layout', [modelo, idRegistro, idVista], { context: contexto })

// --- Lectura "como la hace el cliente web de Odoo" ----------------------------------

/** Valor de un registro leído con web_read: los relacionales vienen como {id, display_name}. */
export type ValorRelacionado = { id: number; display_name: string }
export type Registro = { id: number } & Record<string, unknown>

/** Le pide a Odoo el nombre visible de los campos relacionales, así no hacen falta más llamadas. */
function especificacion(campos: Pick<DescripcionCampo, 'name' | 'type'>[]) {
  return Object.fromEntries(campos.map((campo) => [
    campo.name,
    ['many2one', 'one2many', 'many2many'].includes(campo.type) ? { fields: { display_name: {} } } : {},
  ]))
}

export async function buscarRegistros(
  modelo: string,
  campos: DescripcionCampo[],
  opciones: { dominio: Dominio; contexto: Contexto; limite: number; desplazamiento: number },
) {
  const resultado = await llamarMetodo<{ length: number; records: Registro[] }>(modelo, 'web_search_read', [], {
    domain: opciones.dominio,
    specification: especificacion(campos),
    limit: opciones.limite,
    offset: opciones.desplazamiento,
    context: opciones.contexto,
  })
  return { registros: resultado.records, total: resultado.length }
}

export async function leerRegistro(modelo: string, id: number, campos: DescripcionCampo[], contexto: Contexto) {
  const [registro] = await llamarMetodo<Registro[]>(modelo, 'web_read', [[id]], {
    specification: especificacion(campos),
    context: contexto,
  })
  if (!registro) throw new Error('El registro no existe o no tenés acceso.')
  return registro
}

/**
 * Valores por defecto para un registro nuevo (respeta los default_… del contexto de la acción).
 * Se devuelven con la misma forma que leerRegistro, para que el formulario no distinga.
 */
export async function valoresPorDefecto(modelo: string, campos: DescripcionCampo[], contexto: Contexto) {
  const valores = await llamarMetodo<Record<string, unknown>>(
    modelo, 'default_get', [campos.map((campo) => campo.name)], { context: contexto },
  )
  for (const campo of campos) {
    const valor = valores[campo.name]
    if (campo.type === 'many2one' && typeof valor === 'number' && campo.relation) {
      const [relacionado] = await llamarMetodo<ValorRelacionado[]>(campo.relation, 'read', [[valor], ['display_name']])
      valores[campo.name] = relacionado ?? false
    } else if (campo.type === 'one2many' || campo.type === 'many2many') {
      valores[campo.name] = [] // los x2many se cargan después de crear el registro
    }
  }
  return valores
}
